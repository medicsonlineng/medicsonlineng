import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getApprovedPaymentGateways } from "@/lib/settings";
import { resolveTenantScope } from "@/lib/rbac";
import { cachedSelectOption } from "@/lib/backend-cache";
import {
  Appointment,
  User,
  Clinic,
  ClinicsService,
  ClinicsCategory,
  PatientEncounter,
  BedType,
  BedMaster,
  MedicineCategory,
  MedicineForm,
  Manufacturer,
  Supplier,
  SupplierType,
  Medicine,
  Country,
  State,
  City,
  Commission,
  SystemService,
  SystemServiceCategory,
  Blog,
} from "@/models";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const scope = await resolveTenantScope(user);
  const raw = request.nextUrl.searchParams.get("resources") || "";
  const requested = Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );

  const out: Record<string, Array<Record<string, unknown>>> = {};

  const scopeKey = scope.isSuperAdmin
    ? scope.multiVendorEnabled
      ? "super:all"
      : `super:single:${user.id}`
    : `${scope.isVendor ? "vendor" : scope.isDoctor ? "doctor" : scope.isReceptionist ? "rec" : scope.isPharma ? "pharma" : "user"}:${user.id}`;

  const GLOBAL_RESOURCES = new Set([
    "system-services",
    "commissions",
    "doctor-commissions",
    "pharma-commissions",
    "categories",
    "parent-categories",
    "specializations",
    "parent-specializations",
    "bed-types",
    "medicine-categories",
    "medicine-forms",
    "manufacturers",
    "supplier-types",
    "countries",
    "states",
    "cities",
    "blogs",
  ]);

  await Promise.all(
    requested.map(async (resName) => {
      if (resName === "payment_methods") {
        const gateways = await getApprovedPaymentGateways({ includeCash: true, includeWallet: true });
        out[resName] = gateways.map((g, idx) => ({
          id: idx + 1,
          method_id: g.id,
          key: g.key,
          label: g.label,
          description: g.description,
          icon: g.icon,
          isDigital: g.isDigital,
          configured: g.configured,
        }));
        return;
      }

      const cacheKey = `${GLOBAL_RESOURCES.has(resName) ? "global" : scopeKey}:${resName}`;
      out[resName] = await cachedSelectOption(cacheKey, async () => {
        switch (resName) {
          case "customers": {
            if (scope.isSuperAdmin && scope.multiVendorEnabled) {
              return User.find({ user_type: "user", deleted_at: null })
                .select("id first_name last_name email mobile")
                .sort({ id: -1 })
                .limit(300)
                .lean();
            }
            const apptFilter: Record<string, unknown> = { deleted_at: null };
            if (scope.isDoctor) apptFilter.doctor_id = user.id;
            else if (scope.clinicIds.length) apptFilter.clinic_id = { $in: scope.clinicIds };
            const patientIds =
              scope.isDoctor || scope.clinicIds.length
                ? (await Appointment.distinct("user_id", apptFilter)).map(Number).filter(Boolean)
                : [];
            return User.find({
              user_type: "user",
              deleted_at: null,
              $or: [
                ...(patientIds.length ? [{ id: { $in: patientIds } }] : []),
                { created_by: user.id },
              ],
            })
              .select("id first_name last_name email mobile")
              .sort({ id: -1 })
              .limit(300)
              .lean();
          }
          case "doctors":
            return User.find({
              user_type: "doctor",
              deleted_at: null,
              ...(!scope.isSuperAdmin ? { id: { $in: scope.doctorIds.length ? scope.doctorIds : [-1] } } : {}),
            })
              .select("id first_name last_name email mobile")
              .sort({ id: -1 })
              .limit(300)
              .lean();
          case "receptionists":
            return User.find({
              user_type: "receptionist",
              deleted_at: null,
              ...(!scope.isSuperAdmin
                ? { id: { $in: scope.receptionistIds.length ? scope.receptionistIds : [-1] } }
                : {}),
            })
              .select("id first_name last_name email")
              .sort({ id: -1 })
              .limit(200)
              .lean();
          case "multivendors":
            return User.find({
              user_type: "vendor",
              deleted_at: null,
              ...(scope.isSuperAdmin ? {} : scope.isVendor ? { id: user.id } : { id: -1 }),
            })
              .select("id first_name last_name email")
              .sort({ id: -1 })
              .limit(200)
              .lean();
          case "pharma":
            return User.find({
              user_type: "pharma",
              deleted_at: null,
              ...(!scope.isSuperAdmin ? { id: { $in: scope.pharmaIds.length ? scope.pharmaIds : [-1] } } : {}),
            })
              .select("id first_name last_name email")
              .sort({ id: -1 })
              .limit(200)
              .lean();
          case "clinics":
            return Clinic.find({
              deleted_at: null,
              ...(!scope.isSuperAdmin || !scope.multiVendorEnabled
                ? { id: { $in: scope.clinicIds.length ? scope.clinicIds : [-1] } }
                : {}),
            })
              .select("id name address")
              .sort({ id: 1 })
              .limit(250)
              .lean();
          case "services":
            return ClinicsService.find({
              deleted_at: null,
              ...(scope.isVendor && !scope.isSuperAdmin
                ? {
                    $or: [
                      { vendor_id: user.id },
                      ...(scope.serviceIds.length ? [{ id: { $in: scope.serviceIds } }] : []),
                    ],
                  }
                : !scope.isSuperAdmin
                ? { id: { $in: scope.serviceIds.length ? scope.serviceIds : [-1] } }
                : {}),
            })
              .select("id name charges duration_min")
              .sort({ id: 1 })
              .limit(250)
              .lean();
          case "system-services":
            return SystemService.find({ deleted_at: null })
              .select("id name type")
              .sort({ name: 1 })
              .limit(250)
              .lean();
          case "commissions":
            return Commission.find({ deleted_at: null, status: 1 })
              .select("id title commission_type commission_value type")
              .sort({ id: 1 })
              .limit(100)
              .lean();
          case "doctor-commissions":
            return Commission.find({
              deleted_at: null,
              status: 1,
              type: "doctor_commission",
            })
              .select("id title commission_type commission_value type")
              .sort({ id: 1 })
              .limit(100)
              .lean();
          case "pharma-commissions":
            return Commission.find({
              deleted_at: null,
              status: 1,
              type: "pharma_commission",
            })
              .select("id title commission_type commission_value type")
              .sort({ id: 1 })
              .limit(100)
              .lean();
          case "categories":
            return ClinicsCategory.find({ deleted_at: null })
              .select("id name parent_id")
              .sort({ id: 1 })
              .limit(250)
              .lean();
          case "parent-categories":
            return ClinicsCategory.find({
              deleted_at: null,
              $or: [{ parent_id: null }, { parent_id: 0 }],
            })
              .select("id name parent_id")
              .sort({ name: 1 })
              .limit(250)
              .lean();
          case "specializations":
            return SystemServiceCategory.find({ deleted_at: null })
              .select("id name parent_id")
              .sort({ id: 1 })
              .limit(250)
              .lean();
          case "parent-specializations":
            return SystemServiceCategory.find({
              deleted_at: null,
              $or: [{ parent_id: null }, { parent_id: 0 }],
            })
              .select("id name parent_id")
              .sort({ name: 1 })
              .limit(250)
              .lean();
          case "encounters": {
            const encFilter: Record<string, unknown> = { deleted_at: null };
            if (scope.isDoctor) encFilter.doctor_id = user.id;
            else if (!scope.isSuperAdmin || !scope.multiVendorEnabled) {
              encFilter.clinic_id = { $in: scope.clinicIds.length ? scope.clinicIds : [-1] };
            }
            const encs = await PatientEncounter.find(encFilter)
              .select("id encounter_date user_id doctor_id")
              .sort({ id: -1 })
              .limit(150)
              .lean<Array<Record<string, unknown>>>();
            const uIds = Array.from(new Set(encs.map((e) => Number(e.user_id)).filter(Boolean)));
            const us = uIds.length
              ? await User.find({ id: { $in: uIds } }).select("id first_name last_name").lean<Array<Record<string, unknown>>>()
              : [];
            const uMap = new Map(us.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
            return encs.map((e) => ({
              ...e,
              patient_name: uMap.get(Number(e.user_id)) || `Patient #${e.user_id}`,
            }));
          }
          case "bed-types":
            return BedType.find({ deleted_at: null })
              .select("id type")
              .sort({ id: 1 })
              .limit(150)
              .lean();
          case "bed-master": {
            const beds = await BedMaster.find({
              deleted_at: null,
              ...(!scope.isSuperAdmin || !scope.multiVendorEnabled
                ? { clinic_id: { $in: scope.clinicIds.length ? scope.clinicIds : [-1] } }
                : {}),
            })
              .select("id bed clinic_id charges")
              .sort({ id: 1 })
              .limit(200)
              .lean<Array<Record<string, unknown>>>();
            const clIds = Array.from(new Set(beds.map((b) => Number(b.clinic_id)).filter(Boolean)));
            const cls = clIds.length
              ? await Clinic.find({ id: { $in: clIds } }).select("id name").lean<Array<Record<string, unknown>>>()
              : [];
            const clMap = new Map(cls.map((c) => [Number(c.id), String(c.name || "")]));
            return beds.map((b) => ({
              ...b,
              clinic_name: clMap.get(Number(b.clinic_id)) || "",
            }));
          }
          case "medicines":
            return Medicine.find({
              deleted_at: null,
              ...(!scope.isSuperAdmin
                ? scope.isPharma
                  ? { pharma_id: user.id }
                  : {
                      $or: [
                        ...(scope.pharmaIds.length ? [{ pharma_id: { $in: scope.pharmaIds } }] : []),
                        ...(scope.clinicIds.length ? [{ clinic_id: { $in: scope.clinicIds } }] : []),
                        { created_by: user.id },
                      ],
                    }
                : {}),
            })
              .select("id name quntity selling_price")
              .sort({ name: 1 })
              .limit(300)
              .lean();
          case "medicine-categories":
            return MedicineCategory.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          case "medicine-forms":
            return MedicineForm.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          case "manufacturers":
            return Manufacturer.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          case "suppliers":
            return Supplier.find({
              deleted_at: null,
              ...(!scope.isSuperAdmin
                ? {
                    $or: [
                      ...(scope.isPharma
                        ? [{ pharma_id: user.id }]
                        : scope.pharmaIds.length
                        ? [{ pharma_id: { $in: scope.pharmaIds } }]
                        : []),
                      { created_by: user.id },
                    ],
                  }
                : {}),
            })
              .select("id first_name last_name email")
              .sort({ id: -1 })
              .limit(200)
              .lean();
          case "supplier-types":
            return SupplierType.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          case "countries":
            return Country.find({ deleted_at: null })
              .select("id name")
              .sort({ name: 1 })
              .limit(300)
              .lean<Array<{ id: number; name: string }>>()
              .then((list) =>
                list.sort((a, b) =>
                  a.id === 160 ? -1 : b.id === 160 ? 1 : String(a.name).localeCompare(String(b.name))
                )
              );
          case "states": {
            const [ngStates, otherStates] = await Promise.all([
              State.find({ country_id: 160, deleted_at: null }).select("id name country_id").sort({ name: 1 }).lean(),
              State.find({ country_id: { $ne: 160 }, deleted_at: null }).select("id name country_id").sort({ name: 1 }).limit(300).lean(),
            ]);
            return [...ngStates, ...otherStates];
          }
          case "cities": {
            const allStates = await cachedSelectOption(
              "global:states",
              async () => {
                const [ngStates, otherStates] = await Promise.all([
                  State.find({ country_id: 160, deleted_at: null }).select("id name country_id").sort({ name: 1 }).lean(),
                  State.find({ country_id: { $ne: 160 }, deleted_at: null }).select("id name country_id").sort({ name: 1 }).limit(300).lean(),
                ]);
                return [...ngStates, ...otherStates];
              }
            );
            const ngStateIds = allStates
              .filter((s) => Number((s as Record<string, unknown>).country_id) === 160)
              .map((s) => Number((s as Record<string, unknown>).id));
            const [ngCities, otherCities] = await Promise.all([
              ngStateIds.length
                ? City.find({ state_id: { $in: ngStateIds }, deleted_at: null }).select("id name state_id").sort({ name: 1 }).lean()
                : [],
              City.find({ state_id: { $nin: ngStateIds }, deleted_at: null }).select("id name state_id").sort({ name: 1 }).limit(300).lean(),
            ]);
            return [...ngCities, ...otherCities];
          }
          case "blogs":
            return Blog.find({ status: 1, deleted_at: null }).select("id title").sort({ id: -1 }).limit(100).lean();
          default:
            return [];
        }
      });
    })
  );

  return NextResponse.json({ status: true, data: out });
}
