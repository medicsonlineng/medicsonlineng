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
  Clinic,
  Commission,
  CommissionEarning,
  DoctorClinicMapping,
  EmployeeCommission,
  EmployeeEarning,
  EncounterPrescriptionBillingDetail,
  PayoutRequest,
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

function formatBankSummary(u: {
  bank_name?: unknown;
  account_number?: unknown;
  account_name?: unknown;
} | null | undefined): string {
  if (!u) return "";
  const bank = String(u.bank_name || "").trim();
  const num = String(u.account_number || "").trim();
  const name = String(u.account_name || "").trim();
  if (!bank || !num) return "";
  return `${bank} • ${num}${name ? ` (${name})` : ""}`;
}

/**
 * Settles unpaid CommissionEarning rows FIFO up to requestedAmount (or all when requestedAmount >= unpaidTotal).
 * Splits boundary record cleanly so remainder stays accurately tracked as "unpaid".
 */
async function settleUnpaidCommissionsFifo(
  employeeId: number,
  userType: string,
  targetAmount: number,
  actorId: number
): Promise<{ settledAmount: number }> {
  const unpaidDocs = await CommissionEarning.find({
    employee_id: employeeId,
    user_type: userType,
    commission_status: "unpaid",
    deleted_at: null,
  })
    .sort({ id: 1 })
    .lean<Array<Record<string, unknown>>>();

  const totalUnpaid = round2(unpaidDocs.reduce((s, d) => s + Number(d.commission_amount || 0), 0));
  if (totalUnpaid <= 0) return { settledAmount: 0 };

  const settleTarget = targetAmount >= totalUnpaid - 0.01 ? totalUnpaid : round2(targetAmount);
  if (settleTarget >= totalUnpaid - 0.01) {
    await CommissionEarning.updateMany(
      { id: { $in: unpaidDocs.map((d) => Number(d.id)) } },
      { $set: { commission_status: "paid", payment_date: new Date().toISOString().slice(0, 10), updated_at: new Date(), updated_by: actorId } }
    );
    return { settledAmount: totalUnpaid };
  }

  let remaining = settleTarget;
  const fullPaidIds: number[] = [];

  for (const doc of unpaidDocs) {
    if (remaining <= 0.005) break;
    const amt = round2(Number(doc.commission_amount || 0));
    const docId = Number(doc.id);
    if (amt <= 0) continue;

    if (amt <= remaining + 0.005) {
      fullPaidIds.push(docId);
      remaining = round2(Math.max(0, remaining - amt));
    } else {
      // Split boundary CommissionEarning cleanly
      const carryOver = round2(amt - remaining);
      await CommissionEarning.updateOne(
        { id: docId },
        {
          $set: {
            commission_amount: remaining,
            commission_status: "paid",
            payment_date: new Date().toISOString().slice(0, 10),
            updated_at: new Date(),
            updated_by: actorId,
          },
        }
      );
      if (carryOver > 0.009) {
        await createWithAutoId(CommissionEarning, "commission_earnings", {
          employee_id: employeeId,
          commissionable_type: doc.commissionable_type,
          commissionable_id: doc.commissionable_id,
          commission_amount: carryOver,
          user_type: doc.user_type,
          commission_status: "unpaid",
          commissions: doc.commissions,
          created_by: actorId,
        });
      }
      remaining = 0;
    }
  }

  if (fullPaidIds.length) {
    await CommissionEarning.updateMany(
      { id: { $in: fullPaidIds } },
      { $set: { commission_status: "paid", payment_date: new Date().toISOString().slice(0, 10), updated_at: new Date(), updated_by: actorId } }
    );
  }

  return { settledAmount: settleTarget };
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

  const [mediaMap, empComms, allComms, comms, payouts, payoutRequestsRaw, docClinicMappings] = await Promise.all([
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
    staffIds.length
      ? PayoutRequest.find({
          user_type: roleType,
          employee_id: { $in: staffIds },
          deleted_at: null,
        })
          .sort({ id: -1 })
          .limit(80)
          .lean<Array<Record<string, unknown>>>()
      : [],
    roleType === "doctor" && staffIds.length
      ? DoctorClinicMapping.find({ doctor_id: { $in: staffIds }, deleted_at: null }).lean<
          Array<{ doctor_id: number; clinic_id: number }>
        >()
      : [],
  ]);

  const docClinicIds = Array.from(
    new Set([
      ...docClinicMappings.map((m) => Number(m.clinic_id)),
      ...staff.map((u) => Number(u.clinic_id || 0)),
    ].filter(Boolean))
  );
  const docClinics =
    roleType === "doctor" && docClinicIds.length
      ? await Clinic.find({ id: { $in: docClinicIds }, deleted_at: null })
          .select("id name doctor_commission_mode override_commission_id doctor_payout_responsibility")
          .lean<
            Array<{
              id: number;
              name?: string;
              doctor_commission_mode?: string;
              override_commission_id?: number | null;
              doctor_payout_responsibility?: string;
            }>
          >()
      : [];
  const docClinicObjMap = new Map(docClinics.map((c) => [Number(c.id), c]));
  const doctorPrimaryClinicMap = new Map<number, number>();
  for (const m of docClinicMappings) {
    if (!doctorPrimaryClinicMap.has(Number(m.doctor_id))) {
      doctorPrimaryClinicMap.set(Number(m.doctor_id), Number(m.clinic_id));
    }
  }

  const commDefMap = new Map(allComms.map((c) => [Number(c.id), c]));

  const apptCommIds = Array.from(
    new Set(
      comms
        .filter((c) => String(c.commissionable_type || "").includes("Appointment") && !String(c.commissionable_type || "").includes("BillingRecord") && !String(c.commissionable_type || "").includes("PatientEncounter"))
        .map((c) => Number(c.commissionable_id || 0))
        .filter(Boolean)
    )
  );
  const walkInBillingIds = Array.from(
    new Set(
      comms
        .filter((c) => String(c.commissionable_type || "").includes("BillingRecord"))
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

  const [appts, apptTxs, billings, walkInBillings, partnerApptComms, partnerWalkInComms, rxBills, partnerEncComms] =
    await Promise.all([
      apptCommIds.length
        ? Appointment.find({ id: { $in: apptCommIds } }).lean<Array<Record<string, unknown>>>()
        : [],
      apptCommIds.length
        ? AppointmentTransaction.find({ appointment_id: { $in: apptCommIds } }).lean<Array<Record<string, unknown>>>()
        : [],
      apptCommIds.length
        ? BillingRecord.find({ appointment_id: { $in: apptCommIds } }).lean<Array<Record<string, unknown>>>()
        : [],
      walkInBillingIds.length
        ? BillingRecord.find({ id: { $in: walkInBillingIds } }).lean<Array<Record<string, unknown>>>()
        : [],
      apptCommIds.length
        ? CommissionEarning.find({
            commissionable_type: "Modules\\Appointment\\Models\\Appointment",
            commissionable_id: { $in: apptCommIds },
            deleted_at: null,
          }).lean<Array<Record<string, unknown>>>()
        : [],
      walkInBillingIds.length
        ? CommissionEarning.find({
            commissionable_type: "Modules\\Appointment\\Models\\BillingRecord",
            commissionable_id: { $in: walkInBillingIds },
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
  const walkInBillMap = new Map(walkInBillings.map((b) => [Number(b.id), b]));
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
    const myPendingRequests = payoutRequestsRaw.filter(
      (pr) => Number(pr.employee_id) === uid && pr.status === "pending"
    );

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
      const aIds = Array.from(
        new Set(
          settledMine
            .filter((c) => String(c.commissionable_type || "").includes("Appointment"))
            .map((c) => Number(c.commissionable_id))
            .filter(Boolean)
        )
      );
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

      const bIds = Array.from(
        new Set(
          settledMine
            .filter((c) => String(c.commissionable_type || "").includes("BillingRecord"))
            .map((c) => Number(c.commissionable_id))
            .filter(Boolean)
        )
      );
      for (const bid of bIds) {
        const b = walkInBillMap.get(bid);
        if (b) {
          const totalAmt = Number(b.final_total_amount ?? b.total_amount ?? 0);
          const beds = Number(b.bed_charges ?? 0);
          const excTax = Number(b.final_tax_amount ?? 0);
          bedCharges += beds;
          totalServiceAmount += Math.max(0, totalAmt - beds - excTax);
        }
      }

      adminEarnings =
        partnerApptComms
          .filter(
            (pc) =>
              aIds.includes(Number(pc.commissionable_id)) &&
              pc.user_type === "admin" &&
              (pc.commission_status === "unpaid" || pc.commission_status === "paid")
          )
          .reduce((s, c) => s + Number(c.commission_amount || 0), 0) +
        partnerWalkInComms
          .filter(
            (pc) =>
              bIds.includes(Number(pc.commissionable_id)) &&
              pc.user_type === "admin" &&
              (pc.commission_status === "unpaid" || pc.commission_status === "paid")
          )
          .reduce((s, c) => s + Number(c.commission_amount || 0), 0);

      if (roleType === "vendor") {
        staffCommissionFromPartner =
          partnerApptComms
            .filter(
              (pc) =>
                aIds.includes(Number(pc.commissionable_id)) &&
                pc.user_type === "doctor" &&
                (pc.commission_status === "unpaid" || pc.commission_status === "paid")
            )
            .reduce((s, c) => s + Number(c.commission_amount || 0), 0) +
          partnerWalkInComms
            .filter(
              (pc) =>
                bIds.includes(Number(pc.commissionable_id)) &&
                pc.user_type === "doctor" &&
                (pc.commission_status === "unpaid" || pc.commission_status === "paid")
            )
            .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
      }
    }

    const totalCommission = settledMine.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const unpaidCommission = round2(unpaidMine.reduce((s, c) => s + Number(c.commission_amount || 0), 0));
    const paidCommission = paidMine.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const pendingCommission = mine
      .filter((c) => c.commission_status === "pending")
      .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const totalPaidOut = myPayouts.reduce((s, p) => s + Number(p.total_amount || 0), 0);
    const pendingRequestedAmount = round2(
      myPendingRequests.reduce((s, pr) => s + Number(pr.requested_amount || 0), 0)
    );
    const availableToRequest = Math.max(0, round2(unpaidCommission - pendingRequestedAmount));

    const primaryCid = doctorPrimaryClinicMap.get(uid) || Number(u.clinic_id || 0);
    const docClinic = primaryCid ? docClinicObjMap.get(primaryCid) : undefined;
    const overrideMode =
      roleType === "doctor" ? String(docClinic?.doctor_commission_mode || "per_doctor") : "per_doctor";
    const overrideCommDef =
      roleType === "doctor" && overrideMode === "hospital_override" && docClinic?.override_commission_id
        ? commDefMap.get(Number(docClinic.override_commission_id))
        : undefined;
    const effectiveCommissions =
      roleType === "doctor" && overrideMode === "salaried_zero"
        ? []
        : overrideCommDef
        ? [
            {
              id: Number(overrideCommDef.id),
              title: `${String(overrideCommDef.title || "Hospital Override")} (Hospital Override)`,
              commission_type: String(overrideCommDef.commission_type || "percentage"),
              commission_value: Number(overrideCommDef.commission_value || 0),
              type: String(overrideCommDef.type || "doctor_commission"),
            },
          ]
        : assignedCommissions;

    let ledgerPayerRole: "admin" | "vendor" | null = null;
    for (const cm of unpaidMine) {
      try {
        const parsed = typeof cm.commissions === "string" ? JSON.parse(cm.commissions) : cm.commissions;
        if (parsed && !Array.isArray(parsed) && parsed.payer_role === "vendor") {
          ledgerPayerRole = "vendor";
          break;
        }
      } catch {
        // ignore JSON parse warnings
      }
    }

    const payerRole: "admin" | "vendor" =
      roleType === "doctor" || roleType === "pharma"
        ? ledgerPayerRole ||
          (docClinic?.doctor_payout_responsibility === "hospital_pays_doctor" ? "vendor" : "admin")
        : "admin";
    const payerLabel =
      (roleType === "doctor" || roleType === "pharma") && payerRole === "vendor"
        ? "Hospital / Clinic Admin"
        : "Super Admin (MedicsOnline)";
    const commissionSourceLabel =
      roleType !== "doctor"
        ? "Assigned Plan"
        : overrideMode === "hospital_override"
        ? "Hospital Override Plan"
        : overrideMode === "salaried_zero"
        ? "Salaried Staff (0%)"
        : "Doctor Individual Plan";
    const rowCanPayOut =
      scope.isSuperAdmin
        ? (roleType !== "doctor" && roleType !== "pharma") || payerRole === "admin"
        : scope.isVendor
        ? (roleType === "pharma" && payerRole === "vendor") || (roleType === "doctor" && payerRole === "vendor")
        : false;

    return {
      employee_id: uid,
      full_name: roleType === "doctor" ? `Dr. ${fullName}` : fullName,
      email,
      mobile: String(u.mobile || "--"),
      profile_image: avatar,
      total_appointments: new Set(settledMine.map((c) => `${c.commissionable_type}:${c.commissionable_id}`)).size || mine.length,
      total_service_amount: round2(totalServiceAmount),
      total_commission: round2(totalCommission),
      doctor_commission: round2(staffCommissionFromPartner),
      admin_earnings: round2(adminEarnings),
      bed_charges: round2(bedCharges),
      clinicadmin_earning: round2(totalCommission + bedCharges),
      pending_amount: round2(pendingCommission),
      unpaid_amount: unpaidCommission,
      paid_amount: round2(Math.max(paidCommission, totalPaidOut)),
      payout_count: myPayouts.length,
      pending_requested_amount: pendingRequestedAmount,
      available_to_request: availableToRequest,
      payer_role: payerRole,
      payer_label: payerLabel,
      commission_source_label: commissionSourceLabel,
      clinic_name: docClinic?.name || "",
      can_pay_out: rowCanPayOut,
      bank_details: {
        payout_method: String(u.payout_method || "bank_transfer"),
        bank_name: String(u.bank_name || ""),
        account_number: String(u.account_number || ""),
        account_name: String(u.account_name || ""),
        bank_code: String(u.bank_code || ""),
        payout_notes: String(u.payout_notes || ""),
      },
      assigned_commissions: effectiveCommissions,
    };
  });

  const payoutRequests = payoutRequestsRaw.map((pr) => {
    const eid = Number(pr.employee_id || 0);
    return {
      id: Number(pr.id),
      employee_id: eid,
      full_name: staffNameMap.get(eid) || `#${eid}`,
      email: staffEmailMap.get(eid) || "",
      profile_image: staffAvatarMap.get(eid) || "/img/avatar/avatar.webp",
      user_type: String(pr.user_type || roleType),
      requested_amount: round2(Number(pr.requested_amount || 0)),
      payout_method: String(pr.payout_method || "bank_transfer"),
      bank_name: String(pr.bank_name || ""),
      account_number: String(pr.account_number || ""),
      account_name: String(pr.account_name || ""),
      bank_code: String(pr.bank_code || ""),
      notes: String(pr.notes || ""),
      status: String(pr.status || "pending"),
      rejection_reason: String(pr.rejection_reason || ""),
      created_at: pr.created_at ? String(pr.created_at).slice(0, 10) : "",
      processed_at: pr.processed_at ? String(pr.processed_at).slice(0, 10) : "",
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

  const rowPayableExists = rows.some((r) => r.can_pay_out);
  const canPayout = scope.isSuperAdmin
    ? rowPayableExists || roleType !== "doctor"
    : scope.isVendor && roleType !== "vendor" && rowPayableExists;
  const canRequestPayout =
    !scope.isSuperAdmin &&
    !(scope.isVendor && roleType !== "vendor") &&
    session.roles.includes(roleType);
  const myRow = rows.find((r) => r.employee_id === session.id) || null;

  return NextResponse.json({
    status: true,
    currency,
    can_payout: canPayout,
    can_request_payout: canRequestPayout,
    my_bank_details: myRow?.bank_details || null,
    data: rows,
    payout_requests: payoutRequests,
    payout_history: payoutHistory,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const scope = await resolveTenantScope(session);
  const body = await request.json();
  const action = String(body.action || "pay_out").toLowerCase();

  // 1. Save Self Bank / Payment Details
  if (action === "save_bank_details") {
    const payoutMethod = String(body.payout_method || "bank_transfer").trim();
    const bankName = String(body.bank_name || "").trim();
    const accountNumber = String(body.account_number || "").trim();
    const accountName = String(body.account_name || "").trim();
    const bankCode = String(body.bank_code || "").trim();
    const payoutNotes = String(body.payout_notes || "").trim();

    if (!bankName || !accountNumber || !accountName) {
      return NextResponse.json(
        { status: false, message: "Bank name, account number, and account holder name are required." },
        { status: 422 }
      );
    }

    await User.updateOne(
      { id: session.id },
      {
        $set: {
          payout_method: payoutMethod,
          bank_name: bankName,
          account_number: accountNumber,
          account_name: accountName,
          bank_code: bankCode || null,
          payout_notes: payoutNotes || null,
          updated_at: new Date(),
          updated_by: session.id,
        },
      }
    );

    return NextResponse.json({ status: true, message: "Bank account details saved for payouts!" });
  }

  // 2. Earner Requests Payout (Doctor / Vendor / Pharma)
  if (action === "request_payout") {
    const userTypeRaw = String(body.user_type || "").toLowerCase();
    const userType = (["doctor", "vendor", "pharma"].includes(userTypeRaw) ? userTypeRaw : session.user_type) as
      | "doctor"
      | "vendor"
      | "pharma";

    if (!["doctor", "vendor", "pharma"].includes(userType) || !session.roles.includes(userType)) {
      return NextResponse.json({ status: false, message: "Forbidden: invalid earner role for payout request." }, { status: 403 });
    }

    const me = await User.findOne({ id: session.id }).lean<Record<string, unknown>>();
    const bankName = String(body.bank_name || me?.bank_name || "").trim();
    const accountNumber = String(body.account_number || me?.account_number || "").trim();
    const accountName = String(body.account_name || me?.account_name || "").trim();
    const payoutMethod = String(body.payout_method || me?.payout_method || "bank_transfer").trim();
    const bankCode = String(body.bank_code || me?.bank_code || "").trim();

    if (!bankName || !accountNumber || !accountName) {
      return NextResponse.json(
        { status: false, message: "Please save your Bank Name, Account Number, and Account Holder Name first." },
        { status: 422 }
      );
    }

    // Persist inline bank updates if user supplied them
    if (body.bank_name && body.account_number && body.account_name) {
      await User.updateOne(
        { id: session.id },
        {
          $set: {
            payout_method: payoutMethod,
            bank_name: bankName,
            account_number: accountNumber,
            account_name: accountName,
            bank_code: bankCode || null,
            updated_at: new Date(),
          },
        }
      );
    }

    const [unpaidDocs, pendingReqs, currency, docClinic] = await Promise.all([
      CommissionEarning.find({
        employee_id: session.id,
        user_type: userType,
        commission_status: "unpaid",
        deleted_at: null,
      }).lean<Array<Record<string, unknown>>>(),
      PayoutRequest.find({
        employee_id: session.id,
        user_type: userType,
        status: "pending",
        deleted_at: null,
      }).lean<Array<Record<string, unknown>>>(),
      getPrimaryCurrency(),
      userType === "doctor"
        ? DoctorClinicMapping.findOne({ doctor_id: session.id, deleted_at: null }).lean<{ clinic_id?: number }>()
        : null,
    ]);

    const unpaidTotal = round2(unpaidDocs.reduce((s, d) => s + Number(d.commission_amount || 0), 0));
    const pendingReqTotal = round2(pendingReqs.reduce((s, r) => s + Number(r.requested_amount || 0), 0));
    const availableToRequest = Math.max(0, round2(unpaidTotal - pendingReqTotal));

    const requestedAmount = round2(Number(body.amount || availableToRequest));
    if (requestedAmount <= 0 || availableToRequest <= 0) {
      return NextResponse.json(
        { status: false, message: "No available unpaid commission balance to request." },
        { status: 422 }
      );
    }
    if (requestedAmount > availableToRequest + 0.01) {
      return NextResponse.json(
        {
          status: false,
          message: `Requested amount exceeds available balance (${currency.currency_symbol}${availableToRequest.toFixed(2)}).`,
        },
        { status: 422 }
      );
    }

    const clinicId = Number(docClinic?.clinic_id || me?.clinic_id || 0) || null;
    const admins = await User.find({ user_type: { $in: ["admin", "demo_admin"] }, deleted_at: null })
      .select({ id: 1 })
      .limit(10)
      .lean<Array<{ id: number }>>();
    const clinicDoc = clinicId
      ? await Clinic.findOne({ id: clinicId }).lean<{ vendor_id?: number; doctor_payout_responsibility?: string }>()
      : null;
    const doctorPayoutResponsibility =
      String(clinicDoc?.doctor_payout_responsibility || "") === "hospital_pays_doctor"
        ? "hospital_pays_doctor"
        : "platform_escrow";
    const notifyIds = Array.from(
      new Set(
        userType === "doctor" && doctorPayoutResponsibility === "hospital_pays_doctor" && clinicDoc?.vendor_id
          ? [Number(clinicDoc.vendor_id)]
          : [
              ...admins.map((a) => Number(a.id)),
              ...(userType !== "vendor" && clinicDoc?.vendor_id ? [Number(clinicDoc.vendor_id)] : []),
            ]
      )
    ).filter(Boolean);

    const createdReq = await createWithAutoId(PayoutRequest, "payout_requests", {
      employee_id: session.id,
      user_type: userType,
      clinic_id: clinicId,
      requested_amount: requestedAmount,
      currency_symbol: currency.currency_symbol,
      payout_method: payoutMethod,
      bank_name: bankName,
      account_number: accountNumber,
      account_name: accountName,
      bank_code: bankCode || null,
      notes: String(body.notes || "").trim() || null,
      status: "pending",
      created_by: session.id,
    });

    await dispatchNotification({
      type: userType === "vendor" ? "vendor_payout_request" : userType === "pharma" ? "pharma_payout_request" : "doctor_payout_request",
      variables: {
        employee_id: session.id,
        employee_name: session.full_name,
        total_amount: requestedAmount,
        bank_name: bankName,
        account_number: accountNumber,
      },
      recipientUserIds: notifyIds,
    });

    await logActivity({
      logName: "payouts",
      event: "requested",
      description: `Submitted ${userType} payout request #${createdReq.id} for ${requestedAmount} (${bankName} - ${accountNumber})`,
      causerId: session.id,
    });

    return NextResponse.json({
      status: true,
      id: createdReq.id,
      message: `Payout request for ${currency.currency_symbol}${requestedAmount.toFixed(2)} submitted to admin!`,
    });
  }

  // 3. Approve & Settle Payout Request
  if (action === "approve_request" || action === "reject_request") {
    const requestId = Number(body.request_id || 0);
    if (!requestId) return NextResponse.json({ status: false, message: "Missing request_id" }, { status: 422 });

    const reqDoc = await PayoutRequest.findOne({ id: requestId, deleted_at: null }).lean<Record<string, unknown>>();
    if (!reqDoc) return NextResponse.json({ status: false, message: "Payout request not found." }, { status: 404 });
    if (reqDoc.status !== "pending") {
      return NextResponse.json({ status: false, message: `Request is already ${reqDoc.status}.` }, { status: 422 });
    }

    const employeeId = Number(reqDoc.employee_id || 0);
    const userType = String(reqDoc.user_type || "doctor");

    let docPayerRole: "admin" | "vendor" = "admin";
    if (userType === "doctor" || userType === "pharma") {
      const reqCid = Number(reqDoc.clinic_id || 0);
      const mapRow =
        !reqCid && userType === "doctor"
          ? await DoctorClinicMapping.findOne({ doctor_id: employeeId, deleted_at: null }).lean<{ clinic_id?: number }>()
          : null;
      const empUser =
        !reqCid && userType === "pharma"
          ? await User.findOne({ id: employeeId }).lean<{ clinic_id?: number }>()
          : null;
      const cid = reqCid || Number(mapRow?.clinic_id || empUser?.clinic_id || 0);
      if (cid) {
        const cl = await Clinic.findOne({ id: cid }).lean<{ doctor_payout_responsibility?: string }>();
        if (cl?.doctor_payout_responsibility === "hospital_pays_doctor") docPayerRole = "vendor";
      }
    }

    const canSettle =
      userType === "doctor"
        ? docPayerRole === "vendor"
          ? scope.isVendor && scope.doctorIds.includes(employeeId)
          : scope.isSuperAdmin
        : userType === "pharma"
        ? docPayerRole === "vendor"
          ? scope.isVendor && scope.pharmaIds.includes(employeeId)
          : scope.isSuperAdmin
        : scope.isSuperAdmin;

    if (!canSettle) {
      const reasonMsg =
        userType === "doctor" && docPayerRole === "vendor"
          ? "Forbidden: This clinic uses 'Hospital Pays Doctor Directly' mode, so only that Hospital's Clinic Admin settles its doctors."
          : userType === "doctor" && scope.isVendor
          ? "Forbidden: This clinic uses Platform Escrow (Super Admin settles doctors directly). Switch Clinic Settings -> Doctor Payout Responsibility if Hospital settles directly."
          : "Forbidden: insufficient privileges.";
      return NextResponse.json({ status: false, message: reasonMsg }, { status: 403 });
    }

    if (action === "reject_request") {
      const reason = String(body.rejection_reason || "Declined by administrator").trim();
      await PayoutRequest.updateOne(
        { id: requestId },
        {
          $set: {
            status: "rejected",
            rejection_reason: reason,
            processed_by: session.id,
            processed_at: new Date(),
            updated_by: session.id,
            updated_at: new Date(),
          },
        }
      );

      await dispatchNotification({
        type: "payout_rejected",
        variables: { request_id: requestId, reason, total_amount: reqDoc.requested_amount },
        recipientUserIds: [employeeId],
      });

      return NextResponse.json({ status: true, message: "Payout request rejected." });
    }

    // Approve & Settle
    const paymentType = String(body.payment_type || reqDoc.payout_method || "bank");
    const refNote = String(body.reference || body.description || "").trim();
    const targetAmt = round2(Number(reqDoc.requested_amount || 0));
    const { settledAmount } = await settleUnpaidCommissionsFifo(employeeId, userType, targetAmt, session.id);

    if (settledAmount <= 0) {
      return NextResponse.json({ status: false, message: "Recipient has zero unpaid commission balance left." }, { status: 422 });
    }

    const acctSummary = `${reqDoc.bank_name} • ${reqDoc.account_number} (${reqDoc.account_name})`;
    const fullDescription = [
      `Payout Req #${requestId} Settled`,
      acctSummary,
      refNote ? `Ref: ${refNote}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const earningEntry = await createWithAutoId(EmployeeEarning, "employee_earnings", {
      employee_id: employeeId,
      description: fullDescription,
      total_amount: settledAmount,
      payment_date: new Date().toISOString().slice(0, 10),
      payment_type: paymentType,
      commission_amount: settledAmount,
      user_type: userType,
      created_by: session.id,
    });

    await PayoutRequest.updateOne(
      { id: requestId },
      {
        $set: {
          status: "paid",
          processed_by: session.id,
          processed_at: new Date(),
          employee_earning_id: earningEntry.id,
          updated_by: session.id,
          updated_at: new Date(),
        },
      }
    );

    const notifType =
      userType === "vendor" ? "vendor_payout" : userType === "pharma" ? "pharma_payout" : "doctor_payout";

    await dispatchNotification({
      type: notifType,
      variables: { employee_id: employeeId, total_amount: settledAmount, payment_type: paymentType },
      recipientUserIds: [employeeId],
    });

    await logActivity({
      logName: "payouts",
      event: "settled",
      description: `Approved & settled payout request #${requestId} (${settledAmount}) to ${acctSummary}`,
      causerId: session.id,
    });

    return NextResponse.json({
      status: true,
      message: `Approved and settled ${settledAmount.toFixed(2)} to ${reqDoc.bank_name} (${reqDoc.account_number})!`,
    });
  }

  // 4. Default Direct Admin/Vendor Pay Out
  const employeeId = Number(body.employee_id || 0);
  const userTypeRaw = String(body.user_type || "doctor").toLowerCase();
  const userType = ["doctor", "vendor", "pharma"].includes(userTypeRaw) ? userTypeRaw : "doctor";
  const paymentType = String(body.payment_type || "bank");
  const descriptionInput = String(body.description ?? "Commission Payout").trim();

  if (!employeeId) {
    return NextResponse.json({ status: false, message: "Missing employee_id" }, { status: 422 });
  }
  if (!descriptionInput) {
    return NextResponse.json({ status: false, message: "Payout description is required." }, { status: 422 });
  }

  let docPayerRole: "admin" | "vendor" = "admin";
  if (userType === "doctor") {
    const mapRow = await DoctorClinicMapping.findOne({ doctor_id: employeeId, deleted_at: null }).lean<{ clinic_id?: number }>();
    if (mapRow?.clinic_id) {
      const cl = await Clinic.findOne({ id: Number(mapRow.clinic_id) }).lean<{ doctor_payout_responsibility?: string }>();
      if (cl?.doctor_payout_responsibility === "hospital_pays_doctor") docPayerRole = "vendor";
    }
  } else if (userType === "pharma") {
    const pUser = await User.findOne({ id: employeeId }).lean<{ clinic_id?: number }>();
    if (pUser?.clinic_id) {
      const cl = await Clinic.findOne({ id: Number(pUser.clinic_id) }).lean<{ doctor_payout_responsibility?: string }>();
      if (cl?.doctor_payout_responsibility === "hospital_pays_doctor") docPayerRole = "vendor";
    }
  }

  const canSettle =
    userType === "doctor"
      ? docPayerRole === "vendor"
        ? scope.isVendor && scope.doctorIds.includes(employeeId)
        : scope.isSuperAdmin
      : userType === "pharma"
      ? docPayerRole === "vendor"
        ? scope.isVendor && scope.pharmaIds.includes(employeeId)
        : scope.isSuperAdmin
      : scope.isSuperAdmin;

  if (!canSettle) {
    const reasonMsg =
      userType === "doctor" && docPayerRole === "vendor"
        ? "This doctor is settled directly by their Hospital/Clinic Admin (Hospital receives gross pool)."
        : userType === "doctor" && scope.isVendor
        ? "This doctor is paid by MedicsOnline Super Admin from platform escrow. Switch Clinic payout mode in Clinics to manage payouts locally."
        : "Forbidden: insufficient privileges to settle payout.";
    return NextResponse.json({ status: false, message: reasonMsg }, { status: 403 });
  }

  const [unpaidDocs, recipientDoc] = await Promise.all([
    CommissionEarning.find({
      employee_id: employeeId,
      user_type: userType,
      commission_status: "unpaid",
      deleted_at: null,
    }).lean<Array<Record<string, unknown>>>(),
    User.findOne({ id: employeeId }).lean<Record<string, unknown>>(),
  ]);

  const unpaidTotal = round2(unpaidDocs.reduce((s, c) => s + Number(c.commission_amount || 0), 0));
  const amount = round2(Number(body.amount || unpaidTotal));

  if (unpaidTotal <= 0 || amount <= 0) {
    return NextResponse.json({ status: false, message: "No unpaid commission balance to settle." }, { status: 422 });
  }

  const bankSummary = formatBankSummary(recipientDoc);
  const fullDesc = bankSummary && !descriptionInput.includes(bankSummary)
    ? `${descriptionInput} | ${bankSummary}`
    : descriptionInput;

  const { settledAmount } = await settleUnpaidCommissionsFifo(employeeId, userType, unpaidTotal, session.id);

  const earningEntry = await createWithAutoId(EmployeeEarning, "employee_earnings", {
    employee_id: employeeId,
    description: fullDesc,
    total_amount: settledAmount,
    payment_date: new Date().toISOString().slice(0, 10),
    payment_type: paymentType,
    commission_amount: settledAmount,
    user_type: userType,
    created_by: session.id,
  });

  // Resolve any pending payout requests now covered by this full settlement
  await PayoutRequest.updateMany(
    {
      employee_id: employeeId,
      user_type: userType,
      status: "pending",
      deleted_at: null,
    },
    {
      $set: {
        status: "paid",
        processed_by: session.id,
        processed_at: new Date(),
        employee_earning_id: earningEntry.id,
        updated_by: session.id,
        updated_at: new Date(),
      },
    }
  );

  const notifType =
    userType === "vendor"
      ? "vendor_payout"
      : userType === "pharma"
      ? "pharma_payout"
      : "doctor_payout";

  await dispatchNotification({
    type: notifType,
    variables: { employee_id: employeeId, total_amount: settledAmount, payment_type: paymentType },
    recipientUserIds: [employeeId],
  });

  await logActivity({
    logName: "payouts",
    event: "created",
    description: `Settled ${userType} payout #${employeeId} amount ${settledAmount} (${paymentType})`,
    causerId: session.id,
  });

  return NextResponse.json({ status: true, message: `Payout of ${settledAmount.toFixed(2)} recorded!` });
}
