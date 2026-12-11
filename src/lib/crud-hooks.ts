import type { AuthSessionUser } from "@/lib/auth";
import type { TenantScope } from "@/lib/rbac";
import { clearModelMedia, syncMediaFromUrl } from "@/lib/media";
import { dispatchNotification } from "@/lib/notifications";
import { recordAppointmentCommissions, syncAllInclusiveTaxServices, syncInclusiveTaxForService } from "@/lib/pricing";
import {
  BillingRecord,
  Clinic,
  ClinicServiceMapping,
  ClinicSession,
  Commission,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  DoctorSession,
  EmployeeCommission,
  Manufacturer,
  Medicine,
  MedicineCategory,
  MedicineForm,
  MedicineHistory,
  PatientEncounter,
  Receptionist,
  Role,
  ModelHasRole,
  StockLog,
  SupplierType,
  User,
  UserProfile,
  Wallet,
  createWithAutoId,
} from "@/models";

const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function escapeRx(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function slugify(text: string): string {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `item-${Date.now()}`;
}

export async function ensureDefaultClinicSessions(clinicId: number, actorId: number): Promise<void> {
  const count = await ClinicSession.countDocuments({ clinic_id: clinicId, deleted_at: null });
  if (count > 0) return;
  for (const day of DAYS_OF_WEEK) {
    await createWithAutoId(ClinicSession, "clinic_session", {
      clinic_id: clinicId,
      day,
      start_time: "09:00:00",
      end_time: "18:00:00",
      is_holiday: day === "Sunday" ? 1 : 0,
      breaks: "[]",
      created_by: actorId,
    });
  }
}

export async function ensureDefaultDoctorSessions(
  doctorId: number,
  clinicId: number,
  actorId: number
): Promise<void> {
  const count = await DoctorSession.countDocuments({
    doctor_id: doctorId,
    clinic_id: clinicId,
    deleted_at: null,
  });
  if (count > 0) return;
  for (const day of DAYS_OF_WEEK) {
    await createWithAutoId(DoctorSession, "doctor_session", {
      doctor_id: doctorId,
      clinic_id: clinicId,
      day,
      start_time: "09:00:00",
      end_time: "18:00:00",
      is_holiday: day === "Sunday" ? 1 : 0,
      breaks: "[]",
      created_by: actorId,
    });
  }
}

async function syncEntityMedia(resource: string, id: number, body: Record<string, unknown>): Promise<void> {
  const mapping: Record<string, { modelType: string; collectionName: string }> = {
    clinics: { modelType: "Clinic", collectionName: "file_url" },
    categories: { modelType: "ClinicsCategory", collectionName: "file_url" },
    specializations: { modelType: "SystemServiceCategory", collectionName: "file_url" },
    services: { modelType: "ClinicsService", collectionName: "file_url" },
    "system-services": { modelType: "SystemService", collectionName: "file_url" },
    sliders: { modelType: "Slider", collectionName: "file_url" },
    suppliers: { modelType: "Supplier", collectionName: "file_url" },
    blogs: { modelType: "Blog", collectionName: "blog_attachment" },
    doctors: { modelType: "User", collectionName: "profile_image" },
    receptionists: { modelType: "User", collectionName: "profile_image" },
    customers: { modelType: "User", collectionName: "profile_image" },
    multivendors: { modelType: "User", collectionName: "profile_image" },
    pharma: { modelType: "User", collectionName: "profile_image" },
  };
  const spec = mapping[resource];
  if (!spec) return;
  const rawUrl = body.file_url ?? body.image_url ?? body.profile_image;
  const url = String(rawUrl || "").trim();
  if (!url) {
    if ("file_url" in body || "image_url" in body || "profile_image" in body || body.remove_file_url) {
      await clearModelMedia({ modelType: spec.modelType, modelId: id, collectionName: spec.collectionName });
    }
    return;
  }
  await syncMediaFromUrl({ url, modelType: spec.modelType, modelId: id, collectionName: spec.collectionName });
}

function parseCommissionIds(rawInput: unknown): number[] | undefined {
  if (rawInput === undefined) return undefined;
  if (Array.isArray(rawInput)) {
    return Array.from(new Set(rawInput.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0)));
  }
  if (typeof rawInput === "string") {
    const trimmed = rawInput.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return Array.from(new Set(parsed.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0)));
        }
      } catch {
        // fall through to CSV parse
      }
    }
    return Array.from(
      new Set(
        trimmed
          .split(",")
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );
  }
  const single = Number(rawInput);
  return Number.isFinite(single) && single > 0 ? [single] : [];
}

