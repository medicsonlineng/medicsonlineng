import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { assertRecordTenantAccess, hasResourcePermission, resolveTenantScope } from "@/lib/rbac";
import { attachMediaFromBuffer, getMediaMap } from "@/lib/media";
import {
  calculateExclusiveTaxes,
  calculateInclusiveTax,
  calculateMedicineLineTotals,
  getActiveInclusiveServiceTaxes,
  recordAppointmentCommissions,
  recordPharmaEncounterCommissions,
} from "@/lib/pricing";
import { generatePrescriptionPdfBuffer } from "@/lib/pdf";
import { sendMail } from "@/lib/mail";
import { dispatchNotification, logActivity } from "@/lib/notifications";
import { getPrimaryCurrency, getSetting, isPluginActive, BRAND_NAME, resolveEmailBaseUrl } from "@/lib/settings";
import {
  PatientEncounter,
  EncounterMedicalHistory,
  EncounterMedicalReport,
  EncounterOtherDetail,
  EncounterPrescription,
  EncounterPrescriptionBillingDetail,
  EncounterTemplate,
  TemplateMedicalHistory,
  TemplateOtherDetail,
  TemplatePrescription,
  AppointmentPatientRecord,
  AppointmentPatientBodychart,
  BodychartSetting,
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  BillingItem,
  BedAllocation,
  BedMaster,
  BedType,
  Medicine,
  StockLog,
  Constant,
  CustomForm,
  CustomFormData,
  ClinicsService,
  Clinic,
  User,
  Tax,
  createWithAutoId,
} from "@/models";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function recalculateBilling(billingId: number, encounterId: number) {
  const [items, beds, billing] = await Promise.all([
    BillingItem.find({ billing_id: billingId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    BedAllocation.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    BillingRecord.findOne({ id: billingId }).lean<Record<string, unknown>>(),
  ]);

  const serviceTotal = round2(items.reduce((sum, it) => sum + Number(it.total_amount || 0), 0));
  const bedCharges = round2(beds.reduce((sum, b) => sum + Number(b.charge || 0), 0));

  let discountAmt = 0;
  if (Number(billing?.final_discount) === 1 && Number(billing?.final_discount_value || 0) > 0) {
    const val = Number(billing?.final_discount_value || 0);
    discountAmt =
      billing?.final_discount_type === "percentage" ? round2((serviceTotal * val) / 100) : round2(val);
  }
  const afterDiscount = Math.max(0, round2(serviceTotal - discountAmt));
  const exc = await calculateExclusiveTaxes(afterDiscount, "services");
  const grandTotal = round2(afterDiscount + exc.total_exclusive_tax + bedCharges);

  await BillingRecord.updateOne(
    { id: billingId },
    {
      $set: {
        service_amount: serviceTotal,
        total_amount: afterDiscount,
        bed_charges: bedCharges,
        final_tax_amount: exc.total_exclusive_tax,
        tax_data: JSON.stringify(exc.taxes),
        final_total_amount: grandTotal,
        updated_at: new Date(),
      },
    }
  );
  return { serviceTotal, discountAmt, exclusiveTax: exc.total_exclusive_tax, bedCharges, grandTotal };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "encounters", "view")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const { id: rawId } = await context.params;
  const encounterId = Number(rawId);
  if (!encounterId) return NextResponse.json({ status: false, message: "Invalid encounter id" }, { status: 400 });

  const encounter = await PatientEncounter.findOne({ id: encounterId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!encounter) {
    return NextResponse.json({ status: false, message: "Encounter not found" }, { status: 404 });
  }
  const scope = await resolveTenantScope(session);
  if (!(await assertRecordTenantAccess("encounters", encounter, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  const apptId = Number(encounter.appointment_id || 0);

  const [
    patient,
    doctor,
    clinic,
    appointment,
    soap,
    history,
    otherDetail,
    reports,
    prescriptions,
    bodycharts,
    bodychartSettings,
    templates,
    problemOptions,
    observationOptions,
    bedAllocations,
    bedMasters,
    bedTypes,
    medicines,
    services,
    customForms,
    customFormResponses,
    taxes,
    currency,
    pharmaActive,
    userMedia,
  ] = await Promise.all([
    User.findOne({ id: Number(encounter.user_id) }).lean<Record<string, unknown>>(),
    User.findOne({ id: Number(encounter.doctor_id) }).lean<Record<string, unknown>>(),
    Clinic.findOne({ id: Number(encounter.clinic_id) }).lean<Record<string, unknown>>(),
    apptId ? Appointment.findOne({ id: apptId }).lean<Record<string, unknown>>() : null,
    AppointmentPatientRecord.findOne({
      $or: [{ encounter_id: encounterId }, ...(apptId ? [{ appointment_id: apptId }] : [])],
    }).lean<Record<string, unknown>>(),
    EncounterMedicalHistory.find({ encounter_id: encounterId, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    EncounterOtherDetail.findOne({ encounter_id: encounterId, deleted_at: null }).lean<Record<string, unknown>>(),
    EncounterMedicalReport.find({ encounter_id: encounterId, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    EncounterPrescription.find({ encounter_id: encounterId, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    AppointmentPatientBodychart.find({
      $or: [{ encounter_id: encounterId }, ...(apptId ? [{ appointment_id: apptId }] : [])],
    })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    BodychartSetting.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    EncounterTemplate.find({ status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    Constant.find({ type: "encounter_problem", deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    Constant.find({ type: "encounter_observations", deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    BedAllocation.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    BedMaster.find({
      status: 1,
      deleted_at: null,
      ...(!scope.isSuperAdmin
        ? { clinic_id: Number(encounter.clinic_id || 0) || { $in: scope.clinicIds.length ? scope.clinicIds : [-1] } }
        : {}),
    }).lean<Array<Record<string, unknown>>>(),
    BedType.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    Medicine.find({
      deleted_at: null,
      ...(!scope.isSuperAdmin
        ? scope.isPharma
          ? { pharma_id: session.id }
          : {
              $or: [
                ...(scope.pharmaIds.length ? [{ pharma_id: { $in: scope.pharmaIds } }] : []),
                ...(scope.clinicIds.length ? [{ clinic_id: { $in: scope.clinicIds } }] : []),
                { created_by: session.id },
              ],
            }
        : {}),
    })
      .sort({ name: 1 })
      .lean<Array<Record<string, unknown>>>(),
    ClinicsService.find({
      status: 1,
      deleted_at: null,
      ...(!scope.isSuperAdmin && scope.serviceIds.length ? { id: { $in: scope.serviceIds } } : !scope.isSuperAdmin ? { id: -1 } : {}),
    })
      .sort({ name: 1 })
      .lean<Array<Record<string, unknown>>>(),
    CustomForm.find({ status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    CustomFormData.find({
      module: { $in: ["encounter", "appointment"] },
      module_id: { $in: [encounterId, apptId].filter(Boolean) },
    }).lean<Array<Record<string, unknown>>>(),
    Tax.find({ status: 1, tax_type: "exclusive", deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    getPrimaryCurrency(),
    isPluginActive("pharma"),
    getMediaMap("User", [Number(encounter.user_id || 0), Number(encounter.doctor_id || 0)].filter(Boolean)),
  ]);

  // Ensure a billing record exists for this encounter
  let billing = await BillingRecord.findOne({ encounter_id: encounterId, deleted_at: null }).lean<
    Record<string, unknown>
  >();
  if (!billing) {
    const createdBr = await createWithAutoId(BillingRecord, "billing_record", {
      encounter_id: encounterId,
      user_id: Number(encounter.user_id),
      clinic_id: Number(encounter.clinic_id),
      doctor_id: Number(encounter.doctor_id),
      service_id: Number(appointment?.service_id || 0),
      service_name: "Consultation",
      total_amount: Number(appointment?.service_amount || 0),
      service_amount: Number(appointment?.service_amount || 0),
      final_total_amount: Number(appointment?.total_amount || 0),
      date: String(encounter.encounter_date || new Date().toISOString().slice(0, 10)),
      payment_status: 0,
      status: 1,
      created_by: session.id,
    });
    billing = createdBr as Record<string, unknown>;
  }

  const [billingItems, reportMedia, bcMedia] = await Promise.all([
    BillingItem.find({ billing_id: Number(billing.id), deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    reports.length
      ? getMediaMap("EncounterMedicalReport", reports.map((r) => Number(r.id)))
      : new Map<number, string>(),
    bodycharts.length
      ? getMediaMap("AppointmentPatientBodychart", bodycharts.map((b) => Number(b.id)))
      : new Map<number, string>(),
  ]);

  const bedTypeMap = new Map(bedTypes.map((bt) => [Number(bt.id), String(bt.type || "")]));
  const bedMasterMap = new Map(bedMasters.map((bm) => [Number(bm.id), bm]));

  return NextResponse.json({
    status: true,
    currency,
    pharmaActive,
    data: {
      encounter,
      patient: patient
        ? {
            id: Number(patient.id),
            full_name: `${patient.first_name || ""} ${patient.last_name || ""}`.trim(),
            email: patient.email,
            mobile: patient.mobile,
            gender: patient.gender,
            date_of_birth: patient.date_of_birth,
            profile_image: userMedia.get(Number(patient.id)) || "/img/avatar/avatar.webp",
          }
        : null,
      doctor: doctor
        ? {
            id: Number(doctor.id),
            full_name: `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim(),
            email: doctor.email,
            profile_image: userMedia.get(Number(doctor.id)) || "/img/avatar/avatar.webp",
          }
        : null,
      clinic: clinic ? { id: Number(clinic.id), name: clinic.name, address: clinic.address } : null,
      appointment,
      soap: soap || { subjective: "", objective: "", assessment: "", plan: "" },
      problems: history.filter((h) => h.type === "encounter_problem"),
      observations: history.filter((h) => h.type === "encounter_observations"),
      notes: history.filter((h) => h.type === "encounter_notes"),
      otherDetail: otherDetail?.other_details || "",
      reports: reports.map((r) => ({
        ...r,
        file_url: reportMedia.get(Number(r.id)) || String(r.file_url || ""),
      })),
      prescriptions,
      bodycharts: bodycharts.map((b, idx) => {
        const rawName = String(b.name || "");
        const rawDesc = String(b.description || "");
        const safeName = rawName.startsWith("eyJ") ? `Anatomical Body Chart #${b.id || idx + 1}` : rawName || "Body Chart";
        const safeDesc = rawDesc.startsWith("eyJ") ? "Clinical anatomical annotation" : rawDesc;
        const rawImg = bcMedia.get(Number(b.id)) || String(b.file_url || "");
        return {
          ...b,
          name: safeName,
          description: safeDesc,
          image_url: rawImg && !rawImg.includes("127.0.0.1") ? rawImg : "/dummy-images/body-chart/body_chart_4.png",
        };
      }),
      bodychartSettings: {
        theme_mode: await getSetting("theme_mode", "whiteTheme"),
        Menubar_position: await getSetting("Menubar_position", "top"),
        menu_items: await getSetting("menu_items", "crop,flip,rotate,draw,shape,icon,text,mask"),
        image_handling: String(bodychartSettings[0]?.image_handling || "new_image"),
        full_name: Number(bodychartSettings[0]?.full_name ?? 1),
        default_width: Number(bodychartSettings[0]?.default_width || 760),
        default_height: Number(bodychartSettings[0]?.default_height || 480),
      },
      bodychartTemplates: [...bodychartSettings]
        .sort((a, b) => Number(b.default || 0) - Number(a.default || 0) || Number(a.id || 0) - Number(b.id || 0))
        .map((s) => {
          const imgName = String(s.image_name || "").replace("skin_structure.jpeg", "skin_structure.jpg");
          const rawUrl = String(s.full_url || "");
          const safeSrc =
            rawUrl && !rawUrl.includes("127.0.0.1")
              ? rawUrl
              : imgName
              ? `/dummy-images/body_chart/${imgName}`
              : "/dummy-images/body-chart/body_chart_4.png";
          return { label: String(s.name || "Body Template"), src: safeSrc };
        })
        .filter((t) => Boolean(t.src)),
      templates,
      problemOptions,
      observationOptions,
      bedAllocations: bedAllocations.map((ba) => {
        const bm = bedMasterMap.get(Number(ba.bed_master_id));
        return {
          ...ba,
          bed_name: bm?.bed || `Bed #${ba.bed_master_id}`,
          bed_type_name: bedTypeMap.get(Number(ba.bed_type_id)) || "",
        };
      }),
      bedMasters: bedMasters.map((bm) => ({
        ...bm,
        bed_type_name: bedTypeMap.get(Number(bm.bed_type_id)) || "",
      })),
      bedTypes,
      medicines,
      services,
      customForms,
      customFormResponses,
      taxes,
      billing: { ...billing, items: billingItems },
    },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "encounters", "edit")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const { id: rawId } = await context.params;
  const encounterId = Number(rawId);
  const encounter = await PatientEncounter.findOne({ id: encounterId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!encounter) return NextResponse.json({ status: false, message: "Encounter not found" }, { status: 404 });
  const scope = await resolveTenantScope(session);
  if (!(await assertRecordTenantAccess("encounters", encounter, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const action = String(body.action || "");
  const apptId = Number(encounter.appointment_id || 0);

  // 1. Apply Encounter Template
  if (action === "apply_template") {
    const templateId = Number(body.template_id || 0);
    const [tHist, tPres, tOther] = await Promise.all([
      TemplateMedicalHistory.find({ template_id: templateId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      TemplatePrescription.find({ template_id: templateId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      TemplateOtherDetail.findOne({ template_id: templateId, deleted_at: null }).lean<Record<string, unknown>>(),
    ]);
    for (const h of tHist) {
      await createWithAutoId(EncounterMedicalHistory, "encounter_medical_history", {
        encounter_id: encounterId,
        user_id: Number(encounter.user_id),
        type: h.type,
        title: h.title,
        is_from_template: 1,
        created_by: session.id,
      });
    }
    for (const p of tPres) {
      await createWithAutoId(EncounterPrescription, "encounter_prescription", {
        encounter_id: encounterId,
        user_id: Number(encounter.user_id),
        name: p.name,
        frequency: p.frequency,
        duration: p.duration,
        instruction: p.instruction,
        is_from_template: 1,
        created_by: session.id,
      });
    }
    if (tOther?.other_details) {
      await EncounterOtherDetail.findOneAndUpdate(
        { encounter_id: encounterId },
        {
          $set: {
            other_details: tOther.other_details,
            user_id: Number(encounter.user_id),
            updated_at: new Date(),
          },
        },
        { upsert: true }
      );
    }
    return NextResponse.json({ status: true, message: "Encounter template applied." });
  }

  // 2. Save SOAP (appointment_patient_records)
  if (action === "save_soap") {
    const existing = await AppointmentPatientRecord.findOne({
      $or: [{ encounter_id: encounterId }, ...(apptId ? [{ appointment_id: apptId }] : [])],
    }).lean<{ id: number }>();

    const fields = {
      subjective: String(body.subjective || ""),
      objective: String(body.objective || ""),
      assessment: String(body.assessment || ""),
      plan: String(body.plan || ""),
      appointment_id: apptId || null,
      encounter_id: encounterId,
      patient_id: Number(encounter.user_id),
      updated_at: new Date(),
    };
    if (existing) {
      await AppointmentPatientRecord.updateOne({ id: existing.id }, { $set: fields });
    } else {
      await createWithAutoId(AppointmentPatientRecord, "appointment_patient_records", {
        ...fields,
        created_by: session.id,
      });
    }
    return NextResponse.json({ status: true, message: "SOAP notes saved." });
  }

  // 3. Medical History (Problems, Observations, Notes)
  if (action === "add_history") {
    const type = String(body.type || "encounter_problem");
    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ status: false, message: "Title is required." }, { status: 422 });
    await createWithAutoId(EncounterMedicalHistory, "encounter_medical_history", {
      encounter_id: encounterId,
      user_id: Number(encounter.user_id),
      type,
      title,
      is_from_template: 0,
      created_by: session.id,
    });
    // Auto-add to constants library for quick reuse
    if (type === "encounter_problem" || type === "encounter_observations") {
      const existsConst = await Constant.findOne({ type, name: title, deleted_at: null }).lean();
      if (!existsConst) {
        await createWithAutoId(Constant, "constants", {
          type,
          name: title,
          value: title.toLowerCase().replace(/\s+/g, "_"),
          status: 1,
        });
      }
    }
    return NextResponse.json({ status: true, message: "Clinical entry added." });
  }

  if (action === "remove_history") {
    await EncounterMedicalHistory.updateOne(
      { id: Number(body.id) },
      { $set: { deleted_at: new Date(), deleted_by: session.id } }
    );
    return NextResponse.json({ status: true, message: "Removed." });
  }

  if (action === "save_other_details") {
    const exists = await EncounterOtherDetail.findOne({ encounter_id: encounterId }).lean<{ id: number }>();
    if (exists) {
      await EncounterOtherDetail.updateOne(
        { id: exists.id },
        { $set: { other_details: String(body.other_details || ""), updated_at: new Date() } }
      );
    } else {
      await createWithAutoId(EncounterOtherDetail, "encounter_other_details", {
        encounter_id: encounterId,
        user_id: Number(encounter.user_id),
        other_details: String(body.other_details || ""),
      });
    }
    return NextResponse.json({ status: true, message: "Other clinical details saved." });
  }

  // 4. Medical Reports
  if (action === "add_report") {
    const name = String(body.name || "").trim();
    const date = String(body.date || new Date().toISOString().slice(0, 10));
    if (!name) return NextResponse.json({ status: false, message: "Report name is required." }, { status: 422 });
    const rep = await createWithAutoId(EncounterMedicalReport, "encounter_medical_report", {
      encounter_id: encounterId,
      user_id: Number(encounter.user_id),
      name,
      date,
      file_url: String(body.file_url || ""),
      created_by: session.id,
    });
    if (body.file_base64 && typeof body.file_base64 === "string" && body.file_base64.includes(",")) {
      const [meta, b64] = body.file_base64.split(",");
      const mime = meta.match(/data:(.*?);/)?.[1] || "application/pdf";
      const ext = mime.includes("pdf") ? "pdf" : mime.includes("png") ? "png" : "jpg";
      const uploaded = await attachMediaFromBuffer({
        buffer: Buffer.from(b64, "base64"),
        originalName: `${name.replace(/[^a-z0-9]/gi, "_")}.${ext}`,
        mimeType: mime,
        modelType: "Modules\\Appointment\\Models\\EncounterMedicalReport",
        modelId: Number(rep.id),
        collectionName: "file_url",
        folder: "medical-reports",
      });
      await EncounterMedicalReport.updateOne({ id: Number(rep.id) }, { $set: { file_url: uploaded.url } });
    }
    return NextResponse.json({ status: true, message: "Medical report added." });
  }

  if (action === "delete_report") {
    await EncounterMedicalReport.updateOne(
      { id: Number(body.id) },
      { $set: { deleted_at: new Date(), deleted_by: session.id } }
    );
    return NextResponse.json({ status: true, message: "Report deleted." });
  }

  if (action === "email_report") {
    const patient = await User.findOne({ id: Number(encounter.user_id) }).lean<{ email?: string; first_name?: string }>();
    const rep = await EncounterMedicalReport.findOne({ id: Number(body.id) }).lean<Record<string, unknown>>();
    if (patient?.email && rep) {
      const baseUrl = resolveEmailBaseUrl(request);
      const rawUrl = String(rep.file_url || "").trim();
      const reportUrl = rawUrl
        ? /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `${baseUrl}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`
        : "";
      await sendMail({
        to: patient.email,
        baseUrl,
        subject: `${BRAND_NAME} — Medical Report: ${rep.name}`,
        html: `<p>Hello ${patient.first_name || "Patient"},</p>
          <p>Your medical report <strong>${rep.name}</strong> (${rep.date}) from Encounter #${encounterId} is available.</p>
          ${reportUrl ? `<p style="margin:16px 0;"><a href="${reportUrl}" style="display:inline-block;padding:10px 18px;background:#5670CC;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Download Medical Report</a></p><p style="font-size:13px;color:#555;">Direct link: <a href="${reportUrl}" style="color:#5670CC;word-break:break-all;">${reportUrl}</a></p>` : ""}`,
      });
    }
    return NextResponse.json({ status: true, message: "Medical report emailed to patient." });
  }

  // 5. Prescriptions (Pharma Stock + Non-Pharma Free-text)
  if (action === "add_prescription") {
    const medicineId = Number(body.medicine_id || 0);
    let name = String(body.name || "").trim();
    let medicinePrice = 0;
    const quantity = Math.max(1, Number(body.quantity || 1));
    let totalAmount = 0;
    let inclusiveTaxAmount = 0;
    let inclusiveTaxJson = "[]";

    if (medicineId > 0) {
      const med = await Medicine.findOne({ id: medicineId, deleted_at: null }).lean<Record<string, unknown>>();
      if (!med) return NextResponse.json({ status: false, message: "Medicine not found." }, { status: 404 });
      const stock = Number(med.quntity || 0);
      if (stock < quantity) {
        return NextResponse.json(
          { status: false, message: `Insufficient stock for ${med.name} (Available: ${stock}).` },
          { status: 422 }
        );
      }
      name = String(med.name);
      const medLine = await calculateMedicineLineTotals(
        Number(med.selling_price || 0),
        quantity,
        Number(med.is_inclusive_tax || 0) === 1
      );
      medicinePrice = medLine.unitPrice;
      inclusiveTaxAmount = medLine.inclusiveTaxAmount;
      inclusiveTaxJson = medLine.inclusiveTaxJson;
      totalAmount = medLine.totalAmount;

      // Deduct stock + log StockLog
      await Medicine.updateOne({ id: medicineId }, { $inc: { quntity: -quantity }, $set: { updated_at: new Date() } });
      await createWithAutoId(StockLog, "stock_logs", {
        medicine_id: medicineId,
        quantity: -quantity,
        action: "prescribed",
        note: `Prescribed in Encounter #${encounterId}`,
        created_by: session.id,
      });
    }

    if (!name) return NextResponse.json({ status: false, message: "Medicine name is required." }, { status: 422 });

    await createWithAutoId(EncounterPrescription, "encounter_prescription", {
      encounter_id: encounterId,
      user_id: Number(encounter.user_id),
      medicine_id: medicineId || null,
      name,
      frequency: String(body.frequency || "1-0-1"),
      duration: String(body.duration || "5"),
      quantity,
      medicine_price: medicinePrice,
      inclusive_tax_amount: inclusiveTaxAmount,
      inclusive_tax: inclusiveTaxJson,
      total_amount: totalAmount,
      instruction: String(body.instruction || ""),
      is_from_template: 0,
      created_by: session.id,
    });

    if (medicineId > 0) {
      // Sync EncounterPrescriptionBillingDetail
      const allRx = await EncounterPrescription.find({ encounter_id: encounterId, deleted_at: null }).lean<
        Array<Record<string, unknown>>
      >();
      const medTotal = round2(allRx.reduce((s, r) => s + Number(r.total_amount || 0), 0));
      const exc = await calculateExclusiveTaxes(medTotal, "pharma");
      const existingBill = await EncounterPrescriptionBillingDetail.findOne({ encounter_id: encounterId }).lean<{
        id: number;
      }>();
      if (existingBill) {
        await EncounterPrescriptionBillingDetail.updateOne(
          { id: existingBill.id },
          {
            $set: {
              exclusive_tax: JSON.stringify(exc.taxes),
              exclusive_tax_amount: exc.total_exclusive_tax,
              total_amount: round2(medTotal + exc.total_exclusive_tax),
              updated_at: new Date(),
            },
          }
        );
      } else {
        await createWithAutoId(EncounterPrescriptionBillingDetail, "encounter_prescription_billing_details", {
          encounter_id: encounterId,
          exclusive_tax: JSON.stringify(exc.taxes),
          exclusive_tax_amount: exc.total_exclusive_tax,
          total_amount: round2(medTotal + exc.total_exclusive_tax),
          payment_status: 0,
          created_by: session.id,
        });
      }
    }

    return NextResponse.json({ status: true, message: "Prescription added." });
  }

  if (action === "delete_prescription") {
    const rx = await EncounterPrescription.findOne({ id: Number(body.id) }).lean<Record<string, unknown>>();
    if (rx?.medicine_id && Number(rx.quantity || 0) > 0) {
      await Medicine.updateOne(
        { id: Number(rx.medicine_id) },
        { $inc: { quntity: Number(rx.quantity) }, $set: { updated_at: new Date() } }
      );
      await createWithAutoId(StockLog, "stock_logs", {
        medicine_id: Number(rx.medicine_id),
        quantity: Number(rx.quantity),
        action: "restored",
        note: `Prescription removed from Encounter #${encounterId}`,
        created_by: session.id,
      });
    }
    await EncounterPrescription.updateOne(
      { id: Number(body.id) },
      { $set: { deleted_at: new Date(), deleted_by: session.id } }
    );
    return NextResponse.json({ status: true, message: "Prescription removed." });
  }

  if (action === "email_prescription") {
    const [patient, doctor, clinic, hist, rxList] = await Promise.all([
      User.findOne({ id: Number(encounter.user_id) }).lean<Record<string, unknown>>(),
      User.findOne({ id: Number(encounter.doctor_id) }).lean<Record<string, unknown>>(),
      Clinic.findOne({ id: Number(encounter.clinic_id) }).lean<Record<string, unknown>>(),
      EncounterMedicalHistory.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      EncounterPrescription.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    ]);
    if (patient?.email) {
      const pdfBuf = generatePrescriptionPdfBuffer({
        encounterId,
        date: String(encounter.encounter_date || ""),
        clinicName: String(clinic?.name || BRAND_NAME),
        doctorName: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : "",
        patientName: `${patient.first_name || ""} ${patient.last_name || ""}`.trim(),
        patientEmail: String(patient.email),
        problems: hist.filter((h) => h.type === "encounter_problem").map((h) => String(h.title)),
        observations: hist.filter((h) => h.type === "encounter_observations").map((h) => String(h.title)),
        notes: hist.filter((h) => h.type === "encounter_notes").map((h) => String(h.title)),
        prescriptions: rxList.map((r) => ({
          name: String(r.name || ""),
          frequency: String(r.frequency || ""),
          duration: String(r.duration || ""),
          instruction: String(r.instruction || ""),
        })),
      });
      await sendMail({
        to: String(patient.email),
        subject: `${BRAND_NAME} — Prescription (Encounter #${encounterId})`,
        html: `<p>Dear ${patient.first_name || "Patient"},</p><p>Please find attached your prescription from Encounter #${encounterId}.</p>`,
        attachments: [{ filename: `Rx-Encounter-${encounterId}.pdf`, content: pdfBuf, contentType: "application/pdf" }],
      });
    }
    return NextResponse.json({ status: true, message: "Prescription PDF emailed to patient." });
  }

  // 6. Body Chart Canvas PNG Save to Cloudflare R2
  if (action === "save_bodychart") {
    const name = String(body.name || "Body Chart").trim();
    const description = String(body.description || "");
    const dataUrl = String(body.image_base64 || "");
    if (!dataUrl.startsWith("data:image/")) {
      return NextResponse.json({ status: false, message: "Invalid canvas image payload." }, { status: 422 });
    }
    const base64 = dataUrl.split(",")[1];
    const buffer = Buffer.from(base64, "base64");

    const bc = await createWithAutoId(AppointmentPatientBodychart, "appointment_patient_bodychart", {
      name,
      description,
      appointment_id: apptId || null,
      encounter_id: encounterId,
      patient_id: Number(encounter.user_id),
      created_by: session.id,
    });

    const uploaded = await attachMediaFromBuffer({
      buffer,
      originalName: `bodychart-${encounterId}-${bc.id}.png`,
      mimeType: "image/png",
      modelType: "Modules\\Appointment\\Models\\AppointmentPatientBodychart",
      modelId: Number(bc.id),
      collectionName: "file_url",
      folder: "body-charts",
    });

    await AppointmentPatientBodychart.updateOne({ id: Number(bc.id) }, { $set: { file_url: uploaded.url } });
    return NextResponse.json({ status: true, data: { ...bc, image_url: uploaded.url }, message: "Body chart saved." });
  }

  if (action === "update_bodychart") {
    const bcId = Number(body.id || 0);
    const name = String(body.name || "Body Chart").trim();
    const description = String(body.description || "");
    const dataUrl = String(body.image_base64 || "");
    const updates: Record<string, unknown> = { name, description, updated_at: new Date() };
    if (dataUrl.startsWith("data:image/")) {
      const base64 = dataUrl.split(",")[1];
      const buffer = Buffer.from(base64, "base64");
      const uploaded = await attachMediaFromBuffer({
        buffer,
        originalName: `bodychart-${encounterId}-${bcId}.png`,
        mimeType: "image/png",
        modelType: "Modules\\Appointment\\Models\\AppointmentPatientBodychart",
        modelId: bcId,
        collectionName: "file_url",
        folder: "body-charts",
        replaceExisting: true,
      });
      updates.file_url = uploaded.url;
    }
    await AppointmentPatientBodychart.updateOne({ id: bcId }, { $set: updates });
    return NextResponse.json({ status: true, message: "Body chart updated." });
  }

  if (action === "delete_bodychart") {
    await AppointmentPatientBodychart.deleteOne({ id: Number(body.id) });
    return NextResponse.json({ status: true, message: "Body chart deleted." });
  }

  // 7. Inline Bed Allocation
  if (action === "add_bed_allocation") {
    const bedMasterId = Number(body.bed_master_id || 0);
    const assignDate = String(body.assign_date || new Date().toISOString().slice(0, 10));
    const dischargeDate = String(body.discharge_date || assignDate);
    const bed = await BedMaster.findOne({ id: bedMasterId }).lean<Record<string, unknown>>();
    if (!bed) return NextResponse.json({ status: false, message: "Select a valid bed." }, { status: 422 });

    const diffMs = new Date(dischargeDate).getTime() - new Date(assignDate).getTime();
    const days = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)) + 1);
    const perDayCharge = Number(bed.charges || 0);
    const totalBedCharge = round2(days * perDayCharge);

    await createWithAutoId(BedAllocation, "bed_allocations", {
      patient_id: Number(encounter.user_id),
      encounter_id: encounterId,
      clinic_id: Number(encounter.clinic_id),
      clinic_admin_id: Number(encounter.doctor_id),
      bed_type_id: Number(bed.bed_type_id),
      bed_master_id: bedMasterId,
      assign_date: assignDate,
      discharge_date: dischargeDate,
      charge: totalBedCharge,
      bed_payment_status: 0,
      description: String(body.description || ""),
      temperature: String(body.temperature || ""),
      symptoms: String(body.symptoms || ""),
      notes: String(body.notes || ""),
      status: 1,
      created_by: session.id,
    });

    const billing = await BillingRecord.findOne({ encounter_id: encounterId, deleted_at: null }).lean<{ id: number }>();
    if (billing) await recalculateBilling(Number(billing.id), encounterId);

    return NextResponse.json({ status: true, message: `Bed allocated (${days} day(s) — ${totalBedCharge}).` });
  }

  if (action === "remove_bed_allocation") {
    await BedAllocation.updateOne(
      { id: Number(body.id) },
      { $set: { deleted_at: new Date(), deleted_by: session.id } }
    );
    const billing = await BillingRecord.findOne({ encounter_id: encounterId, deleted_at: null }).lean<{ id: number }>();
    if (billing) await recalculateBilling(Number(billing.id), encounterId);
    return NextResponse.json({ status: true, message: "Bed allocation removed." });
  }

  // 8. Save Custom Form Data
  if (action === "save_custom_form") {
    const formId = Number(body.form_id || 0);
    const existing = await CustomFormData.findOne({
      form_id: formId,
      module: "encounter",
      module_id: encounterId,
    }).lean<{ id: number }>();
    const serialized = JSON.stringify(body.form_data || {});
    if (existing) {
      await CustomFormData.updateOne({ id: existing.id }, { $set: { form_data: serialized, updated_at: new Date() } });
    } else {
      await createWithAutoId(CustomFormData, "customformdata", {
        form_id: formId,
        module: "encounter",
        module_id: encounterId,
        form_data: serialized,
      });
    }
    return NextResponse.json({ status: true, message: "Custom form saved." });
  }

  // 9. Billing Line Items
  if (action === "add_billing_item") {
    const billing = await BillingRecord.findOne({ encounter_id: encounterId, deleted_at: null }).lean<{ id: number }>();
    if (!billing) return NextResponse.json({ status: false, message: "Billing record missing." }, { status: 404 });

    const serviceId = Number(body.item_id || 0);
    const svc = serviceId ? await ClinicsService.findOne({ id: serviceId }).lean<Record<string, unknown>>() : null;
    const itemName = String(body.item_name || svc?.name || "Clinical Service");
    const qty = Math.max(1, Number(body.quantity || 1));
    const unitPrice = Number(body.service_amount ?? svc?.charges ?? 0);

    let unitInclusiveTax = 0;
    let incTaxesData: Array<Record<string, unknown>> = [];
    if (svc && Number(svc.is_inclusive_tax) === 1) {
      let incRaw: unknown = svc.inclusive_tax;
      if (!incRaw || (typeof incRaw === "string" && (incRaw === "[]" || incRaw.trim() === ""))) {
        incRaw = await getActiveInclusiveServiceTaxes();
      }
      const inc = calculateInclusiveTax(unitPrice, incRaw);
      unitInclusiveTax = inc.total_inclusive_tax;
      incTaxesData = inc.taxes as unknown as Array<Record<string, unknown>>;
    }
    const inclusiveTaxTotal = round2(unitInclusiveTax * qty);
    const amountWithInclusive = round2(unitPrice * qty + inclusiveTaxTotal);

    const discountVal = Number(body.discount_value || 0);
    const discountType = String(body.discount_type || "fixed");
    const discAmt = discountType === "percentage" ? round2((amountWithInclusive * discountVal) / 100) : round2(discountVal * qty);
    const lineTotal = Math.max(0, round2(amountWithInclusive - discAmt));

    await createWithAutoId(BillingItem, "billing_item", {
      billing_id: Number(billing.id),
      item_id: serviceId || null,
      item_name: itemName,
      quantity: qty,
      service_amount: unitPrice,
      discount_value: discountVal,
      discount_type: discountType,
      inclusive_tax_amount: inclusiveTaxTotal,
      inclusive_tax: JSON.stringify(incTaxesData),
      total_amount: lineTotal,
    });

    await recalculateBilling(Number(billing.id), encounterId);
    return NextResponse.json({ status: true, message: "Billing item added." });
  }

  if (action === "delete_billing_item") {
    const billing = await BillingRecord.findOne({ encounter_id: encounterId, deleted_at: null }).lean<{ id: number }>();
    await BillingItem.updateOne(
      { id: Number(body.id) },
      { $set: { deleted_at: new Date(), deleted_by: session.id } }
    );
    if (billing) await recalculateBilling(Number(billing.id), encounterId);
    return NextResponse.json({ status: true, message: "Billing item removed." });
  }

  // 10. Save Billing & Close Encounter (Checkout + Commissions!)
  if (action === "save_billing_and_close") {
    const billing = await BillingRecord.findOne({ encounter_id: encounterId, deleted_at: null }).lean<
      Record<string, unknown>
    >();
    if (!billing) return NextResponse.json({ status: false, message: "Billing record missing." }, { status: 404 });

    const finalDiscount = Number(body.final_discount || 0);
    const finalDiscountType = String(body.final_discount_type || "percentage");
    const finalDiscountValue = Number(body.final_discount_value || 0);
    const paymentStatus = Number(body.payment_status ?? 1);
    const closeEncounter = Boolean(body.close_encounter ?? true);

    await BillingRecord.updateOne(
      { id: Number(billing.id) },
      {
        $set: {
          final_discount: finalDiscount,
          final_discount_type: finalDiscountType,
          final_discount_value: finalDiscountValue,
          payment_status: paymentStatus,
          updated_at: new Date(),
        },
      }
    );

    const calc = await recalculateBilling(Number(billing.id), encounterId);

    if (closeEncounter) {
      await PatientEncounter.updateOne(
        { id: encounterId },
        { $set: { status: 0, updated_at: new Date(), updated_by: session.id } }
      );
    }

    if (apptId) {
      await Appointment.updateOne(
        { id: apptId },
        {
          $set: {
            status: closeEncounter ? "checkout" : undefined,
            total_amount: calc.grandTotal,
            updated_at: new Date(),
          },
        }
      );
      await AppointmentTransaction.updateOne(
        { appointment_id: apptId },
        {
          $set: {
            total_amount: calc.grandTotal,
            payment_status: paymentStatus,
            updated_at: new Date(),
          },
        }
      );

      await recordAppointmentCommissions({
        appointmentId: apptId,
        doctorId: Number(encounter.doctor_id),
        clinicId: Number(encounter.clinic_id),
        finalTotalAmount: calc.grandTotal,
        bedCharges: calc.bedCharges,
        exclusiveTaxAmount: calc.exclusiveTax,
        paymentStatus,
      });
    } else if (Number(billing.id)) {
      // Walk-in clinical encounter without linked online booking
      await recordAppointmentCommissions({
        billingRecordId: Number(billing.id),
        doctorId: Number(encounter.doctor_id),
        clinicId: Number(encounter.clinic_id),
        finalTotalAmount: calc.grandTotal,
        bedCharges: calc.bedCharges,
        exclusiveTaxAmount: calc.exclusiveTax,
        paymentStatus,
      });
    }

    // Trigger Pharma commissions if medicines were prescribed (resolves encounter/medicine/clinic pharmacist inside helper)
    await recordPharmaEncounterCommissions(
      encounterId,
      session.roles.includes("pharma") ? session.id : Number(encounter.pharma_id || 0) || null
    );

    await dispatchNotification({
      type: "checkout_appointment",
      variables: {
        id: apptId || encounterId,
        encounter_id: encounterId,
        user_id: Number(encounter.user_id),
        doctor_id: Number(encounter.doctor_id),
        total_amount: calc.grandTotal,
      },
      recipientUserIds: [Number(encounter.user_id), Number(encounter.doctor_id)].filter(Boolean),
    });

    await logActivity({
      logName: "encounters",
      event: "checkout",
      description: `Closed Encounter #${encounterId} with final total ${calc.grandTotal}`,
      subjectType: "patient_encounters",
      subjectId: encounterId,
      causerId: session.id,
    });

    return NextResponse.json({
      status: true,
      totals: calc,
      message: closeEncounter ? "Billing saved & Encounter closed (Checked Out)!" : "Billing updated.",
    });
  }

  return NextResponse.json({ status: false, message: `Unsupported action: ${action}` }, { status: 400 });
}
