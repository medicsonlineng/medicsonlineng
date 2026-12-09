import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getApprovedPaymentGateways } from "@/lib/settings";
import { resolveTenantScope } from "@/lib/rbac";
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

  await Promise.all(
    requested.map(async (resName) => {
      switch (resName) {
        case "customers": {
          if (scope.isSuperAdmin && scope.multiVendorEnabled) {
            out[resName] = await User.find({ user_type: "user", deleted_at: null })
              .select("id first_name last_name email mobile")
              .sort({ id: -1 })
              .limit(300)
              .lean();
          } else {
            const apptFilter: Record<string, unknown> = { deleted_at: null };
            if (scope.isDoctor) apptFilter.doctor_id = user.id;
            else if (scope.clinicIds.length) apptFilter.clinic_id = { $in: scope.clinicIds };
            const patientIds =
              scope.isDoctor || scope.clinicIds.length
                ? (await Appointment.distinct("user_id", apptFilter)).map(Number).filter(Boolean)
                : [];
            out[resName] = await User.find({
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
          break;
        }
        case "doctors":
          out[resName] = await User.find({
            user_type: "doctor",
            deleted_at: null,
            ...(!scope.isSuperAdmin ? { id: { $in: scope.doctorIds.length ? scope.doctorIds : [-1] } } : {}),
          })
            .select("id first_name last_name email mobile")
            .sort({ id: -1 })
            .limit(300)
            .lean();
          break;
        case "receptionists":
          out[resName] = await User.find({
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
          break;
        case "multivendors":
          out[resName] = await User.find({
            user_type: "vendor",
            deleted_at: null,
            ...(scope.isSuperAdmin ? {} : scope.isVendor ? { id: user.id } : { id: -1 }),
          })
            .select("id first_name last_name email")
            .sort({ id: -1 })
            .limit(200)
            .lean();
          break;
        case "pharma":
          out[resName] = await User.find({
            user_type: "pharma",
            deleted_at: null,
            ...(!scope.isSuperAdmin ? { id: { $in: scope.pharmaIds.length ? scope.pharmaIds : [-1] } } : {}),
          })
            .select("id first_name last_name email")
            .sort({ id: -1 })
            .limit(200)
            .lean();
          break;
        case "clinics":
          out[resName] = await Clinic.find({
            deleted_at: null,
            ...(!scope.isSuperAdmin || !scope.multiVendorEnabled
              ? { id: { $in: scope.clinicIds.length ? scope.clinicIds : [-1] } }
              : {}),
          })
            .select("id name address")
            .sort({ id: 1 })
            .limit(250)
            .lean();
          break;
        case "services":
          out[resName] = await ClinicsService.find({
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
          break;
        case "system-services":
          out[resName] = await SystemService.find({ deleted_at: null })
            .select("id name type")
            .sort({ name: 1 })
            .limit(250)
            .lean();
          break;
        case "commissions":
          out[resName] = await Commission.find({ deleted_at: null, status: 1 })
            .select("id title commission_type commission_value type")
            .sort({ id: 1 })
            .limit(100)
            .lean();
          break;
        case "doctor-commissions":
          out[resName] = await Commission.find({
            deleted_at: null,
            status: 1,
            type: "doctor_commission",
          })
            .select("id title commission_type commission_value type")
            .sort({ id: 1 })
            .limit(100)
            .lean();
          break;
        case "pharma-commissions":
          out[resName] = await Commission.find({
            deleted_at: null,
            status: 1,
            type: "pharma_commission",
          })
            .select("id title commission_type commission_value type")
            .sort({ id: 1 })
            .limit(100)
            .lean();
          break;
        case "categories":
          out[resName] = await ClinicsCategory.find({ deleted_at: null })
            .select("id name parent_id")
            .sort({ id: 1 })
            .limit(250)
            .lean();
          break;
        case "parent-categories":
          out[resName] = await ClinicsCategory.find({
            deleted_at: null,
            $or: [{ parent_id: null }, { parent_id: 0 }],
          })
            .select("id name parent_id")
            .sort({ name: 1 })
            .limit(250)
            .lean();
          break;
        case "specializations":
          out[resName] = await SystemServiceCategory.find({ deleted_at: null })
            .select("id name parent_id")
            .sort({ id: 1 })
            .limit(250)
            .lean();
          break;
        case "parent-specializations":
          out[resName] = await SystemServiceCategory.find({
            deleted_at: null,
            $or: [{ parent_id: null }, { parent_id: 0 }],
          })
            .select("id name parent_id")
            .sort({ name: 1 })
            .limit(250)
            .lean();
          break;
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
          out[resName] = encs.map((e) => ({
            ...e,
            patient_name: uMap.get(Number(e.user_id)) || `Patient #${e.user_id}`,
          }));
          break;
        }
        case "bed-types":
          out[resName] = await BedType.find({ deleted_at: null })
            .select("id type")
            .sort({ id: 1 })
            .limit(150)
            .lean();
          break;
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
          out[resName] = beds.map((b) => ({
            ...b,
            clinic_name: clMap.get(Number(b.clinic_id)) || "",
          }));
          break;
        }
        case "medicines":
          out[resName] = await Medicine.find({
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
          break;
        case "medicine-categories":
          out[resName] = await MedicineCategory.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          break;
        case "medicine-forms":
          out[resName] = await MedicineForm.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          break;
        case "manufacturers":
          out[resName] = await Manufacturer.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          break;
        case "suppliers":
          out[resName] = await Supplier.find({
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
          break;
        case "supplier-types":
          out[resName] = await SupplierType.find({}).select("id name").sort({ name: 1 }).limit(200).lean();
          break;
        case "countries":
          out[resName] = await Country.find({ deleted_at: null })
            .select("id name")
            .sort({ name: 1 })
            .limit(300)
            .lean<Array<{ id: number; name: string }>>()
            .then((list) =>
              list.sort((a, b) =>
                a.id === 160 ? -1 : b.id === 160 ? 1 : String(a.name).localeCompare(String(b.name))
              )
            );
          break;
        case "states": {
          const [ngStates, otherStates] = await Promise.all([
            State.find({ country_id: 160, deleted_at: null }).select("id name country_id").sort({ name: 1 }).lean(),
            State.find({ country_id: { $ne: 160 }, deleted_at: null }).select("id name country_id").sort({ name: 1 }).limit(300).lean(),
          ]);
          out[resName] = [...ngStates, ...otherStates];
          break;
        }
        case "cities": {
          const ngStateDocs = await State.find({ country_id: 160, deleted_at: null }).select("id").lean<Array<{ id: number }>>();
          const ngStateIds = ngStateDocs.map((s) => Number(s.id));
          const [ngCities, otherCities] = await Promise.all([
            ngStateIds.length
              ? City.find({ state_id: { $in: ngStateIds }, deleted_at: null }).select("id name state_id").sort({ name: 1 }).lean()
              : [],
            City.find({ state_id: { $nin: ngStateIds }, deleted_at: null }).select("id name state_id").sort({ name: 1 }).limit(300).lean(),
          ]);
          out[resName] = [...ngCities, ...otherCities];
          break;
        }
        case "blogs":
          out[resName] = await Blog.find({ status: 1, deleted_at: null }).select("id title").sort({ id: -1 }).limit(100).lean();
          break;
        case "payment_methods": {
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
          break;
        }
        default:
          out[resName] = [];
      }
    })
  );

  return NextResponse.json({ status: true, data: out });
}