async function syncEmployeeCommissions(
  employeeId: number,
  rawInput: unknown,
  actorId: number,
  allowedTypes: string[],
  allowDefaultOnEmpty: boolean
): Promise<void> {
  let cids = parseCommissionIds(rawInput);
  if (cids === undefined) {
    if (!allowDefaultOnEmpty) return;
    const defaults = await Commission.find({
      deleted_at: null,
      status: 1,
      ...(allowedTypes.length ? { type: { $in: allowedTypes } } : {}),
    })
      .sort({ id: 1 })
      .limit(1)
      .lean<Array<{ id: number }>>();
    cids = defaults.map((d) => Number(d.id)).filter(Boolean);
  } else if (cids.length > 0 && allowedTypes.length > 0) {
    const valid = await Commission.find({
      id: { $in: cids },
      deleted_at: null,
      type: { $in: allowedTypes },
    })
      .select("id")
      .lean<Array<{ id: number }>>();
    cids = valid.map((v) => Number(v.id)).filter(Boolean);
  }

  await EmployeeCommission.deleteMany({ employee_id: employeeId });
  for (const cid of cids) {
    await createWithAutoId(EmployeeCommission, "employee_commissions", {
      employee_id: employeeId,
      commission_id: cid,
      created_by: actorId,
    });
  }
}

export async function resolvePharmaIdForWrite(
  body: Record<string, unknown>,
  user: AuthSessionUser,
  scope: TenantScope
): Promise<number> {
  if (body.pharma_id && Number(body.pharma_id) > 0) return Number(body.pharma_id);
  if (scope.isPharma) return user.id;
  if (scope.isVendor) {
    return scope.pharmaIds.length > 0 ? scope.pharmaIds[0] : user.id;
  }
  if (!scope.isSuperAdmin) return user.id;
  const anyPharma = await User.findOne({ user_type: "pharma", deleted_at: null })
    .sort({ id: 1 })
    .lean<{ id: number }>();
  return Number(anyPharma?.id || user.id);
}

export async function validateBeforeCrudWrite(
  resource: string,
  body: Record<string, unknown>,
  isUserType?: string,
  editingId?: number
): Promise<string | null> {
  // Unique taxonomy name checks matching PHP FormRequests
  const taxonomyModels: Record<string, { model: typeof MedicineCategory; label: string }> = {
    "medicine-categories": { model: MedicineCategory, label: "Medicine category" },
    "medicine-forms": { model: MedicineForm, label: "Medicine form" },
    "supplier-types": { model: SupplierType, label: "Supplier type" },
    manufacturers: { model: Manufacturer, label: "Manufacturer" },
  };
  if (taxonomyModels[resource]) {
    const name = String(body.name || "").trim();
    if (!name) return `${taxonomyModels[resource].label} name is required.`;
    const dup = await taxonomyModels[resource].model.findOne({
      name: new RegExp(`^${escapeRx(name)}$`, "i"),
      ...(editingId ? { id: { $ne: editingId } } : {}),
    });
    if (dup) return `${taxonomyModels[resource].label} "${name}" already exists.`;
  }

  // Unique email & mobile validation on User records
  if (isUserType) {
    const email = String(body.email || "").trim().toLowerCase();
    const mobile = String(body.mobile || "").trim();
    if (email) {
      const emailDup = await User.findOne({
        email: new RegExp(`^${escapeRx(email)}$`, "i"),
        deleted_at: null,
        ...(editingId ? { id: { $ne: editingId } } : {}),
      }).lean();
      if (emailDup) return `Email "${email}" is already in use.`;
    }
    if (mobile) {
      const mobileDup = await User.findOne({
        mobile: new RegExp(`^${escapeRx(mobile)}$`, "i"),
        deleted_at: null,
        ...(editingId ? { id: { $ne: editingId } } : {}),
      }).lean();
      if (mobileDup) return `Mobile number "${mobile}" is already in use.`;
    }
  }

  if (resource === "clinics") {
    const mode = String(body.doctor_commission_mode || "per_doctor");
    if (mode === "hospital_override" && (!body.override_commission_id || Number(body.override_commission_id) <= 0)) {
      return "Please select a Clinic-Wide Doctor Split Rate when overriding individual doctor commission plans.";
    }
    if (body.latitude !== undefined && body.latitude !== null && String(body.latitude).trim() !== "") {
      const lat = Number(body.latitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        return "Latitude must be a valid coordinate between -90 and 90.";
      }
    }
    if (body.longitude !== undefined && body.longitude !== null && String(body.longitude).trim() !== "") {
      const lng = Number(body.longitude);
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        return "Longitude must be a valid coordinate between -180 and 180.";
      }
    }
  }

  return null;
}

