import { NextRequest } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { Types } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  Branch,
  Currency,
  Department,
  Doctor,
  DoctorBooking,
  DoctorReview,
  DoctorSchedule,
  HealthPackage,
  Hospital,
  HospitalOfflineWallet,
  HospitalWallet,
  Investigation,
  InvestigationCategory,
  Language,
  PaymentGateway,
  PaymentGatewayCurrency,
  ServiceBooking,
  TemporaryData,
  Transaction,
  User,
  UserNotification,
  UserSupportChat,
  UserSupportTicket,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  checkDemoAppMode,
  generateTrxId,
  getAuthenticatedHospital,
  hashPassword,
  requireHospitalKyc,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/auth/helpers";
import { clearSessionCookie } from "@/lib/auth/session";
import {
  GlobalConst,
  PaymentGatewayConst,
  SupportTicketConst,
} from "@/lib/constants";
import {
  calculateMoneyOutCharges,
  getHospitalCashCommissionSummary,
  initiateCommissionSettlementPayment,
  isSupportedOnlineCheckoutGateway,
  normalizeGatewayRatesForBaseCurrency,
  settleCashCommissionFromWallet,
} from "@/lib/payments";
import { processDynamicFormSubmission } from "@/lib/validators/dynamic-fields";
import {
  deleteFileFromStorage,
  getPublicAssetUrl,
  uploadFileToStorage,
} from "@/lib/storage/r2";
import {
  broadcastSupportMessage,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { renderBrandedEmailHtml, sendEmail } from "@/lib/mail/mailer";

async function getHospitalDefaultWallet(hospitalId: Types.ObjectId) {
  const defCur = await getDefaultCurrency();
  const curId = defCur._id || (await Currency.findOne({ default: true }).select("_id").lean())?._id;
  if (curId) {
    let wallet = await HospitalWallet.findOne({ hospital_id: hospitalId, currency_id: curId })
      .populate("currency_id")
      .lean();
    if (!wallet) {
      await HospitalWallet.create({
        hospital_id: hospitalId,
        currency_id: curId,
        balance: 0,
        status: true,
      }).catch(() => {});
      wallet = await HospitalWallet.findOne({ hospital_id: hospitalId, currency_id: curId })
        .populate("currency_id")
        .lean();
    }
    if (wallet) return { wallet, defCur };
  }
  const fallback = await HospitalWallet.findOne({ hospital_id: hospitalId }).populate("currency_id").lean();
  return { wallet: fallback, defCur };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePhoneCode(raw: string): string {
  const cleaned = raw.trim().replace(/^\++/, "");
  return cleaned ? `+${cleaned}` : "";
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const hospital = await getAuthenticatedHospital(req);
  if (!hospital) return apiError("Unauthenticated", null, 401);
  if (!hospital.email_verified) {
    return apiError(
      "Please verify your hospital email address to access the portal.",
      { code: "EMAIL_UNVERIFIED" },
      403
    );
  }

  const { resource } = await context.params;
  await connectDB();

  const kycProtectedGet = [
    "departments",
    "branches",
    "doctors",
    "investigations",
    "health-packages",
    "booking-requests",
    "service-requests",
    "withdraw",
    "withdraw-instruction",
    "cash-settlement",
  ];
  if (kycProtectedGet.includes(resource)) {
    const settings = await getBasicSettings();
    if (settings.hospital_email_verification && !hospital.email_verified) {
      return apiError("Please verify your email address before continuing.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    const kycErr = await requireHospitalKyc(hospital);
    if (kycErr) return kycErr;
  }

  if (resource === "dashboard") {
    const [{ wallet, defCur }, offlineWallet, totalBranch, totalDoctors, totalDepartments, totalServiceBooking, totalService, bookings] =
      await Promise.all([
        getHospitalDefaultWallet(hospital._id),
        HospitalOfflineWallet.findOne({ hospital_id: hospital._id }).lean(),
        Branch.countDocuments({ hospital_id: hospital._id }),
        Doctor.countDocuments({ hospital_id: hospital._id }),
        Department.countDocuments({ hospital_id: hospital._id }),
        ServiceBooking.countDocuments({ hospital_id: hospital._id }),
        Investigation.countDocuments({ hospital_id: hospital._id }),
        DoctorBooking.find({ hospital_id: hospital._id })
          .select("price status createdAt trx_id date")
          .sort({ createdAt: -1 })
          .lean(),
      ]);

    const now = new Date();
    const thisYear = now.getFullYear();
    const thisMonth = now.getMonth();
    const daysInMonth = new Date(thisYear, thisMonth + 1, 0).getDate();
    const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
      const m = String(thisMonth + 1).padStart(2, "0");
      const d = String(i + 1).padStart(2, "0");
      return `${thisYear}-${m}-${d}`;
    });
    const completeData = Array(daysInMonth).fill(0);
    const monthly = Array(12).fill(0);

    for (const b of bookings) {
      const dt = new Date(b.createdAt);
      if (dt.getFullYear() === thisYear) {
        monthly[dt.getMonth()] += Number(b.price || 0);
        if (dt.getMonth() === thisMonth && b.status === PaymentGatewayConst.STATUS_SUCCESS) {
          completeData[dt.getDate() - 1] += 1;
        }
      }
    }

    const walletCurrency = wallet?.currency_id as { code?: string; symbol?: string } | undefined;
    return apiSuccess("Hospital dashboard loaded", {
      hospital: {
        hospital_name: hospital.hospital_name,
        username: hospital.username,
        kyc_verified: hospital.kyc_verified,
      },
      kpis: {
        onlineBalance: wallet?.balance || 0,
        offlineBalance: offlineWallet?.balance || 0,
        currencyCode: walletCurrency?.code || defCur.code,
        currencySymbol: walletCurrency?.symbol || defCur.symbol,
        totalBranch,
        totalDoctors,
        totalDepartments,
        totalServiceBooking,
        totalService,
      },
      monthly,
      chart: {
        monthDays,
        completeData,
      },
      recentRequests: bookings.slice(0, 6),
    });
  }

  if (resource === "departments") {
    const activeOnly = req.nextUrl.searchParams.get("active") === "1";
    const filter: Record<string, unknown> = { hospital_id: hospital._id };
    if (activeOnly) filter.status = true;
    const departments = await Department.find(filter).sort({ createdAt: -1 }).lean();
    return apiSuccess("Departments loaded", { departments });
  }

  if (resource === "branches") {
    const activeOnly = req.nextUrl.searchParams.get("active") === "1";
    const filter: Record<string, unknown> = { hospital_id: hospital._id };
    if (activeOnly) filter.status = true;
    const branches = await Branch.find(filter)
      .populate("department_ids", "name uuid status")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Branches loaded", { branches });
  }

  if (resource === "doctors") {
    const [rawDoctors, languages] = await Promise.all([
      Doctor.find({ hospital_id: hospital._id })
        .populate("branch_id", "name")
        .populate("department_id", "name")
        .sort({ createdAt: -1 })
        .lean(),
      Language.find({ status: true }).select("name code").sort({ name: 1 }).lean(),
    ]);
    const doctors = rawDoctors.map((d) => ({
      ...d,
      image_url: getPublicAssetUrl(d.image, "doctor"),
    }));
    const schedules = await DoctorSchedule.find({
      doctor_id: { $in: doctors.map((d) => d._id) },
    }).lean();
    return apiSuccess("Doctors loaded", { doctors, schedules, languages });
  }

  if (resource === "investigations") {
    let categories = await InvestigationCategory.find({ status: true })
      .sort({ numeric_id: 1 })
      .lean();
    if (categories.length === 0) {
      await InvestigationCategory.insertMany([
        { numeric_id: 1, name: "Home Service", slug: "home-service", status: true },
        { numeric_id: 2, name: "Investigation", slug: "investigation", status: true },
      ]).catch(() => {});
      categories = await InvestigationCategory.find({ status: true })
        .sort({ numeric_id: 1 })
        .lean();
    }
    const investigations = await Investigation.find({ hospital_id: hospital._id })
      .populate("category_ids", "name numeric_id")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Investigations loaded", { investigations, categories });
  }

  if (resource === "health-packages") {
    const packages = await HealthPackage.find({ hospital_id: hospital._id })
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Health packages loaded", { packages });
  }

  if (resource === "booking-requests") {
    const uuid = req.nextUrl.searchParams.get("uuid");
    if (uuid) {
      const booking = await DoctorBooking.findOne({ uuid, hospital_id: hospital._id })
        .populate("doctor_id", "name specialty fees contact address")
        .populate("schedule_id", "from_time to_time day")
        .populate("user_id", "firstname lastname email")
        .lean();
      if (!booking) return apiError("Booking not found.", null, 404);
      const prescription_url = booking.prescription?.file
        ? `/api/files/signed?key=${encodeURIComponent(booking.prescription.file)}`
        : null;
      return apiSuccess("Booking details loaded", { booking: { ...booking, prescription_url } });
    }
    const rawBookings = await DoctorBooking.find({ hospital_id: hospital._id })
      .populate("doctor_id", "name specialty fees contact address")
      .populate("schedule_id", "from_time to_time day")
      .populate("user_id", "firstname lastname email")
      .sort({ createdAt: -1 })
      .lean();
    const bookings = rawBookings.map((b) => ({
      ...b,
      prescription_url: b.prescription?.file
        ? `/api/files/signed?key=${encodeURIComponent(b.prescription.file)}`
        : null,
    }));
    return apiSuccess("Booking requests loaded", { bookings });
  }

  if (resource === "service-requests") {
    const uuid = req.nextUrl.searchParams.get("uuid");
    if (uuid) {
      const booking = await ServiceBooking.findOne({ uuid, hospital_id: hospital._id })
        .populate("hospital_id", "hospital_name")
        .populate("user_id", "firstname lastname email")
        .lean();
      if (!booking) return apiError("Service request not found.", null, 404);
      return apiSuccess("Service request details loaded", { booking });
    }
    const bookings = await ServiceBooking.find({ hospital_id: hospital._id })
      .populate("hospital_id", "hospital_name")
      .populate("user_id", "firstname lastname email")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Home service requests loaded", { bookings });
  }

  if (resource === "withdraw") {
    await normalizeGatewayRatesForBaseCurrency();
    const [{ wallet, defCur }, gateways, currencies, logs] = await Promise.all([
      getHospitalDefaultWallet(hospital._id),
      PaymentGateway.find({
        slug: PaymentGatewayConst.MONEYOUT_SLUG,
        type: PaymentGatewayConst.MANUAL,
        status: true,
      }).lean(),
      PaymentGatewayCurrency.find().lean(),
      Transaction.find({
        hospital_id: hospital._id,
        type: PaymentGatewayConst.TYPEWITHDRAW,
      })
        .populate("payment_gateway_currency_id")
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const gwIds = new Set(gateways.map((g) => g._id.toString()));
    const defCode = String(defCur?.code || "NGN").toUpperCase();
    const withdrawCurrencies = currencies
      .filter((c) => gwIds.has(c.payment_gateway_id.toString()))
      .sort((a, b) => {
        const aIsDef = String(a.currency_code || "").toUpperCase() === defCode ? 0 : 1;
        const bIsDef = String(b.currency_code || "").toUpperCase() === defCode ? 0 : 1;
        if (aIsDef !== bIsDef) return aIsDef - bIsDef;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
    return apiSuccess("Withdraw info loaded", {
      wallet,
      currency: defCur,
      gateways,
      gatewayCurrencies: withdrawCurrencies,
      logs,
    });
  }

  if (resource === "cash-settlement") {
    await normalizeGatewayRatesForBaseCurrency();
    const [{ wallet, defCur }, offlineWallet, summary, gateways, gwCurrencies, rawSettlements] =
      await Promise.all([
        getHospitalDefaultWallet(hospital._id),
        HospitalOfflineWallet.findOne({ hospital_id: hospital._id }).lean(),
        getHospitalCashCommissionSummary(hospital._id),
        PaymentGateway.find({
          type: PaymentGatewayConst.AUTOMATIC,
          status: true,
        }).lean(),
        PaymentGatewayCurrency.find().lean(),
        Transaction.find({
          hospital_id: hospital._id,
          type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
        })
          .populate("payment_gateway_currency_id", "name currency_code")
          .sort({ createdAt: -1 })
          .lean(),
      ]);

    const supportedGwIds = new Set(
      gateways
        .filter((g) => isSupportedOnlineCheckoutGateway(g.alias))
        .map((g) => g._id.toString())
    );
    const defCode = String(defCur?.code || "NGN").toUpperCase();
    const onlineGatewayCurrencies = gwCurrencies
      .filter((c) => supportedGwIds.has(c.payment_gateway_id.toString()))
      .sort((a, b) => {
        const aIsDef = String(a.currency_code || "").toUpperCase() === defCode ? 0 : 1;
        const bIsDef = String(b.currency_code || "").toUpperCase() === defCode ? 0 : 1;
        if (aIsDef !== bIsDef) return aIsDef - bIsDef;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });

    const settlements = rawSettlements.map((s) => {
      const det = (s.details || {}) as Record<string, unknown>;
      return {
        ...s,
        proof_url: det.proof_file
          ? `/api/files/signed?key=${encodeURIComponent(String(det.proof_file))}`
          : null,
      };
    });

    return apiSuccess("Cash commission settlement info loaded", {
      currency: defCur,
      wallet,
      offlineWalletBalance: Number(offlineWallet?.balance || 0),
      summary,
      onlineGatewayCurrencies,
      settlements,
    });
  }

  if (resource === "support-tickets") {
    const token = req.nextUrl.searchParams.get("token");
    if (token) {
      const ticket = await UserSupportTicket.findOne({
        token,
        hospital_id: hospital._id,
      }).lean();
      if (!ticket) return apiError("Ticket not found.", null, 404);
      const chats = await UserSupportChat.find({ user_support_ticket_id: ticket._id })
        .sort({ createdAt: 1 })
        .lean();
      return apiSuccess("Conversation loaded", { ticket, chats });
    }
    const tickets = await UserSupportTicket.find({ hospital_id: hospital._id })
      .sort({ updatedAt: -1 })
      .lean();
    return apiSuccess("Tickets loaded", { tickets });
  }

  if (resource === "reviews") {
    const [reviews, doctors] = await Promise.all([
      DoctorReview.find({ hospital_id: hospital._id, status: true })
        .populate("doctor_id", "name slug specialty image avg_rating review_count")
        .populate("user_id", "firstname lastname image")
        .sort({ createdAt: -1 })
        .lean(),
      Doctor.find({ hospital_id: hospital._id })
        .select("name slug specialty image avg_rating review_count")
        .sort({ avg_rating: -1, review_count: -1 })
        .lean(),
    ]);
    const totalReviews = reviews.length;
    const avgOverall =
      totalReviews > 0
        ? Number((reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / totalReviews).toFixed(1))
        : 0;
    const recommendRate =
      totalReviews > 0
        ? Math.round((reviews.filter((r) => r.recommend !== false).length / totalReviews) * 100)
        : 0;
    return apiSuccess("Hospital reviews loaded", {
      reviews,
      doctors: doctors.map((d) => ({ ...d, image_url: getPublicAssetUrl(d.image, "doctor") })),
      stats: { totalReviews, avgOverall, recommendRate },
    });
  }

  return apiError("Unsupported hospital GET resource.", null, 404);
}

const HOSPITAL_CATALOG_RESOURCES = new Set([
  "departments",
  "branches",
  "doctors",
  "investigations",
  "health-packages",
  "profile",
  "kyc",
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const { resource } = await context.params;
  const res = await handleHospitalPost(req, context);
  if (res.ok && HOSPITAL_CATALOG_RESOURCES.has(resource)) {
    revalidateTag("catalog-data");
    revalidatePath("/", "layout");
  }
  return res;
}

async function handleHospitalPost(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const hospital = await getAuthenticatedHospital(req);
  if (!hospital) return apiError("Unauthenticated", null, 401);
  if (!hospital.email_verified) {
    return apiError(
      "Please verify your hospital email address to access the portal.",
      { code: "EMAIL_UNVERIFIED" },
      403
    );
  }
  const { resource } = await context.params;
  await connectDB();

  const kycProtected = [
    "departments",
    "branches",
    "doctors",
    "investigations",
    "health-packages",
    "booking-requests",
    "service-requests",
    "withdraw",
    "withdraw-instruction",
    "cash-settlement",
  ];
  if (kycProtected.includes(resource)) {
    const settings = await getBasicSettings();
    if (settings.hospital_email_verification && !hospital.email_verified) {
      return apiError("Please verify your email address before continuing.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    const kycErr = await requireHospitalKyc(hospital);
    if (kycErr) return kycErr;
  }

  // --- Departments CRUD ---
  if (resource === "departments") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const op = String(body.op || "create");
    if (op === "status") {
      const dept = await Department.findOne({ uuid: body.uuid, hospital_id: hospital._id });
      if (!dept) return apiError("Department not found.", null, 404);
      dept.status = !dept.status;
      await dept.save();
      return apiSuccess("Department status updated.", { department: dept });
    }
    if (op === "delete") {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const deleted = await Department.findOneAndDelete({ uuid: body.uuid, hospital_id: hospital._id });
      if (!deleted) return apiError("Department not found.", null, 404);
      return apiSuccess("Department deleted.");
    }
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    if (!name) return apiError("Department name is required.", null, 422);
    const slug = slugify(name, { lower: true, strict: true }) || "department";
    if (op === "update" && body.uuid) {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const dup = await Department.findOne({
        hospital_id: hospital._id,
        uuid: { $ne: body.uuid },
        name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
      });
      if (dup) return apiError("Department already exists.", null, 422);
      const dept = await Department.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, description, slug },
        { new: true }
      );
      if (!dept) return apiError("Department not found.", null, 404);
      return apiSuccess("Department updated!", { department: dept });
    }
    const dup = await Department.findOne({
      hospital_id: hospital._id,
      name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
    });
    if (dup) return apiError("Department already exists.", null, 422);
    const dept = await Department.create({
      hospital_id: hospital._id,
      name,
      description,
      slug,
      uuid: uuidv4(),
      status: true,
    });
    return apiSuccess("Department created!", { department: dept });
  }

  // --- Branches CRUD ---
  if (resource === "branches") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const op = String(body.op || "create");
    if (op === "status") {
      const br = await Branch.findOne({ uuid: body.uuid, hospital_id: hospital._id });
      if (!br) return apiError("Branch not found.", null, 404);
      br.status = !br.status;
      await br.save();
      return apiSuccess("Branch status updated.", { branch: br });
    }
    if (op === "delete") {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const deleted = await Branch.findOneAndDelete({ uuid: body.uuid, hospital_id: hospital._id });
      if (!deleted) return apiError("Branch not found.", null, 404);
      return apiSuccess("Branch deleted.");
    }
    const name = String(body.name || "").trim();
    const rawDeptIds = Array.isArray(body.department_ids) ? body.department_ids : [];
    const validDeptIds = rawDeptIds
      .map((id) => String(id))
      .filter((id) => Types.ObjectId.isValid(id));
    if (!name || validDeptIds.length === 0) {
      return apiError("Branch name and at least one department are required.", null, 422);
    }
    const ownedDepts = await Department.find({
      _id: { $in: validDeptIds },
      hospital_id: hospital._id,
    })
      .select("_id")
      .lean();
    if (ownedDepts.length === 0) {
      return apiError("Selected departments are invalid.", null, 422);
    }
    const departmentIds = ownedDepts.map((d) => d._id);
    const slug = slugify(name, { lower: true, strict: true }) || "branch";
    if (op === "update" && body.uuid) {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const dup = await Branch.findOne({
        hospital_id: hospital._id,
        uuid: { $ne: body.uuid },
        name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
      });
      if (dup) return apiError("Branch already exists.", null, 422);
      const br = await Branch.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, slug, department_ids: departmentIds },
        { new: true }
      );
      if (!br) return apiError("Branch not found.", null, 404);
      return apiSuccess("Branch updated!", { branch: br });
    }
    const dup = await Branch.findOne({
      hospital_id: hospital._id,
      name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
    });
    if (dup) return apiError("Branch already exists.", null, 422);
    const br = await Branch.create({
      hospital_id: hospital._id,
      name,
      slug,
      uuid: uuidv4(),
      department_ids: departmentIds,
      status: true,
    });
    return apiSuccess("Branch created!", { branch: br });
  }

  // --- Doctors CRUD (JSON or Multipart for avatar) ---
  if (resource === "doctors") {
    const ct = req.headers.get("content-type") || "";
    if (!ct.includes("multipart/form-data")) {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      if (body.op === "status") {
        const dr = await Doctor.findOne({ slug: body.slug, hospital_id: hospital._id });
        if (!dr) return apiError("Doctor not found.", null, 404);
        dr.status = dr.status === 1 ? 2 : 1;
        await dr.save();
        return apiSuccess("Doctor status updated.", { doctor: dr });
      }
      if (body.op === "delete") {
        const demoErr = checkDemoAppMode();
        if (demoErr) return demoErr;
        const dr = await Doctor.findOneAndDelete({ slug: body.slug, hospital_id: hospital._id });
        if (!dr) return apiError("Doctor not found.", null, 404);
        await DoctorSchedule.deleteMany({ doctor_id: dr._id });
        if (dr.image) await deleteFileFromStorage(dr.image, "public").catch(() => {});
        return apiSuccess("Doctor deleted.");
      }
    }

    const fd = await req.formData();
    const op = String(fd.get("op") || "create");
    const slugParam = String(fd.get("slug") || "");
    if (op === "update") {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
    }
    const name = String(fd.get("name") || "").trim();
    const branchId = String(fd.get("branch_id") || "");
    const departmentId = String(fd.get("department_id") || "");
    const title = String(fd.get("title") || "").trim();
    const qualification = String(fd.get("qualification") || "").trim();
    const specialty = String(fd.get("specialty") || "").trim();
    const language = String(fd.get("language") || "English").trim();
    const designation = String(fd.get("designation") || "").trim();
    const contact = String(fd.get("contact") || "").trim();
    const offDays = String(fd.get("off_days") || "").trim();
    const floorNumber = Number(fd.get("floor_number") || 1);
    const roomNumber = Number(fd.get("room_number") || 101);
    const address = String(fd.get("address") || "").trim();
    const bio = String(fd.get("bio") || "").trim().slice(0, 2000);
    const fees = Number(fd.get("fees") || 0);
    const schedulesRaw = String(fd.get("schedules") || "[]");

    if (!name || !branchId || !departmentId || !title || !qualification || !specialty) {
      return apiError("Please complete all required doctor profile fields.", null, 422);
    }
    if (!Number.isFinite(fees) || fees < 0) {
      return apiError("Consultation fee must be a valid non-negative number.", null, 422);
    }

    let schedules: Array<{ day: number; from_time: string; to_time: string; max_client: number }> = [];
    try {
      const parsed = JSON.parse(schedulesRaw);
      schedules = Array.isArray(parsed) ? parsed : [];
    } catch {
      schedules = [];
    }
    if (schedules.length === 0) {
      return apiError("Please configure at least one doctor schedule slot.", null, 422);
    }
    const offDaySet = new Set(
      offDays
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    );
    const seenDays = new Set<number>();
    for (const s of schedules) {
      const dayNum = Number(s.day);
      if (Number.isNaN(dayNum) || dayNum < 0 || dayNum > 6) {
        return apiError("Invalid schedule day selected.", null, 422);
      }
      if (offDaySet.has(String(dayNum))) {
        return apiError("Schedule day cannot conflict with a selected off-day.", null, 422);
      }
      if (seenDays.has(dayNum)) {
        return apiError("Duplicate schedule days are not allowed.", null, 422);
      }
      seenDays.add(dayNum);
      const fromT = String(s.from_time || "");
      const toT = String(s.to_time || "");
      if (!fromT || !toT || toT <= fromT) {
        return apiError("Schedule end time must be after start time.", null, 422);
      }
      if (!Number.isFinite(Number(s.max_client)) || Number(s.max_client) < 1) {
        return apiError("Max patients per shift must be at least 1.", null, 422);
      }
    }

    let existingForUpdate = null;
    if (op === "update" && slugParam) {
      existingForUpdate = await Doctor.findOne({ slug: slugParam, hospital_id: hospital._id });
      if (!existingForUpdate) return apiError("Doctor not found.", null, 404);
    }

    let imageKey: string | undefined;
    const file = fd.get("image");
    if (file instanceof File && file.size > 0) {
      try {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await file.arrayBuffer()),
          originalName: file.name,
          mimeType: file.type,
          category: "doctor",
          oldKey: existingForUpdate?.image || undefined,
        });
        imageKey = up.key;
      } catch (err) {
        return apiError(err instanceof Error ? err.message : "Invalid doctor image.", null, 422);
      }
    }

    let doctor;
    if (existingForUpdate) {
      Object.assign(existingForUpdate, {
        name,
        branch_id: branchId,
        department_id: departmentId,
        title,
        qualification,
        specialty,
        language,
        designation,
        contact,
        off_days: offDays,
        floor_number: floorNumber,
        room_number: roomNumber,
        address,
        bio,
        fees,
        ...(imageKey ? { image: imageKey } : {}),
      });
      doctor = await existingForUpdate.save();
    } else {
      doctor = await Doctor.create({
        hospital_id: hospital._id,
        branch_id: branchId,
        department_id: departmentId,
        name,
        image: imageKey || null,
        title,
        qualification,
        specialty,
        language,
        designation,
        contact,
        off_days: offDays,
        floor_number: floorNumber,
        room_number: roomNumber,
        address,
        bio,
        fees,
        slug: uuidv4(),
        status: 1,
      });
    }

    const keepDays = schedules.map((s) => Number(s.day));
    await DoctorSchedule.deleteMany({
      doctor_id: doctor._id,
      day: { $nin: keepDays },
    });
    for (const s of schedules) {
      await DoctorSchedule.findOneAndUpdate(
        { doctor_id: doctor._id, day: Number(s.day) },
        {
          doctor_id: doctor._id,
          day: Number(s.day),
          from_time: String(s.from_time || "09:00"),
          to_time: String(s.to_time || "17:00"),
          max_client: Number(s.max_client || 10),
          status: true,
        },
        { upsert: true }
      );
    }

    return apiSuccess(
      op === "update" ? "Doctor updated successfully!" : "Doctor created successfully!",
      { doctor, image_url: getPublicAssetUrl(doctor.image, "doctor") }
    );
  }

  // --- Investigations CRUD ---
  if (resource === "investigations") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const op = String(body.op || "create");
    if (op === "status") {
      const inv = await Investigation.findOne({ uuid: body.uuid, hospital_id: hospital._id });
      if (!inv) return apiError("Investigation not found.", null, 404);
      inv.status = !inv.status;
      await inv.save();
      return apiSuccess("Investigation status updated.", { investigation: inv });
    }
    if (op === "delete") {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const deleted = await Investigation.findOneAndDelete({ uuid: body.uuid, hospital_id: hospital._id });
      if (!deleted) return apiError("Investigation not found.", null, 404);
      return apiSuccess("Investigation deleted.");
    }
    const name = String(body.name || "").trim();
    const regularPrice = Number(body.regular_price);
    const offerPrice =
      body.offer_price !== "" && body.offer_price !== null && body.offer_price !== undefined
        ? Number(body.offer_price)
        : null;
    const categoryIds = Array.isArray(body.category_ids)
      ? body.category_ids.map((c) => String(c)).filter((c) => Types.ObjectId.isValid(c))
      : [];
    if (!name || !Number.isFinite(regularPrice) || regularPrice < 0) {
      return apiError("Valid name and non-negative regular price are required.", null, 422);
    }
    if (categoryIds.length === 0) {
      return apiError("Please select at least one investigation category.", null, 422);
    }
    if (offerPrice !== null && (!Number.isFinite(offerPrice) || offerPrice < 0 || offerPrice > regularPrice)) {
      return apiError("Offer price must be between 0 and the regular price.", null, 422);
    }
    const slug = slugify(name, { lower: true, strict: true }) || "investigation";
    if (op === "update" && body.uuid) {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const dup = await Investigation.findOne({
        hospital_id: hospital._id,
        uuid: { $ne: body.uuid },
        name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
      });
      if (dup) return apiError("Investigation already exists.", null, 422);
      const inv = await Investigation.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, slug, regular_price: regularPrice, offer_price: offerPrice, category_ids: categoryIds },
        { new: true }
      );
      if (!inv) return apiError("Investigation not found.", null, 404);
      return apiSuccess("Investigation updated!", { investigation: inv });
    }
    const dup = await Investigation.findOne({
      hospital_id: hospital._id,
      name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
    });
    if (dup) return apiError("Investigation already exists.", null, 422);
    const inv = await Investigation.create({
      hospital_id: hospital._id,
      name,
      slug,
      uuid: uuidv4(),
      regular_price: regularPrice,
      offer_price: offerPrice,
      category_ids: categoryIds,
      status: true,
    });
    return apiSuccess("Investigation created!", { investigation: inv });
  }

  // --- Health Packages CRUD ---
  if (resource === "health-packages") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const op = String(body.op || "create");
    if (op === "status") {
      const pkg = await HealthPackage.findOne({ uuid: body.uuid, hospital_id: hospital._id });
      if (!pkg) return apiError("Package not found.", null, 404);
      pkg.status = !pkg.status;
      await pkg.save();
      return apiSuccess("Package status updated.", { package: pkg });
    }
    if (op === "delete") {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const deleted = await HealthPackage.findOneAndDelete({ uuid: body.uuid, hospital_id: hospital._id });
      if (!deleted) return apiError("Package not found.", null, 404);
      return apiSuccess("Health package deleted.");
    }
    const name = String(body.name || "").trim();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const regularPrice = Number(body.regular_price);
    const offerPrice =
      body.offer_price !== "" && body.offer_price !== null && body.offer_price !== undefined
        ? Number(body.offer_price)
        : null;
    if (!name || !title || !description) {
      return apiError("Name, title, and description are required.", null, 422);
    }
    if (!Number.isFinite(regularPrice) || regularPrice < 0) {
      return apiError("Regular price must be a valid non-negative number.", null, 422);
    }
    if (offerPrice !== null && (!Number.isFinite(offerPrice) || offerPrice < 0 || offerPrice > regularPrice)) {
      return apiError("Offer price must be between 0 and the regular price.", null, 422);
    }
    const slug = slugify(name, { lower: true, strict: true }) || "package";
    if (op === "update" && body.uuid) {
      const demoErr = checkDemoAppMode();
      if (demoErr) return demoErr;
      const dup = await HealthPackage.findOne({
        hospital_id: hospital._id,
        uuid: { $ne: body.uuid },
        name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
      });
      if (dup) return apiError("Health package already exists.", null, 422);
      const pkg = await HealthPackage.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, title, description, regular_price: regularPrice, offer_price: offerPrice, slug },
        { new: true }
      );
      if (!pkg) return apiError("Health package not found.", null, 404);
      return apiSuccess("Health package updated!", { package: pkg });
    }
    const dup = await HealthPackage.findOne({
      hospital_id: hospital._id,
      name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
    });
    if (dup) return apiError("Health package already exists.", null, 422);
    const pkg = await HealthPackage.create({
      hospital_id: hospital._id,
      name,
      title,
      description,
      regular_price: regularPrice,
      offer_price: offerPrice,
      slug,
      uuid: uuidv4(),
      status: true,
    });
    return apiSuccess("Health package created!", { package: pkg });
  }

  // --- Booking Request Complete / Cancel / Share Prescription ---
  if (resource === "booking-requests") {
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      const uuid = String(fd.get("uuid") || "");
      const notes = String(fd.get("notes") || "").trim();
      const file = fd.get("prescription");
      if (!uuid) return apiError("Booking UUID is required.", null, 422);
      if (!notes && !(file instanceof File && file.size > 0)) {
        return apiError("Please attach a prescription file or enter prescription notes.", null, 422);
      }
      const booking = await DoctorBooking.findOne({ uuid, hospital_id: hospital._id })
        .populate("doctor_id", "name specialty")
        .populate("schedule_id", "from_time to_time")
        .populate("user_id", "email firstname lastname");
      if (!booking) return apiError("Booking request not found.", null, 404);

      let fileKey = booking.prescription?.file || null;
      let originalName = booking.prescription?.original_name || null;
      if (file instanceof File && file.size > 0) {
        try {
          const up = await uploadFileToStorage({
            buffer: Buffer.from(await file.arrayBuffer()),
            originalName: file.name,
            mimeType: file.type,
            category: "prescription",
            subFolder: booking.trx_id,
            oldKey: fileKey || undefined,
          });
          fileKey = up.key;
          originalName = up.originalName;
        } catch (err) {
          return apiError(err instanceof Error ? err.message : "Invalid prescription file.", null, 422);
        }
      }

      booking.prescription = {
        file: fileKey,
        original_name: originalName,
        notes: notes || booking.prescription?.notes || "",
        uploaded_by: hospital.hospital_name,
        uploaded_at: new Date(),
      };
      booking.markModified("prescription");
      await booking.save();

      const drObj = booking.doctor_id as unknown as { name?: string } | null;
      const bData = (booking.booking_data as { data?: { email?: string; name?: string } })?.data;
      const uObj = booking.user_id as unknown as { _id?: Types.ObjectId; email?: string; firstname?: string } | null;
      const recipientEmail = bData?.email || uObj?.email || "";

      if (booking.user_id) {
        const uid = (uObj?._id || booking.user_id).toString();
        await Promise.all([
          UserNotification.create({
            user_id: uObj?._id || booking.user_id,
            message: {
              title: `Prescription shared for booking ${booking.trx_id}`,
              doctor: drObj?.name || "",
              date: booking.date,
              success: "Prescription Available",
            },
          }).catch(() => {}),
          broadcastUserNotification(uid, {
            title: `Prescription Shared (${booking.trx_id})`,
            subtitle: drObj?.name || hospital.hospital_name,
            href: "/user/my-booking",
          }),
        ]);
      }

      if (recipientEmail) {
        const settings = await getBasicSettings();
        if (settings.email_notification) {
          await sendEmail({
            to: recipientEmail,
            subject: `Prescription & Appointment Update - ${booking.trx_id}`,
            html: renderBrandedEmailHtml({
              siteName: settings.site_name,
              greeting: `Hello <strong>${bData?.name || uObj?.firstname || "Patient"}</strong>,`,
              title: "Prescription Shared",
              bodyHtml: `<p>${hospital.hospital_name} has shared a prescription / medical update for your appointment <strong>${booking.trx_id}</strong>.</p>${
                notes ? `<p><strong>Doctor / Hospital Notes:</strong><br/>${notes.replace(/\n/g, "<br/>")}</p>` : ""
              }${fileKey ? `<p>Log in to your patient dashboard under <strong>My Bookings</strong> to view or download the attached prescription document.</p>` : ""}`,
              details: [
                ["Booking ID", booking.trx_id],
                ["Hospital", hospital.hospital_name],
                ...(drObj?.name ? [["Doctor", drObj.name] as [string, string]] : []),
                ["Date", booking.date],
              ],
            }),
          }).catch(() => {});
        }
      }

      return apiSuccess("Prescription shared with patient!", {
        booking,
        prescription_url: fileKey ? `/api/files/signed?key=${encodeURIComponent(fileKey)}` : null,
      });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const uuid = String(body.uuid || "");
    const nextStatus = Number(body.status);
    if (
      nextStatus !== PaymentGatewayConst.STATUS_SUCCESS &&
      nextStatus !== PaymentGatewayConst.STATUS_REJECTED
    ) {
      return apiError("Invalid status transition.", null, 422);
    }
    let updated;
    try {
      updated = await withTransaction(async (session) => {
        const booking = await DoctorBooking.findOne({
          uuid,
          hospital_id: hospital._id,
        }).session(session || null);
        if (!booking) throw new Error("NOT_FOUND");
        const prevStatus = booking.status;
        if (prevStatus !== PaymentGatewayConst.STATUS_PENDING) {
          throw new Error("ALREADY_PROCESSED");
        }
        booking.status = nextStatus;
        if (nextStatus === PaymentGatewayConst.STATUS_REJECTED && body.reject_reason) {
          booking.reject_reason = String(body.reject_reason).trim();
        }
        await booking.save({ session });

        if (
          nextStatus === PaymentGatewayConst.STATUS_SUCCESS &&
          booking.payment_method === GlobalConst.CASH_PAYMENT
        ) {
          await HospitalOfflineWallet.findOneAndUpdate(
            { hospital_id: hospital._id },
            { $inc: { balance: booking.price } },
            { upsert: true, session }
          );
        }
        return booking;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "NOT_FOUND") return apiError("Booking request not found.", null, 404);
      if (msg === "ALREADY_PROCESSED") {
        return apiError("This booking has already been processed.", null, 400);
      }
      return apiError("Failed to update booking status.", null, 500);
    }

    const [populated, settings, defCur] = await Promise.all([
      DoctorBooking.findById(updated._id)
        .populate("doctor_id", "name")
        .populate("schedule_id", "from_time to_time")
        .populate("user_id", "email firstname")
        .lean(),
      getBasicSettings(),
      getDefaultCurrency(),
    ]);
    const drName = (populated?.doctor_id as { name?: string } | null)?.name || "";
    const schedObj = populated?.schedule_id as { from_time?: string; to_time?: string } | null;
    const schedTime = schedObj?.from_time && schedObj?.to_time ? `${schedObj.from_time} - ${schedObj.to_time}` : "";
    const statusLabel = nextStatus === PaymentGatewayConst.STATUS_SUCCESS ? "Completed" : "Canceled";
    const bEmail = (updated.booking_data as { data?: { email?: string; name?: string } })?.data;
    const uObj = populated?.user_id as { _id?: Types.ObjectId; email?: string; firstname?: string } | null;
    const targetEmail = bEmail?.email || uObj?.email || "";

    if (updated.user_id) {
      await Promise.all([
        UserNotification.create({
          user_id: updated.user_id,
          message: {
            title: `Appointment ${updated.trx_id} ${statusLabel}`,
            doctor: drName,
            date: updated.date,
            from_time: schedObj?.from_time || "",
            to_time: schedObj?.to_time || "",
            success: statusLabel,
          },
        }).catch(() => {}),
        broadcastUserNotification(updated.user_id.toString(), {
          title: `Appointment #${updated.trx_id} ${statusLabel}`,
          subtitle: `${drName ? `${drName} · ` : ""}${updated.date}`,
          href: "/user/my-booking",
        }),
      ]);
    }

    if (targetEmail && settings.email_notification) {
      await sendEmail({
        to: targetEmail,
        subject: `Appointment ${statusLabel} - ${updated.trx_id}`,
        html: renderBrandedEmailHtml({
          siteName: settings.site_name,
          greeting: `Hello <strong>${bEmail?.name || uObj?.firstname || "Patient"}</strong>,`,
          title: `Booking Status: ${statusLabel}`,
          bodyHtml: `<p>Your doctor appointment <strong>${updated.trx_id}</strong> with ${hospital.hospital_name} has been updated to <strong>${statusLabel}</strong>.</p>`,
          details: [
            ["Booking ID", updated.trx_id],
            ["Hospital", hospital.hospital_name],
            ...(drName ? [["Doctor", drName] as [string, string]] : []),
            ["Date", updated.date],
            ...(schedTime ? [["Time", schedTime] as [string, string]] : []),
            ["Amount", `${Number(updated.payable_price || updated.price || 0).toFixed(2)} ${defCur.code}`],
            ["Status", statusLabel],
          ],
        }),
      }).catch(() => {});
    }
    return apiSuccess("Booking status updated!", { booking: updated });
  }

  // --- Home Service Request Complete / Cancel ---
  if (resource === "service-requests") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const uuid = String(body.uuid || "");
    const nextStatus = Number(body.status);
    if (
      nextStatus !== PaymentGatewayConst.STATUS_SUCCESS &&
      nextStatus !== PaymentGatewayConst.STATUS_REJECTED
    ) {
      return apiError("Invalid status transition.", null, 422);
    }
    let updated;
    try {
      updated = await withTransaction(async (session) => {
        const booking = await ServiceBooking.findOne({
          uuid,
          hospital_id: hospital._id,
        }).session(session || null);
        if (!booking) throw new Error("NOT_FOUND");
        const prevStatus = booking.status;
        if (prevStatus !== PaymentGatewayConst.STATUS_PENDING) {
          throw new Error("ALREADY_PROCESSED");
        }
        booking.status = nextStatus;
        await booking.save({ session });

        if (
          nextStatus === PaymentGatewayConst.STATUS_SUCCESS &&
          booking.payment_method === GlobalConst.CASH_PAYMENT
        ) {
          await HospitalOfflineWallet.findOneAndUpdate(
            { hospital_id: hospital._id },
            { $inc: { balance: booking.price } },
            { upsert: true, session }
          );
        }
        return booking;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "NOT_FOUND") return apiError("Home service request not found.", null, 404);
      if (msg === "ALREADY_PROCESSED") {
        return apiError("This home service request has already been processed.", null, 400);
      }
      return apiError("Failed to update home service status.", null, 500);
    }

    const [uDoc, settings, defCur] = await Promise.all([
      updated.user_id ? User.findById(updated.user_id).select("email firstname").lean() : null,
      getBasicSettings(),
      getDefaultCurrency(),
    ]);
    const statusLabel = nextStatus === PaymentGatewayConst.STATUS_SUCCESS ? "Completed" : "Canceled";
    const reqKindLabel =
      updated.booking_type === "health-package" ? "Health Package" : "Home Service";
    const sData = (updated.booking_data as {
      data?: {
        email?: string;
        name?: string;
        shift?: string;
        time?: string;
        address?: string;
        package_name?: string;
        investigations?: Array<{ name?: string }>;
      };
    })?.data;
    const targetEmail = sData?.email || uDoc?.email || "";
    const invNames =
      (sData?.investigations || [])
        .map((i) => i.name)
        .filter(Boolean)
        .join(", ") || sData?.package_name || "";

    if (updated.user_id) {
      await Promise.all([
        UserNotification.create({
          user_id: updated.user_id,
          message: {
            title: `${reqKindLabel} ${updated.trx_id} ${statusLabel}`,
            date: updated.date,
            success: statusLabel,
          },
        }).catch(() => {}),
        broadcastUserNotification(updated.user_id.toString(), {
          title: `${reqKindLabel} #${updated.trx_id} ${statusLabel}`,
          subtitle: `${hospital.hospital_name} · ${updated.date}`,
          href: "/user/service-booking",
        }),
      ]);
    }

    if (targetEmail && settings.email_notification) {
      await sendEmail({
        to: targetEmail,
        subject: `${reqKindLabel} ${statusLabel} - ${updated.trx_id}`,
        html: renderBrandedEmailHtml({
          siteName: settings.site_name,
          greeting: `Hello <strong>${sData?.name || uDoc?.firstname || "Patient"}</strong>,`,
          title: `${reqKindLabel} Status: ${statusLabel}`,
          bodyHtml: `<p>Your ${reqKindLabel.toLowerCase()} booking <strong>${updated.trx_id}</strong> with ${hospital.hospital_name} has been marked as <strong>${statusLabel}</strong>.</p>`,
          details: [
            ["Booking ID", updated.trx_id],
            ["Hospital", hospital.hospital_name],
            ["Date", updated.date],
            ...(sData?.shift || sData?.time
              ? [["Shift / Time", `${sData?.shift || ""} ${sData?.time || ""}`.trim()] as [string, string]]
              : []),
            ...(sData?.address ? [["Address", sData.address] as [string, string]] : []),
            ...(invNames ? [["Services", invNames] as [string, string]] : []),
            ["Amount", `${Number(updated.payable_price || updated.price || 0).toFixed(2)} ${defCur.code}`],
            ["Status", statusLabel],
          ],
        }),
      }).catch(() => {});
    }
    return apiSuccess("Home service status updated!", { booking: updated });
  }

  // --- Withdraw Step 1: Create TemporaryData ---
  if (resource === "withdraw") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const amount = Number(body.amount || 0);
    const gatewayCurrencyAlias = String(body.gateway_currency || "");
    if (!amount || amount <= 0 || !gatewayCurrencyAlias) {
      return apiError("Enter a valid amount and withdrawal gateway.", null, 422);
    }
    await normalizeGatewayRatesForBaseCurrency();
    const gwCur = await PaymentGatewayCurrency.findOne({ alias: gatewayCurrencyAlias });
    if (!gwCur) return apiError("Invalid withdrawal gateway.", null, 404);
    const { wallet } = await getHospitalDefaultWallet(hospital._id);
    if (!wallet) return apiError("Hospital wallet not found.", null, 404);
    const walletCur = wallet.currency_id as unknown as { code: string; rate: number };

    const charges = calculateMoneyOutCharges({
      amount,
      walletCurrencyRate: walletCur?.rate || 1,
      gatewayCurrency: gwCur,
    });
    if (amount < charges.minLimit || amount > charges.maxLimit) {
      return apiError(
        `Amount must be between ${charges.minLimit.toFixed(2)} and ${charges.maxLimit.toFixed(2)} ${walletCur?.code || "NGN"}.`,
        null,
        422
      );
    }
    if (wallet.balance < charges.totalPayable) {
      return apiError("Insufficient hospital wallet balance.", null, 400);
    }

    const token = generateTrxId("WM", 16);
    await TemporaryData.create({
      type: PaymentGatewayConst.MONEYOUT_SLUG,
      identifier: token,
      gateway_code: gwCur.alias,
      currency_code: gwCur.currency_code,
      data: {
        hospital_id: hospital._id.toString(),
        wallet_id: wallet._id.toString(),
        gateway_id: gwCur.payment_gateway_id.toString(),
        gateway_currency_id: gwCur._id.toString(),
        gateway_currency_code: gwCur.currency_code,
        sender_currency: walletCur?.code || "NGN",
        request_amount: amount,
        charges,
      },
    });
    return apiSuccess("Proceed to withdrawal instructions.", {
      token,
      redirect: `/hospitals/withdraw-money/instruction/${token}`,
    });
  }

  // --- Withdraw Step 2: Dynamic Input Fields & Atomic Wallet Deduction ---
  if (resource === "withdraw-instruction") {
    const fd = await req.formData();
    const token = String(fd.get("token") || "");
    const temp = await TemporaryData.findOne({
      identifier: token,
      type: PaymentGatewayConst.MONEYOUT_SLUG,
    });
    if (!temp) return apiError("Withdrawal session expired.", null, 404);
    const td = temp.data as Record<string, unknown>;
    if (td.hospital_id !== hospital._id.toString()) {
      return apiError("Unauthorized withdrawal session.", null, 403);
    }

    const gw = await PaymentGateway.findById(td.gateway_id);
    if (!gw) return apiError("Gateway not found.", null, 404);

    const trxId = generateTrxId("WM", 16);
    const { data: inputValues, errors } = await processDynamicFormSubmission({
      fields: gw.input_fields || [],
      formData: fd,
      fileCategory: "transaction",
      subFolder: trxId,
    });
    if (errors.length > 0) return apiError(errors, null, 422);

    const charges = td.charges as ReturnType<typeof calculateMoneyOutCharges>;
    const trx = await withTransaction(async (session) => {
      const wallet = await HospitalWallet.findById(td.wallet_id).session(session || null);
      if (!wallet || wallet.balance < charges.totalPayable) {
        throw new Error("Insufficient wallet balance.");
      }
      wallet.balance = Number((wallet.balance - charges.totalPayable).toFixed(8));
      await wallet.save({ session });

      const [createdTrx] = await Transaction.create(
        [
          {
            type: PaymentGatewayConst.TYPEWITHDRAW,
            trx_id: trxId,
            user_type: GlobalConst.HOSPITAL,
            hospital_id: hospital._id,
            wallet_id: wallet._id,
            payment_gateway_currency_id: td.gateway_currency_id,
            request_amount: Number(td.request_amount),
            request_currency: String(td.sender_currency || "NGN"),
            exchange_rate: charges.exchangeRate,
            percent_charge: charges.percentCharge,
            fixed_charge: charges.fixedCharge,
            total_charge: charges.totalCharge,
            total_payable: charges.totalPayable,
            receive_amount: charges.willGet,
            available_balance: wallet.balance,
            payment_currency: String(td.gateway_currency_code || "NGN"),
            details: { input_values: inputValues, charges },
            status: PaymentGatewayConst.STATUS_PENDING,
          },
        ],
        { session }
      );

      await TemporaryData.deleteOne({ _id: temp._id }).session(session || null);
      return createdTrx;
    });

    await notifyAdminEvent({
      type: "WITHDRAW",
      kind: "withdraw",
      title: `Withdrawal Request #${trx.trx_id} (${hospital.hospital_name})`,
      subtitle: `${Number(td.request_amount).toFixed(2)} ${String(td.sender_currency || "NGN")}`,
      href: "/admin/money-out?status=pending",
    });

    return apiSuccess("Withdrawal request submitted successfully!", {
      transaction: trx,
      redirect: "/hospitals/withdraw-money",
    });
  }

  // --- Hospital Profile / Password / Delete ---
  if (resource === "profile") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const ct = req.headers.get("content-type") || "";
    let hospitalName = hospital.hospital_name;
    let phoneCode = hospital.mobile_code || "";
    let phone = hospital.mobile || "";
    let country = hospital.address?.country || "";
    let state = hospital.address?.state || "";
    let city = hospital.address?.city || "";
    let zip = hospital.address?.zip || "";
    let addr = hospital.address?.address || "";
    let file: FormDataEntryValue | null = null;

    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      if (fd.has("hospital_name")) hospitalName = String(fd.get("hospital_name") || "").trim();
      if (fd.has("phone_code")) phoneCode = normalizePhoneCode(String(fd.get("phone_code") || ""));
      if (fd.has("phone")) phone = String(fd.get("phone") || "").trim();
      if (fd.has("country")) country = String(fd.get("country") || "").trim();
      if (fd.has("state")) state = String(fd.get("state") || "").trim();
      if (fd.has("city")) city = String(fd.get("city") || "").trim();
      if (fd.has("zip_code")) zip = String(fd.get("zip_code") || "").trim();
      if (fd.has("address")) addr = String(fd.get("address") || "").trim();
      file = fd.get("image");
    } else {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      if ("hospital_name" in body) hospitalName = String(body.hospital_name || "").trim();
      if ("phone_code" in body) phoneCode = normalizePhoneCode(String(body.phone_code || ""));
      if ("phone" in body) phone = String(body.phone || "").trim();
      if ("country" in body) country = String(body.country || "").trim();
      if ("state" in body) state = String(body.state || "").trim();
      if ("city" in body) city = String(body.city || "").trim();
      if ("zip_code" in body) zip = String(body.zip_code || "").trim();
      if ("address" in body) addr = String(body.address || "").trim();
    }

    if (!hospitalName || hospitalName.length > 60) {
      return apiError("Hospital name is required (max 60 characters).", null, 422);
    }
    if (zip && !/^\d{1,20}$/.test(zip)) {
      return apiError("Zip code must be numeric.", null, 422);
    }

    hospital.hospital_name = hospitalName;
    hospital.mobile_code = phoneCode || null;
    hospital.mobile = phone || null;
    hospital.full_mobile = phone ? `${phoneCode}${phone}` : null;
    hospital.address = {
      country: country.slice(0, 50),
      state: state.slice(0, 50),
      city: city.slice(0, 50),
      zip: zip.slice(0, 20),
      address: addr.slice(0, 250),
    };
    if (file instanceof File && file.size > 0) {
      try {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await file.arrayBuffer()),
          originalName: file.name,
          mimeType: file.type,
          category: "hospital-profile",
          oldKey: hospital.image,
        });
        hospital.image = up.key;
      } catch (err) {
        return apiError(
          err instanceof Error ? err.message : "Invalid profile image.",
          null,
          422
        );
      }
    }
    await hospital.save();
    return apiSuccess("Hospital profile updated!", {
      hospital,
      image_url: getPublicAssetUrl(hospital.image, "hospital-profile"),
    });
  }

  if (resource === "password") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const current = String(body.current_password || "");
    const nextPass = String(body.password || "");
    const confirm = String(body.password_confirmation || "");
    if (!current) {
      return apiError("Current password is required.", null, 422);
    }
    if (nextPass !== confirm) {
      return apiError("Password confirmation does not match.", null, 422);
    }
    const settings = await getBasicSettings();
    const pwErr = validatePasswordStrength(nextPass, Boolean(settings.hospital_secure_password));
    if (pwErr) return apiError(pwErr, null, 422);
    const fullHosp = await Hospital.findById(hospital._id).select("+password");
    if (!fullHosp || !(await verifyPassword(current, fullHosp.password))) {
      return apiError("Current password is incorrect.", null, 400);
    }
    fullHosp.password = await hashPassword(nextPass);
    await fullHosp.save();
    return apiSuccess("Password changed successfully!");
  }

  if (resource === "delete-account") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    hospital.status = false;
    hospital.deleted_at = new Date();
    await hospital.save();
    await clearSessionCookie("hospital");
    return apiSuccess("Hospital account deactivated.", { redirect: "/hospitals/login" });
  }

  if (resource === "support-tickets") {
    const fd = await req.formData();
    const subject = String(fd.get("subject") || "").trim();
    const desc = String(fd.get("desc") || "").trim();
    if (!subject || !desc) return apiError("Subject and message are required.", null, 422);
    const token = generateTrxId("ST", 8);
    const attachments = [];
    for (const f of fd.getAll("attachments")) {
      if (f instanceof File && f.size > 0) {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await f.arrayBuffer()),
          originalName: f.name,
          mimeType: f.type,
          category: "support-attachment",
          subFolder: token,
        });
        attachments.push({
          key: up.key,
          attachment: up.filename,
          original_name: up.originalName,
          mime_type: up.contentType,
          extension: up.extension,
          size: up.size,
        });
      }
    }
    const ticket = await UserSupportTicket.create({
      hospital_id: hospital._id,
      token,
      name: hospital.hospital_name,
      email: hospital.email,
      subject,
      desc,
      status: SupportTicketConst.PENDING,
      attachments,
    });
    await notifyAdminEvent({
      type: "SUPPORT_TICKET",
      kind: "ticket",
      title: `New Hospital Ticket (#${token})`,
      subtitle: `${hospital.hospital_name}: ${subject}`,
      image: getPublicAssetUrl(hospital.image, "hospital-profile"),
      href: `/admin/support-ticket/${token}`,
    });
    return apiSuccess("Support ticket created!", {
      ticket,
      redirect: `/hospitals/support-ticket/${token}`,
    });
  }

  // --- Cash Commission Settlement (Online Wallet / Payment Gateway / Manual Proof) ---
  if (resource === "cash-settlement") {
    const contentType = req.headers.get("content-type") || "";
    let mode = "";
    let rawAmount = "";
    let gatewayCurrencyAlias = "";
    let reference = "";
    let paymentChannel = "";
    let notes = "";
    let proofFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      mode = String(fd.get("mode") || "").trim().toLowerCase();
      rawAmount = String(fd.get("amount") || "");
      gatewayCurrencyAlias = String(fd.get("gateway_currency") || "").trim();
      reference = String(fd.get("reference") || "").trim();
      paymentChannel = String(fd.get("payment_channel") || "").trim();
      notes = String(fd.get("notes") || "").trim();
      const maybeFile = fd.get("proof_file");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        proofFile = maybeFile;
      }
    } else {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      mode = String(body.mode || "").trim().toLowerCase();
      rawAmount = String(body.amount || "");
      gatewayCurrencyAlias = String(body.gateway_currency || "").trim();
      reference = String(body.reference || "").trim();
      paymentChannel = String(body.payment_channel || "").trim();
      notes = String(body.notes || "").trim();
    }

    const amount = Number(Number(rawAmount || 0).toFixed(2));
    if (!Number.isFinite(amount) || amount <= 0) {
      return apiError("Enter a valid positive settlement amount.", null, 422);
    }

    try {
      if (mode === "wallet") {
        const result = await settleCashCommissionFromWallet({
          hospitalId: hospital._id.toString(),
          amount,
          initiatedBy: "hospital",
          note: notes,
        });
        return apiSuccess("Cash commission settled from online wallet!", result);
      }

      if (mode === "gateway") {
        if (!gatewayCurrencyAlias) {
          return apiError("Select a payment gateway option.", null, 422);
        }
        const checkout = await initiateCommissionSettlementPayment({
          hospitalId: hospital._id.toString(),
          hospitalEmail: hospital.email,
          hospitalName: hospital.hospital_name,
          amount,
          gatewayCurrencyAlias,
          appOrigin: req.nextUrl.origin,
        });
        return apiSuccess("Redirecting to payment gateway...", checkout);
      }

      if (mode === "manual") {
        if (reference.length < 3) {
          return apiError("Transfer reference number (at least 3 characters) is required.", null, 422);
        }

        const trxId = generateTrxId("CS", 16);
        let proofKey: string | null = null;
        let proofName: string | null = null;

        if (proofFile) {
          const ext = (proofFile.name.split(".").pop() || "").toLowerCase();
          const mime = (proofFile.type || "").toLowerCase();
          const allowedExt = ["jpg", "jpeg", "png", "webp", "pdf"];
          if (
            !mime.startsWith("image/") &&
            mime !== "application/pdf" &&
            !allowedExt.includes(ext)
          ) {
            return apiError("Receipt proof must be an image (JPG/PNG/WEBP) or PDF file.", null, 422);
          }
          const buf = Buffer.from(await proofFile.arrayBuffer());
          const uploaded = await uploadFileToStorage({
            buffer: buf,
            originalName: proofFile.name,
            mimeType: proofFile.type || "application/octet-stream",
            category: "transaction",
            subFolder: trxId,
          });
          proofKey = uploaded.key;
          proofName = proofFile.name;
        }

        const defCur = await getDefaultCurrency();
        const { createdTrx, updatedSummary } = await withTransaction(async (session) => {
          const curSummary = await getHospitalCashCommissionSummary(hospital._id, session);
          if (curSummary.availableToSettle <= 0) {
            throw new Error("No unsettled cash commission balance is currently due.");
          }
          if (amount > curSummary.availableToSettle + 0.009) {
            throw new Error(
              `Amount (${amount.toFixed(2)}) exceeds available unsettled balance (${curSummary.availableToSettle.toFixed(2)} ${defCur.code}).`
            );
          }

          const { wallet } = await getHospitalDefaultWallet(hospital._id);
          const [trx] = await Transaction.create(
            [
              {
                type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
                trx_id: trxId,
                user_type: GlobalConst.HOSPITAL,
                hospital_id: hospital._id,
                wallet_id: wallet?._id || null,
                request_amount: amount,
                request_currency: defCur.code || "NGN",
                exchange_rate: 1,
                percent_charge: 0,
                fixed_charge: 0,
                total_charge: 0,
                total_payable: amount,
                receive_amount: amount,
                receiver_type: "ADMIN",
                available_balance: Number((wallet?.balance || 0).toFixed(2)),
                payment_currency: defCur.code || "NGN",
                remark: notes || `Manual bank transfer (${reference})`,
                details: {
                  mode: "manual",
                  reference,
                  payment_channel: paymentChannel || "Bank Transfer",
                  notes,
                  proof_file: proofKey,
                  proof_name: proofName,
                },
                status: PaymentGatewayConst.STATUS_PENDING,
              },
            ],
            { session }
          );
          const nextSummary = await getHospitalCashCommissionSummary(hospital._id, session);
          return { createdTrx: trx, updatedSummary: nextSummary };
        });

        await notifyAdminEvent({
          type: "COMMISSION_SETTLEMENT",
          kind: "withdraw",
          title: `Manual Cash Settlement #${createdTrx.trx_id} (${hospital.hospital_name})`,
          subtitle: `${amount.toFixed(2)} ${defCur.code || "NGN"} · Ref: ${reference}`,
          href: "/admin/commission-settlements?status=pending",
        });

        return apiSuccess("Manual settlement proof submitted for Admin verification!", {
          transaction: createdTrx,
          summary: updatedSummary,
        });
      }

      return apiError("Invalid settlement mode. Choose wallet, gateway, or manual.", null, 422);
    } catch (err) {
      return apiError(
        err instanceof Error ? err.message : "Could not process commission settlement.",
        null,
        400
      );
    }
  }

  if (resource === "support-messages") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const token = String(body.token || "");
    const message = String(body.message || "").trim();
    if (!token || !message) return apiError("Message cannot be empty.", null, 422);
    const ticket = await UserSupportTicket.findOne({ token, hospital_id: hospital._id });
    if (!ticket) return apiError("Ticket not found.", null, 404);
    if (ticket.status === SupportTicketConst.SOLVED) {
      return apiError("Ticket is already solved.", null, 400);
    }
    const chat = await UserSupportChat.create({
      user_support_ticket_id: ticket._id,
      sender: hospital._id,
      sender_type: "VENDOR", // Exact parity with Laravel Hospital sender_type
      message,
      seen: false,
    });
    await broadcastSupportMessage(ticket.token, {
      chat,
      sender_type: "VENDOR",
      sender_image: getPublicAssetUrl(hospital.image, "hospital-profile"),
    });
    await notifyAdminEvent({
      type: "SUPPORT_REPLY",
      kind: "ticket",
      title: `Hospital Reply on Ticket #${ticket.token}`,
      subtitle: `${hospital.hospital_name}: ${message.slice(0, 70)}`,
      image: getPublicAssetUrl(hospital.image, "hospital-profile"),
      href: `/admin/support-ticket/${ticket.token}`,
    });
    return apiSuccess("Message sent.", { chat });
  }

  return apiError("Unsupported hospital action.", null, 404);
}
