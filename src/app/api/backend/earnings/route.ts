import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { resolveTenantScope } from "@/lib/rbac";
import { getMediaMap } from "@/lib/media";
import { resolvePublicAssetUrl } from "@/lib/r2";
import { getPrimaryCurrency } from "@/lib/settings";
import { dispatchNotification, logActivity } from "@/lib/notifications";
import {
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  Commission,
  CommissionEarning,
  EmployeeCommission,
  EmployeeEarning,
  EncounterPrescriptionBillingDetail,
  PatientEncounter,
  User,
  createWithAutoId,
} from "@/models";

function normalizeAvatar(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s || /^\/?img\/avatar\/(male|female)\.webp$/i.test(s)) return "/img/avatar/avatar.webp";
  if (/^https?:\/\//i.test(s)) return resolvePublicAssetUrl(s);
  return s.startsWith("/") ? s : `/${s}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const scope = await resolveTenantScope(session);
  const roleTypeRaw = (request.nextUrl.searchParams.get("type") || "doctor").toLowerCase();
  const roleType = (["doctor", "vendor", "pharma"].includes(roleTypeRaw) ? roleTypeRaw : "doctor") as
    | "doctor"
    | "vendor"
    | "pharma";
  const currency = await getPrimaryCurrency();

  const userQuery: Record<string, unknown> = { user_type: roleType, deleted_at: null };
  if (!scope.isSuperAdmin) {
    if (scope.isVendor) {
      if (roleType === "vendor") {
        userQuery.id = session.id;
      } else if (roleType === "doctor") {
        userQuery.id = { $in: scope.doctorIds.length ? scope.doctorIds : [-1] };
      } else if (roleType === "pharma") {
        userQuery.id = { $in: scope.pharmaIds.length ? scope.pharmaIds : [-1] };
      }
    } else if (session.roles.includes(roleType)) {
      userQuery.id = session.id;
    } else {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
  }

  const staff = await User.find(userQuery).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();
  const staffIds = staff.map((u) => Number(u.id)).filter(Boolean);

  const [mediaMap, empComms, allComms, comms, payouts] = await Promise.all([
    staffIds.length ? getMediaMap("User", staffIds) : new Map<number, string>(),
    staffIds.length
      ? EmployeeCommission.find({ employee_id: { $in: staffIds }, deleted_at: null }).lean<
          Array<Record<string, unknown>>
        >()
      : [],
    Commission.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    staffIds.length
      ? CommissionEarning.find({
          user_type: roleType,
          employee_id: { $in: staffIds },
          deleted_at: null,
        }).lean<Array<Record<string, unknown>>>()
      : [],
    staffIds.length
      ? EmployeeEarning.find({
          user_type: roleType,
          employee_id: { $in: staffIds },
          deleted_at: null,
        })
          .sort({ id: -1 })
          .lean<Array<Record<string, unknown>>>()
      : [],
  ]);

  const commDefMap = new Map(allComms.map((c) => [Number(c.id), c]));

  // Pull related Appointments / Encounters & companion CommissionEarnings to compute full PHP metrics
  const apptCommIds = Array.from(
    new Set(
      comms
        .filter((c) => String(c.commissionable_type || "").includes("Appointment"))
        .map((c) => Number(c.commissionable_id || 0))
        .filter(Boolean)
    )
  );
  const encCommIds = Array.from(
    new Set(
      comms
        .filter((c) => String(c.commissionable_type || "").includes("PatientEncounter"))
        .map((c) => Number(c.commissionable_id || 0))
        .filter(Boolean)
    )
  );

  const [appts, apptTxs, billings, partnerApptComms, rxBills, partnerEncComms] = await Promise.all([
    apptCommIds.length
      ? Appointment.find({ id: { $in: apptCommIds } }).lean<Array<Record<string, unknown>>>()
      : [],
    apptCommIds.length
      ? AppointmentTransaction.find({ appointment_id: { $in: apptCommIds } }).lean<Array<Record<string, unknown>>>()
      : [],
    apptCommIds.length
      ? BillingRecord.find({ appointment_id: { $in: apptCommIds } }).lean<Array<Record<string, unknown>>>()
      : [],
    apptCommIds.length
      ? CommissionEarning.find({
          commissionable_type: "Modules\\Appointment\\Models\\Appointment",
          commissionable_id: { $in: apptCommIds },
          deleted_at: null,
        }).lean<Array<Record<string, unknown>>>()
      : [],
    encCommIds.length
      ? EncounterPrescriptionBillingDetail.find({ encounter_id: { $in: encCommIds } }).lean<
          Array<Record<string, unknown>>
        >()
      : [],
    encCommIds.length
      ? CommissionEarning.find({
          commissionable_type: "Modules\\Appointment\\Models\\PatientEncounter",
          commissionable_id: { $in: encCommIds },
          deleted_at: null,
        }).lean<Array<Record<string, unknown>>>()
      : [],
  ]);

  const apptMap = new Map(appts.map((a) => [Number(a.id), a]));
  const txMap = new Map(apptTxs.map((t) => [Number(t.appointment_id), t]));
  const billMap = new Map(billings.map((b) => [Number(b.appointment_id), b]));
  const rxBillMap = new Map(rxBills.map((b) => [Number(b.encounter_id), b]));

  const staffNameMap = new Map<number, string>();
  const staffAvatarMap = new Map<number, string>();
  const staffEmailMap = new Map<number, string>();

  const rows = staff.map((u) => {
    const uid = Number(u.id);
    const fullName = `${u.first_name || ""} ${u.last_name || ""}`.trim() || `#${uid}`;
    const avatar = normalizeAvatar(mediaMap.get(uid) || u.file_url || u.avatar);
    const email = String(u.email || "--");
    staffNameMap.set(uid, roleType === "doctor" ? `Dr. ${fullName}` : fullName);
    staffAvatarMap.set(uid, avatar);
    staffEmailMap.set(uid, email);

    const mine = comms.filter((c) => Number(c.employee_id) === uid);
    const settledMine = mine.filter((c) => c.commission_status === "unpaid" || c.commission_status === "paid");
    const unpaidMine = mine.filter((c) => c.commission_status === "unpaid");
    const paidMine = mine.filter((c) => c.commission_status === "paid");
    const myPayouts = payouts.filter((p) => Number(p.employee_id) === uid);

    const assignedCommissions = empComms
      .filter((ec) => Number(ec.employee_id) === uid)
      .map((ec) => commDefMap.get(Number(ec.commission_id)))
      .filter((c): c is Record<string, unknown> => Boolean(c))
      .map((c) => ({
        id: Number(c.id),
        title: String(c.title || "Commission"),
        commission_type: String(c.commission_type || "percentage"),
        commission_value: Number(c.commission_value || 0),
        type: String(c.type || ""),
      }));

    let totalServiceAmount = 0;
    let adminEarnings = 0;
    let staffCommissionFromPartner = 0;
    let bedCharges = 0;

    if (roleType === "pharma") {
      const encIds = Array.from(new Set(settledMine.map((c) => Number(c.commissionable_id)).filter(Boolean)));
      for (const eid of encIds) {
        const rb = rxBillMap.get(eid);
        if (rb) {
          totalServiceAmount += Math.max(0, Number(rb.total_amount || 0) - Number(rb.exclusive_tax_amount || 0));
        }
      }
      adminEarnings = partnerEncComms
        .filter(
          (pc) =>
            encIds.includes(Number(pc.commissionable_id)) &&
            pc.user_type === "admin" &&
            (pc.commission_status === "unpaid" || pc.commission_status === "paid")
        )
        .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    } else {
      const aIds = Array.from(new Set(settledMine.map((c) => Number(c.commissionable_id)).filter(Boolean)));
      for (const aid of aIds) {
        const a = apptMap.get(aid);
        const t = txMap.get(aid);
        const b = billMap.get(aid);
        const totalAmt = Number(b?.final_total_amount ?? a?.total_amount ?? 0);
        const beds = Number(b?.bed_charges ?? 0);
        const excTax = Number(b?.final_tax_amount ?? t?.total_exclusive_tax ?? 0);
        bedCharges += beds;
        totalServiceAmount += Math.max(0, totalAmt - beds - excTax);
      }
      adminEarnings = partnerApptComms
        .filter(
          (pc) =>
            aIds.includes(Number(pc.commissionable_id)) &&
            pc.user_type === "admin" &&
            (pc.commission_status === "unpaid" || pc.commission_status === "paid")
        )
        .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
      if (roleType === "vendor") {
        staffCommissionFromPartner = partnerApptComms
          .filter(
            (pc) =>
              aIds.includes(Number(pc.commissionable_id)) &&
              pc.user_type === "doctor" &&
              (pc.commission_status === "unpaid" || pc.commission_status === "paid")
          )
          .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
      }
    }

    const totalCommission = settledMine.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const unpaidCommission = unpaidMine.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const paidCommission = paidMine.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const pendingCommission = mine
      .filter((c) => c.commission_status === "pending")
      .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const totalPaidOut = myPayouts.reduce((s, p) => s + Number(p.total_amount || 0), 0);

    return {
      employee_id: uid,
      full_name: roleType === "doctor" ? `Dr. ${fullName}` : fullName,
      email,
      mobile: String(u.mobile || "--"),
      profile_image: avatar,
      total_appointments: new Set(settledMine.map((c) => Number(c.commissionable_id))).size || mine.length,
      total_service_amount: round2(totalServiceAmount),
      total_commission: round2(totalCommission),
      doctor_commission: round2(staffCommissionFromPartner),
      admin_earnings: round2(adminEarnings),
      bed_charges: round2(bedCharges),
      clinicadmin_earning: round2(totalCommission + bedCharges),
      pending_amount: round2(pendingCommission),
      unpaid_amount: round2(unpaidCommission),
      paid_amount: round2(Math.max(paidCommission, totalPaidOut)),
      payout_count: myPayouts.length,
      assigned_commissions: assignedCommissions,
    };
  });

  const payoutHistory = payouts.slice(0, 50).map((p) => {
    const eid = Number(p.employee_id || 0);
    return {
      id: Number(p.id),
      employee_id: eid,
      full_name: staffNameMap.get(eid) || `#${eid}`,
      email: staffEmailMap.get(eid) || "",
      profile_image: staffAvatarMap.get(eid) || "/img/avatar/avatar.webp",
      description: String(p.description || "Commission Payout"),
      payment_type: String(p.payment_type || "bank"),
      payment_date: String(p.payment_date || String(p.created_at || "").slice(0, 10)),
      total_amount: round2(Number(p.total_amount || p.commission_amount || 0)),
    };
  });

  const canPayout = scope.isSuperAdmin || (scope.isVendor && roleType !== "vendor");

  return NextResponse.json({
    status: true,
    currency,
    can_payout: canPayout,
    data: rows,
    payout_history: payoutHistory,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const scope = await resolveTenantScope(session);
  const body = await request.json();
  const employeeId = Number(body.employee_id || 0);
  const userTypeRaw = String(body.user_type || "doctor").toLowerCase();
  const userType = ["doctor", "vendor", "pharma"].includes(userTypeRaw) ? userTypeRaw : "doctor";
  const paymentType = String(body.payment_type || "bank");
  const description = String(body.description ?? "Commission Payout").trim();

  if (!employeeId) {
    return NextResponse.json({ status: false, message: "Missing employee_id" }, { status: 422 });
  }
  if (!description) {
    return NextResponse.json({ status: false, message: "Payout description is required." }, { status: 422 });
  }

  const canSettle =
    scope.isSuperAdmin ||
    (scope.isVendor &&
      ((userType === "doctor" && scope.doctorIds.includes(employeeId)) ||
        (userType === "pharma" && scope.pharmaIds.includes(employeeId))));

  if (!canSettle) {
    return NextResponse.json(
      { status: false, message: "Forbidden: insufficient privileges to settle payout." },
      { status: 403 }
    );
  }

  const unpaidDocs = await CommissionEarning.find({
    employee_id: employeeId,
    user_type: userType,
    commission_status: "unpaid",
    deleted_at: null,
  }).lean<Array<Record<string, unknown>>>();

  const unpaidTotal = round2(unpaidDocs.reduce((s, c) => s + Number(c.commission_amount || 0), 0));
  const amount = round2(Number(body.amount || unpaidTotal));

  if (unpaidTotal <= 0 || amount <= 0) {
    return NextResponse.json({ status: false, message: "No unpaid commission balance to settle." }, { status: 422 });
  }

  await createWithAutoId(EmployeeEarning, "employee_earnings", {
    employee_id: employeeId,
    description,
    total_amount: unpaidTotal,
    payment_date: new Date().toISOString().slice(0, 10),
    payment_type: paymentType,
    commission_amount: unpaidTotal,
    user_type: userType,
    created_by: session.id,
  });

  if (unpaidDocs.length) {
    await CommissionEarning.updateMany(
      { id: { $in: unpaidDocs.map((d) => Number(d.id)) } },
      { $set: { commission_status: "paid", updated_at: new Date(), updated_by: session.id } }
    );
  }

  const notifType =
    userType === "vendor"
      ? "vendor_payout"
      : userType === "pharma"
      ? "pharma_payout"
      : "doctor_payout";

  await dispatchNotification({
    type: notifType,
    variables: { employee_id: employeeId, total_amount: unpaidTotal, payment_type: paymentType },
    recipientUserIds: [employeeId],
  });

  await logActivity({
    logName: "payouts",
    event: "created",
    description: `Settled ${userType} payout #${employeeId} amount ${unpaidTotal} (${paymentType})`,
    causerId: session.id,
  });

  return NextResponse.json({ status: true, message: `Payout of ${unpaidTotal.toFixed(2)} recorded!` });
}
