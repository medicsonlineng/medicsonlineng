import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import { getMediaMap } from "@/lib/media";
import { resolvePublicAssetUrl } from "@/lib/r2";
import {
  getApprovedPaymentGateways,
  getPrimaryCurrency,
  getSettingsMap,
  resolveRequestOrigin,
  BRAND_NAME,
} from "@/lib/settings";
import { AVAILABLE_LOCALES } from "@/lib/i18n-shared";
import { MOBILE_TRANSLATIONS } from "@/lib/mobile-translations";
import {
  AppOnboardScreen,
  Appointment,
  AppointmentTransaction,
  Clinic,
  ClinicSession,
  ClinicsCategory,
  ClinicsService,
  ClinicServiceMapping,
  Country,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  DoctorSession,
  Language,
  Slider,
  User,
  UserProfile,
  createWithAutoId,
} from "@/models";

export const V1_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, X-Requested-With, Origin",
  "Access-Control-Max-Age": "86400",
};

export function v1Json(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): NextResponse {
  return NextResponse.json(payload, {
    status,
    headers: {
      ...V1_CORS_HEADERS,
      ...(extraHeaders || {}),
    },
  });
}

export function v1Success(
  messages: string | string[],
  data: unknown = {},
  status = 200
) {
  const list = Array.isArray(messages) ? messages : [messages];
  return v1Json(
    {
      message: { success: list },
      data,
      type: "success",
    },
    status
  );
}

export function v1Error(
  errors: string | string[],
  status = 400,
  data: unknown = null
) {
  const list = Array.isArray(errors) ? errors : [errors];
  return v1Json(
    {
      message: { error: list },
      ...(data !== null ? { data } : {}),
      type: "error",
    },
    status
  );
}

export function encodeV1AssetRef(rawUrl?: string | null, fallback = "/img/default.webp"): string {
  const val = String(rawUrl || "").trim() || fallback;
  const resolved = /^https?:\/\//i.test(val)
    ? resolvePublicAssetUrl(val)
    : val.startsWith("/")
    ? val
    : `/${val}`;
  return `b64_${Buffer.from(resolved, "utf8").toString("base64url")}`;
}

