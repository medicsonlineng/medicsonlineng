import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import {
  clearAuthCache,
  createSanctumApiToken,
  getSessionUser,
  hashPassword,
  hydrateAuthUser,
  verifyPassword,
} from "@/lib/auth";
import { getMediaMap } from "@/lib/media";
import { uploadToR2 } from "@/lib/r2";
import { sendMailDetailed } from "@/lib/mail";
import { dispatchNotification } from "@/lib/notifications";
import { getOrCreateWallet, initiatePaymentGateway } from "@/lib/payments";
import { calculateServicePricing, generateAvailableTimeSlots } from "@/lib/pricing";
import {
  BRAND_NAME,
  getPrimaryCurrency,
  getSettingsMap,
  resolveActiveBookingPaymentGateway,
} from "@/lib/settings";
import {
  buildFlutterHospitalBranchDepartmentData,
  buildFlutterPaymentGateways,
  buildV1MaintenanceResponse,
  encodeV1AssetRef,
  fetchDoctorWeeklySchedules,
  fetchFlutterDoctors,
  formatFlutterBookingsForUser,
  formatV1UserInfo,
  generateOpaqueResetToken,
  getMobileLanguagesPayload,
  getOriginForReq,
  resolveMobileBasicSettingsPayload,
  serveV1Asset,
  v1Error,
  v1Json,
  v1Success,
  V1_CORS_HEADERS,
} from "@/lib/v1-mobile";
import {
  getEnrichedCategories,
  getEnrichedClinics,
  getEnrichedDoctors,
  getEnrichedServices,
  getLocationFilterOptions,
} from "@/lib/frontend-data";
import { sortClinicsByDistance } from "@/lib/location";
import { GET as geocodeRouteGet } from "@/app/api/location/geocode/route";
import {
  Appointment,
  AppointmentTransaction,
  Clinic,
  ClinicsCategory,
  ClinicsService,
  ClinicServiceMapping,
  Constant,
  Country,
  Doctor,
  DoctorClinicMapping,
  DoctorRating,
  DoctorServiceMapping,
  DoctorSession,
  ModelHasRole,
  Notification,
  OtherPatient,
  PasswordReset,
  PersonalAccessToken,
  Role,
  User,
  Wallet,
  createWithAutoId,
} from "@/models";

function toV1AssetUrl(origin: string, url: unknown, fallback = "/img/default.webp"): string {
  const s = String(url || "").trim() || fallback;
  if (s.includes("/api/v1/asset/")) {
    return s.startsWith("http") ? s : `${origin}${s.startsWith("/") ? "" : "/"}${s}`;
  }
  return `${origin}/api/v1/asset/${encodeV1AssetRef(s)}`;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: V1_CORS_HEADERS });
}

function generate6DigitOtp(): number {
  return Math.floor(100000 + Math.random() * 900000);
}

function base32RandomSecret(length = 16): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let out = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function verifyTotp6Digit(secret: string, code: string): boolean {
  const cleaned = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleaned)) return false;
  if (!secret) return false;
  // Standard RFC 6238 base32 TOTP check across [-1, 0, +1] 30s steps
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const upper = secret.toUpperCase().replace(/=+$/, "");
  let bits = 0;
  let value = 0;
  const keyBytes: number[] = [];
  for (const ch of upper) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      keyBytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const key = Buffer.from(keyBytes);
  const nowStep = Math.floor(Date.now() / 1000 / 30);
  for (let offset = -1; offset <= 1; offset++) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(nowStep + offset));
    const hmac = crypto.createHmac("sha1", key).update(counter).digest();
    const pos = hmac[hmac.length - 1] & 0x0f;
    const bin =
      ((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff);
    const otp = String(bin % 1_000_000).padStart(6, "0");
    if (otp === cleaned) return true;
  }
  return false;
}