async function applyPurchaseOrderStockDelivery(
  orderDoc: Record<string, unknown>,
  actorId: number
): Promise<void> {
  const medId = Number(orderDoc.medicine_id || 0);
  const qty = Number(orderDoc.quantity || 0);
  if (!medId || qty <= 0) return;

  const med = await Medicine.findOne({ id: medId }).lean<Record<string, unknown>>();
  if (!med) return;
  const newQty = Number(med.quntity || 0) + qty;
  const purchasePrice = Number(med.purchase_price || 0);
  const newStockValue = String(Math.round(newQty * purchasePrice * 100) / 100);

  await Medicine.updateOne(
    { id: medId },
    { $set: { quntity: newQty, stock_value: newStockValue, updated_at: new Date(), updated_by: actorId } }
  );
  await createWithAutoId(MedicineHistory, "medicine_history", {
    medicine_id: medId,
    batch_no: String(med.batch_no || ""),
    quntity: String(qty),
    start_serial_no: String(med.start_serial_no || ""),
    end_serial_no: String(med.end_serial_no || ""),
    stock_value: String(Math.round(qty * purchasePrice * 100) / 100),
  });
  await createWithAutoId(StockLog, "stock_logs", {
    type: "purchase_order",
    quantity: qty,
    product_id: medId,
    note: `Purchase Order #${orderDoc.id} delivered & paid`,
    created_by: actorId,
  });
}

