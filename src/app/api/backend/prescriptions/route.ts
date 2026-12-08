import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  assertRecordTenantAccess,
  hasResourcePermission,
  resolveTenantScope,
} from "@/lib/rbac";
import { getMediaMap } from "@/lib/media";
import { resolvePublicAssetUrl } from "@/lib/r2";
import { calculateExclusiveTaxes, calculateMedicineLineTotals, recordPharmaEncounterCommissions } from "@/lib/pricing";
import { getPrimaryCurrency } from "@/lib/settings";
import {
  PatientEncounter,
  EncounterPrescription,
  EncounterPrescriptionBillingDetail,
  Medicine,
  StockLog,
  User,
  Clinic,
  createWithAutoId,
} from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "prescriptions", "view")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(session);
  const search = (request.nextUrl.searchParams.get("search") || "").trim().toLowerCase();

  const encFilter: Record<string, unknown> = { deleted_at: null };
  if (scope.isDoctor) {
    encFilter.doctor_id = session.id;
  } else if (!scope.isSuperAdmin || !scope.multiVendorEnabled) {
    encFilter.clinic_id = { $in: scope.clinicIds.length ? scope.clinicIds : [-1] };
  }

  const medFilter: Record<string, unknown> = { deleted_at: null };
  if (!scope.isSuperAdmin) {
    if (scope.isPharma) {
      medFilter.pharma_id = session.id;
    } else {
      medFilter.$or = [
        ...(scope.pharmaIds.length ? [{ pharma_id: { $in: scope.pharmaIds } }] : []),
        ...(scope.clinicIds.length ? [{ clinic_id: { $in: scope.clinicIds } }] : []),
        { created_by: session.id },
      ];
    }
  }

  const [scopedEncounters, currency, medicines] = await Promise.all([
    PatientEncounter.find(encFilter).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    getPrimaryCurrency(),
    Medicine.find(medFilter).sort({ name: 1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const scopedEncIds = scopedEncounters.map((e) => Number(e.id)).filter(Boolean);
  const [prescriptions, billingDetails] = scopedEncIds.length
    ? await Promise.all([
        EncounterPrescription.find({ encounter_id: { $in: scopedEncIds }, deleted_at: null })
          .sort({ id: -1 })
          .lean<Array<Record<string, unknown>>>(),
        EncounterPrescriptionBillingDetail.find({ encounter_id: { $in: scopedEncIds } }).lean<
          Array<Record<string, unknown>>
        >(),
      ])
    : [[], []];

  const encounterIds = Array.from(new Set(prescriptions.map((p) => Number(p.encounter_id)).filter(Boolean)));
  const encounters = scopedEncounters.filter((e) => encounterIds.includes(Number(e.id)));

  const userIds = Array.from(
    new Set(encounters.flatMap((e) => [Number(e.user_id || 0), Number(e.doctor_id || 0)]).filter(Boolean))
  );
  const clinicIds = Array.from(new Set(encounters.map((e) => Number(e.clinic_id || 0)).filter(Boolean)));

  const [users, clinics, userMediaMap] = await Promise.all([
    userIds.length ? User.find({ id: { $in: userIds } }).lean<Array<Record<string, unknown>>>() : [],
    clinicIds.length ? Clinic.find({ id: { $in: clinicIds } }).lean<Array<Record<string, unknown>>>() : [],
    userIds.length ? getMediaMap("User", userIds) : new Map<number, string>(),
  ]);

  const normalizeAvatar = (raw: unknown) => {
    const s = String(raw || "").trim();
    if (!s || /^\/?img\/avatar\/(male|female)\.webp$/i.test(s)) return "/img/avatar/avatar.webp";
    if (/^https?:\/\//i.test(s)) return resolvePublicAssetUrl(s);
    return s.startsWith("/") ? s : `/${s}`;
  };

  const userMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
  const userEmailMap = new Map(users.map((u) => [Number(u.id), String(u.email || "")]));
  const userObjMap = new Map(users.map((u) => [Number(u.id), u]));
  const clinicMap = new Map(clinics.map((c) => [Number(c.id), String(c.name || "")]));
  const billMap = new Map(billingDetails.map((b) => [Number(b.encounter_id), b]));

  let rows = encounters.map((enc) => {
    const eid = Number(enc.id);
    const pid = Number(enc.user_id);
    const did = Number(enc.doctor_id);
    const items = prescriptions.filter((p) => Number(p.encounter_id) === eid);
    const bill = billMap.get(eid);
    const subtotal = items.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const pObj = userObjMap.get(pid);
    const dObj = userObjMap.get(did);
    return {
      encounter_id: eid,
      encounter_date: enc.encounter_date,
      patient_id: pid,
      patient_name: userMap.get(pid) || `Patient #${enc.user_id}`,
      patient_email: userEmailMap.get(pid) || "",
      patient_image: normalizeAvatar(userMediaMap.get(pid) || pObj?.file_url || pObj?.avatar),
      doctor_id: did,
      doctor_name: userMap.get(did) || `Doctor #${enc.doctor_id}`,
      doctor_email: userEmailMap.get(did) || "",
      doctor_image: normalizeAvatar(userMediaMap.get(did) || dObj?.file_url || dObj?.avatar),
      clinic_name: clinicMap.get(Number(enc.clinic_id)) || `Clinic #${enc.clinic_id}`,
      prescription_status: Number(enc.prescription_status ?? 0),
      prescription_payment_status: Number(bill?.payment_status ?? enc.prescription_payment_status ?? 0),
      subtotal,
      exclusive_tax_amount: Number(bill?.exclusive_tax_amount || 0),
      total_amount: Number(bill?.total_amount || subtotal),
      items,
    };
  });

  if (search) {
    rows = rows.filter(
      (r) =>
        r.patient_name.toLowerCase().includes(search) ||
        r.doctor_name.toLowerCase().includes(search) ||
        String(r.encounter_id).includes(search)
    );
  }

  return NextResponse.json({
    status: true,
    currency,
    data: rows,
    medicines: medicines.map((m) => ({
      id: Number(m.id),
      name: String(m.name),
      quntity: Number(m.quntity || 0),
      selling_price: Number(m.selling_price || 0),
    })),
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "prescriptions", "edit")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(session);
  const body = await request.json();
  const action = String(body.action || "");
  const encounterId = Number(body.encounter_id || 0);
  const enc = encounterId
    ? await PatientEncounter.findOne({ id: encounterId, deleted_at: null }).lean<Record<string, unknown>>()
    : null;
  if (!enc) return NextResponse.json({ status: false, message: "Encounter not found." }, { status: 404 });
  if (!(await assertRecordTenantAccess("encounters", enc, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden: encounter outside your scope." }, { status: 403 });
  }

  if (action === "update_status") {
    const prescriptionStatus = Number(body.prescription_status ?? 1);
    const paymentStatus = Number(body.payment_status ?? 1);

    await PatientEncounter.updateOne(
      { id: encounterId },
      {
        $set: {
          prescription_status: prescriptionStatus,
          prescription_payment_status: paymentStatus,
          updated_at: new Date(),
        },
      }
    );

    const items = await EncounterPrescription.find({ encounter_id: encounterId, deleted_at: null }).lean<
      Array<Record<string, unknown>>
    >();
    const subtotal = items.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const exc = await calculateExclusiveTaxes(subtotal, "pharma");
    const total = Math.round((subtotal + exc.total_exclusive_tax) * 100) / 100;

    const existing = await EncounterPrescriptionBillingDetail.findOne({ encounter_id: encounterId }).lean<{
      id: number;
    }>();
    if (existing) {
      await EncounterPrescriptionBillingDetail.updateOne(
        { id: existing.id },
        {
          $set: {
            payment_status: paymentStatus,
            exclusive_tax_amount: exc.total_exclusive_tax,
            total_amount: total,
            updated_at: new Date(),
          },
        }
      );
    } else {
      await createWithAutoId(EncounterPrescriptionBillingDetail, "encounter_prescription_billing_details", {
        encounter_id: encounterId,
        exclusive_tax: JSON.stringify(exc.taxes),
        exclusive_tax_amount: exc.total_exclusive_tax,
        total_amount: total,
        payment_status: paymentStatus,
        created_by: session.id,
      });
    }

    if (paymentStatus === 1) {
      await recordPharmaEncounterCommissions(encounterId, session.roles.includes("pharma") ? session.id : null);
    }

    return NextResponse.json({ status: true, message: "Prescription fulfillment updated." });
  }

  if (action === "add_extra_medicine") {
    const medId = Number(body.medicine_id || 0);
    const qty = Math.max(1, Number(body.quantity || 1));
    const med = await Medicine.findOne({ id: medId, deleted_at: null }).lean<Record<string, unknown>>();
    if (!med) return NextResponse.json({ status: false, message: "Medicine not found." }, { status: 404 });
    if (!(await assertRecordTenantAccess("medicines", med, scope, session))) {
      return NextResponse.json({ status: false, message: "Forbidden: medicine outside your pharmacy scope." }, { status: 403 });
    }
    if (Number(med.quntity || 0) < qty) {
      return NextResponse.json({ status: false, message: "Insufficient stock." }, { status: 422 });
    }

    const medLine = await calculateMedicineLineTotals(
      Number(med.selling_price || 0),
      qty,
      Number(med.is_inclusive_tax || 0) === 1
    );
    await Medicine.updateOne({ id: medId }, { $inc: { quntity: -qty } });
    await createWithAutoId(StockLog, "stock_logs", {
      medicine_id: medId,
      quantity: -qty,
      action: "dispensed",
      note: `Added by pharmacy for Encounter #${encounterId}`,
      created_by: session.id,
    });
    await createWithAutoId(EncounterPrescription, "encounter_prescription", {
      encounter_id: encounterId,
      user_id: Number(enc.user_id),
      medicine_id: medId,
      name: String(med.name),
      frequency: String(body.frequency || "1-0-1"),
      duration: String(body.duration || "5"),
      quantity: qty,
      medicine_price: medLine.unitPrice,
      inclusive_tax_amount: medLine.inclusiveTaxAmount,
      inclusive_tax: medLine.inclusiveTaxJson,
      total_amount: medLine.totalAmount,
      instruction: String(body.instruction || "Dispensed by pharmacy"),
      created_by: session.id,
    });

    const allItems = await EncounterPrescription.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>();
    const rxSub = allItems.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const rxExc = await calculateExclusiveTaxes(rxSub, "pharma");
    const rxTotal = Math.round((rxSub + rxExc.total_exclusive_tax) * 100) / 100;
    const existingRxBill = await EncounterPrescriptionBillingDetail.findOne({ encounter_id: encounterId }).lean<{ id: number }>();
    if (existingRxBill) {
      await EncounterPrescriptionBillingDetail.updateOne(
        { id: existingRxBill.id },
        {
          $set: {
            exclusive_tax: JSON.stringify(rxExc.taxes),
            exclusive_tax_amount: rxExc.total_exclusive_tax,
            total_amount: rxTotal,
            updated_at: new Date(),
          },
        }
      );
    }

    return NextResponse.json({ status: true, message: "Extra medicine added & stock deducted." });
  }

  return NextResponse.json({ status: false, message: "Unknown action" }, { status: 400 });
}