async function handleV1Request(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const route = slug.join("/");
  const routeLower = route.toLowerCase();
  const method = req.method.toUpperCase();
  const origin = getOriginForReq(req);

  // 0. Public Asset Proxy (Always bypasses maintenance so maintenance banner & logos load cleanly)
  if (routeLower.startsWith("asset/")) {
    return serveV1Asset(slug.slice(1));
  }

  // 0b. Mobile Payment WebView / Browser Callback Screen
  if (routeLower === "payment/complete" && method === "GET") {
    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") === "success" ? "success" : "error";
    const msg =
      sp.get("msg") ||
      (status === "success"
        ? "Appointment booking confirmed and payment verified!"
        : "Payment could not be completed.");
    const platform = sp.get("platform") || "app";
    const trx = sp.get("trx") || "";

    const jsonPayload =
      status === "success"
        ? { type: "success", message: { success: [msg] }, trx }
        : { type: "error", message: { error: [msg] } };

    if (platform === "web") {
      const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${BRAND_NAME} — Payment ${status === "success" ? "Confirmed" : "Failed"}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f5f7fb; color: #1e293b; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 440px; width: 100%; background: #fff; border-radius: 18px; padding: 32px; box-shadow: 0 12px 32px rgba(15,23,42,.08); text-align: center; }
    .badge { width: 64px; height: 64px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 30px; margin-bottom: 16px; background: ${status === "success" ? "#dcfce7" : "#fee2e2"}; color: ${status === "success" ? "#166534" : "#991b1b"}; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; margin: 0 0 20px; line-height: 1.5; }
    .trx { font-family: monospace; background: #f1f5f9; padding: 8px 12px; border-radius: 8px; font-size: 12px; margin-bottom: 20px; }
    button { background: #5670CC; color: #fff; border: 0; border-radius: 10px; padding: 12px 20px; font-weight: 600; cursor: pointer; width: 100%; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${status === "success" ? "✓" : "!"}</div>
    <h1>${status === "success" ? "Payment Confirmed" : "Payment Incomplete"}</h1>
    <p>${msg}</p>
    ${trx ? `<div class="trx">Ref: ${trx}</div>` : ""}
    <button onclick="window.close()">Close Tab &amp; Return to ${BRAND_NAME}</button>
  </div>
</body>
</html>`;
      return new NextResponse(html, {
        status: 200,
        headers: { ...V1_CORS_HEADERS, "Content-Type": "text/html; charset=utf-8" },
      });
    }

    // Native InAppWebView parses document.body.innerText directly as JSON
    return new NextResponse(JSON.stringify(jsonPayload), {
      status: 200,
      headers: { ...V1_CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
    });
  }

  await connectDB();
  const settings = await getSettingsMap();

  // Check Mobile Maintenance Mode (returns HTTP 503 with MaintenanceModel shape)
  const maintenanceRes = buildV1MaintenanceResponse(settings, origin);
  if (maintenanceRes) {
    return maintenanceRes;
  }

  const ct = (req.headers.get("content-type") || "").toLowerCase();
  let body: Record<string, unknown> = {};
  let formData: FormData | null = null;
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    if (ct.includes("multipart/form-data")) {
      formData = await req.formData().catch(() => null);
      if (formData) {
        for (const [k, v] of formData.entries()) {
          if (typeof v === "string") body[k] = v;
        }
      }
    } else if (ct.includes("application/json")) {
      body = ((await req.json().catch(() => ({}))) as Record<string, unknown>) || {};
    } else if (ct.includes("application/x-www-form-urlencoded")) {
      const txt = await req.text().catch(() => "");
      const params = new URLSearchParams(txt);
      params.forEach((v, k) => {
        body[k] = v;
      });
    } else {
      body = ((await req.json().catch(() => ({}))) as Record<string, unknown>) || {};
    }
  }

  const sp = req.nextUrl.searchParams;

  // =========================================================================
  // 1. PUBLIC SETTINGS, LANGUAGES & DISCOVERY
  // =========================================================================
  if (routeLower === "settings/basic-settings" && method === "GET") {
    const data = await resolveMobileBasicSettingsPayload(origin);
    return v1Success(["Basic settings fetched successfully."], data);
  }

  if (routeLower === "settings/languages" && method === "GET") {
    const languages = await getMobileLanguagesPayload();
    return v1Success(["Language data fetched successfully!"], { languages });
  }

  if (routeLower === "settings/search/by/data" && method === "GET") {
    const { hospitals, branches } = await buildFlutterHospitalBranchDepartmentData(origin);
    return v1Success("Hospital and branch metadata fetched successfully.", {
      branch: branches,
      Hospital: hospitals,
    });
  }

  if (routeLower === "settings/search/doctor" && method === "POST") {
    const doctors = await fetchFlutterDoctors({
      hospitalId: Number(body.hospital || 0) || undefined,
      branchId: Number(body.branch || 0) || undefined,
      departmentId: Number(body.department || 0) || undefined,
      nameQuery: String(body.name || ""),
    });
    return v1Success(["Doctors fetched successfully."], doctors);
  }

  if (routeLower === "frontend/schedule/list" && method === "POST") {
    const slugOrId = String(body.slug || body.doctor_id || "");
    const { schedule } = await fetchDoctorWeeklySchedules(slugOrId);
    return v1Success(["Doctor schedule fetched successfully."], { schedule });
  }

  if (routeLower === "frontend/schedule/check" && method === "POST") {
    const doctorId = Number(body.doctor_id || 0);
    const scheduleId = Number(body.schedule_id || 1);
    const serviceId = Number(body.service_id || 0);
    const dateStr = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const dcm = await Clinic.findOne({ status: 1, deleted_at: null }).select("id").lean<{ id: number }>();
    const clinicId = Number(body.clinic_id || body.hospital_id || dcm?.id || 1);

    const { schedule } = await fetchDoctorWeeklySchedules(doctorId);
    const slots = await generateAvailableTimeSlots({
      appointmentDate: dateStr,
      clinicId,
      doctorId,
      serviceId: serviceId || undefined,
    });

    const jsDay = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
    const flutterDay = jsDay === 0 ? "7" : String(jsDay);
    const matchedSched =
      schedule.find((s) => Number(s.id) === scheduleId) ||
      schedule.find((s) => String(s.day) === flutterDay) ||
      schedule[0];

    const availableSlot = slots.formattedSlots.length;
    const fromTime = slots.formattedSlots[0] || String(matchedSched?.from_time || "09:00");
    const toTime =
      slots.formattedSlots[slots.formattedSlots.length - 1] ||
      String(matchedSched?.to_time || "17:00");

    return v1Success(["Schedule availability checked."], {
      available_slot: availableSlot,
      schedule_id: Number(matchedSched?.id || scheduleId || 1),
      clinic_id: clinicId,
      from_time: fromTime,
      to_time: toTime,
      raw_slots: slots.rawSlots,
      formatted_slots: slots.formattedSlots,
    });
  }

  if (routeLower === "frontend/booking/pricing" && method === "POST") {
    const doctorId = Number(body.doctor_id || 0);
    const bodyClinicId = Number(body.clinic_id || body.hospital_id || 0);
    let serviceId = Number(body.service_id || 0);

    let fallbackDsm: { service_id?: number; clinic_id?: number; charges?: number } | null = null;
    if (serviceId <= 0 && doctorId > 0) {
      fallbackDsm = await DoctorServiceMapping.findOne({
        doctor_id: doctorId,
        deleted_at: null,
        ...(bodyClinicId > 0 ? { clinic_id: bodyClinicId } : {}),
      }).lean<{ service_id?: number; clinic_id?: number; charges?: number }>();
      if (!fallbackDsm && bodyClinicId > 0) {
        fallbackDsm = await DoctorServiceMapping.findOne({
          doctor_id: doctorId,
          deleted_at: null,
        }).lean<{ service_id?: number; clinic_id?: number; charges?: number }>();
      }
      serviceId = Number(fallbackDsm?.service_id || 0);
    }

    const clinicId = bodyClinicId || Number(fallbackDsm?.clinic_id || 1);
    const sessionUser = await getSessionUser();
    const [pricing, wallet, paymentGateways, serviceDoc, clinicDoc] = await Promise.all([
      serviceId > 0 ? calculateServicePricing(serviceId, doctorId, clinicId) : null,
      sessionUser ? getOrCreateWallet(sessionUser.id) : null,
      buildFlutterPaymentGateways(origin),
      serviceId > 0
        ? ClinicsService.findOne({ id: serviceId, deleted_at: null })
            .select("id name duration_min is_video_consultancy charges")
            .lean<Record<string, unknown>>()
        : null,
      clinicId > 0
        ? Clinic.findOne({ id: clinicId, deleted_at: null })
            .select("id name address")
            .lean<Record<string, unknown>>()
        : null,
    ]);
    return v1Success(["Pricing calculated successfully."], {
      resolved_service_id: serviceId,
      resolved_clinic_id: clinicId,
      service: serviceDoc
        ? {
            id: Number(serviceDoc.id),
            name: String(serviceDoc.name || "Medical Consultation"),
            duration_min: Number(serviceDoc.duration_min || 30),
            is_video_consultancy: Number(serviceDoc.is_video_consultancy || 0),
          }
        : null,
      clinic: clinicDoc
        ? {
            id: Number(clinicDoc.id),
            name: String(clinicDoc.name || "Clinic"),
            address: String(clinicDoc.address || ""),
          }
        : null,
      pricing: pricing || {
        service_price: Number(fallbackDsm?.charges || 5000),
        service_amount: Number(fallbackDsm?.charges || 5000),
        discount_amount: 0,
        total_inclusive_tax: 0,
        total_exclusive_tax: 0,
        total_amount: Number(fallbackDsm?.charges || 5000),
        is_enable_advance_payment: 0,
        advance_payment_percentage: 0,
        advance_payable_amount: 0,
        exclusive_tax_data: [],
      },
      wallet_balance: Number(wallet?.amount || 0),
      payment_gateway: paymentGateways,
    });
  }

  if (routeLower === "frontend/services" && method === "GET") {
    const categoryId = Number(sp.get("category_id") || 0) || undefined;
    const clinicId = Number(sp.get("clinic_id") || 0) || undefined;
    const doctorId = Number(sp.get("doctor_id") || 0) || undefined;
    const type = sp.get("type")?.trim() || undefined;
    const search = sp.get("search")?.trim() || undefined;
    const limit = Number(sp.get("limit") || 0) || undefined;

    const [services, categories, clinics, currency] = await Promise.all([
      getEnrichedServices({ categoryId, clinicId, doctorId, type, search, limit }),
      getEnrichedCategories(),
      getEnrichedClinics({ limit: 50 }),
      getPrimaryCurrency(),
    ]);

    return v1Success(["Services fetched successfully."], {
      services: services.map((s) => ({
        ...s,
        image_url: toV1AssetUrl(origin, s.file_url, "/img/default.webp"),
      })),
      categories: categories.map((c) => ({
        ...c,
        image_url: toV1AssetUrl(origin, c.file_url, "/img/default.webp"),
      })),
      clinics: clinics.map((cl) => ({
        ...cl,
        image_url: toV1AssetUrl(origin, cl.file_url, "/img/default.webp"),
      })),
      currency,
    });
  }

  if (routeLower.startsWith("frontend/services/") && method === "GET") {
    const serviceId = Number(route.split("/").pop() || 0);
    if (!serviceId) {
      return v1Error(["Invalid service ID."], 400);
    }

    const matched = await getEnrichedServices({ ids: [serviceId] });
    const service = matched.find((s) => Number(s.id) === serviceId);
    if (!service) {
      return v1Error(["Service not found."], 404);
    }

    const [clinics, doctors, dsmMappings, currency, pricing] = await Promise.all([
      getEnrichedClinics(service.clinic_ids.length > 0 ? { ids: service.clinic_ids } : { limit: 20 }),
      getEnrichedDoctors({ serviceId }),
      DoctorServiceMapping.find({ service_id: serviceId, deleted_at: null })
        .select("doctor_id clinic_id service_id charges is_enable_advance_payment advance_payment_amount")
        .lean<Array<Record<string, unknown>>>(),
      getPrimaryCurrency(),
      calculateServicePricing(serviceId, 0, service.clinic_ids[0] || 1),
    ]);

    return v1Success(["Service details fetched successfully."], {
      service: {
        ...service,
        image_url: toV1AssetUrl(origin, service.file_url, "/img/default.webp"),
      },
      clinics: clinics.map((cl) => ({
        ...cl,
        image_url: toV1AssetUrl(origin, cl.file_url, "/img/default.webp"),
      })),
      doctors: doctors.map((d) => ({
        ...d,
        id: d.doctor_id,
        record_id: d.id,
        image_url: toV1AssetUrl(origin, d.profile_image, "/img/frontend/doctor-img.jpeg"),
      })),
      mappings: dsmMappings.map((m) => ({
        doctor_id: Number(m.doctor_id || 0),
        clinic_id: Number(m.clinic_id || 0),
        service_id: Number(m.service_id || 0),
        charges: Number(m.charges || service.payable_amount || service.charges || 0),
      })),
      pricing,
      currency,
    });
  }

  if (routeLower.startsWith("frontend/doctors/") && method === "GET") {
    const targetId = Number(route.split("/").pop() || 0);
    if (!targetId) {
      return v1Error(["Invalid doctor ID."], 400);
    }

    const allDocs = await getEnrichedDoctors();
    const doc = allDocs.find((d) => Number(d.doctor_id) === targetId || Number(d.id) === targetId);
    if (!doc) {
      return v1Error(["Doctor not found."], 404);
    }

    const docUserId = Number(doc.doctor_id);
    const [services, clinics, dsmMappings, sessions, ratings, currency, weekly] = await Promise.all([
      getEnrichedServices({ doctorId: docUserId }),
      doc.clinic_ids.length > 0 ? getEnrichedClinics({ ids: doc.clinic_ids }) : getEnrichedClinics({ limit: 20 }),
      DoctorServiceMapping.find({ doctor_id: docUserId, deleted_at: null })
        .select("doctor_id clinic_id service_id charges")
        .lean<Array<Record<string, unknown>>>(),
      DoctorSession.find({ doctor_id: docUserId, is_holiday: { $ne: 1 } })
        .sort({ id: 1 })
        .lean<Array<Record<string, unknown>>>(),
      DoctorRating.find({ doctor_id: docUserId })
        .sort({ id: -1 })
        .limit(20)
        .lean<Array<Record<string, unknown>>>(),
      getPrimaryCurrency(),
      fetchDoctorWeeklySchedules(docUserId),
    ]);

    const reviewerIds = Array.from(new Set(ratings.map((r) => Number(r.user_id)).filter(Boolean)));
    const reviewers =
      reviewerIds.length > 0
        ? await User.find({ id: { $in: reviewerIds }, deleted_at: null })
            .select("id first_name last_name")
            .lean<Array<{ id: number; first_name?: string; last_name?: string }>>()
        : [];
    const reviewerMap = new Map(
      reviewers.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim() || "Patient"])
    );

    const servicesWithMapping = services.map((s) => {
      const docMappingsForSvc = dsmMappings.filter((m) => Number(m.service_id) === Number(s.id));
      const mappedClinicIds = Array.from(
        new Set(docMappingsForSvc.map((m) => Number(m.clinic_id)).filter(Boolean))
      );
      const customCharge = docMappingsForSvc[0]?.charges !== undefined ? Number(docMappingsForSvc[0].charges) : null;
      return {
        ...s,
        doctor_charges: customCharge !== null && customCharge > 0 ? customCharge : s.payable_amount,
        doctor_clinic_ids: mappedClinicIds.length > 0 ? mappedClinicIds : doc.clinic_ids,
        image_url: toV1AssetUrl(origin, s.file_url, "/img/default.webp"),
      };
    });

    const defaultServiceId = Number(servicesWithMapping[0]?.id || 0);
    const defaultClinicId = Number(
      servicesWithMapping[0]?.doctor_clinic_ids?.[0] || clinics[0]?.id || 1
    );
    const defaultPricing =
      defaultServiceId > 0
        ? await calculateServicePricing(defaultServiceId, docUserId, defaultClinicId)
        : null;

    return v1Success(["Doctor details fetched successfully."], {
      doctor: {
        ...doc,
        id: docUserId,
        record_id: doc.id,
        name: doc.full_name,
        title: doc.expert || doc.experience || "Specialist",
        qualification: doc.expert || "",
        designation: doc.expert || "Medical Specialist",
        image_url: toV1AssetUrl(origin, doc.profile_image, "/img/frontend/doctor-img.jpeg"),
      },
      services: servicesWithMapping,
      clinics: clinics.map((cl) => ({
        ...cl,
        image_url: toV1AssetUrl(origin, cl.file_url, "/img/default.webp"),
      })),
      mappings: dsmMappings.map((m) => ({
        doctor_id: Number(m.doctor_id || 0),
        clinic_id: Number(m.clinic_id || 0),
        service_id: Number(m.service_id || 0),
        charges: Number(m.charges || 0),
      })),
      sessions: sessions.map((s) => ({
        id: Number(s.id),
        day: String(s.day || ""),
        start_time: String(s.start_time || "09:00"),
        end_time: String(s.end_time || "17:00"),
        clinic_id: Number(s.clinic_id || 0),
      })),
      schedule: weekly.schedule,
      ratings: ratings.map((r) => ({
        id: Number(r.id || 0),
        rating: Number(r.rating || 5),
        review: String(r.review || r.title || ""),
        patient_name: reviewerMap.get(Number(r.user_id || 0)) || "Verified Patient",
        created_at: r.created_at || null,
      })),
      default_service_id: defaultServiceId,
      default_clinic_id: defaultClinicId,
      pricing: defaultPricing,
      currency,
    });
  }

  if (routeLower === "frontend/geocode" && method === "GET") {
    const geoRes = await geocodeRouteGet(req);
    const payload = (await geoRes.json().catch(() => ({ status: false, results: [] }))) as Record<string, unknown>;
    return v1Json(payload, geoRes.status);
  }

  if (routeLower === "frontend/clinics" && method === "GET") {
    const rawLat = sp.get("lat");
    const rawLng = sp.get("lng");
    const latNum = rawLat !== null && rawLat.trim() !== "" ? Number(rawLat) : NaN;
    const lngNum = rawLng !== null && rawLng.trim() !== "" ? Number(rawLng) : NaN;
    const hasGeo =
      Number.isFinite(latNum) &&
      Number.isFinite(lngNum) &&
      latNum >= -90 &&
      latNum <= 90 &&
      lngNum >= -180 &&
      lngNum <= 180;

    const rawRadius = Number(sp.get("radius") || 0);
    const radiusKm = hasGeo && Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : undefined;
    const cityId = Number(sp.get("city_id") || 0) || undefined;
    const stateId = Number(sp.get("state_id") || 0) || undefined;
    const search = sp.get("search")?.trim() || undefined;
    const limit = Number(sp.get("limit") || 0) || undefined;

    const [clinicsRaw, locOpts] = await Promise.all([
      getEnrichedClinics({
        search,
        cityId,
        stateId,
        lat: hasGeo ? latNum : undefined,
        lng: hasGeo ? lngNum : undefined,
        radiusKm,
        limit: !hasGeo ? limit : undefined,
      }),
      getLocationFilterOptions(),
    ]);

    const clinicsLimited = hasGeo && limit && limit > 0 ? clinicsRaw.slice(0, limit) : clinicsRaw;
    return v1Success(["Clinics fetched successfully."], {
      clinics: clinicsLimited.map((c) => ({
        ...c,
        image_url: toV1AssetUrl(origin, c.file_url, "/img/default.webp"),
      })),
      states: locOpts.states,
      cities: locOpts.cities,
      has_geo: hasGeo,
    });
  }

  if (routeLower.startsWith("frontend/clinics/") && method === "GET") {
    const clinicId = Number(route.split("/").pop() || 0);
    if (!clinicId) {
      return v1Error(["Invalid clinic ID."], 400);
    }

    const rawLat = sp.get("lat");
    const rawLng = sp.get("lng");
    const latNum = rawLat !== null && rawLat.trim() !== "" ? Number(rawLat) : NaN;
    const lngNum = rawLng !== null && rawLng.trim() !== "" ? Number(rawLng) : NaN;
    const hasGeo = Number.isFinite(latNum) && Number.isFinite(lngNum);

    const [clinicsRaw, services, doctors, currency] = await Promise.all([
      getEnrichedClinics({ ids: [clinicId], includeDetails: true }),
      getEnrichedServices({ clinicId }),
      getEnrichedDoctors({ clinicId }),
      getPrimaryCurrency(),
    ]);

    const baseClinic = clinicsRaw[0];
    if (!baseClinic) {
      return v1Error(["Clinic not found."], 404);
    }
    const localizedClinic = hasGeo
      ? sortClinicsByDistance([baseClinic], latNum, lngNum)[0]
      : baseClinic;

    return v1Success(["Clinic details fetched successfully."], {
      clinic: {
        ...localizedClinic,
        image_url: toV1AssetUrl(origin, localizedClinic.file_url, "/img/default.webp"),
      },
      services: services.map((s) => ({
        ...s,
        image_url: toV1AssetUrl(origin, s.file_url, "/img/default.webp"),
      })),
      doctors: doctors.map((d) => ({
        ...d,
        id: d.doctor_id,
        record_id: d.id,
        image_url: toV1AssetUrl(origin, d.profile_image, "/img/frontend/doctor-img.jpeg"),
      })),
      currency,
    });
  }

  if (routeLower === "frontend/investigation/list" && method === "GET") {
    const [services, clinics, categories, mappings] = await Promise.all([
      ClinicsService.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
      Clinic.find({ status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      ClinicsCategory.find({ status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      ClinicServiceMapping.find({}).lean<Array<Record<string, unknown>>>(),
    ]);
    const catMap = new Map(categories.map((c) => [Number(c.id), c]));
    const clinicMap = new Map(mappings.map((m) => [Number(m.service_id), Number(m.clinic_id)]));
    const defaultClinicId = clinics[0] ? Number(clinics[0].id) : 1;

    const investigation = services.map((s) => {
      const sid = Number(s.id);
      const cid = clinicMap.get(sid) || defaultClinicId;
      const cat = catMap.get(Number(s.category_id));
      const regPrice = Number(s.charges || 0);
      const offerPrice =
        Number(s.discount) === 1 && Number(s.discount_value || 0) > 0
          ? String(
              s.discount_type === "percentage"
                ? Math.max(0, Math.round(regPrice * (1 - Number(s.discount_value) / 100)))
                : Math.max(0, regPrice - Number(s.discount_value))
            )
          : String(regPrice);
      return {
        id: sid,
        hospital_id: cid,
        name: String(s.name || "Investigation"),
        slug: `inv-${sid}`,
        uuid: `inv-uuid-${sid}`,
        regular_price: String(regPrice),
        offer_price: offerPrice,
        status: Number(s.status ?? 1),
        investigation_category: [
          {
            id: Number(cat?.id || 1),
            name: String(cat?.name || "General Care"),
            slug: String(cat?.slug || "general-care"),
            status: 1,
          },
        ],
      };
    });

    return v1Success(["Investigations fetched successfully."], { investigation });
  }

  // =========================================================================
  // 2. AUTHENTICATION & PASSWORD RECOVERY
  // =========================================================================
  if (routeLower === "login" && method === "POST") {
    const credentials = String(body.credentials || body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!credentials || !password) {
      return v1Error(["Email and password are required."], 422);
    }

    const userDoc = await User.findOne({
      $or: [{ email: credentials }, { username: credentials }, { mobile: credentials }],
      deleted_at: null,
    }).lean<Record<string, unknown>>();

    if (!userDoc || !(await verifyPassword(password, String(userDoc.password || "")))) {
      return v1Error(["Invalid email/username or password."], 401);
    }

    if (Number(userDoc.is_banned || 0) === 1 || Number(userDoc.status ?? 1) === 0) {
      return v1Error(["Your account is suspended or inactive."], 403);
    }

    const uid = Number(userDoc.id);
    const token = await createSanctumApiToken(uid, "DoctorHubMobile");
    const emailVerified = userDoc.email_verified_at ? 1 : 0;
    const twoFactorEnabled = Number(userDoc.is_google_authentication || 0) === 1 ? 1 : 0;

    return v1Success(["User successfully logged in."], {
      token,
      user_info: formatV1UserInfo(userDoc, twoFactorEnabled === 1 ? 0 : 1),
      authorization: {
        status: emailVerified === 1,
        token,
      },
    });
  }

  if (routeLower === "register" && method === "POST") {
    if (settings.mobile_user_registration === "0") {
      return v1Error(["Registration is currently disabled by administrator."], 403);
    }

    const firstname = String(body.firstname || body.first_name || "").trim();
    const lastname = String(body.lastname || body.last_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!firstname || !email || password.length < 6) {
      return v1Error(["First name, valid email, and password (min 6 chars) are required."], 422);
    }

    const existing = await User.findOne({ email, deleted_at: null }).lean();
    if (existing) {
      return v1Error(["An account with this email already exists."], 422);
    }

    const requireEmailOtp = settings.mobile_email_verification === "1";
    const otpCode = generate6DigitOtp();

    const created = await createWithAutoId(User, "users", {
      first_name: firstname,
      last_name: lastname,
      username: email.split("@")[0] + "_" + Math.floor(Math.random() * 900 + 100),
      email,
      mobile: String(body.mobile || ""),
      gender: body.gender ? String(body.gender).toLowerCase() : "",
      address: String(body.address || ""),
      password: await hashPassword(password),
      user_type: "user",
      status: 1,
      otp: requireEmailOtp ? otpCode : null,
      email_verified_at: requireEmailOtp ? null : new Date(),
    });

    const uid = Number(created.id);
    const roleDoc = await Role.findOne({ name: "user" }).lean<{ id: number }>();
    if (roleDoc) {
      await ModelHasRole.create({
        role_id: Number(roleDoc.id),
        model_type: "App\\Models\\User",
        model_id: uid,
      });
    }
    await createWithAutoId(Wallet, "wallets", {
      title: `${firstname} ${lastname}`.trim(),
      user_id: uid,
      amount: 0,
      status: 1,
    });

    const token = await createSanctumApiToken(uid, "DoctorHubMobile");
    if (requireEmailOtp) {
      await sendMailDetailed({
        to: email,
        subject: `${settings.app_name || BRAND_NAME} — Email Verification Code`,
        html: `<p>Hello ${firstname},</p><p>Your verification code is: <strong style="font-size:20px">${otpCode}</strong></p>`,
      }).catch(() => undefined);
    }

    const freshUser = await User.findOne({ id: uid }).lean<Record<string, unknown>>();
    return v1Success(
      [requireEmailOtp ? "Account created. Verification OTP sent to email." : "User successfully registered."],
      {
        token,
        user_info: formatV1UserInfo(freshUser || created, 1),
        authorization: {
          status: !requireEmailOtp,
          token,
        },
      }
    );
  }

  if (routeLower === "password/forgot/find/user" && method === "POST") {
    const credentials = String(body.credentials || body.email || "").trim().toLowerCase();
    const userDoc = await User.findOne({
      $or: [{ email: credentials }, { username: credentials }],
      deleted_at: null,
    }).lean<Record<string, unknown>>();

    if (!userDoc) {
      return v1Error(["User account not found with that email or username."], 404);
    }

    const resetToken = generateOpaqueResetToken();
    const otpCode = generate6DigitOtp();
    await User.updateOne({ id: Number(userDoc.id) }, { $set: { otp: otpCode } });
    await PasswordReset.create({
      email: String(userDoc.email),
      token: resetToken,
      created_at: new Date(),
    });

    await sendMailDetailed({
      to: String(userDoc.email),
      subject: `${settings.app_name || BRAND_NAME} — Password Reset OTP`,
      html: `<p>Your password reset code is: <strong style="font-size:20px">${otpCode}</strong></p>`,
    }).catch(() => undefined);

    return v1Success(["Verification OTP sent to your email address."], {
      token: resetToken,
      wait_time: "01:00",
    });
  }

  if (routeLower === "password/forgot/resend/code" && method === "GET") {
    const tok = String(sp.get("token") || "");
    const rec = await PasswordReset.findOne({ token: tok }).lean<{ email?: string }>();
    if (!rec?.email) return v1Error(["Reset session expired."], 404);
    const otpCode = generate6DigitOtp();
    await User.updateOne({ email: rec.email, deleted_at: null }, { $set: { otp: otpCode } });
    await sendMailDetailed({
      to: rec.email,
      subject: `${settings.app_name || BRAND_NAME} — Resent Reset OTP`,
      html: `<p>Your new password reset code is: <strong>${otpCode}</strong></p>`,
    }).catch(() => undefined);
    return v1Success(["Verification code resent successfully."], {});
  }

  if (routeLower === "password/forgot/verify/code" && method === "POST") {
    const tok = String(body.token || "");
    const code = Number(body.code || 0);
    const rec = await PasswordReset.findOne({ token: tok }).lean<{ email?: string }>();
    if (!rec?.email) return v1Error(["Invalid or expired reset session."], 400);

    const userDoc = await User.findOne({ email: rec.email, deleted_at: null }).lean<{ id: number; otp?: number }>();
    if (!userDoc || Number(userDoc.otp || 0) !== code) {
      return v1Error(["Invalid OTP verification code."], 422);
    }
    return v1Success(["OTP successfully verified."], {});
  }

  if (routeLower === "password/forgot/reset" && method === "POST") {
    const tok = String(body.token || "");
    const password = String(body.password || "");
    const confirm = String(body.password_confirmation || "");
    if (password.length < 6 || password !== confirm) {
      return v1Error(["Passwords must match and be at least 6 characters."], 422);
    }
    const rec = await PasswordReset.findOne({ token: tok }).lean<{ email?: string }>();
    if (!rec?.email) return v1Error(["Reset token is invalid or expired."], 400);

    await User.updateOne(
      { email: rec.email, deleted_at: null },
      { $set: { password: await hashPassword(password), otp: null, updated_at: new Date() } }
    );
    await PasswordReset.deleteMany({ email: rec.email });
    return v1Success(["Password reset successfully! Please sign in."], {});
  }

  if (routeLower === "authorize/mail/verify/code" && method === "POST") {
    const tok = String(body.token || "");
    const code = Number(body.code || 0);
    let user: Awaited<ReturnType<typeof getSessionUser>> = null;
    if (tok && tok.includes("|")) {
      const plain = tok.slice(tok.indexOf("|") + 1);
      const hashed = crypto.createHash("sha256").update(plain).digest("hex");
      const pat = await PersonalAccessToken.findOne({ token: hashed }).lean<{ tokenable_id?: number }>();
      if (pat?.tokenable_id) user = await hydrateAuthUser(Number(pat.tokenable_id));
    }
    if (!user) user = await getSessionUser();
    if (!user) return v1Error(["Unauthorized verification session."], 401);

    const uDoc = await User.findOne({ id: user.id }).lean<{ otp?: number }>();
    if (!uDoc || Number(uDoc.otp || 0) !== code) {
      return v1Error(["Invalid OTP code."], 422);
    }
    await User.updateOne(
      { id: user.id },
      { $set: { email_verified_at: new Date(), otp: null, updated_at: new Date() } }
    );
    clearAuthCache(user.id);
    return v1Success(["Account email verified successfully!"], {});
  }

  if (routeLower === "authorize/mail/resend/code" && method === "GET") {
    const user = await getSessionUser();
    if (!user) return v1Error(["Unauthorized."], 401);
    const otpCode = generate6DigitOtp();
    await User.updateOne({ id: user.id }, { $set: { otp: otpCode } });
    await sendMailDetailed({
      to: user.email,
      subject: `${settings.app_name || BRAND_NAME} — Email Verification Code`,
      html: `<p>Your email verification code is: <strong>${otpCode}</strong></p>`,
    }).catch(() => undefined);
    return v1Success(["Verification code resent to your email."], {});
  }

  // =========================================================================
  // 3. AUTHENTICATED USER ENDPOINTS
  // =========================================================================
  const authUser = await getSessionUser();
  if (!authUser) {
    return v1Error(["Unauthenticated. Please log in again."], 401);
  }

  if (routeLower === "user/logout" && method === "POST") {
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
    if (bearer && bearer.includes("|")) {
      const plain = bearer.slice(bearer.indexOf("|") + 1);
      const hashed = crypto.createHash("sha256").update(plain).digest("hex");
      await PersonalAccessToken.deleteMany({ token: hashed });
    }
    return v1Success(["Logout success!"], {});
  }

  if (routeLower === "authorize/google/2fa/status" && method === "GET") {
    const uDoc = await User.findOne({ id: authUser.id }).lean<Record<string, unknown>>();
    let secret = String(uDoc?.google2fa_secret || "");
    if (!secret) {
      secret = base32RandomSecret();
      await User.updateOne({ id: authUser.id }, { $set: { google2fa_secret: secret } });
    }
    const status = Number(uDoc?.is_google_authentication || 0) === 1 ? 1 : 0;
    const issuer = encodeURIComponent(settings.app_name || BRAND_NAME);
    const label = encodeURIComponent(authUser.email);
    const otpAuth = `otpauth://totp/${issuer}:${label}?secret=${secret}&issuer=${issuer}`;
    return v1Success(["2FA status fetched."], {
      qr_secret: secret,
      qr_code: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpAuth)}`,
      status,
      message:
        status === 1
          ? "Two-factor authentication is currently enabled on your account."
          : "Scan this secret key or QR code in Google Authenticator, then enable 2FA.",
    });
  }

  if (routeLower === "authorize/google/2fa/status/update" && method === "POST") {
    const nextStatus = Number(body.status ?? 0) === 1 ? 1 : 0;
    await User.updateOne(
      { id: authUser.id },
      { $set: { is_google_authentication: nextStatus, updated_at: new Date() } }
    );
    return v1Success(["2FA status updated successfully."], {});
  }

  if (routeLower === "authorize/google/2fa/verify" && method === "POST") {
    const code = String(body.code || "");
    const uDoc = await User.findOne({ id: authUser.id }).lean<{ google2fa_secret?: string }>();
    if (!verifyTotp6Digit(String(uDoc?.google2fa_secret || ""), code)) {
      return v1Error(["Invalid authentication code."], 422);
    }
    return v1Success(["Google 2FA successfully verified!"], {});
  }

  if (routeLower === "user/home" && method === "GET") {
    const [currency, doctors, bookings, services, userMedia] = await Promise.all([
      getPrimaryCurrency(),
      fetchFlutterDoctors(),
      formatFlutterBookingsForUser(authUser.id),
      ClinicsService.find({ status: 1, deleted_at: null }).sort({ id: 1 }).limit(10).lean<Array<Record<string, unknown>>>(),
      getMediaMap("User", [authUser.id]),
    ]);

    const rawAvatar = userMedia.get(authUser.id) || authUser.profile_image || "/img/avatar/avatar.webp";
    const avatarToken = encodeV1AssetRef(rawAvatar, "/img/avatar/avatar.webp");
    const userImageFullUrl = `${origin}/api/v1/asset/${avatarToken}`;

    const healthPackages = services.map((s) => {
      const reg = Number(s.charges || 0);
      const offer =
        Number(s.discount) === 1 && Number(s.discount_value || 0) > 0
          ? s.discount_type === "percentage"
            ? Math.max(0, Math.round(reg * (1 - Number(s.discount_value) / 100)))
            : Math.max(0, reg - Number(s.discount_value))
          : reg;
      return {
        name: String(s.name || "Health Service"),
        description: String(s.description || "Clinical consultation & screening package"),
        title: String(s.name || "Service"),
        offer_price: String(offer),
        status: 1,
      };
    });

    return v1Json({
      message: { success: "Home dashboard data fetched successfully." },
      data: {
        "currency symbol": currency.currency_symbol || "₦",
        "currency code": currency.currency_code || "NGN",
        doctor_image_paths: {
          base_url: origin,
          path_location: "api/v1/asset",
          default_image: "api/v1/asset/" + encodeV1AssetRef("/img/avatar/avatar.webp"),
        },
        user: {
          email: authUser.email,
          mobile: authUser.mobile || "",
          image: avatarToken,
          status: authUser.status ?? 1,
          userImage: userImageFullUrl,
        },
        recent_booking: bookings.recentBookings,
        upcoming_appointment: bookings.upcomingAppointments,
        health_package: healthPackages,
        doctor_list: doctors,
      },
      type: "success",
    });
  }

  if (routeLower === "user/dashboard" && method === "GET") {
    const bookings = await formatFlutterBookingsForUser(authUser.id);
    const txMap = new Map(bookings.txs.map((t) => [Number(t.appointment_id), t]));
    let totalOnline = 0;
    let totalCash = 0;
    let totalAmount = 0;
    let totalServiceBooking = bookings.serviceBookings.length;

    const completeData: number[] = [];
    const monthDay: string[] = [];
    const byDate = new Map<string, number>();

    for (const a of bookings.appts) {
      const aid = Number(a.id);
      const tx = txMap.get(aid);
      const txType = String(tx?.transaction_type || "cash").toLowerCase();
      if (txType === "cash") totalCash++;
      else totalOnline++;
      const amt = Number(a.total_amount || 0);
      totalAmount += amt;
      const d = String(a.appointment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      byDate.set(d, (byDate.get(d) || 0) + 1);
    }

    // Always supply at least 6 points so fl_chart renders smoothly
    const today = new Date();
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(today.getTime() - i * 86400_000);
      const key = dt.toISOString().slice(0, 10);
      monthDay.push(key);
      completeData.push(byDate.get(key) || 0);
    }

    return v1Success(["Dashboard overview fetched successfully."], {
      instructions: {
        transaction_types: ["online", "cash"],
        recent_transactions: { status: "1" },
      },
      chart_data: {
        chart_one_data: { complete_data: completeData },
        month_day: monthDay,
      },
      total_transactions: bookings.appts.length,
      total_online_transactions: totalOnline,
      total_cash_transactions: totalCash,
      total_service_booking: totalServiceBooking,
      total_transactions_amount: totalAmount.toFixed(2),
      profile_image_paths: {
        base_url: origin,
        path_location: "api/v1/asset",
        default_image: "api/v1/asset/" + encodeV1AssetRef("/img/avatar/avatar.webp"),
      },
    });
  }

  if (routeLower === "user/doctor/booking" && method === "GET") {
    const bookings = await formatFlutterBookingsForUser(authUser.id);
    return v1Json({
      message: { success: ["Doctor bookings fetched."] },
      data: { doctorBooking: bookings.doctorBookings },
      type: "success",
    });
  }

  if (routeLower === "user/service/booking" && method === "GET") {
    const bookings = await formatFlutterBookingsForUser(authUser.id);
    return v1Json({
      message: { success: ["Service bookings fetched."] },
      data: { serviceBooking: bookings.serviceBookings },
      type: "success",
    });
  }

  if (routeLower === "user/family-members" && method === "GET") {
    const members = await OtherPatient.find({ user_id: authUser.id, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>();
    return v1Success(["Family members fetched successfully."], {
      members: members.map((m) => ({
        id: Number(m.id),
        first_name: String(m.first_name || ""),
        last_name: String(m.last_name || ""),
        full_name: `${m.first_name || ""} ${m.last_name || ""}`.trim(),
        contactNumber: String(m.contactNumber || ""),
        dob: String(m.dob || ""),
        gender: String(m.gender || "male"),
        relation: String(m.relation || "Other"),
      })),
    });
  }

  if (routeLower === "user/family-members" && method === "POST") {
    const first_name = String(body.first_name || "").trim();
    const last_name = String(body.last_name || "").trim();
    const contactNumber = String(body.contactNumber || body.mobile || "").trim();
    const dob = String(body.dob || "").trim();
    const gender = String(body.gender || "male").toLowerCase();
    const relation = String(body.relation || "Other").trim();
    if (!first_name) {
      return v1Error(["Family member first name is required."], 422);
    }
    const created = await createWithAutoId(OtherPatient, "other_patients", {
      user_id: authUser.id,
      first_name,
      last_name,
      contactNumber,
      dob,
      gender,
      relation,
    });
    return v1Success(["Family member saved successfully."], {
      member: {
        id: Number(created.id),
        first_name,
        last_name,
        full_name: `${first_name} ${last_name}`.trim(),
        contactNumber,
        dob,
        gender,
        relation,
      },
    });
  }

  if (routeLower === "user/doctor/booking/checkout" && method === "POST") {
    const doctorId = Number(body.doctor_id || 0);
    const scheduleId = Number(body.schedule_id || 1);
    const dateStr = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);

    const [dsm, clinic, wallet] = await Promise.all([
      DoctorServiceMapping.findOne({ doctor_id: doctorId, deleted_at: null }).lean<{
        service_id?: number;
        clinic_id?: number;
        charges?: number;
      }>(),
      Clinic.findOne({ status: 1, deleted_at: null }).select("id name").lean<{ id: number; name?: string }>(),
      getOrCreateWallet(authUser.id),
    ]);

    const clinicId = Number(body.clinic_id || body.hospital_id || dsm?.clinic_id || clinic?.id || 1);
    const serviceId = Number(body.service_id || dsm?.service_id || 0);
    const otherPatientId = body.otherpatient_id ? Number(body.otherpatient_id) : null;

    const [serviceDoc, selectedClinicDoc, pricing] = await Promise.all([
      serviceId > 0
        ? ClinicsService.findOne({ id: serviceId, deleted_at: null })
            .select("id name duration_min is_video_consultancy charges")
            .lean<Record<string, unknown>>()
        : null,
      Clinic.findOne({ id: clinicId, deleted_at: null })
        .select("id name")
        .lean<{ id: number; name?: string }>(),
      serviceId > 0 ? calculateServicePricing(serviceId, doctorId, clinicId) : null,
    ]);

    let price = Number(dsm?.charges || serviceDoc?.charges || 5000);
    let discountAmount = 0;
    let totalCharge = 0;
    let payable = price;

    if (pricing && pricing.total_amount > 0) {
      price = pricing.service_price;
      discountAmount = Number(pricing.discount_amount || 0);
      totalCharge = Math.max(
        0,
        Math.round((pricing.total_amount - (pricing.service_price - discountAmount)) * 100) / 100
      );
      payable = pricing.total_amount;
    }

    const slots = await generateAvailableTimeSlots({
      appointmentDate: dateStr,
      clinicId,
      doctorId,
      serviceId: serviceId || undefined,
    });
    const assignedTime = String(body.time || slots.rawSlots[0] || "09:00").slice(0, 5);

    const uuid = uuidv4();
    const draftPayload = {
      user_id: authUser.id,
      doctor_id: doctorId,
      clinic_id: clinicId,
      clinic_name: String(selectedClinicDoc?.name || clinic?.name || "Clinic"),
      service_id: serviceId,
      service_name: String(serviceDoc?.name || "Medical Consultation"),
      duration_min: Number(serviceDoc?.duration_min || 30),
      is_video_consultancy: Number(serviceDoc?.is_video_consultancy || 0),
      schedule_id: scheduleId,
      otherpatient_id: otherPatientId,
      name: String(body.name || authUser.full_name || "Patient"),
      gender: String(body.gender || "male"),
      age: String(body.age || "25"),
      age_type: String(body.age_type || "Year"),
      number: String(body.number || authUser.mobile || ""),
      email: String(body.email || authUser.email),
      date: dateStr,
      time: assignedTime,
      visit_type: String(body.visit_type || "New"),
      message: String(body.message || ""),
      price,
      discount_amount: discountAmount,
      total_charge: totalCharge,
      payable_price: payable,
      exclusive_tax_data: pricing?.exclusive_tax_data || [],
      hospital_id: clinicId,
      slug: `booking-${uuid.slice(0, 8)}`,
      uuid,
    };

    const draftRec = await createWithAutoId(Constant, "constants", {
      type: "mobile_checkout_draft",
      name: uuid,
      value: JSON.stringify(draftPayload),
      status: 1,
    });

    const paymentGateways = await buildFlutterPaymentGateways(origin);
    const defaultAsset = "api/v1/asset/" + encodeV1AssetRef("/img/default.webp");
    const nowIso = new Date().toISOString();

    return v1Success(["Appointment checkout initialized successfully!"], {
      base_ur: origin,
      base_url: origin,
      image_path: "api/v1/asset",
      default_image: defaultAsset,
      uuid,
      wallet_balance: Number(wallet?.amount || 0),
      payment_gateway: paymentGateways,
      booking: {
        id: Number(draftRec.id || 1),
        doctor_id: doctorId,
        schedule_id: scheduleId,
        slug: draftPayload.slug,
        uuid,
        user_id: authUser.id,
        created_at: nowIso,
        updated_at: nowIso,
        data: draftPayload,
      },
    });
  }

  if (routeLower.startsWith("user/cash/payment/submit/") && method === "POST") {
    const uuid = route.split("/").pop() || "";
    const draftDoc = await Constant.findOne({
      type: "mobile_checkout_draft",
      name: uuid,
      deleted_at: null,
    }).lean<{ id: number; value?: string }>();

    if (!draftDoc?.value) {
      return v1Error(["Checkout session expired or not found."], 404);
    }

    const draft = JSON.parse(draftDoc.value) as Record<string, unknown>;
    const payMethod = String(body.payment_method || "cash").toLowerCase() === "wallet" ? "wallet" : "cash";
    const appointmentDate = String(draft.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const appointmentTime = String(draft.time || "09:00").slice(0, 5);

    let serviceId = Number(draft.service_id || 0);
    if (!serviceId) {
      const anySvc = await ClinicsService.findOne({ status: 1, deleted_at: null }).select("id").lean<{ id: number }>();
      serviceId = Number(anySvc?.id || 1);
    }

    const appt = await createWithAutoId(Appointment, "appointments", {
      status: payMethod === "wallet" ? "confirmed" : "pending",
      start_date_time: `${appointmentDate} ${appointmentTime}:00`,
      user_id: authUser.id,
      clinic_id: Number(draft.clinic_id || 1),
      doctor_id: Number(draft.doctor_id || 0),
      service_id: serviceId,
      otherpatient_id: draft.otherpatient_id ? Number(draft.otherpatient_id) : null,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      duration: 30,
      service_price: Number(draft.price || 0),
      service_amount: Number(draft.payable_price || 0),
      total_amount: Number(draft.payable_price || 0),
      appointment_extra_info: String(draft.message || `Mobile booking (${draft.visit_type || "New"})`),
      created_by: authUser.id,
    });

    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: Number(appt.id),
      transaction_type: payMethod,
      total_amount: Number(draft.payable_price || 0),
      payment_status: 0,
    });

    const payRes = await initiatePaymentGateway({
      appointmentId: Number(appt.id),
      userId: authUser.id,
      amount: Number(draft.payable_price || 0),
      method: payMethod,
      customerEmail: String(draft.email || authUser.email),
      customerName: String(draft.name || authUser.full_name),
      customerPhone: String(draft.number || authUser.mobile || ""),
      origin,
    });

    if (!payRes.status) {
      await Appointment.deleteOne({ id: Number(appt.id) });
      await AppointmentTransaction.deleteMany({ appointment_id: Number(appt.id) });
      return v1Error([payRes.message || "Payment could not be completed."], 422);
    }

    await Constant.deleteOne({ id: draftDoc.id });
    return v1Success([
      payMethod === "wallet"
        ? "Appointment confirmed and paid from wallet!"
        : "Appointment confirmed! Pay cash at the clinic reception.",
    ], {
      appointment_id: Number(appt.id),
      transaction_id: payRes.transactionId,
    });
  }

  if (routeLower.startsWith("user/automatic/submit/") && method === "POST") {
    const uuid = route.split("/").pop() || "";
    const draftDoc = await Constant.findOne({
      type: "mobile_checkout_draft",
      name: uuid,
      deleted_at: null,
    }).lean<{ id: number; value?: string }>();

    if (!draftDoc?.value) {
      return v1Error(["Checkout session expired or not found."], 404);
    }

    const draft = JSON.parse(draftDoc.value) as Record<string, unknown>;
    const rawAlias = String(body.currency || body.gateway || "").trim().toLowerCase();
    const gatewayKey = rawAlias.includes("-") ? rawAlias.split("-")[0] : rawAlias;
    const platform = String(body.platform || "").toLowerCase() === "web" ? "web" : "app";

    const resolvedGateway = await resolveActiveBookingPaymentGateway(gatewayKey || null, {
      includeCash: false,
      includeWallet: true,
    });
    if (!resolvedGateway.ok) {
      return v1Error([resolvedGateway.message], 422);
    }

    const appointmentDate = String(draft.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const appointmentTime = String(draft.time || "09:00").slice(0, 5);
    let serviceId = Number(draft.service_id || 0);
    if (!serviceId) {
      const anySvc = await ClinicsService.findOne({ status: 1, deleted_at: null }).select("id").lean<{ id: number }>();
      serviceId = Number(anySvc?.id || 1);
    }

    const appt = await createWithAutoId(Appointment, "appointments", {
      status: "pending",
      start_date_time: `${appointmentDate} ${appointmentTime}:00`,
      user_id: authUser.id,
      clinic_id: Number(draft.clinic_id || 1),
      doctor_id: Number(draft.doctor_id || 0),
      service_id: serviceId,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      duration: 30,
      service_price: Number(draft.price || 0),
      service_amount: Number(draft.payable_price || 0),
      total_amount: Number(draft.payable_price || 0),
      appointment_extra_info: String(draft.message || `Mobile booking (${draft.visit_type || "New"})`),
      created_by: authUser.id,
    });

    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: Number(appt.id),
      transaction_type: resolvedGateway.gateway.id.toLowerCase(),
      total_amount: Number(draft.payable_price || 0),
      payment_status: 0,
    });

    const payRes = await initiatePaymentGateway({
      appointmentId: Number(appt.id),
      userId: authUser.id,
      amount: Number(draft.payable_price || 0),
      method: resolvedGateway.gateway.id,
      customerEmail: String(draft.email || authUser.email),
      customerName: String(draft.name || authUser.full_name),
      customerPhone: String(draft.number || authUser.mobile || ""),
      origin,
      returnTo: platform === "web" ? "mobile_app_web" : "mobile_app",
    });

    if (!payRes.status) {
      return v1Error([payRes.message || "Payment gateway initialization failed."], 422);
    }

    await Constant.deleteOne({ id: draftDoc.id });
    const redirectUrl =
      payRes.redirectUrl ||
      `${origin}/api/v1/payment/complete?status=success&trx=${encodeURIComponent(
        payRes.transactionId || `TX-${appt.id}`
      )}&appointment_id=${appt.id}&platform=${platform}`;

    return v1Success(["Payment session ready."], {
      redirect_url: redirectUrl,
    });
  }

  if (routeLower === "user/home/service/list" && method === "GET") {
    const [services, clinics, mappings] = await Promise.all([
      ClinicsService.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
      Clinic.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
      ClinicServiceMapping.find({}).lean<Array<Record<string, unknown>>>(),
    ]);
    const clinicMap = new Map(clinics.map((c) => [Number(c.id), c]));
    const clinicIdsBySvc = new Map<number, number[]>();
    for (const m of mappings) {
      const sid = Number(m.service_id);
      const cid = Number(m.clinic_id);
      if (!sid || !cid) continue;
      const arr = clinicIdsBySvc.get(sid) || [];
      if (!arr.includes(cid)) arr.push(cid);
      clinicIdsBySvc.set(sid, arr);
    }
    const allClinicIds = clinics.map((c) => Number(c.id)).filter(Boolean);
    const fallbackClinicIds = allClinicIds.length ? allClinicIds : [1];
    const defaultClinic = clinics[0];

    const homeService: Array<Record<string, unknown>> = [];
    for (const s of services) {
      const sid = Number(s.id);
      const mapped = clinicIdsBySvc.get(sid);
      const targetCids = mapped && mapped.length > 0 ? mapped : fallbackClinicIds;
      for (const cid of targetCids) {
        const cl = clinicMap.get(cid) || defaultClinic;
        homeService.push({
          id: sid,
          name: String(s.name || "Home Service"),
          hospital_id: cid,
          hospital_name: String(cl?.name || BRAND_NAME),
          hospital_address: String(cl?.address || ""),
          price: String(Number(s.charges || 0)),
        });
      }
    }

    return v1Success(["Home services fetched successfully."], { homeService });
  }

  if (routeLower === "user/service/booking/checkout" && method === "POST") {
    const hospitalId = Number(body.hospital_id || 1);
    const doctorId = Number(body.doctor_id || 0);
    const rawInvs = Array.isArray(body.investigations)
      ? body.investigations.map(Number).filter(Boolean)
      : [];
    const selectedSvcs = rawInvs.length
      ? await ClinicsService.find({ id: { $in: rawInvs }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
      : await ClinicsService.find({ status: 1, deleted_at: null }).limit(1).lean<Array<Record<string, unknown>>>();

    let totalPrice = 0;
    let totalCharge = 0;
    let payableTotal = 0;
    for (const s of selectedSvcs) {
      const p = await calculateServicePricing(Number(s.id), doctorId, hospitalId);
      totalPrice += p.service_price > 0 ? p.service_price : Number(s.charges || 0);
      payableTotal += p.total_amount > 0 ? p.total_amount : Number(s.charges || 0);
    }
    if (payableTotal <= 0) {
      totalPrice = Math.round(selectedSvcs.reduce((acc, s) => acc + Number(s.charges || 0), 0) || 5000);
      payableTotal = totalPrice;
    }
    totalCharge = Math.max(0, Math.round((payableTotal - totalPrice) * 100) / 100);
    const price = Math.round(payableTotal);

    const [paymentGateways, wallet] = await Promise.all([
      buildFlutterPaymentGateways(origin),
      getOrCreateWallet(authUser.id),
    ]);
    const defaultAsset = "api/v1/asset/" + encodeV1AssetRef("/img/default.webp");
    const uuid = uuidv4();
    const dateStr = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);

    const payload = {
      name: String(body.name || authUser.full_name || "Patient"),
      hospital_id: hospitalId,
      doctor_id: doctorId,
      otherpatient_id: body.otherpatient_id ? Number(body.otherpatient_id) : null,
      service_mode: String(body.service_mode || "Home Visit"),
      gender: String(body.gender || "male"),
      age: String(body.age || "25"),
      shift: String(body.shift || "Morning Shift"),
      time: String(body.time || "10:30 AM"),
      age_type: String(body.age_type || "Year"),
      number: String(body.number || authUser.mobile || ""),
      email: String(body.email || authUser.email),
      address: String(body.address || ""),
      date: dateStr,
      investigations: rawInvs.length ? rawInvs : selectedSvcs.map((s) => Number(s.id)).filter(Boolean),
      message: String(body.message || ""),
      service_price: Math.round(totalPrice),
      total_charge: totalCharge,
      price,
      user_id: authUser.id,
      slug: `svc-${uuid.slice(0, 8)}`,
      uuid,
    };

    await createWithAutoId(Constant, "constants", {
      type: "mobile_service_draft",
      name: uuid,
      value: JSON.stringify(payload),
      status: 1,
    });

    return v1Success(["Home service checkout prepared."], {
      base_url: origin,
      image_path: "api/v1/asset",
      default_image: defaultAsset,
      wallet_balance: Number(wallet?.amount || 0),
      payment_gateway: paymentGateways,
      uuid,
      slug: payload.slug,
      data: payload,
    });
  }

  if (routeLower.startsWith("user/service/booking/confirm/") && method === "POST") {
    const uuid = route.split("/").pop() || "";
    const draftDoc = await Constant.findOne({
      type: "mobile_service_draft",
      name: uuid,
      deleted_at: null,
    }).lean<{ id: number; value?: string }>();

    if (!draftDoc?.value) {
      return v1Error(["Service checkout session expired or not found."], 404);
    }

    const draft = JSON.parse(draftDoc.value) as Record<string, unknown>;
    const invs = Array.isArray(draft.investigations) ? (draft.investigations as number[]) : [];
    const primarySvcId = Number(invs[0] || 1);
    const clinicId = Number(draft.hospital_id || 1);
    const docMap = await DoctorServiceMapping.findOne({ service_id: primarySvcId, deleted_at: null }).lean<{
      doctor_id?: number;
    }>();
    const doctorId = Number(draft.doctor_id || docMap?.doctor_id || 0);
    const dateStr = String(draft.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const timeStr = String(draft.time || "10:30").slice(0, 12);

    const requestedMethod = String(body.payment_method || "cash").toLowerCase();
    let gatewayKey = requestedMethod;
    const isOnline = requestedMethod === "automatic" || Boolean(body.currency);
    if (isOnline) {
      const rawAlias = String(body.currency || body.gateway || "").trim().toLowerCase();
      gatewayKey = rawAlias.includes("-") ? rawAlias.split("-")[0] : (rawAlias || requestedMethod);
      const resolvedGateway = await resolveActiveBookingPaymentGateway(gatewayKey || null, {
        includeCash: false,
        includeWallet: true,
      });
      if (!resolvedGateway.ok) {
        return v1Error([resolvedGateway.message], 422);
      }
      gatewayKey = resolvedGateway.gateway.id.toLowerCase();
    } else if (requestedMethod !== "wallet") {
      gatewayKey = "cash";
    }

    const platform = String(body.platform || "").toLowerCase() === "web" ? "web" : "app";
    const addrPart = draft.address ? ` | Address: ${draft.address}` : "";
    const modeTag = String(draft.service_mode || "Home Visit") === "Clinic Visit" ? "[CLINIC_SERVICE]" : "[HOME_SERVICE]";
    const appt = await createWithAutoId(Appointment, "appointments", {
      status: gatewayKey === "wallet" ? "confirmed" : "pending",
      start_date_time: `${dateStr} ${timeStr}`,
      user_id: authUser.id,
      clinic_id: clinicId,
      doctor_id: doctorId,
      service_id: primarySvcId,
      otherpatient_id: draft.otherpatient_id ? Number(draft.otherpatient_id) : null,
      appointment_date: dateStr,
      appointment_time: timeStr,
      duration: 30,
      service_price: Number(draft.service_price || draft.price || 0),
      service_amount: Number(draft.price || 0),
      total_amount: Number(draft.price || 0),
      appointment_extra_info: `${modeTag} Shift: ${draft.shift || "Morning"}${addrPart}${draft.message ? ` — ${draft.message}` : ""}`,
      created_by: authUser.id,
    });

    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: Number(appt.id),
      transaction_type: gatewayKey,
      external_transaction_id: `SVC-${appt.id}-${Date.now()}`,
      total_amount: Number(draft.price || 0),
      payment_status: 0,
    });

    const payRes = await initiatePaymentGateway({
      appointmentId: Number(appt.id),
      userId: authUser.id,
      amount: Number(draft.price || 0),
      method: gatewayKey,
      customerEmail: String(draft.email || authUser.email),
      customerName: String(draft.name || authUser.full_name),
      customerPhone: String(draft.number || authUser.mobile || ""),
      origin,
      returnTo: platform === "web" ? "mobile_app_web" : "mobile_app",
    });

    if (!payRes.status) {
      await Appointment.deleteOne({ id: Number(appt.id) });
      await AppointmentTransaction.deleteMany({ appointment_id: Number(appt.id) });
      return v1Error([payRes.message || "Payment could not be completed."], 422);
    }

    await dispatchNotification({
      type: "new_appointment",
      includeTemplateRoles: true,
      recipientUserIds: [authUser.id, doctorId].filter(Boolean),
      variables: {
        id: Number(appt.id),
        appointment_id: Number(appt.id),
        user_id: authUser.id,
        user_name: String(draft.name || authUser.full_name),
        clinic_id: clinicId,
        service_id: primarySvcId,
        appointment_date: dateStr,
        appointment_time: timeStr,
      },
    }).catch(() => undefined);

    await Constant.deleteOne({ id: draftDoc.id });
    if (isOnline && payRes.redirectUrl) {
      return v1Success(["Payment session ready."], {
        appointment_id: Number(appt.id),
        redirect_url: payRes.redirectUrl,
      });
    }
    return v1Success([
      gatewayKey === "wallet"
        ? "Service booking confirmed and paid from wallet!"
        : "Service booking confirmed successfully!",
    ], {
      appointment_id: Number(appt.id),
      transaction_id: payRes.transactionId,
    });
  }

  if (routeLower === "user/profile/info" && method === "GET") {
    const [uDoc, countries, userMedia] = await Promise.all([
      User.findOne({ id: authUser.id }).lean<Record<string, unknown>>(),
      Country.find({ deleted_at: null }).sort({ name: 1 }).limit(250).lean<Array<Record<string, unknown>>>(),
      getMediaMap("User", [authUser.id]),
    ]);

    const userCountry = countries.find((c) => Number(c.id) === Number(uDoc?.country || 0));
    const avatarRaw = userMedia.get(authUser.id) || String(uDoc?.avatar || "");
    const avatarToken = avatarRaw ? encodeV1AssetRef(avatarRaw, "/img/avatar/avatar.webp") : "";

    return v1Success(["Profile fetched successfully."], {
      user_info: {
        id: authUser.id,
        firstname: String(uDoc?.first_name || authUser.first_name || ""),
        lastname: String(uDoc?.last_name || authUser.last_name || ""),
        username: String(uDoc?.username || authUser.email.split("@")[0]),
        email: String(uDoc?.email || authUser.email),
        mobile_code: String(uDoc?.mobile_code || (userCountry?.dial_code ? `+${userCountry.dial_code}` : "")),
        mobile: String(uDoc?.mobile || ""),
        image: avatarToken,
        country: String(userCountry?.name || ""),
        city: String(uDoc?.city_name || ""),
        state: String(uDoc?.state_name || ""),
        postal_code: String(uDoc?.pincode || ""),
        address: String(uDoc?.address || ""),
      },
      image_paths: {
        base_url: origin,
        path_location: "api/v1/asset",
        default_image: "api/v1/asset/" + encodeV1AssetRef("/img/avatar/avatar.webp"),
      },
      countries: countries.map((c) => ({
        id: Number(c.id),
        name: String(c.name || ""),
        mobile_code: c.dial_code ? `+${c.dial_code}` : "+234",
        currency_name: String(c.currency_name || "Naira"),
        currency_code: String(c.currency_code || "NGN"),
        currency_symbol: String(c.symbol || "₦"),
      })),
    });
  }

  if (routeLower === "user/profile/info/update" && method === "POST") {
    const patch: Record<string, unknown> = {
      updated_at: new Date(),
    };
    if (body.firstname) patch.first_name = String(body.firstname).trim();
    if (body.lastname) patch.last_name = String(body.lastname).trim();
    if (body.mobile !== undefined) patch.mobile = String(body.mobile);
    if (body.mobile_code !== undefined) patch.mobile_code = String(body.mobile_code);
    if (body.address !== undefined) patch.address = String(body.address);
    if (body.postal_code !== undefined) patch.pincode = String(body.postal_code);

    if (body.country) {
      const c = await Country.findOne({ name: String(body.country) }).lean<{ id: number }>();
      if (c?.id) patch.country = Number(c.id);
    }

    const fileEntry = formData?.get("image");
    if (fileEntry instanceof File && fileEntry.size > 0) {
      const buf = Buffer.from(await fileEntry.arrayBuffer());
      const uploaded = await uploadToR2({
        buffer: buf,
        originalName: fileEntry.name || "avatar.jpg",
        mimeType: fileEntry.type || "image/jpeg",
        folder: "avatars",
      }).catch(() => null);
      if (uploaded?.url) {
        patch.avatar = uploaded.url;
      }
    }

    await User.updateOne({ id: authUser.id }, { $set: patch });
    clearAuthCache(authUser.id);
    return v1Success(["Profile updated successfully!"], {});
  }

  if (routeLower === "user/profile/password/update" && method === "POST") {
    const currentPwd = String(body.current_password || "");
    const nextPwd = String(body.password || "");
    const confirmPwd = String(body.password_confirmation || "");

    const dbUser = await User.findOne({ id: authUser.id }).lean<{ password?: string }>();
    if (!(await verifyPassword(currentPwd, String(dbUser?.password || "")))) {
      return v1Error(["Current password didn't match."], 422);
    }
    if (nextPwd.length < 6 || nextPwd !== confirmPwd) {
      return v1Error(["New password and confirmation must match (min 6 chars)."], 422);
    }

    await User.updateOne(
      { id: authUser.id },
      { $set: { password: await hashPassword(nextPwd), updated_at: new Date() } }
    );
    return v1Success(["Password successfully updated!"], {});
  }

  if (routeLower === "user/profile/delete/account" && method === "POST") {
    await User.updateOne(
      { id: authUser.id },
      { $set: { deleted_at: new Date(), status: 0, updated_at: new Date() } }
    );
    await PersonalAccessToken.deleteMany({ tokenable_id: authUser.id });
    clearAuthCache(authUser.id);
    return v1Success(["Account deleted successfully."], {});
  }

  if (routeLower === "user/notifications" && method === "GET") {
    const rows = await Notification.find({ notifiable_id: authUser.id })
      .sort({ created_at: -1 })
      .limit(50)
      .lean<Array<Record<string, unknown>>>();

    const notificationData = rows.map((r) => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = typeof r.data === "string" ? JSON.parse(r.data) : ((r.data as Record<string, unknown>) || {});
      } catch {
        parsed = {};
      }
      const d = (parsed.data as Record<string, unknown>) || parsed;
      const dateStr = String(d.appointment_date || "").slice(0, 10) || isoOrDate(r.created_at);
      return {
        message: {
          title: String(parsed.subject || d.subject || d.notification_type || "Appointment Update"),
          hospital: String(d.clinic_name || d.doctor_name || BRAND_NAME),
          doctor: String(d.doctor_name || BRAND_NAME),
          date: dateStr,
          success: String(
            d.notification_message ||
              d.message ||
              parsed.message ||
              "Notification alert from MedicsOnline"
          ),
        },
        created_at: isoOrNowStr(r.created_at),
        updated_at: isoOrNowStr(r.updated_at || r.created_at),
      };
    });

    return v1Json({
      message: { success: ["Notifications fetched successfully."] },
      data: { notification_data: notificationData },
      type: "success",
    });
  }

  return v1Error([`Endpoint /api/v1/${route} not found.`], 404);
}

function isoOrDate(d: unknown): string {
  if (d instanceof Date && !isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function isoOrNowStr(d: unknown): string {
  if (d instanceof Date && !isNaN(d.getTime())) return d.toISOString();
  if (typeof d === "string" && !isNaN(Date.parse(d))) return new Date(d).toISOString();
  return new Date().toISOString();
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  return handleV1Request(req, ctx);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  return handleV1Request(req, ctx);
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  return handleV1Request(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  return handleV1Request(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  return handleV1Request(req, ctx);
}