export async function applyPostCreateHooks(opts: {
  resource: string;
  isUserType?: string;
  created: Record<string, unknown>;
  body: Record<string, unknown>;
  user: AuthSessionUser;
  scope: TenantScope;
}): Promise<void> {
  const { resource, isUserType, created, body, user, scope } = opts;
  const newId = Number(created.id);

  await syncEntityMedia(resource, newId, body);

  if (resource === "clinics") {
    await ensureDefaultClinicSessions(newId, user.id);
    if (created.vendor_id) {
      await User.updateOne(
        { id: Number(created.vendor_id), clinic_id: null },
        { $set: { clinic_id: newId, updated_at: new Date() } }
      );
    }
    if (Number(created.status ?? 1) === 0 || (scope.isVendor && !scope.isSuperAdmin)) {
      await dispatchNotification({
        type: "clinic_registered",
        includeTemplateRoles: true,
        variables: {
          id: newId,
          clinic_id: newId,
          clinic_name: String(created.name || ""),
          vendor_id: Number(created.vendor_id || user.id),
          vendor_name: user.full_name,
          vendor_email: String(created.email || user.email || ""),
        },
      });
    }
    return;
  }

  if (resource === "requestservices") {
    await dispatchNotification({
      type: "new_request_service",
      includeTemplateRoles: true,
      variables: {
        id: newId,
        request_id: newId,
        service_requested: String(created.name || body.name || ""),
        vendor_id: Number(created.vendor_id || user.id),
        vendor_name: user.full_name,
      },
    });
    return;
  }

  if (resource === "incidences") {
    await dispatchNotification({
      type: "new_incidence",
      includeTemplateRoles: true,
      variables: {
        id: newId,
        incidence_id: newId,
        title: String(created.title || body.title || ""),
        description: String(created.description || body.description || ""),
        phone: String(created.phone || user.mobile || ""),
        email: String(created.email || user.email || ""),
        user_id: Number(created.user_id || user.id),
        user_name: user.full_name,
      },
    });
    return;
  }

  if (resource === "suppliers") {
    await dispatchNotification({
      type: "add_supplier",
      includeTemplateRoles: true,
      variables: {
        id: newId,
        supplier_id: newId,
        supplier_name: `${created.first_name || ""} ${created.last_name || ""}`.trim() || String(created.name || ""),
        pharma_id: Number(created.pharma_id || user.id),
      },
    });
    return;
  }

  if (resource === "services") {
    const clinicIds = Array.from(
      new Set(
        (Array.isArray(body.clinic_ids)
          ? body.clinic_ids
          : body.clinic_id
          ? [body.clinic_id]
          : []
        )
          .map(Number)
          .filter(Boolean)
      )
    );
    for (const cid of clinicIds) {
      await createWithAutoId(ClinicServiceMapping, "clinic_service_mapping", {
        service_id: newId,
        clinic_id: cid,
        created_by: user.id,
      });
      if (body.doctor_id) {
        await createWithAutoId(DoctorServiceMapping, "doctor_service_mappings", {
          service_id: newId,
          doctor_id: Number(body.doctor_id),
          clinic_id: cid,
          charges: Number(body.charges || 0),
          status: 1,
          created_by: user.id,
        });
      }
    }
    await syncInclusiveTaxForService(newId);
    return;
  }

  if (resource === "taxes") {
    await syncAllInclusiveTaxServices();
    return;
  }

  if (resource === "medicines") {
    const qty = Number(created.quntity || body.quntity || 0);
    const stockVal = Number(created.stock_value || qty * Number(created.purchase_price || 0));
    await createWithAutoId(MedicineHistory, "medicine_history", {
      medicine_id: newId,
      batch_no: String(created.batch_no || ""),
      quntity: String(qty),
      start_serial_no: String(created.start_serial_no || ""),
      end_serial_no: String(created.end_serial_no || ""),
      stock_value: String(Math.round(stockVal * 100) / 100),
    });
    if (qty > 0) {
      await createWithAutoId(StockLog, "stock_logs", {
        type: "medicine_opening",
        quantity: qty,
        product_id: newId,
        created_by: user.id,
      });
    }
    await dispatchNotification({
      type: "add_medicine",
      includeTemplateRoles: true,
      recipientUserIds: [user.id, Number(created.pharma_id || 0)].filter(Boolean),
      variables: {
        id: newId,
        name: String(created.name || ""),
        medicine_name: String(created.name || ""),
        pharma_id: Number(created.pharma_id || 0),
        vendor_id: Number(created.vendor_id || user.id),
      },
    });
    return;
  }

  if (resource === "order-medicines") {
    if (
      String(created.order_status) === "delivered" &&
      String(created.payment_status) === "paid"
    ) {
      await applyPurchaseOrderStockDelivery(created, user.id);
    }
    return;
  }

  if (resource === "billing-records" && Number(created.payment_status) === 1) {
    const enc = created.encounter_id
      ? await PatientEncounter.findOne({ id: Number(created.encounter_id) }).lean<{ appointment_id?: number }>()
      : null;
    await recordAppointmentCommissions({
      appointmentId: Number(created.appointment_id || enc?.appointment_id || 0) || null,
      billingRecordId: newId,
      doctorId: Number(created.doctor_id || 0),
      clinicId: Number(created.clinic_id || 0),
      finalTotalAmount: Number(created.final_total_amount || created.total_amount || 0),
      bedCharges: Number(created.bed_charges || 0),
      exclusiveTaxAmount: Number(created.final_tax_amount || 0),
      paymentStatus: 1,
      paymentMethod: String(created.payment_method || "cash"),
    });
    return;
  }

  if (isUserType) {
    const roleDoc = await Role.findOne({ name: isUserType }).lean<{ id: number }>();
    if (roleDoc) {
      await ModelHasRole.create({
        role_id: Number(roleDoc.id),
        model_type: "App\\Models\\User",
        model_id: newId,
      });
    }

    if (isUserType === "doctor") {
      await createWithAutoId(UserProfile, "user_profiles", {
        user_id: newId,
        address: String(body.address || ""),
        country: body.country ? String(body.country) : null,
        state: body.state ? String(body.state) : null,
        city: body.city ? String(body.city) : null,
        date_of_birth: body.date_of_birth ? String(body.date_of_birth) : null,
      });
      const cid = Number(body.clinic_id || 0);
      const clinicDoc = cid ? await Clinic.findOne({ id: cid }).lean<{ vendor_id?: number }>() : null;
      const resolvedVendor = scope.isVendor
        ? user.id
        : Number(body.vendor_id || clinicDoc?.vendor_id || 1);
      await createWithAutoId(Doctor, "doctors", {
        doctor_id: newId,
        vendor_id: resolvedVendor,
        experience: String(body.experience || ""),
        Signature: String(body.Signature || ""),
        Description: String(body.description || ""),
        status: Number(body.status ?? 1),
        created_by: user.id,
      });
      if (cid) {
        await createWithAutoId(DoctorClinicMapping, "doctor_clinic_mapping", {
          doctor_id: newId,
          clinic_id: cid,
          created_by: user.id,
        });
        await ensureDefaultDoctorSessions(newId, cid, user.id);
      }
      await syncEmployeeCommissions(
        newId,
        body.commission_ids ?? body.commission_id,
        user.id,
        ["doctor_commission"],
        true
      );
    } else if (isUserType === "receptionist") {
      const cid = Number(body.clinic_id || 1);
      const clinicDoc = await Clinic.findOne({ id: cid }).lean<{ vendor_id?: number }>();
      await createWithAutoId(Receptionist, "receptionist", {
        receptionist_id: newId,
        clinic_id: cid,
        vendor_id: scope.isVendor ? user.id : Number(clinicDoc?.vendor_id || body.vendor_id || 1),
        created_by: user.id,
      });
    } else if (isUserType === "pharma") {
      const cid = Number(body.clinic_id || 0);
      const clinicDoc = cid ? await Clinic.findOne({ id: cid }).lean<{ vendor_id?: number }>() : null;
      await User.updateOne(
        { id: newId },
        {
          $set: {
            clinic_id: cid || null,
            vendor_id: scope.isVendor ? user.id : Number(clinicDoc?.vendor_id || user.id),
            date_of_birth: body.date_of_birth ? String(body.date_of_birth) : null,
          },
        }
      );
      await syncEmployeeCommissions(
        newId,
        body.commission_ids ?? body.commission_id,
        user.id,
        ["pharma_commission"],
        true
      );
      await dispatchNotification({
        type: "add_pharma",
        includeTemplateRoles: true,
        recipientUserIds: [newId, user.id],
        variables: {
          id: newId,
          pharma_id: newId,
          clinic_id: Number(body.clinic_id || created.clinic_id || 0),
          vendor_id: Number(created.vendor_id || user.id),
          name: `${body.first_name || ""} ${body.last_name || ""}`.trim(),
          pharma_name: `${body.first_name || ""} ${body.last_name || ""}`.trim(),
        },
      });
    } else if (isUserType === "vendor") {
      const clinicIds = Array.from(
        new Set(
          (Array.isArray(body.clinic_ids)
            ? body.clinic_ids
            : body.clinic_id
            ? [body.clinic_id]
            : []
          )
            .map(Number)
            .filter(Boolean)
        )
      );
      if (clinicIds.length > 0) {
        await Clinic.updateMany(
          { id: { $in: clinicIds } },
          { $set: { vendor_id: newId, updated_at: new Date() } }
        );
        await User.updateOne(
          { id: newId },
          { $set: { clinic_id: clinicIds[0], updated_at: new Date() } }
        );
      }
      // Clinic Admins (Vendors) earn residual service revenue + bed charges; no EmployeeCommission row required in PHP
    } else if (isUserType === "user") {
      await createWithAutoId(Wallet, "wallets", {
        title: `${body.first_name || ""} ${body.last_name || ""}`.trim(),
        user_id: newId,
        amount: 0,
        status: 1,
      });
    }
  }
}

