import { NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  Branch,
  Currency,
  Department,
  Doctor,
  DoctorBooking,
  DoctorSchedule,
  HealthPackage,
  Hospital,
  HospitalOfflineWallet,
  HospitalWallet,
  Investigation,
  InvestigationCategory,
  PaymentGateway,
  PaymentGatewayCurrency,
  ServiceBooking,
  TemporaryData,
  Transaction,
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
import { calculateMoneyOutCharges } from "@/lib/payments";
import { processDynamicFormSubmission } from "@/lib/validators/dynamic-fields";
import { getPublicAssetUrl, uploadFileToStorage } from "@/lib/storage/r2";
import { broadcastSupportMessage } from "@/lib/realtime/pusher";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { renderBrandedEmailHtml, sendEmail } from "@/lib/mail/mailer";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const hospital = await getAuthenticatedHospital(req);
  if (!hospital) return apiError("Unauthenticated", null, 401);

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
  ];
  if (kycProtectedGet.includes(resource)) {
    const kycErr = await requireHospitalKyc(hospital);
    if (kycErr) return kycErr;
  }

  if (resource === "dashboard") {
    const [
      wallet,
      offlineWallet,
      totalBranch,
      totalDoctors,
      totalDepartments,
      totalServiceBooking,
      totalService,
      bookings,
    ] = await Promise.all([
      HospitalWallet.findOne({ hospital_id: hospital._id }).populate("currency_id").lean(),
      HospitalOfflineWallet.findOne({ hospital_id: hospital._id }).lean(),
      Branch.countDocuments({ hospital_id: hospital._id }),
      Doctor.countDocuments({ hospital_id: hospital._id }),
      Department.countDocuments({ hospital_id: hospital._id }),
      ServiceBooking.countDocuments({ hospital_id: hospital._id }),
      Investigation.countDocuments({ hospital_id: hospital._id }),
      DoctorBooking.find({ hospital_id: hospital._id }).sort({ createdAt: -1 }).lean(),
    ]);

    const monthly = Array(12).fill(0);
    const year = new Date().getFullYear();
    for (const b of bookings) {
      const dt = new Date(b.createdAt);
      if (dt.getFullYear() === year) monthly[dt.getMonth()] += Number(b.price || 0);
    }

    const defCur = await getDefaultCurrency();
    const walletCurrency = wallet?.currency_id as { code?: string; symbol?: string } | undefined;
    return apiSuccess("Hospital dashboard loaded", {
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
      recentRequests: bookings.slice(0, 6),
    });
  }

  if (resource === "departments") {
    const departments = await Department.find({ hospital_id: hospital._id })
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Departments loaded", { departments });
  }

  if (resource === "branches") {
    const branches = await Branch.find({ hospital_id: hospital._id })
      .populate("department_ids", "name uuid")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Branches loaded", { branches });
  }

  if (resource === "doctors") {
    const doctors = await Doctor.find({ hospital_id: hospital._id })
      .populate("branch_id", "name")
      .populate("department_id", "name")
      .sort({ createdAt: -1 })
      .lean();
    const schedules = await DoctorSchedule.find({
      doctor_id: { $in: doctors.map((d) => d._id) },
    }).lean();
    return apiSuccess("Doctors loaded", { doctors, schedules });
  }

  if (resource === "investigations") {
    const [investigations, categories] = await Promise.all([
      Investigation.find({ hospital_id: hospital._id })
        .populate("category_ids", "name numeric_id")
        .sort({ createdAt: -1 })
        .lean(),
      InvestigationCategory.find({ status: true }).lean(),
    ]);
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
        .populate("doctor_id", "name specialty fees")
        .populate("schedule_id", "from_time to_time day")
        .lean();
      if (!booking) return apiError("Booking not found.", null, 404);
      return apiSuccess("Booking details loaded", { booking });
    }
    const bookings = await DoctorBooking.find({ hospital_id: hospital._id })
      .populate("doctor_id", "name specialty fees")
      .populate("schedule_id", "from_time to_time day")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Booking requests loaded", { bookings });
  }

  if (resource === "service-requests") {
    const uuid = req.nextUrl.searchParams.get("uuid");
    if (uuid) {
      const booking = await ServiceBooking.findOne({ uuid, hospital_id: hospital._id }).lean();
      if (!booking) return apiError("Service request not found.", null, 404);
      return apiSuccess("Service request details loaded", { booking });
    }
    const bookings = await ServiceBooking.find({ hospital_id: hospital._id })
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Home service requests loaded", { bookings });
  }

  if (resource === "withdraw") {
    const [wallet, gateways, currencies, logs] = await Promise.all([
      HospitalWallet.findOne({ hospital_id: hospital._id }).populate("currency_id").lean(),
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
    const withdrawCurrencies = currencies.filter((c) =>
      gwIds.has(c.payment_gateway_id.toString())
    );
    return apiSuccess("Withdraw info loaded", {
      wallet,
      gateways,
      gatewayCurrencies: withdrawCurrencies,
      logs,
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

  return apiError("Unsupported hospital GET resource.", null, 404);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const hospital = await getAuthenticatedHospital(req);
  if (!hospital) return apiError("Unauthenticated", null, 401);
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
  ];
  if (kycProtectedGet.includes(resource)) {
    const kycErr = await requireHospitalKyc(hospital);
    if (kycErr) return kycErr;
  }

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
  ];
  if (kycProtected.includes(resource)) {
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
      await Department.deleteOne({ uuid: body.uuid, hospital_id: hospital._id });
      return apiSuccess("Department deleted.");
    }
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    if (!name) return apiError("Department name is required.", null, 422);
    const slug = slugify(name, { lower: true, strict: true }) || "department";
    if (op === "update" && body.uuid) {
      const dept = await Department.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, description, slug },
        { new: true }
      );
      return apiSuccess("Department updated!", { department: dept });
    }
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
      await Branch.deleteOne({ uuid: body.uuid, hospital_id: hospital._id });
      return apiSuccess("Branch deleted.");
    }
    const name = String(body.name || "").trim();
    const departmentIds = Array.isArray(body.department_ids) ? body.department_ids : [];
    if (!name || departmentIds.length === 0) {
      return apiError("Branch name and at least one department are required.", null, 422);
    }
    const slug = slugify(name, { lower: true, strict: true }) || "branch";
    if (op === "update" && body.uuid) {
      const br = await Branch.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, slug, department_ids: departmentIds },
        { new: true }
      );
      return apiSuccess("Branch updated!", { branch: br });
    }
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
        if (dr) await DoctorSchedule.deleteMany({ doctor_id: dr._id });
        return apiSuccess("Doctor deleted.");
      }
    }

    const fd = await req.formData();
    const op = String(fd.get("op") || "create");
    const slugParam = String(fd.get("slug") || "");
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
    const fees = Number(fd.get("fees") || 0);
    const schedulesRaw = String(fd.get("schedules") || "[]");

    if (!name || !branchId || !departmentId || !title || !qualification || !specialty) {
      return apiError("Please complete all required doctor profile fields.", null, 422);
    }

    let imageKey: string | undefined;
    const file = fd.get("image");
    if (file instanceof File && file.size > 0) {
      const up = await uploadFileToStorage({
        buffer: Buffer.from(await file.arrayBuffer()),
        originalName: file.name,
        mimeType: file.type,
        category: "doctor",
      });
      imageKey = up.key;
    }

    let doctor;
    if (op === "update" && slugParam) {
      const existing = await Doctor.findOne({ slug: slugParam, hospital_id: hospital._id });
      if (!existing) return apiError("Doctor not found.", null, 404);
      Object.assign(existing, {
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
        fees,
        ...(imageKey ? { image: imageKey } : {}),
      });
      doctor = await existing.save();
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
        fees,
        slug: uuidv4(),
        status: 1,
      });
    }

    // Sync schedules
    let schedules: Array<{ day: number; from_time: string; to_time: string; max_client: number }> = [];
    try {
      schedules = JSON.parse(schedulesRaw);
    } catch {
      schedules = [];
    }
    if (Array.isArray(schedules) && schedules.length > 0) {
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
    }

    return apiSuccess(
      op === "update" ? "Doctor updated successfully!" : "Doctor created successfully!",
      { doctor }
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
      await Investigation.deleteOne({ uuid: body.uuid, hospital_id: hospital._id });
      return apiSuccess("Investigation deleted.");
    }
    const name = String(body.name || "").trim();
    const regularPrice = Number(body.regular_price || 0);
    const offerPrice =
      body.offer_price !== "" && body.offer_price !== null && body.offer_price !== undefined
        ? Number(body.offer_price)
        : null;
    const categoryIds = Array.isArray(body.category_ids) ? body.category_ids : [];
    if (!name || regularPrice < 0) return apiError("Valid name and price required.", null, 422);
    if (offerPrice !== null && offerPrice > regularPrice) {
      return apiError("Offer price cannot exceed regular price.", null, 422);
    }
    const slug = slugify(name, { lower: true, strict: true }) || "investigation";
    if (op === "update" && body.uuid) {
      const inv = await Investigation.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, slug, regular_price: regularPrice, offer_price: offerPrice, category_ids: categoryIds },
        { new: true }
      );
      return apiSuccess("Investigation updated!", { investigation: inv });
    }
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
      await HealthPackage.deleteOne({ uuid: body.uuid, hospital_id: hospital._id });
      return apiSuccess("Health package deleted.");
    }
    const name = String(body.name || "").trim();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const regularPrice = Number(body.regular_price || 0);
    const offerPrice =
      body.offer_price !== "" && body.offer_price !== null && body.offer_price !== undefined
        ? Number(body.offer_price)
        : null;
    if (!name || !title) return apiError("Name and title are required.", null, 422);
    if (offerPrice !== null && offerPrice > regularPrice) {
      return apiError("Offer price cannot exceed regular price.", null, 422);
    }
    const slug = slugify(name, { lower: true, strict: true }) || "package";
    if (op === "update" && body.uuid) {
      const pkg = await HealthPackage.findOneAndUpdate(
        { uuid: body.uuid, hospital_id: hospital._id },
        { name, title, description, regular_price: regularPrice, offer_price: offerPrice, slug },
        { new: true }
      );
      return apiSuccess("Health package updated!", { package: pkg });
    }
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

  // --- Booking Request Complete / Cancel (Fixed ownership + offline wallet only on cash COMPLETE!) ---
  if (resource === "booking-requests") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const uuid = String(body.uuid || "");
    const nextStatus = Number(body.status);
    if (
      nextStatus !== PaymentGatewayConst.STATUS_SUCCESS &&
      nextStatus !== PaymentGatewayConst.STATUS_REJECTED
    ) {
      return apiError("Invalid status transition.", null, 422);
    }
    const updated = await withTransaction(async (session) => {
      const booking = await DoctorBooking.findOne({
        uuid,
        hospital_id: hospital._id,
      }).session(session || null);
      if (!booking) throw new Error("Booking request not found.");
      const prevStatus = booking.status;
      booking.status = nextStatus;
      await booking.save({ session });

      if (
        prevStatus === PaymentGatewayConst.STATUS_PENDING &&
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
    const bEmail = (updated.booking_data as { data?: { email?: string; name?: string } })?.data;
    if (bEmail?.email) {
      const [settings, defCur] = await Promise.all([getBasicSettings(), getDefaultCurrency()]);
      if (settings.email_notification) {
        const statusLabel = nextStatus === PaymentGatewayConst.STATUS_SUCCESS ? "Completed" : "Canceled";
        await sendEmail({
          to: bEmail.email,
          subject: `Appointment ${statusLabel} - ${updated.trx_id}`,
          html: renderBrandedEmailHtml({
            siteName: settings.site_name,
            greeting: `Hello <strong>${bEmail.name || "Patient"}</strong>,`,
            title: `Booking Status: ${statusLabel}`,
            bodyHtml: `<p>Your doctor appointment <strong>${updated.trx_id}</strong> with ${hospital.hospital_name} has been updated to <strong>${statusLabel}</strong>.</p>`,
            details: [
              ["Booking ID", updated.trx_id],
              ["Hospital", hospital.hospital_name],
              ["Date", updated.date],
              ["Amount", `${Number(updated.payable_price || updated.price || 0).toFixed(2)} ${defCur.code}`],
              ["Status", statusLabel],
            ],
          }),
        });
      }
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
    const updated = await withTransaction(async (session) => {
      const booking = await ServiceBooking.findOne({
        uuid,
        hospital_id: hospital._id,
      }).session(session || null);
      if (!booking) throw new Error("Home service request not found.");
      const prevStatus = booking.status;
      booking.status = nextStatus;
      await booking.save({ session });

      if (
        prevStatus === PaymentGatewayConst.STATUS_PENDING &&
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
    const sEmail = (updated.booking_data as { data?: { email?: string; name?: string } })?.data;
    if (sEmail?.email) {
      const [settings, defCur] = await Promise.all([getBasicSettings(), getDefaultCurrency()]);
      if (settings.email_notification) {
        const statusLabel = nextStatus === PaymentGatewayConst.STATUS_SUCCESS ? "Completed" : "Canceled";
        await sendEmail({
          to: sEmail.email,
          subject: `Home Service ${statusLabel} - ${updated.trx_id}`,
          html: renderBrandedEmailHtml({
            siteName: settings.site_name,
            greeting: `Hello <strong>${sEmail.name || "Patient"}</strong>,`,
            title: `Home Service Status: ${statusLabel}`,
            bodyHtml: `<p>Your home service request <strong>${updated.trx_id}</strong> with ${hospital.hospital_name} has been marked as <strong>${statusLabel}</strong>.</p>`,
            details: [
              ["Booking ID", updated.trx_id],
              ["Hospital", hospital.hospital_name],
              ["Date", updated.date],
              ["Amount", `${Number(updated.payable_price || updated.price || 0).toFixed(2)} ${defCur.code}`],
              ["Status", statusLabel],
            ],
          }),
        });
      }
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
    const gwCur = await PaymentGatewayCurrency.findOne({ alias: gatewayCurrencyAlias });
    if (!gwCur) return apiError("Invalid withdrawal gateway.", null, 404);
    const wallet = await HospitalWallet.findOne({ hospital_id: hospital._id }).populate("currency_id");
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

    return apiSuccess("Withdrawal request submitted successfully!", {
      transaction: trx,
      redirect: "/hospitals/withdraw-money",
    });
  }

  // --- Hospital Profile / Password / Delete ---
  if (resource === "profile") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const fd = await req.formData();
    hospital.hospital_name = String(fd.get("hospital_name") || hospital.hospital_name).trim();
    hospital.mobile_code = String(fd.get("phone_code") || hospital.mobile_code || "").trim() || null;
    hospital.mobile = String(fd.get("phone") || hospital.mobile || "").trim() || null;
    if (hospital.mobile) hospital.full_mobile = `${hospital.mobile_code || ""}${hospital.mobile}`;
    hospital.address = {
      country: String(fd.get("country") || ""),
      state: String(fd.get("state") || ""),
      city: String(fd.get("city") || ""),
      zip: String(fd.get("zip_code") || ""),
      address: String(fd.get("address") || ""),
    };
    const file = fd.get("image");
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
    return apiSuccess("Support ticket created!", {
      ticket,
      redirect: `/hospitals/support-ticket/${token}`,
    });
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
    await broadcastSupportMessage(ticket.token, { chat, sender_type: "VENDOR" });
    return apiSuccess("Message sent.", { chat });
  }

  return apiError("Unsupported hospital action.", null, 404);
}