export function decodeV1AssetRef(segments: string[]): string | null {
  if (!segments.length) return null;
  const joined = segments.join("/");
  if (segments.length === 1 && segments[0].startsWith("b64_")) {
    try {
      return Buffer.from(segments[0].slice(4), "base64url").toString("utf8");
    } catch {
      return null;
    }
  }
  return joined.startsWith("/") ? joined : `/${joined}`;
}

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export async function serveV1Asset(segments: string[]): Promise<NextResponse> {
  const target = decodeV1AssetRef(segments);
  if (!target) {
    return new NextResponse("Not found", { status: 404, headers: V1_CORS_HEADERS });
  }

  if (/^https?:\/\//i.test(target)) {
    try {
      const upstream = await fetch(target, { cache: "force-cache" });
      if (!upstream.ok) {
        // Fallback to local default image if remote asset is unreachable
        const fbPath = path.join(process.cwd(), "public", "img", "default.webp");
        if (fs.existsSync(fbPath)) {
          const buf = fs.readFileSync(fbPath);
          return new NextResponse(buf, {
            status: 200,
            headers: {
              ...V1_CORS_HEADERS,
              "Content-Type": "image/webp",
              "Cache-Control": "public, max-age=3600",
            },
          });
        }
        return new NextResponse("Upstream error", { status: 404, headers: V1_CORS_HEADERS });
      }
      const arr = await upstream.arrayBuffer();
      const ct = upstream.headers.get("content-type") || "image/png";
      return new NextResponse(Buffer.from(arr), {
        status: 200,
        headers: {
          ...V1_CORS_HEADERS,
          "Content-Type": ct,
          "Cache-Control": "public, max-age=86400",
        },
      });
    } catch {
      return new NextResponse("Asset fetch error", { status: 404, headers: V1_CORS_HEADERS });
    }
  }

  const publicRoot = path.resolve(process.cwd(), "public");
  const cleanRel = target.replace(/^\/+/, "").replace(/\.\./g, "");
  const absPath = path.resolve(publicRoot, cleanRel);
  if (!absPath.startsWith(publicRoot) || !fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    const fbPath = path.join(publicRoot, "img", "default.webp");
    if (fs.existsSync(fbPath)) {
      return new NextResponse(fs.readFileSync(fbPath), {
        status: 200,
        headers: {
          ...V1_CORS_HEADERS,
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
    return new NextResponse("Not found", { status: 404, headers: V1_CORS_HEADERS });
  }

  const ext = path.extname(absPath).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
  const fileBuf = fs.readFileSync(absPath);
  return new NextResponse(fileBuf, {
    status: 200,
    headers: {
      ...V1_CORS_HEADERS,
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400",
    },
  });
}

export async function ensureDefaultOnboardScreens(): Promise<Array<Record<string, unknown>>> {
  await connectDB();
  let rows = await AppOnboardScreen.find({ deleted_at: null, status: 1 })
    .sort({ sort_order: 1, id: 1 })
    .lean<Array<Record<string, unknown>>>();

  const totalAny = await AppOnboardScreen.countDocuments({ deleted_at: null });
  if (totalAny === 0) {
    const defaults = [
      {
        title: "Find Trusted Doctors Easily",
        sub_title:
          "Browse verified specialists across partner hospitals and book appointments in seconds.",
        image: "/img/frontend/banner.jpg",
        file_url: "/img/frontend/banner.jpg",
        type: "USER",
        sort_order: 1,
        status: 1,
      },
      {
        title: "Book Clinic Visits & Home Care",
        sub_title:
          "Schedule in-person consultations, lab investigations, or convenient home service visits.",
        image: "/img/frontend/services-1.jpg",
        file_url: "/img/frontend/services-1.jpg",
        type: "USER",
        sort_order: 2,
        status: 1,
      },
      {
        title: "Track Appointments & Records",
        sub_title:
          "Receive instant booking confirmations, live video consult links, and payment receipts.",
        image: "/img/frontend/clinics-1.jpg",
        file_url: "/img/frontend/clinics-1.jpg",
        type: "USER",
        sort_order: 3,
        status: 1,
      },
    ];
    for (const item of defaults) {
      await createWithAutoId(AppOnboardScreen, "app_onboard_screens", item);
    }
    rows = await AppOnboardScreen.find({ deleted_at: null, status: 1 })
      .sort({ sort_order: 1, id: 1 })
      .lean<Array<Record<string, unknown>>>();
  }
  return rows;
}

export async function getMobileLanguagesPayload() {
  await connectDB();
  const overrides = await Language.find({ deleted_at: null })
    .lean<Array<{ language?: string; file?: string; key?: string; value?: string }>>();

  const overrideMap = new Map<string, Record<string, string>>();
  for (const ov of overrides) {
    const code = String(ov.language || "en").toLowerCase().slice(0, 2);
    if (!ov.key) continue;
    const bag = overrideMap.get(code) || {};
    bag[ov.key] = String(ov.value || "");
    overrideMap.set(code, bag);
  }

  const baseEn = {
    ...MOBILE_TRANSLATIONS.en,
    appLFees: "Fees",
    appLGateway: "Gateway",
    appLTwoFaVerification: "2FA Verification",
    appLsearchForBranch: "Search for Branch",
    appLEnable2faTo: "Enable 2FA to protect your account",
    appLNotAvailable: "Not Available",
    ...(overrideMap.get("en") || {}),
  };

  return Object.entries(AVAILABLE_LOCALES).map(([code, meta]) => {
    const preset = MOBILE_TRANSLATIONS[code] || {};
    const merged: Record<string, string> = {
      ...baseEn,
      ...preset,
      ...(overrideMap.get(code) || {}),
    };
    return {
      name: meta.title,
      code,
      dir: meta.dir,
      status: true,
      translate_key_values: merged,
    };
  });
}

export function buildV1MaintenanceResponse(
  settings: Record<string, string>,
  origin: string
): NextResponse | null {
  if (settings.maintenance_mode !== "1") return null;
  const imgRef = encodeV1AssetRef(
    settings.maintenance_image || "/img/frontend/search-not-found.png"
  );
  const title = settings.maintenance_title || `${settings.app_name || BRAND_NAME} is Under Maintenance`;
  const details =
    settings.maintenance_details ||
    "We are performing scheduled upgrades to improve your experience. Please check back shortly.";
  return v1Error([title], 503, {
    base_url: origin,
    image_path: "api/v1/asset",
    image: imgRef,
    status: true,
    title,
    details,
  });
}

function isoOrNow(d: unknown): string {
  if (d instanceof Date && !isNaN(d.getTime())) return d.toISOString();
  if (typeof d === "string" && d.trim()) {
    const parsed = new Date(d);
    if (!isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

export function formatV1UserInfo(
  u: Record<string, unknown>,
  twoFactorVerified = 1
) {
  const first = String(u.first_name || "Patient");
  const last = String(u.last_name || "");
  const full = `${first} ${last}`.trim();
  const id = Number(u.id || 0);
  const mobile = String(u.mobile || "");
  const mobileCode = String(u.mobile_code || "");
  return {
    id,
    firstname: first,
    lastname: last,
    fullname: full,
    username: String(u.username || String(u.email || `user_${id}`).split("@")[0]),
    email: String(u.email || ""),
    mobile_code: mobileCode,
    mobile,
    full_mobile: mobileCode && mobile ? `${mobileCode}${mobile}` : mobile,
    address: String(u.address || ""),
    gender: String(u.gender || ""),
    date_of_birth: String(u.date_of_birth || ""),
    email_verified: u.email_verified_at ? 1 : 0,
    kyc_verified: 1,
    two_factor_verified: twoFactorVerified,
    two_factor_status: Number(u.is_google_authentication || 0) === 1 ? 1 : 0,
    two_factor_secret: u.google2fa_secret ? String(u.google2fa_secret) : null,
  };
}

export async function buildFlutterHospitalBranchDepartmentData(origin: string) {
  await connectDB();
  const [clinics, cats, mappings, clinMedia] = await Promise.all([
    Clinic.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    ClinicsCategory.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    ClinicServiceMapping.find({}).lean<Array<Record<string, unknown>>>(),
    Promise.resolve(new Map<number, string>()),
  ]);

  const clinicIds = clinics.map((c) => Number(c.id));
  const svcIds = Array.from(new Set(mappings.map((m) => Number(m.service_id)).filter(Boolean)));
  const svcs = svcIds.length
    ? await ClinicsService.find({ id: { $in: svcIds }, status: 1, deleted_at: null })
        .select("id category_id")
        .lean<Array<{ id: number; category_id?: number }>>()
    : [];
  const svcCatMap = new Map(svcs.map((s) => [Number(s.id), Number(s.category_id || 0)]));
  const media = clinicIds.length ? await getMediaMap("Clinic", clinicIds, "file_url") : clinMedia;

  const fallbackDepts = cats.map((cat) => ({
    id: Number(cat.id),
    hospital_id: clinics[0] ? Number(clinics[0].id) : 1,
    name: String(cat.name || "General Medicine"),
    uuid: `dept-${cat.id}`,
    slug: String(cat.slug || `dept-${cat.id}`),
    status: 1,
    created_at: isoOrNow(cat.created_at),
    updated_at: isoOrNow(cat.updated_at),
    description: String(cat.description || ""),
  }));

  const hospitals = clinics.map((c) => {
    const cid = Number(c.id);
    const imgUrl = media.get(cid) || "/img/default.webp";
    const statusLabel = Number(c.status) === 1 ? "Active" : "Inactive";
    return {
      id: cid,
      hospital_name: String(c.name || "Clinic"),
      username: String(c.slug || `clinic-${cid}`),
      email: String(c.email || "clinic@medicsonline.ng"),
      mobile_code: "",
      mobile: String(c.contact_number || ""),
      full_mobile: String(c.contact_number || ""),
      referral_id: null,
      image: encodeV1AssetRef(imgUrl),
      status: Number(c.status ?? 1),
      address: String(c.address || ""),
      email_verified: 1,
      sms_verified: 1,
      kyc_verified: 1,
      ver_code: null,
      ver_code_send_at: null,
      two_factor_verified: 1,
      two_factor_status: 0,
      two_factor_secret: null,
      email_verified_at: isoOrNow(c.created_at),
      deleted_at: null,
      created_at: isoOrNow(c.created_at),
      updated_at: isoOrNow(c.updated_at),
      fullname: String(c.name || "Clinic"),
      stringStatus: { class: Number(c.status) === 1 ? "badge--success" : "badge--danger", value: statusLabel },
      lastLogin: "Active",
      kycStringStatus: { class: "badge--success", value: "Verified" },
      // Extra fields useful for home/service booking UI
      origin_url: origin,
    };
  });

  // One Main Branch per Clinic, populated with categories offered at that clinic (or all active categories)
  const branches = clinics.map((c) => {
    const cid = Number(c.id);
    const catIdsForClinic = new Set<number>();
    for (const m of mappings) {
      if (Number(m.clinic_id) === cid) {
        const catId = svcCatMap.get(Number(m.service_id)) || 0;
        if (catId) catIdsForClinic.add(catId);
      }
    }
    const matchedCats =
      catIdsForClinic.size > 0 ? cats.filter((cat) => catIdsForClinic.has(Number(cat.id))) : cats;
    const departments =
      matchedCats.length > 0
        ? matchedCats.map((cat) => ({
            id: Number(cat.id),
            hospital_id: cid,
            name: String(cat.name || "General"),
            uuid: `dept-${cid}-${cat.id}`,
            slug: String(cat.slug || `dept-${cat.id}`),
            status: 1,
            created_at: isoOrNow(cat.created_at),
            updated_at: isoOrNow(cat.updated_at),
            description: String(cat.description || ""),
          }))
        : fallbackDepts.map((d) => ({ ...d, hospital_id: cid }));

    return {
      id: cid, // Branch ID equals Clinic ID so Doctor filtering stays 1:1
      hospital_id: cid,
      name: String(c.address ? `${c.name} — Main Branch` : c.name || "Main Branch"),
      uuid: `branch-${cid}`,
      slug: String(c.slug || `branch-${cid}`),
      status: Number(c.status ?? 1),
      created_at: isoOrNow(c.created_at),
      updated_at: isoOrNow(c.updated_at),
      departments,
      description: String(c.description || c.address || ""),
    };
  });

  return { hospitals, branches };
}

export async function fetchFlutterDoctors(opts?: {
  hospitalId?: number;
  branchId?: number;
  departmentId?: number;
  nameQuery?: string;
}) {
  await connectDB();
  const [doctorUsers, doctorDocs, profiles, dcmRows, dsmRows, dsRows, services, cats] =
    await Promise.all([
      User.find({ user_type: "doctor", deleted_at: null, status: 1 })
        .sort({ id: 1 })
        .lean<Array<Record<string, unknown>>>(),
      Doctor.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      UserProfile.find({}).lean<Array<Record<string, unknown>>>(),
      DoctorClinicMapping.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      DoctorServiceMapping.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      DoctorSession.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      ClinicsService.find({ status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      ClinicsCategory.find({ status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    ]);

  const userIds = doctorUsers.map((u) => Number(u.id));
  const mediaMap = userIds.length ? await getMediaMap("User", userIds) : new Map<number, string>();

  const docByUid = new Map(doctorDocs.map((d) => [Number(d.doctor_id), d]));
  const profByUid = new Map(profiles.map((p) => [Number(p.user_id), p]));
  const svcById = new Map(services.map((s) => [Number(s.id), s]));
  const catById = new Map(cats.map((c) => [Number(c.id), c]));

  const clinicByDoc = new Map<number, number[]>();
  for (const m of dcmRows) {
    const did = Number(m.doctor_id);
    const cid = Number(m.clinic_id);
    if (!did || !cid) continue;
    const arr = clinicByDoc.get(did) || [];
    if (!arr.includes(cid)) arr.push(cid);
    clinicByDoc.set(did, arr);
  }

  const svcsByDoc = new Map<number, Array<{ serviceId: number; charges: number; clinicId: number; categoryId: number }>>();
  for (const m of dsmRows) {
    const did = Number(m.doctor_id);
    const sid = Number(m.service_id);
    if (!did || !sid) continue;
    const svc = svcById.get(sid);
    const ch = m.charges !== undefined && m.charges !== null ? Number(m.charges) : Number(svc?.charges || 0);
    const arr = svcsByDoc.get(did) || [];
    arr.push({
      serviceId: sid,
      charges: ch,
      clinicId: Number(m.clinic_id || 0),
      categoryId: Number(svc?.category_id || 0),
    });
    svcsByDoc.set(did, arr);
  }

  const offDaysByDoc = new Map<number, string[]>();
  for (const s of dsRows) {
    if (Number(s.is_holiday) === 1) {
      const did = Number(s.doctor_id);
      const arr = offDaysByDoc.get(did) || [];
      arr.push(String(s.day || ""));
      offDaysByDoc.set(did, arr);
    }
  }

  const q = (opts?.nameQuery || "").trim().toLowerCase();

  const out: Array<Record<string, unknown>> = [];
  for (const u of doctorUsers) {
    const uid = Number(u.id);
    const dDoc = docByUid.get(uid);
    const pDoc = profByUid.get(uid);
    const fullName = `${u.first_name || ""} ${u.last_name || ""}`.trim() || `Doctor #${uid}`;
    const docClinics = clinicByDoc.get(uid) || [];
    const docSvcs = svcsByDoc.get(uid) || [];

    const primaryClinicId = docClinics[0] || docSvcs[0]?.clinicId || 1;
    const primaryCatId = docSvcs.find((x) => x.categoryId > 0)?.categoryId || (cats[0] ? Number(cats[0].id) : 1);
    const catName = String(catById.get(primaryCatId)?.name || "");
    const expert = String(pDoc?.expert || catName || "General Physician");

    if (opts?.hospitalId && opts.hospitalId > 0) {
      const targetCid = opts.hospitalId;
      const inClinic =
        docClinics.includes(targetCid) || docSvcs.some((s) => s.clinicId === targetCid);
      if (!inClinic) continue;
    }
    if (opts?.branchId && opts.branchId > 0) {
      const targetBid = opts.branchId;
      const inBranch =
        docClinics.includes(targetBid) || docSvcs.some((s) => s.clinicId === targetBid);
      if (!inBranch) continue;
    }
    if (opts?.departmentId && opts.departmentId > 0) {
      const targetDept = opts.departmentId;
      const inDept =
        docSvcs.some((s) => s.categoryId === targetDept) || primaryCatId === targetDept;
      if (!inDept) continue;
    }
    if (q) {
      const hay = `${fullName} ${expert} ${String(u.email || "")}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const positiveFees = docSvcs.map((s) => s.charges).filter((f) => f > 0);
    const minFee = positiveFees.length ? Math.min(...positiveFees) : 5000;
    const imgUrl = mediaMap.get(uid) || String(u.profile_image || u.avatar || "/img/avatar/avatar.webp");
    const offDays = (offDaysByDoc.get(uid) || []).join(", ") || "Sunday";

    out.push({
      id: uid,
      hospital_id: primaryClinicId,
      branch_id: primaryClinicId,
      department_id: primaryCatId,
      name: fullName.startsWith("Dr.") ? fullName : `Dr. ${fullName}`,
      image: encodeV1AssetRef(imgUrl, "/img/avatar/avatar.webp"),
      title: String(dDoc?.experience ? `${dDoc.experience} Experience` : expert),
      qualification: String(dDoc?.experience || pDoc?.about_self || "MBBS, Specialist"),
      specialty: expert,
      language: "English",
      designation: expert,
      contact: String(u.mobile || "+234 000 000 0000"),
      off_days: offDays,
      floor_number: 1,
      room_number: 100 + (uid % 50),
      address: String(u.address || "Main Clinic Wing"),
      fees: String(minFee),
      slug: `doctor-${uid}`,
      status: Number(u.status ?? 1),
      created_at: isoOrNow(u.created_at),
      updated_at: isoOrNow(u.updated_at),
    });
  }

  return out;
}

export async function fetchDoctorWeeklySchedules(doctorIdOrSlug: string | number) {
  await connectDB();
  let uid = Number(doctorIdOrSlug);
  if (!uid && typeof doctorIdOrSlug === "string" && doctorIdOrSlug.startsWith("doctor-")) {
    uid = Number(doctorIdOrSlug.replace("doctor-", ""));
  }
  const docRec = await Doctor.findOne({
    $or: [{ id: uid }, { doctor_id: uid }],
    deleted_at: null,
  })
    .select("doctor_id")
    .lean<{ doctor_id?: number }>();
  const doctorUserId = docRec?.doctor_id ? Number(docRec.doctor_id) : uid;

  let sessions = await DoctorSession.find({
    doctor_id: doctorUserId,
    deleted_at: null,
    $or: [{ is_holiday: 0 }, { is_holiday: null }],
  }).lean<Array<Record<string, unknown>>>();

  if (sessions.length === 0) {
    const dcm = await DoctorClinicMapping.findOne({ doctor_id: doctorUserId, deleted_at: null }).lean<{ clinic_id?: number }>();
    const cid = Number(dcm?.clinic_id || 1);
    sessions = await ClinicSession.find({
      clinic_id: cid,
      deleted_at: null,
      $or: [{ is_holiday: 0 }, { is_holiday: null }],
    }).lean<Array<Record<string, unknown>>>();
  }

  const dayToWeekdayNum: Record<string, string> = {
    monday: "1",
    tuesday: "2",
    wednesday: "3",
    thursday: "4",
    friday: "5",
    saturday: "6",
    sunday: "7",
  };

  const seenDays = new Set<string>();
  const mapped: Array<Record<string, unknown>> = [];

  for (const s of sessions) {
    const dNum = dayToWeekdayNum[String(s.day || "").toLowerCase().trim()];
    if (!dNum || seenDays.has(dNum)) continue;
    seenDays.add(dNum);
    mapped.push({
      id: Number(s.id || mapped.length + 1),
      doctor_id: doctorUserId,
      day: dNum,
      from_time: String(s.start_time || "09:00").slice(0, 5),
      to_time: String(s.end_time || "17:00").slice(0, 5),
      max_client: 16,
      status: 1,
      created_at: isoOrNow(s.created_at),
      updated_at: isoOrNow(s.updated_at),
    });
  }

  // Fallback Mon-Sat schedule if no custom sessions were seeded yet
  if (mapped.length === 0) {
    for (const dNum of ["1", "2", "3", "4", "5", "6"]) {
      mapped.push({
        id: Number(dNum),
        doctor_id: doctorUserId,
        day: dNum,
        from_time: "09:00",
        to_time: "17:00",
        max_client: 16,
        status: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  }

  return { doctorUserId, schedule: mapped };
}

export async function buildFlutterPaymentGateways(origin: string) {
  const [approved, currency] = await Promise.all([
    getApprovedPaymentGateways({ includeCash: true, includeWallet: true }),
    getPrimaryCurrency(),
  ]);

  const gateways: Array<Record<string, unknown>> = [];
  let idx = 1;
  for (const gw of approved) {
    const idLower = gw.id.toLowerCase();
    // Flutter `BookNowController` separates `cash` into Cash radio & lists `type == "AUTOMATIC"` in online gateways grid!
    if (idLower === "cash") continue;
    const nowIso = new Date().toISOString();
    gateways.push({
      id: idx,
      slug: idLower,
      code: idx,
      type: "AUTOMATIC",
      name: gw.label,
      title: gw.label,
      alias: idLower,
      image: encodeV1AssetRef(gw.icon),
      credentials: [],
      supported_currencies: [currency.currency_code],
      crypto: false,
      desc: gw.description,
      input_fields: [],
      env: "PRODUCTION",
      status: 1,
      last_edit_by: 1,
      created_at: nowIso,
      updated_at: nowIso,
      currencies: [
        {
          id: idx,
          payment_gateway_id: idx,
          name: `${gw.label} (${currency.currency_code})`,
          alias: `${idLower}-${currency.currency_code.toLowerCase()}`,
          currency_code: currency.currency_code,
          currency_symbol: currency.currency_symbol,
          image: encodeV1AssetRef(gw.icon),
          min_limit: "1",
          max_limit: "10000000",
          percent_charge: "0",
          fixed_charge: "0",
          rate: "1",
          created_at: nowIso,
          updated_at: nowIso,
        },
      ],
      origin_url: origin,
    });
    idx++;
  }

  return gateways;
}

export async function formatFlutterBookingsForUser(userId: number) {
  await connectDB();
  const appts = await Appointment.find({ user_id: userId, deleted_at: null })
    .sort({ id: -1 })
    .limit(50)
    .lean<Array<Record<string, unknown>>>();

  const apptIds = appts.map((a) => Number(a.id));
  const doctorIds = Array.from(new Set(appts.map((a) => Number(a.doctor_id)).filter(Boolean)));
  const clinicIds = Array.from(new Set(appts.map((a) => Number(a.clinic_id)).filter(Boolean)));
  const serviceIds = Array.from(new Set(appts.map((a) => Number(a.service_id)).filter(Boolean)));

  const [txs, docs, clinics, svcs, userDoc, docProfiles, docMedia] = await Promise.all([
    apptIds.length ? AppointmentTransaction.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>() : [],
    doctorIds.length ? User.find({ id: { $in: doctorIds } }).lean<Array<Record<string, unknown>>>() : [],
    clinicIds.length ? Clinic.find({ id: { $in: clinicIds } }).lean<Array<Record<string, unknown>>>() : [],
    serviceIds.length ? ClinicsService.find({ id: { $in: serviceIds } }).lean<Array<Record<string, unknown>>>() : [],
    User.findOne({ id: userId }).lean<Record<string, unknown>>(),
    doctorIds.length ? UserProfile.find({ user_id: { $in: doctorIds } }).lean<Array<Record<string, unknown>>>() : [],
    doctorIds.length ? getMediaMap("User", doctorIds) : new Map<number, string>(),
  ]);

  const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));
  const docMap = new Map(docs.map((d) => [Number(d.id), d]));
  const profMap = new Map(docProfiles.map((p) => [Number(p.user_id), p]));
  const clinicMap = new Map(clinics.map((c) => [Number(c.id), c]));
  const svcMap = new Map(svcs.map((s) => [Number(s.id), s]));

  const doctorBookings: Array<Record<string, unknown>> = [];
  const serviceBookings: Array<Record<string, unknown>> = [];
  const recentBookings: Array<Record<string, unknown>> = [];
  const upcomingAppointments: Array<Record<string, unknown>> = [];
  const todayYmd = new Date().toISOString().slice(0, 10);

  for (const a of appts) {
    const aid = Number(a.id);
    const tx = txMap.get(aid);
    const dUser = docMap.get(Number(a.doctor_id));
    const prof = profMap.get(Number(a.doctor_id));
    const clinic = clinicMap.get(Number(a.clinic_id));
    const svc = svcMap.get(Number(a.service_id));

    const dateStr = String(a.appointment_date || todayYmd).slice(0, 10);
    const timeStr = String(a.appointment_time || "09:00");
    const statusRaw = String(a.status || "pending").toLowerCase();
    // DoctorHub Flutter status ints: 0 or 2 = Pending, 1 = Approved/Confirmed, 4 = Rejected/Cancelled
    const statusCode =
      statusRaw === "confirmed" || statusRaw === "check_in" || statusRaw === "checkout"
        ? 1
        : statusRaw === "cancelled" || statusRaw === "rejected"
        ? 4
        : 2;

    const payable = Number(a.total_amount || 0);
    const servicePrice = Number(a.service_price || payable);
    const charge = Math.max(0, Math.round((payable - servicePrice) * 100) / 100);
    const trxId = String(tx?.external_transaction_id || `MO-${aid}`);
    const paymentMethod = String(tx?.transaction_type || "cash").toUpperCase();
    const patientName = `${userDoc?.first_name || "Patient"} ${userDoc?.last_name || ""}`.trim();
    const patientEmail = String(userDoc?.email || "");

    const isServiceBooking = String(a.appointment_extra_info || "").includes("[HOME_SERVICE]");
    const dName = dUser ? `Dr. ${dUser.first_name || ""} ${dUser.last_name || ""}`.trim() : String(svc?.name || "Specialist");

    const scheduleObj = {
      id: aid,
      doctor_id: Number(a.doctor_id || 0),
      day: "1",
      from_time: timeStr,
      to_time: timeStr,
      max_client: 16,
      status: 1,
      created_at: isoOrNow(a.created_at),
      updated_at: null,
    };

    const doctorObj = dUser
      ? {
          id: Number(dUser.id),
          hospital_id: Number(a.clinic_id || 1),
          branch_id: Number(a.clinic_id || 1),
          department_id: Number(svc?.category_id || 1),
          name: dName,
          image: encodeV1AssetRef(docMedia.get(Number(dUser.id)) || "/img/avatar/avatar.webp"),
          title: String(prof?.expert || svc?.name || "Consultation"),
          qualification: "Specialist",
          specialty: String(prof?.expert || svc?.name || "General Medicine"),
          language: "English",
          designation: String(prof?.expert || "Doctor"),
          contact: String(dUser.mobile || ""),
          off_days: "Sunday",
          floor_number: 1,
          room_number: 101,
          address: String(clinic?.address || ""),
          fees: String(servicePrice),
          slug: `doctor-${dUser.id}`,
          status: 1,
          created_at: isoOrNow(dUser.created_at),
          updated_at: isoOrNow(dUser.updated_at),
        }
      : null;

    recentBookings.push({
      id: aid,
      booking_data: {
        data: {
          hospital_id: Number(a.clinic_id || 1),
          name: patientName,
          time: timeStr,
          shift: timeStr.toLowerCase().includes("pm") ? "Evening" : "Morning",
          email: patientEmail,
          date: dateStr,
          total_charge: charge,
          payable_price: payable,
        },
      },
      trx_id: trxId,
      date: dateStr,
      total_charge: charge,
      payable_price: payable,
      status: statusCode,
      doctor: doctorObj,
      schedule: scheduleObj,
      payment_method: paymentMethod,
    });

    if (dateStr >= todayYmd && statusCode !== 4) {
      upcomingAppointments.push({
        id: aid,
        booking_data: {
          data: {
            hospital_id: Number(a.clinic_id || 1),
            name: patientName,
            time: timeStr,
            shift: timeStr.toLowerCase().includes("pm") ? "Evening" : "Morning",
            email: patientEmail,
            date: dateStr,
            total_charge: charge,
            payable_price: payable,
          },
        },
        trx_id: trxId,
        date: dateStr,
        total_charge: charge,
        payable_price: payable,
        status: statusCode,
        doctor: doctorObj,
        schedule: scheduleObj,
      });
    }

    if (isServiceBooking) {
      serviceBookings.push({
        booking_data: {
          data: {
            name: patientName,
            shift: timeStr,
            email: patientEmail,
            date: dateStr,
            time: timeStr,
          },
        },
        trx_id: trxId,
        date: dateStr,
        payment_method: paymentMethod,
        status: statusCode,
        hospital: {
          hospital_name: String(clinic?.name || BRAND_NAME),
          email: String(clinic?.email || "support@medicsonline.ng"),
          mobile: String(clinic?.contact_number || ""),
          status: Number(clinic?.status ?? 1),
        },
      });
    } else {
      doctorBookings.push({
        booking_data: {
          data: {
            name: patientName,
            email: patientEmail,
            date: dateStr,
            visit_type: a.meet_link ? "Video Consult" : "In-Person",
          },
        },
        trx_id: trxId,
        date: dateStr,
        payment_method: paymentMethod,
        status: statusCode,
        doctor: {
          name: dName,
          status: 1,
        },
      });
    }
  }

  return {
    doctorBookings,
    serviceBookings,
    recentBookings,
    upcomingAppointments,
    appts,
    txs,
  };
}

export function generateOpaqueResetToken(): string {
  return crypto.randomBytes(20).toString("hex");
}

export function getOriginForReq(req: NextRequest): string {
  return resolveRequestOrigin(req);
}

export async function resolveMobileBasicSettingsPayload(origin: string) {
  const [settings, currency, onboardRows] = await Promise.all([
    getSettingsMap(),
    getPrimaryCurrency(),
    ensureDefaultOnboardScreens(),
  ]);

  const languages = await getMobileLanguagesPayload();
  const baseColor = settings.mobile_base_color || settings.custom_color_primary || "#5670CC";
  const secondaryColor = settings.mobile_secondary_color || settings.custom_color_secondary || "#F67E7D";
  const siteLogoRef = encodeV1AssetRef(settings.mobile_app_logo || settings.logo || "/img/logo/logo.png");
  const darkLogoRef = encodeV1AssetRef(settings.mobile_app_logo_dark || settings.dark_logo || "/img/logo/dark_logo.png");
  const splashRef = encodeV1AssetRef(settings.user_app_splash_image || "/img/frontend/banner.jpg");

  const defaultAssetToken = encodeV1AssetRef("/img/default.webp");
  const hospitalSplashRef = encodeV1AssetRef(
    settings.hospital_app_splash_image || settings.user_app_splash_image || "/img/frontend/banner.jpg"
  );

  return {
    default_image: `api/v1/asset/${defaultAssetToken}`,
    image_paths: {
      base_path: origin,
      base_url: origin,
      path_location: "api/v1/asset",
      default_image: `api/v1/asset/${defaultAssetToken}`,
    },
    app_image_paths: {
      base_url: origin,
      path_location: "api/v1/asset",
      default_image: `api/v1/asset/${defaultAssetToken}`,
    },
    base_cur: {
      id: Number(currency.id || 1),
      code: currency.currency_code || "NGN",
      symbol: currency.currency_symbol || "₦",
      rate: "1",
      both: false,
      senderCurrency: false,
      receiverCurrency: false,
    },
    splash_screen: {
      id: 1,
      version: settings.user_app_version || "1.0.0",
      splash_screen_image: splashRef,
      hospital_version: settings.hospital_app_version || settings.user_app_version || "1.0.0",
      hospital_splash_screen_image: hospitalSplashRef,
      url_title: settings.app_name || BRAND_NAME,
      android_url: settings.patient_app_play_store && settings.patient_app_play_store !== "#" ? settings.patient_app_play_store : null,
      iso_url: settings.patient_app_app_store && settings.patient_app_app_store !== "#" ? settings.patient_app_app_store : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    user_onboard_screens: onboardRows.map((o) => ({
      id: Number(o.id),
      title: String(o.title || ""),
      sub_title: String(o.sub_title || ""),
      image: encodeV1AssetRef(String(o.file_url || o.image || "/img/frontend/banner.jpg")),
      status: Number(o.status ?? 1),
      created_at: isoOrNow(o.created_at),
      updated_at: isoOrNow(o.updated_at),
    })),
    web_links: {
      "about-us": settings.mobile_about_us_url || `${origin}/about-us`,
      "contact-us": settings.mobile_contact_url || `${origin}/contact-us`,
      "privacy-policy": settings.mobile_privacy_policy_url || `${origin}/page/privacy-policy`,
      blog: settings.mobile_blog_url || `${origin}/blogs`,
      hospital_login: settings.mobile_join_doctor_url || `${origin}/login`,
    },
    basic_settings: {
      id: 1,
      site_name: settings.app_name || BRAND_NAME,
      site_title: settings.short_description || `${BRAND_NAME} — Online Clinic & Appointment Booking`,
      base_color: baseColor,
      hospital_base_color: baseColor,
      secondary_color: secondaryColor,
      hospital_secondary_color: secondaryColor,
      timezone: settings.default_time_zone || "Africa/Lagos",
      user_registration: settings.mobile_user_registration === "0" ? 0 : 1,
      agree_policy: settings.mobile_agree_policy === "0" ? 0 : 1,
      hospital_registration: 1,
      hospital_agree_policy: 1,
      email_verification: settings.mobile_email_verification === "1" ? 1 : 0,
      site_logo_dark: darkLogoRef,
      site_logo: siteLogoRef,
      site_fav_dark: encodeV1AssetRef(settings.favicon || "/img/logo/favicon.png"),
      site_fav: encodeV1AssetRef(settings.favicon || "/img/logo/favicon.png"),
      hospital_site_logo_dark: darkLogoRef,
      hospital_site_logo: siteLogoRef,
      hospital_site_fav_dark: encodeV1AssetRef(settings.favicon || "/img/logo/favicon.png"),
      hospital_site_fav: encodeV1AssetRef(settings.favicon || "/img/logo/favicon.png"),
    },
    languages: languages.map((l, idx) => ({
      id: idx + 1,
      name: l.name,
      code: l.code,
      status: true,
      dir: l.dir,
    })),
    app_store_links: {
      enabled: settings.is_application_link === "1",
      patient_android: settings.patient_app_play_store || "",
      patient_ios: settings.patient_app_app_store || "",
      force_update_android: settings.isForceUpdateforAndroid === "1",
      android_min_code: settings.patient_android_min_force_update_code || "",
      android_latest_code: settings.patient_android_latest_version_update_code || "",
      force_update_ios: settings.isForceUpdateforIos === "1",
      ios_min_code: settings.patient_ios_min_force_update_code || "",
      ios_latest_code: settings.patient_ios_latest_version_update_code || "",
    },
  };
}