export async function applyPostUpdateHooks(opts: {
  resource: string;
  isUserType?: string;
  id: number;
  prevDoc: Record<string, unknown>;
  body: Record<string, unknown>;
  user: AuthSessionUser;
  scope: TenantScope;
}): Promise<void> {
  const { resource, isUserType, id, prevDoc, body, user, scope } = opts;

  await syncEntityMedia(resource, id, body);

  if (resource === "clinics") {
    await ensureDefaultClinicSessions(id, user.id);
    return;
  }

  if (resource === "services") {
    const hasClinicPayload = Array.isArray(body.clinic_ids) || body.clinic_id !== undefined;
    const clinicIds = Array.from(
      new Set(
        (Array.isArray(body.clinic_ids)
          ? body.clinic_ids
          : body.clinic_id
          ? [body.clinic_id]
          : []
        )
          .map(Number)
          .filter(Boolean)
      )
    );
    if (hasClinicPayload) {
      await ClinicServiceMapping.deleteMany({ service_id: id });
      for (const cid of clinicIds) {
        await createWithAutoId(ClinicServiceMapping, "clinic_service_mapping", {
          service_id: id,
          clinic_id: cid,
          created_by: user.id,
        });
      }
    }
    const targetClinicIds =
      clinicIds.length > 0
        ? clinicIds
        : (
            await ClinicServiceMapping.find({ service_id: id, deleted_at: null })
              .select({ clinic_id: 1 })
              .lean<Array<{ clinic_id?: number }>>()
          )
            .map((m) => Number(m.clinic_id || 0))
            .filter(Boolean);
    if (body.doctor_id && targetClinicIds.length > 0) {
      const did = Number(body.doctor_id);
      for (const cid of targetClinicIds) {
        const docMap = await DoctorServiceMapping.findOne({
          service_id: id,
          clinic_id: cid,
          doctor_id: did,
          deleted_at: null,
        });
        if (!docMap) {
          await createWithAutoId(DoctorServiceMapping, "doctor_service_mappings", {
            service_id: id,
            clinic_id: cid,
            doctor_id: did,
            charges: Number(body.charges || prevDoc.charges || 0),
            status: 1,
            created_by: user.id,
          });
        }
      }
    }
    await syncInclusiveTaxForService(id);
    return;
  }

  if (resource === "taxes") {
    await syncAllInclusiveTaxServices();
    return;
  }

  if (resource === "billing-records") {
    const updated = await BillingRecord.findOne({ id }).lean<Record<string, unknown>>();
    if (updated && Number(updated.payment_status) === 1) {
      const enc = updated.encounter_id
        ? await PatientEncounter.findOne({ id: Number(updated.encounter_id) }).lean<{ appointment_id?: number }>()
        : null;
      await recordAppointmentCommissions({
        appointmentId: Number(updated.appointment_id || enc?.appointment_id || 0) || null,
        billingRecordId: id,
        doctorId: Number(updated.doctor_id || 0),
        clinicId: Number(updated.clinic_id || 0),
        finalTotalAmount: Number(updated.final_total_amount || updated.total_amount || 0),
        bedCharges: Number(updated.bed_charges || 0),
        exclusiveTaxAmount: Number(updated.final_tax_amount || 0),
        paymentStatus: 1,
        paymentMethod: String(updated.payment_method || "cash"),
      });
    }
    return;
  }

  if (resource === "medicines") {
    const updated = await Medicine.findOne({ id }).lean<Record<string, unknown>>();
    if (updated) {
      const qty = Number(updated.quntity || 0);
      const val = String(Math.round(qty * Number(updated.purchase_price || 0) * 100) / 100);
      await Medicine.updateOne({ id }, { $set: { stock_value: val } });
    }
    return;
  }

  if (resource === "order-medicines") {
    const wasDeliveredAndPaid =
      String(prevDoc.order_status) === "delivered" && String(prevDoc.payment_status) === "paid";
    const updated = await Medicine.db.collection("purchased_orders").findOne({ id });
    const nowDeliveredAndPaid =
      updated &&
      String(updated.order_status) === "delivered" &&
      String(updated.payment_status) === "paid";
    if (!wasDeliveredAndPaid && nowDeliveredAndPaid) {
      await applyPurchaseOrderStockDelivery(updated as Record<string, unknown>, user.id);
    }
    return;
  }

  if (isUserType === "doctor") {
    const docFields: Record<string, unknown> = { updated_by: user.id, updated_at: new Date() };
    if (body.experience !== undefined) docFields.experience = String(body.experience || "");
    if (body.Signature !== undefined) docFields.Signature = String(body.Signature || "");
    if (body.description !== undefined) docFields.Description = String(body.description || "");
    await Doctor.updateOne({ doctor_id: id }, { $set: docFields });

    if (body.clinic_id) {
      const cid = Number(body.clinic_id);
      const mapped = await DoctorClinicMapping.findOne({ doctor_id: id, deleted_at: null }).lean<{ id: number; clinic_id: number }>();
      if (mapped) {
        if (Number(mapped.clinic_id) !== cid) {
          await DoctorClinicMapping.updateOne({ id: mapped.id }, { $set: { clinic_id: cid, updated_at: new Date() } });
        }
      } else {
        await createWithAutoId(DoctorClinicMapping, "doctor_clinic_mapping", {
          doctor_id: id,
          clinic_id: cid,
          created_by: user.id,
        });
      }
      await ensureDefaultDoctorSessions(id, cid, user.id);
    }
    if (body.commission_ids !== undefined || body.commission_id !== undefined) {
      await syncEmployeeCommissions(
        id,
        body.commission_ids ?? body.commission_id,
        user.id,
        ["doctor_commission"],
        false
      );
    }
  } else if (isUserType === "receptionist" && body.clinic_id) {
    const cid = Number(body.clinic_id);
    const clinicDoc = await Clinic.findOne({ id: cid }).lean<{ vendor_id?: number }>();
    const vendorId = scope.isVendor ? user.id : Number(clinicDoc?.vendor_id || 1);
    const existingRec = await Receptionist.findOne({ receptionist_id: id, deleted_at: null }).lean<{ id: number }>();
    if (existingRec) {
      await Receptionist.updateOne(
        { id: existingRec.id },
        { $set: { clinic_id: cid, vendor_id: vendorId, updated_at: new Date() } }
      );
    } else {
      await createWithAutoId(Receptionist, "receptionist", {
        receptionist_id: id,
        clinic_id: cid,
        vendor_id: vendorId,
        created_by: user.id,
      });
    }
  } else if (isUserType === "pharma") {
    if (body.clinic_id) {
      const cid = Number(body.clinic_id);
      const clinicDoc = await Clinic.findOne({ id: cid }).lean<{ vendor_id?: number }>();
      await User.updateOne(
        { id },
        { $set: { clinic_id: cid, vendor_id: scope.isVendor ? user.id : Number(clinicDoc?.vendor_id || user.id) } }
      );
    }
    if (body.commission_ids !== undefined || body.commission_id !== undefined) {
      await syncEmployeeCommissions(
        id,
        body.commission_ids ?? body.commission_id,
        user.id,
        ["pharma_commission"],
        false
      );
    }
  } else if (isUserType === "vendor") {
    const clinicIds = Array.from(
      new Set(
        (Array.isArray(body.clinic_ids)
          ? body.clinic_ids
          : body.clinic_id
          ? [body.clinic_id]
          : []
        )
          .map(Number)
          .filter(Boolean)
      )
    );
    if (Array.isArray(body.clinic_ids) || body.clinic_id) {
      if (clinicIds.length > 0) {
        await Clinic.updateMany(
          { id: { $in: clinicIds } },
          { $set: { vendor_id: id, updated_at: new Date() } }
        );
        await User.updateOne(
          { id },
          { $set: { clinic_id: clinicIds[0], updated_at: new Date() } }
        );
      }
    }
    // Clinic Admins (Vendors) earn residual service revenue; remove any stale EmployeeCommission on vendor update if empty
  }
}
