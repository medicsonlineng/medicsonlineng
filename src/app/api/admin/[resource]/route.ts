import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import ExcelJS from "exceljs";
import slugify from "slugify";
import { v4 as uuidv4 } from "uuid";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  Admin,
  AdminNotification,
  AdminRole,
  AdminRolePermission,
  AppOnboardScreen,
  AppSettings,
  BasicSettings,
  Blog,
  BlogCategory,
  Branch,
  ContactRequest,
  Coupon,
  CryptoAsset,
  CryptoTransaction,
  Currency,
  Department,
  Doctor,
  DoctorBooking,
  DoctorReview,
  Extension,
  Hospital,
  HospitalLoginLog,
  HospitalMailLog,
  HospitalOfflineWallet,
  HospitalWallet,
  Language,
  PaymentGateway,
  PaymentGatewayCurrency,
  PushNotificationRecord,
  ServiceBooking,
  SetupKyc,
  SetupPage,
  SetupSeo,
  SiteSection,
  Subscribe,
  SystemMaintenance,
  Transaction,
  TransactionSetting,
  Translation,
  UsefulLink,
  User,
  UserLoginLog,
  UserMailLog,
  UserNotification,
  UserSupportChat,
  UserSupportTicket,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  checkAdminPermission,
  checkDemoAppMode,
  generateTrxId,
  getAuthenticatedAdmin,
  hashPassword,
  isSuperAdmin,
  verifyPassword,
} from "@/lib/auth/helpers";
import { getAppBaseUrl } from "@/lib/auth/email-verification";
import {
  AdminRoleConst,
  formatExchangeRateText,
  GlobalConst,
  LanguageConst,
  PaymentGatewayConst,
  SiteSectionConst,
  SupportTicketConst,
} from "@/lib/constants";
import {
  renderBrandedEmailHtml,
  sendEmail,
} from "@/lib/mail/mailer";
import { getDefaultCurrency } from "@/lib/data/site-data";
import {
  ensureTransactionSettings,
  normalizeGatewayRatesForBaseCurrency,
  settleCashCommissionFromWallet,
} from "@/lib/payments";
import { DEFAULT_SITE_SECTIONS } from "@/lib/data/defaults";
import {
  broadcastHospitalNotification,
  broadcastSupportMessage,
  broadcastUserNotification,
  makePusherBeamsUserId,
  notifyAdminEvent,
  sendChunkedBeamsPush,
} from "@/lib/realtime/pusher";
import { getPublicAssetUrl, uploadFileToStorage } from "@/lib/storage/r2";
import { recomputeDoctorRating } from "@/lib/booking/engagement";
import {
  getPredefinedKeys,
  getTranslationsMap,
  writeLangJsonFile,
} from "@/lib/i18n";
import { DEFAULT_LANGUAGES } from "@/lib/data/defaults";
import fs from "node:fs";
import path from "node:path";

const RESOURCE_PERMISSION_MAP: Record<string, string> = {
  dashboard: "admin.dashboard",
  currencies: "admin.currency.index",
  "trx-settings": "admin.trx.settings.index",
  "booking-logs": "admin.booking.log.index",
  "money-out": "admin.money.out.index",
  "commission-settlements": "admin.commission.settlement.index",
  users: "admin.users.index",
  hospitals: "admin.hospitals.index",
  admins: "admin.admins.index",
  "web-settings": "admin.web.settings.basic.settings",
  "image-assets": "admin.web.settings.image.assets",
  "app-settings": "admin.app.settings.splash.screen",
  "onboard-screens": "admin.app.settings.onboard.index",
  languages: "admin.languages.index",
  "languages-export": "admin.languages.index",
  maintenance: "admin.system.maintenance.index",
  "email-config": "admin.setup.email.config",
  sections: "admin.setup.sections.section",
  blogs: "admin.setup.sections.section",
  "setup-pages": "admin.setup.pages.index",
  extensions: "admin.extensions.index",
  "useful-links": "admin.useful.links.index",
  "setup-kyc": "admin.setup.kyc.index",
  "payment-gateways": "admin.payment.gateway.view",
  "crypto-assets": "admin.crypto.assets.gateway.index",
  "push-notifications": "admin.push.notification.config",
  "contact-messages": "admin.contact.messages.index",
  "contact-export": "admin.contact.messages.index",
  subscribers: "admin.subscriber.index",
  cookie: "admin.cookie.index",
  "server-info": "admin.server.info.index",
  "support-tickets": "admin.support.ticket.index",
};

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const res = await handleAdminGet(req, context);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  return res;
}

async function handleAdminGet(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const admin = await getAuthenticatedAdmin(req);
  if (!admin) return apiError("Admin authentication required.", null, 401);

  const { resource } = await context.params;
  await connectDB();

  const reqPerm = RESOURCE_PERMISSION_MAP[resource];
  if (reqPerm && !(await checkAdminPermission(admin, reqPerm))) {
    return apiError("You do not have permission to access this resource.", null, 403);
  }

  if (resource === "dashboard") {
    const defCur = await getDefaultCurrency();
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();
    const daysInMonth = new Date(thisYear, thisMonth + 1, 0).getDate();
    const lastMonthDate = new Date(thisYear, thisMonth - 1, 1);

    const [
      usersAll,
      usersActive,
      usersUnverified,
      usersBanned,
      hospitalsAll,
      hospitalsActive,
      hospitalsKycPending,
      doctorsAll,
      doctorsActive,
      bookings,
      serviceBookings,
      onlineWallets,
      offlineWallets,
      withdrawals,
      blogCatsAll,
      blogCatsActive,
      blogsAll,
      blogsActive,
      ticketsAll,
      ticketsActive,
      ticketsPending,
      notifications,
    ] = await Promise.all([
      User.countDocuments({ deleted_at: null }),
      User.countDocuments({ status: true, deleted_at: null }),
      User.countDocuments({ email_verified: false, deleted_at: null }),
      User.countDocuments({ status: false, deleted_at: null }),
      Hospital.countDocuments({ deleted_at: null }),
      Hospital.countDocuments({ status: true, deleted_at: null }),
      Hospital.countDocuments({ kyc_verified: { $ne: GlobalConst.APPROVED }, deleted_at: null }),
      Doctor.countDocuments(),
      Doctor.countDocuments({ status: 1 }),
      DoctorBooking.find()
        .select("trx_id price total_charge payable_price payment_method status doctor_id hospital_id createdAt")
        .populate("doctor_id", "name")
        .populate("hospital_id", "hospital_name")
        .sort({ createdAt: -1 })
        .lean(),
      ServiceBooking.find()
        .select("price total_charge payable_price status createdAt hospital_id")
        .lean(),
      HospitalWallet.find(defCur._id ? { currency_id: defCur._id } : {}).select("balance").lean(),
      HospitalOfflineWallet.find().select("balance").lean(),
      Transaction.find({ type: PaymentGatewayConst.TYPEWITHDRAW })
        .select("request_amount total_charge status createdAt")
        .lean(),
      BlogCategory.countDocuments(),
      BlogCategory.countDocuments({ status: true }),
      Blog.countDocuments(),
      Blog.countDocuments({ status: true }),
      UserSupportTicket.countDocuments(),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.ACTIVE }),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.PENDING }),
      AdminNotification.find().sort({ createdAt: -1 }).limit(15).lean(),
    ]);

    let totalBookingMoney = 0;
    let thisMonthMoney = 0;
    let lastMonthMoney = 0;
    let totalProfit = 0;
    let thisMonthProfit = 0;
    let lastMonthProfit = 0;
    let onlineBookingEarnings = 0;
    let cashBookingEarnings = 0;

    const pendingMonthly = Array(12).fill(0);
    const completeMonthly = Array(12).fill(0);
    const dailyCompleteData = Array(daysInMonth).fill(0);
    const dailyPendingData = Array(daysInMonth).fill(0);
    let confirmedBookings = 0;
    let pendingBookings = 0;

    for (const b of bookings) {
      const dt = new Date(b.createdAt);
      const isCanceled = b.status === PaymentGatewayConst.STATUS_REJECTED;
      const amt = isCanceled ? 0 : Number(b.price || b.payable_price || 0);
      const chg = isCanceled ? 0 : Number(b.total_charge || 0);

      totalBookingMoney += amt;
      totalProfit += chg;
      if (!isCanceled) {
        if (b.payment_method === GlobalConst.ONLINE_PAYMENT) {
          onlineBookingEarnings += amt;
        } else {
          cashBookingEarnings += amt;
        }
      }

      if (dt.getFullYear() === thisYear && dt.getMonth() === thisMonth) {
        thisMonthMoney += amt;
        thisMonthProfit += chg;
      } else if (
        dt.getFullYear() === lastMonthDate.getFullYear() &&
        dt.getMonth() === lastMonthDate.getMonth()
      ) {
        lastMonthMoney += amt;
        lastMonthProfit += chg;
      }
      if (b.status === PaymentGatewayConst.STATUS_SUCCESS) {
        confirmedBookings++;
        if (dt.getFullYear() === thisYear) completeMonthly[dt.getMonth()]++;
        if (dt.getFullYear() === thisYear && dt.getMonth() === thisMonth) {
          dailyCompleteData[dt.getDate() - 1]++;
        }
      } else if (b.status === PaymentGatewayConst.STATUS_PENDING) {
        pendingBookings++;
        if (dt.getFullYear() === thisYear) pendingMonthly[dt.getMonth()]++;
        if (dt.getFullYear() === thisYear && dt.getMonth() === thisMonth) {
          dailyPendingData[dt.getDate() - 1]++;
        }
      }
    }

    let homeServiceTotalMoney = 0;
    let homeServiceCompleted = 0;
    let homeServicePending = 0;
    let serviceProfitTotal = 0;
    let serviceProfitThisMonth = 0;
    let serviceProfitLastMonth = 0;
    for (const s of serviceBookings) {
      const sdt = new Date(s.createdAt);
      const isCanceled = s.status === PaymentGatewayConst.STATUS_REJECTED;
      const samt = isCanceled ? 0 : Number(s.price || s.payable_price || 0);
      const schg = isCanceled ? 0 : Number(s.total_charge || 0);
      if (!isCanceled) {
        homeServiceTotalMoney += Number(s.payable_price || s.price || 0);
        totalBookingMoney += samt;
        serviceProfitTotal += schg;
        if (sdt.getFullYear() === thisYear && sdt.getMonth() === thisMonth) {
          thisMonthMoney += samt;
          serviceProfitThisMonth += schg;
        } else if (
          sdt.getFullYear() === lastMonthDate.getFullYear() &&
          sdt.getMonth() === lastMonthDate.getMonth()
        ) {
          lastMonthMoney += samt;
          serviceProfitLastMonth += schg;
        }
      }
      if (s.status === PaymentGatewayConst.STATUS_SUCCESS) homeServiceCompleted++;
      else if (s.status === PaymentGatewayConst.STATUS_PENDING) homeServicePending++;
    }

    const totalHospitalOnlineBalance = onlineWallets.reduce((s, w) => s + Number(w.balance || 0), 0);
    const totalHospitalOfflineBalance = offlineWallets.reduce((s, w) => s + Number(w.balance || 0), 0);

    let withdrawalsApprovedTotal = 0;
    let withdrawalsPendingTotal = 0;
    let withdrawalFeeProfit = 0;
    let withdrawalFeeThisMonth = 0;
    let withdrawalFeeLastMonth = 0;
    for (const w of withdrawals) {
      const wdt = new Date(w.createdAt);
      if (w.status === PaymentGatewayConst.STATUS_SUCCESS) {
        withdrawalsApprovedTotal += Number(w.request_amount || 0);
        const wChg = Number(w.total_charge || 0);
        withdrawalFeeProfit += wChg;
        if (wdt.getFullYear() === thisYear && wdt.getMonth() === thisMonth) {
          withdrawalFeeThisMonth += wChg;
        } else if (
          wdt.getFullYear() === lastMonthDate.getFullYear() &&
          wdt.getMonth() === lastMonthDate.getMonth()
        ) {
          withdrawalFeeLastMonth += wChg;
        }
      } else if (w.status === PaymentGatewayConst.STATUS_PENDING) {
        withdrawalsPendingTotal += Number(w.request_amount || 0);
      }
    }

    const combinedBookingProfitTotal = totalProfit + serviceProfitTotal;
    const combinedThisMonthProfit = thisMonthProfit + serviceProfitThisMonth + withdrawalFeeThisMonth;
    const combinedLastMonthProfit = lastMonthProfit + serviceProfitLastMonth + withdrawalFeeLastMonth;

    return apiSuccess("Admin dashboard loaded", {
      currency: defCur,
      kpis: {
        users: { total: usersAll, active: usersActive, unverified: usersUnverified, banned: usersBanned },
        hospitals: { total: hospitalsAll, active: hospitalsActive, kycPending: hospitalsKycPending },
        doctors: { total: doctorsAll, active: doctorsActive, inactive: doctorsAll - doctorsActive },
        bookings: { total: bookings.length, confirmed: confirmedBookings, pending: pendingBookings },
        homeServices: {
          total: serviceBookings.length,
          completed: homeServiceCompleted,
          pending: homeServicePending,
          money: homeServiceTotalMoney,
        },
        hospitalEarnings: {
          onlineWalletTotal: totalHospitalOnlineBalance,
          offlineWalletTotal: totalHospitalOfflineBalance,
          onlineBookingsTotal: onlineBookingEarnings,
          cashBookingsTotal: cashBookingEarnings,
          homeServiceTotal: homeServiceTotalMoney,
          withdrawalsApproved: withdrawalsApprovedTotal,
          withdrawalsPending: withdrawalsPendingTotal,
          withdrawalFeeProfit,
          bookingFeeProfit: combinedBookingProfitTotal,
        },
        blogCategories: { total: blogCatsAll, active: blogCatsActive, inactive: blogCatsAll - blogCatsActive },
        blogs: { total: blogsAll, active: blogsActive, inactive: blogsAll - blogsActive },
        tickets: { total: ticketsAll, active: ticketsActive, pending: ticketsPending },
        money: { total: totalBookingMoney, thisMonth: thisMonthMoney, lastMonth: lastMonthMoney },
        profit: {
          total: combinedBookingProfitTotal + withdrawalFeeProfit,
          thisMonth: combinedThisMonthProfit,
          lastMonth: combinedLastMonthProfit,
          bookingProfitTotal: combinedBookingProfitTotal,
          withdrawalFeeProfit,
        },
      },
      charts: {
        pendingMonthly,
        completeMonthly,
        monthDays: Array.from({ length: daysInMonth }, (_, i) => `${thisYear}-${String(thisMonth + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
        dailyCompleteData,
        dailyPendingData,
        userAnalytics: [usersActive, usersUnverified, usersBanned, usersAll],
      },
      latestBookings: bookings.slice(0, 10),
      notifications,
    });
  }

  if (resource === "currencies") {
    await normalizeGatewayRatesForBaseCurrency();
    const q = req.nextUrl.searchParams.get("q") || "";
    const filter = q
      ? { $or: [{ name: { $regex: q, $options: "i" } }, { code: { $regex: q, $options: "i" } }] }
      : {};
    const currencies = await Currency.find(filter).sort({ default: -1, createdAt: 1 }).lean();
    return apiSuccess("Currencies loaded", { currencies });
  }

  if (resource === "trx-settings") {
    const [settings, defCur] = await Promise.all([
      ensureTransactionSettings(),
      getDefaultCurrency(),
    ]);
    return apiSuccess("Transaction settings loaded", { settings, currency: defCur });
  }

  if (resource === "booking-logs") {
    const typeParam = req.nextUrl.searchParams.get("type");
    const statusParam = req.nextUrl.searchParams.get("status");
    const trxId = req.nextUrl.searchParams.get("trx_id");
    if (typeParam === "home-service") {
      const filter: Record<string, unknown> = {};
      if (statusParam === "pending") filter.status = PaymentGatewayConst.STATUS_PENDING;
      if (statusParam === "complete") filter.status = PaymentGatewayConst.STATUS_SUCCESS;
      if (statusParam === "canceled") filter.status = PaymentGatewayConst.STATUS_REJECTED;
      const [serviceLogs, defCur] = await Promise.all([
        ServiceBooking.find(filter)
          .populate("user_id", "firstname lastname email")
          .populate("hospital_id", "hospital_name email")
          .sort({ createdAt: -1 })
          .lean(),
        getDefaultCurrency(),
      ]);
      return apiSuccess("Home service logs loaded", { serviceLogs, currency: defCur });
    }
    if (trxId) {
      const booking = await DoctorBooking.findOne({ trx_id: trxId })
        .populate("doctor_id", "name specialty fees contact address")
        .populate("schedule_id", "from_time to_time day")
        .populate("user_id", "firstname lastname email username")
        .populate("hospital_id", "hospital_name email")
        .lean();
      if (!booking) return apiError("Booking log not found.", null, 404);
      const prescription_url = booking.prescription?.file
        ? `/api/files/signed?key=${encodeURIComponent(booking.prescription.file)}`
        : null;
      return apiSuccess("Booking log details", { booking: { ...booking, prescription_url } });
    }
    const filter: Record<string, unknown> = {};
    if (statusParam === "pending") filter.status = PaymentGatewayConst.STATUS_PENDING;
    if (statusParam === "complete") filter.status = PaymentGatewayConst.STATUS_SUCCESS;
    if (statusParam === "canceled") filter.status = PaymentGatewayConst.STATUS_REJECTED;
    const [rawLogs, defCur] = await Promise.all([
      DoctorBooking.find(filter)
        .populate("doctor_id", "name specialty fees contact address")
        .populate("schedule_id", "from_time to_time day")
        .populate("user_id", "firstname lastname email")
        .populate("hospital_id", "hospital_name email")
        .sort({ createdAt: -1 })
        .lean(),
      getDefaultCurrency(),
    ]);
    const logs = rawLogs.map((l) => ({
      ...l,
      prescription_url: l.prescription?.file
        ? `/api/files/signed?key=${encodeURIComponent(l.prescription.file)}`
        : null,
    }));
    return apiSuccess("Booking logs loaded", { logs, currency: defCur });
  }

  if (resource === "money-out") {
    const statusParam = req.nextUrl.searchParams.get("status");
    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      const trx = await Transaction.findById(id)
        .populate("hospital_id", "hospital_name email username")
        .populate("payment_gateway_currency_id")
        .lean();
      if (!trx) return apiError("Withdrawal log not found.", null, 404);
      return apiSuccess("Withdrawal details", { transaction: trx });
    }
    const filter: Record<string, unknown> = { type: PaymentGatewayConst.TYPEWITHDRAW };
    if (statusParam === "pending") filter.status = PaymentGatewayConst.STATUS_PENDING;
    if (statusParam === "complete") filter.status = PaymentGatewayConst.STATUS_SUCCESS;
    if (statusParam === "canceled") filter.status = PaymentGatewayConst.STATUS_REJECTED;
    const logs = await Transaction.find(filter)
      .populate("hospital_id", "hospital_name email username")
      .populate("payment_gateway_currency_id", "name currency_code")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Money out logs loaded", { logs });
  }

  if (resource === "commission-settlements") {
    const statusParam = req.nextUrl.searchParams.get("status");
    const hospitalIdParam = req.nextUrl.searchParams.get("hospital_id");
    const defCur = await getDefaultCurrency();

    const logFilter: Record<string, unknown> = {
      type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
    };
    if (statusParam === "pending") logFilter.status = PaymentGatewayConst.STATUS_PENDING;
    if (statusParam === "complete") logFilter.status = PaymentGatewayConst.STATUS_SUCCESS;
    if (statusParam === "canceled") logFilter.status = PaymentGatewayConst.STATUS_REJECTED;
    if (hospitalIdParam) logFilter.hospital_id = hospitalIdParam;

    const [
      hospitals,
      onlineWallets,
      offlineWallets,
      completedDocCash,
      completedSvcCash,
      pendingDocCash,
      pendingSvcCash,
      allSettlements,
      filteredLogs,
    ] = await Promise.all([
      Hospital.find({ deleted_at: null })
        .select("hospital_name email username mobile status kyc_verified")
        .lean(),
      HospitalWallet.find(defCur._id ? { currency_id: defCur._id } : {})
        .select("hospital_id balance")
        .lean(),
      HospitalOfflineWallet.find().select("hospital_id balance").lean(),
      DoctorBooking.find({ payment_method: "cash", status: 1 })
        .select("hospital_id total_charge")
        .lean(),
      ServiceBooking.find({ payment_method: "cash", status: 1 })
        .select("hospital_id total_charge")
        .lean(),
      DoctorBooking.find({ payment_method: "cash", status: 2 })
        .select("hospital_id total_charge")
        .lean(),
      ServiceBooking.find({ payment_method: "cash", status: 2 })
        .select("hospital_id total_charge")
        .lean(),
      Transaction.find({ type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT })
        .select("hospital_id request_amount status")
        .lean(),
      Transaction.find(logFilter)
        .populate("hospital_id", "hospital_name email username")
        .populate("payment_gateway_currency_id", "name currency_code")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const onlineWalletMap = new Map<string, number>();
    for (const w of onlineWallets) {
      onlineWalletMap.set(w.hospital_id.toString(), Number(w.balance || 0));
    }
    const offlineWalletMap = new Map<string, number>();
    for (const ow of offlineWallets) {
      offlineWalletMap.set(ow.hospital_id.toString(), Number(ow.balance || 0));
    }

    const accruedMap = new Map<string, number>();
    const cashCountMap = new Map<string, number>();
    for (const b of completedDocCash) {
      const hid = b.hospital_id?.toString();
      if (!hid) continue;
      accruedMap.set(hid, (accruedMap.get(hid) || 0) + Number(b.total_charge || 0));
      cashCountMap.set(hid, (cashCountMap.get(hid) || 0) + 1);
    }
    for (const s of completedSvcCash) {
      const hid = s.hospital_id?.toString();
      if (!hid) continue;
      accruedMap.set(hid, (accruedMap.get(hid) || 0) + Number(s.total_charge || 0));
      cashCountMap.set(hid, (cashCountMap.get(hid) || 0) + 1);
    }

    const upcomingMap = new Map<string, number>();
    for (const b of [...pendingDocCash, ...pendingSvcCash]) {
      const hid = b.hospital_id?.toString();
      if (!hid) continue;
      upcomingMap.set(hid, (upcomingMap.get(hid) || 0) + Number(b.total_charge || 0));
    }

    const settledMap = new Map<string, number>();
    const pendingSettlementMap = new Map<string, number>();
    for (const t of allSettlements) {
      const hid = t.hospital_id?.toString();
      if (!hid) continue;
      if (t.status === PaymentGatewayConst.STATUS_SUCCESS) {
        settledMap.set(hid, (settledMap.get(hid) || 0) + Number(t.request_amount || 0));
      } else if (t.status === PaymentGatewayConst.STATUS_PENDING) {
        pendingSettlementMap.set(
          hid,
          (pendingSettlementMap.get(hid) || 0) + Number(t.request_amount || 0)
        );
      }
    }

    let totalCashCommission = 0;
    let totalSettled = 0;
    let totalPendingReview = 0;
    let totalOutstanding = 0;
    let hospitalsWithBalanceCount = 0;

    const hospitalBalances = hospitals
      .map((h) => {
        const hid = h._id.toString();
        const accrued = Number((accruedMap.get(hid) || 0).toFixed(2));
        const settled = Number((settledMap.get(hid) || 0).toFixed(2));
        const pendingReview = Number((pendingSettlementMap.get(hid) || 0).toFixed(2));
        const upcoming = Number((upcomingMap.get(hid) || 0).toFixed(2));
        const outstanding = Math.max(0, Number((accrued - settled).toFixed(2)));
        const availableToSettle = Math.max(
          0,
          Number((outstanding - pendingReview).toFixed(2))
        );

        totalCashCommission += accrued;
        totalSettled += settled;
        totalPendingReview += pendingReview;
        totalOutstanding += outstanding;
        if (outstanding > 0) hospitalsWithBalanceCount += 1;

        return {
          hospital_id: hid,
          hospital_name: h.hospital_name,
          email: h.email,
          username: h.username,
          online_wallet_balance: Number((onlineWalletMap.get(hid) || 0).toFixed(2)),
          offline_wallet_balance: Number((offlineWalletMap.get(hid) || 0).toFixed(2)),
          accrued_commission: accrued,
          upcoming_cash_commission: upcoming,
          settled_commission: settled,
          pending_settlement: pendingReview,
          outstanding_commission: outstanding,
          available_to_settle: availableToSettle,
          completed_cash_count: cashCountMap.get(hid) || 0,
        };
      })
      .filter(
        (row) =>
          row.accrued_commission > 0 ||
          row.upcoming_cash_commission > 0 ||
          row.settled_commission > 0 ||
          row.pending_settlement > 0 ||
          row.online_wallet_balance > 0
      )
      .sort((a, b) => {
        if (b.outstanding_commission !== a.outstanding_commission) {
          return b.outstanding_commission - a.outstanding_commission;
        }
        return b.accrued_commission - a.accrued_commission;
      });

    const logs = filteredLogs.map((l) => {
      const det = (l.details || {}) as Record<string, unknown>;
      return {
        ...l,
        proof_url: det.proof_file
          ? `/api/files/signed?key=${encodeURIComponent(String(det.proof_file))}`
          : null,
      };
    });

    return apiSuccess("Cash commission settlements loaded", {
      currency: defCur,
      kpis: {
        totalCashCommission: Number(totalCashCommission.toFixed(2)),
        totalSettled: Number(totalSettled.toFixed(2)),
        totalPendingReview: Number(totalPendingReview.toFixed(2)),
        totalOutstanding: Number(totalOutstanding.toFixed(2)),
        hospitalsWithBalanceCount,
      },
      hospitalBalances,
      logs,
    });
  }

  if (resource === "users") {
    const username = req.nextUrl.searchParams.get("username");
    if (username) {
      const user = await User.findOne({ username, deleted_at: null }).lean();
      if (!user) return apiError("User not found.", null, 404);
      const [loginLogs, mailLogs, bookings, serviceBookingsCount, defCur] = await Promise.all([
        UserLoginLog.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(100).lean(),
        UserMailLog.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(100).lean(),
        DoctorBooking.find({ user_id: user._id }).select("status payable_price").lean(),
        ServiceBooking.countDocuments({ user_id: user._id }),
        getDefaultCurrency(),
      ]);
      const completedBookings = bookings.filter(
        (b) => b.status === PaymentGatewayConst.STATUS_SUCCESS
      ).length;
      const pendingBookings = bookings.filter(
        (b) => b.status === PaymentGatewayConst.STATUS_PENDING
      ).length;
      const canceledBookings = bookings.filter(
        (b) => b.status === PaymentGatewayConst.STATUS_REJECTED
      ).length;
      const totalSpent = bookings
        .filter((b) => b.status !== PaymentGatewayConst.STATUS_REJECTED)
        .reduce((sum, b) => sum + Number(b.payable_price || 0), 0);
      return apiSuccess("User details loaded", {
        user: { ...user, image_url: getPublicAssetUrl(user.image, "user-profile") },
        lastLogin: loginLogs[0]?.createdAt || null,
        loginLogs,
        mailLogs,
        bookingsCount: bookings.length,
        currency: defCur,
        kpis: {
          totalBookings: bookings.length,
          completedBookings,
          pendingBookings,
          canceledBookings,
          serviceBookingsCount,
          totalSpent,
        },
      });
    }
    const tab = req.nextUrl.searchParams.get("tab") || "all";
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const filter: Record<string, unknown> = { deleted_at: null };
    if (tab === "active") filter.status = true;
    if (tab === "banned") filter.status = false;
    if (tab === "email-unverified") filter.email_verified = false;
    if (q) {
      const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { firstname: { $regex: safeQ, $options: "i" } },
        { lastname: { $regex: safeQ, $options: "i" } },
        { email: { $regex: safeQ, $options: "i" } },
        { username: { $regex: safeQ, $options: "i" } },
        { mobile: { $regex: safeQ, $options: "i" } },
        { full_mobile: { $regex: safeQ, $options: "i" } },
      ];
    }
    const rawUsers = await User.find(filter).sort({ createdAt: -1 }).lean();
    const users = rawUsers.map((u) => ({
      ...u,
      image_url: getPublicAssetUrl(u.image, "user-profile"),
    }));
    return apiSuccess("Users loaded", { users });
  }

  if (resource === "hospitals") {
    const username = req.nextUrl.searchParams.get("username");
    if (username) {
      const hospital = await Hospital.findOne({ username, deleted_at: null }).lean();
      if (!hospital) return apiError("Hospital not found.", null, 404);
      const defCur = await getDefaultCurrency();
      let wallets = await HospitalWallet.find({ hospital_id: hospital._id })
        .populate("currency_id")
        .lean();
      if (wallets.length === 0) {
        const curDoc = await Currency.findOne({ default: true }).lean() || (await Currency.findOne({ status: true }).lean());
        if (curDoc) {
          await HospitalWallet.create({
            hospital_id: hospital._id,
            currency_id: curDoc._id,
            balance: 0,
            status: true,
          }).catch(() => {});
          wallets = await HospitalWallet.find({ hospital_id: hospital._id })
            .populate("currency_id")
            .lean();
        }
      }
      const [
        offlineWallet,
        loginLogs,
        mailLogs,
        doctorsCount,
        branchesCount,
        departmentsCount,
        bookingsCount,
        serviceBookingsCount,
        withdrawTrxs,
        allTransactions,
        doctorBookingsList,
        serviceBookingsList,
        supportTicketsCount,
      ] = await Promise.all([
        HospitalOfflineWallet.findOne({ hospital_id: hospital._id }).lean(),
        HospitalLoginLog.find({ hospital_id: hospital._id }).sort({ createdAt: -1 }).limit(100).lean(),
        HospitalMailLog.find({ hospital_id: hospital._id }).sort({ createdAt: -1 }).limit(100).lean(),
        Doctor.countDocuments({ hospital_id: hospital._id }),
        Branch.countDocuments({ hospital_id: hospital._id }),
        Department.countDocuments({ hospital_id: hospital._id }),
        DoctorBooking.countDocuments({ hospital_id: hospital._id }),
        ServiceBooking.countDocuments({ hospital_id: hospital._id }),
        Transaction.find({
          hospital_id: hospital._id,
          type: PaymentGatewayConst.TYPEWITHDRAW,
        })
          .select("request_amount total_charge status")
          .lean(),
        Transaction.find({ hospital_id: hospital._id })
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
        DoctorBooking.find({ hospital_id: hospital._id })
          .populate("doctor_id", "name")
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
        ServiceBooking.find({ hospital_id: hospital._id })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean(),
        UserSupportTicket.countDocuments({ hospital_id: hospital._id }),
      ]);

      // Use strict default-currency wallet (NGN unless changed) instead of blindly summing disparate currencies
      const defCurIdStr = defCur._id ? String(defCur._id) : "";
      const defaultWallet = wallets.find((w) => {
        const wc = w.currency_id as unknown as { _id?: unknown; code?: string } | null;
        return (wc?._id && String(wc._id) === defCurIdStr) || wc?.code === defCur.code;
      });
      const onlineBalance = Number(defaultWallet?.balance ?? wallets[0]?.balance ?? 0);
      const offlineBalance = Number(offlineWallet?.balance || 0);
      const withdrawalsTotal = withdrawTrxs
        .filter((t) => t.status === PaymentGatewayConst.STATUS_SUCCESS)
        .reduce((sum, t) => sum + Number(t.request_amount || 0), 0);
      const withdrawalsPending = withdrawTrxs
        .filter((t) => t.status === PaymentGatewayConst.STATUS_PENDING)
        .reduce((sum, t) => sum + Number(t.request_amount || 0), 0);

      let doctorOnlineEarnings = 0;
      let doctorCashEarnings = 0;
      let platformFeesGenerated = 0;
      for (const b of doctorBookingsList) {
        if (b.status === PaymentGatewayConst.STATUS_REJECTED) continue;
        platformFeesGenerated += Number(b.total_charge || 0);
        if (b.payment_method === GlobalConst.ONLINE_PAYMENT) doctorOnlineEarnings += Number(b.price || 0);
        else doctorCashEarnings += Number(b.price || 0);
      }
      let homeServiceEarnings = 0;
      for (const s of serviceBookingsList) {
        if (s.status === PaymentGatewayConst.STATUS_REJECTED) continue;
        homeServiceEarnings += Number(s.price || 0);
        platformFeesGenerated += Number(s.total_charge || 0);
      }

      return apiSuccess("Hospital details loaded", {
        hospital: { ...hospital, image_url: getPublicAssetUrl(hospital.image, "hospital-profile") },
        lastLogin: loginLogs[0]?.createdAt || null,
        wallets,
        offlineWallet,
        loginLogs,
        mailLogs,
        transactions: allTransactions,
        recentBookings: doctorBookingsList.slice(0, 15),
        recentServiceBookings: serviceBookingsList.slice(0, 15),
        currency: defCur,
        kpis: {
          onlineBalance,
          offlineBalance,
          doctorsCount,
          branchesCount,
          departmentsCount,
          bookingsCount,
          serviceBookingsCount,
          withdrawalsTotal,
          withdrawalsPending,
          withdrawalsCount: withdrawTrxs.length,
          supportTicketsCount,
          doctorOnlineEarnings,
          doctorCashEarnings,
          homeServiceEarnings,
          platformFeesGenerated,
        },
      });
    }
    const tab = req.nextUrl.searchParams.get("tab") || "all";
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const filter: Record<string, unknown> = { deleted_at: null };
    if (tab === "active") filter.status = true;
    if (tab === "banned") filter.status = false;
    if (tab === "email-unverified") filter.email_verified = false;
    if (tab === "kyc-unverified") filter.kyc_verified = { $ne: GlobalConst.APPROVED };
    if (q) {
      const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { hospital_name: { $regex: safeQ, $options: "i" } },
        { email: { $regex: safeQ, $options: "i" } },
        { username: { $regex: safeQ, $options: "i" } },
        { mobile: { $regex: safeQ, $options: "i" } },
        { full_mobile: { $regex: safeQ, $options: "i" } },
      ];
    }
    const defCur = await getDefaultCurrency();
    const [rawHospitals, onlineWallets, offlineWallets, bookingAgg, serviceAgg, withdrawAgg, doctorAgg] =
      await Promise.all([
        Hospital.find(filter).sort({ createdAt: -1 }).lean(),
        HospitalWallet.find(defCur._id ? { currency_id: defCur._id } : {})
          .select("hospital_id balance")
          .lean(),
        HospitalOfflineWallet.find().select("hospital_id balance").lean(),
        DoctorBooking.aggregate([
          { $match: { status: { $ne: PaymentGatewayConst.STATUS_REJECTED } } },
          {
            $group: {
              _id: "$hospital_id",
              doctorEarnings: { $sum: "$price" },
              platformFees: { $sum: "$total_charge" },
              bookingsCount: { $sum: 1 },
            },
          },
        ]),
        ServiceBooking.aggregate([
          { $match: { status: { $ne: PaymentGatewayConst.STATUS_REJECTED } } },
          {
            $group: {
              _id: "$hospital_id",
              homeServiceEarnings: { $sum: "$price" },
              servicePlatformFees: { $sum: "$total_charge" },
              serviceCount: { $sum: 1 },
            },
          },
        ]),
        Transaction.aggregate([
          { $match: { type: PaymentGatewayConst.TYPEWITHDRAW } },
          {
            $group: {
              _id: { hospital_id: "$hospital_id", status: "$status" },
              total: { $sum: "$request_amount" },
            },
          },
        ]),
        Doctor.aggregate([{ $group: { _id: "$hospital_id", count: { $sum: 1 } } }]),
      ]);

    const onlineMap = new Map(onlineWallets.map((w) => [String(w.hospital_id), Number(w.balance || 0)]));
    const offlineMap = new Map(offlineWallets.map((w) => [String(w.hospital_id), Number(w.balance || 0)]));
    const bMap = new Map(bookingAgg.map((b) => [String(b._id), b]));
    const sMap = new Map(serviceAgg.map((s) => [String(s._id), s]));
    const dMap = new Map(doctorAgg.map((d) => [String(d._id), Number(d.count || 0)]));
    const wMap = new Map<string, { approved: number; pending: number }>();
    for (const w of withdrawAgg) {
      const hid = String(w._id?.hospital_id || "");
      if (!hid) continue;
      const entry = wMap.get(hid) || { approved: 0, pending: 0 };
      if (w._id.status === PaymentGatewayConst.STATUS_SUCCESS) entry.approved += Number(w.total || 0);
      if (w._id.status === PaymentGatewayConst.STATUS_PENDING) entry.pending += Number(w.total || 0);
      wMap.set(hid, entry);
    }

    const hospitals = rawHospitals.map((h) => {
      const hid = String(h._id);
      const bk = bMap.get(hid);
      const sv = sMap.get(hid);
      const wd = wMap.get(hid) || { approved: 0, pending: 0 };
      const onlineBal = onlineMap.get(hid) || 0;
      const offlineBal = offlineMap.get(hid) || 0;
      const docEarn = Number(bk?.doctorEarnings || 0);
      const srvEarn = Number(sv?.homeServiceEarnings || 0);
      return {
        ...h,
        image_url: getPublicAssetUrl(h.image, "hospital-profile"),
        earnings: {
          onlineBalance: onlineBal,
          offlineBalance: offlineBal,
          doctorEarnings: docEarn,
          homeServiceEarnings: srvEarn,
          totalGross: docEarn + srvEarn,
          platformFees: Number(bk?.platformFees || 0) + Number(sv?.servicePlatformFees || 0),
          bookingsCount: Number(bk?.bookingsCount || 0),
          serviceCount: Number(sv?.serviceCount || 0),
          doctorsCount: dMap.get(hid) || 0,
          withdrawalsApproved: wd.approved,
          withdrawalsPending: wd.pending,
        },
      };
    });
    return apiSuccess("Hospitals loaded", { hospitals, currency: defCur });
  }

  if (resource === "admins") {
    const [admins, roles, permissions] = await Promise.all([
      Admin.find().populate("role_ids", "name").sort({ createdAt: 1 }).lean(),
      AdminRole.find().sort({ createdAt: 1 }).lean(),
      AdminRolePermission.find().populate("admin_role_id", "name").lean(),
    ]);
    return apiSuccess("Admin care data loaded", { admins, roles, permissions });
  }

  if (resource === "web-settings") {
    const [basic, seo] = await Promise.all([
      BasicSettings.findOne().lean(),
      SetupSeo.findOne().lean(),
    ]);
    return apiSuccess("Web settings loaded", { basic, seo });
  }

  if (resource === "app-settings") {
    const [appSettings, rawScreens] = await Promise.all([
      AppSettings.findOne().lean(),
      AppOnboardScreen.find().sort({ createdAt: -1 }).lean(),
    ]);
    const screens = rawScreens.map((s) => ({
      ...s,
      image_url: getPublicAssetUrl(s.image, "app-images"),
    }));
    const enrichedApp = appSettings
      ? {
          ...appSettings,
          splash_screen_image_url: getPublicAssetUrl(appSettings.splash_screen_image, "app-images"),
          hospital_splash_screen_image_url: getPublicAssetUrl(
            appSettings.hospital_splash_screen_image,
            "app-images"
          ),
        }
      : null;
    return apiSuccess("App settings loaded", { appSettings: enrichedApp, screens });
  }

  if (resource === "languages") {
    const code = req.nextUrl.searchParams.get("code")?.toLowerCase().trim();
    if (code) {
      const [lang, mergedMessages] = await Promise.all([
        Language.findOne({ code }).lean(),
        getTranslationsMap(code),
      ]);
      const fallbackLang = DEFAULT_LANGUAGES.find((l) => l.code === code) || null;
      return apiSuccess("Language info loaded", {
        language: lang || fallbackLang,
        messages: mergedMessages,
        predefinedKeys: getPredefinedKeys(),
      });
    }
    const dbLangs = await Language.find().sort({ createdAt: 1 }).lean();
    const languages = dbLangs.length > 0 ? dbLangs : DEFAULT_LANGUAGES;
    return apiSuccess("Languages loaded", { languages });
  }

  if (resource === "languages-export") {
    const code = req.nextUrl.searchParams.get("code")?.toLowerCase().trim();
    const format = (req.nextUrl.searchParams.get("format") || "xlsx").toLowerCase();

    if (format === "json" && code) {
      const messages = await getTranslationsMap(code);
      return new NextResponse(JSON.stringify(messages, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${code}.json"`,
        },
      });
    }

    const dbLangs = await Language.find().sort({ createdAt: 1 }).lean();
    const targetLangs = code
      ? [code]
      : (dbLangs.length > 0 ? dbLangs : DEFAULT_LANGUAGES).map((l) => l.code);

    const maps = await Promise.all(targetLangs.map((c) => getTranslationsMap(c)));
    const allKeysSet = new Set<string>(getPredefinedKeys());
    for (const m of maps) {
      for (const k of Object.keys(m)) allKeysSet.add(k);
    }
    const allKeys = Array.from(allKeysSet);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Languages");
    sheet.columns = [
      { header: "Key", key: "Key", width: 42 },
      ...targetLangs.map((c) => ({ header: c, key: c, width: 38 })),
    ];
    for (const k of allKeys) {
      const row: Record<string, string> = { Key: k };
      targetLangs.forEach((c, idx) => {
        row[c] = maps[idx][k] ?? "";
      });
      sheet.addRow(row);
    }

    const buf = await workbook.xlsx.writeBuffer();
    const filename = code ? `language-${code}.xlsx` : "languages-all.xlsx";
    return new NextResponse(Buffer.from(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  if (resource === "maintenance") {
    const maintenance = await SystemMaintenance.findOne({
      slug: GlobalConst.SYSTEM_MAINTENANCE,
    }).lean();
    return apiSuccess("Maintenance loaded", { maintenance });
  }

  if (resource === "sections") {
    const key = req.nextUrl.searchParams.get("key");
    if (key) {
      const doc = await SiteSection.findOne({ key }).lean();
      const value =
        doc?.value && Object.keys(doc.value).length > 0
          ? doc.value
          : DEFAULT_SITE_SECTIONS[key] || {};
      return apiSuccess("Section loaded", { section: { key, value } });
    }
    const sections = await SiteSection.find().lean();
    return apiSuccess("Sections loaded", { sections });
  }

  if (resource === "blogs") {
    const [blogs, categories] = await Promise.all([
      Blog.find().populate("category_id").sort({ createdAt: -1 }).lean(),
      BlogCategory.find().sort({ createdAt: -1 }).lean(),
    ]);
    return apiSuccess("Blogs loaded", { blogs, categories });
  }

  if (resource === "setup-pages") {
    const pages = await SetupPage.find().sort({ createdAt: 1 }).lean();
    return apiSuccess("Setup pages loaded", { pages });
  }

  if (resource === "extensions") {
    const extensions = await Extension.find().lean();
    return apiSuccess("Extensions loaded", { extensions });
  }

  if (resource === "useful-links") {
    const links = await UsefulLink.find().sort({ createdAt: 1 }).lean();
    return apiSuccess("Useful links loaded", { links });
  }

  if (resource === "setup-kyc") {
    const kycs = await SetupKyc.find().lean();
    return apiSuccess("KYC configurations loaded", { kycs });
  }

  if (resource === "payment-gateways") {
    await normalizeGatewayRatesForBaseCurrency();
    const type = req.nextUrl.searchParams.get("type");
    const slug = req.nextUrl.searchParams.get("slug");
    const filter: Record<string, unknown> = {};
    if (type) filter.type = type.toUpperCase();
    if (slug) filter.slug = slug;
    const [gateways, currencies] = await Promise.all([
      PaymentGateway.find(filter).sort({ code: 1 }).lean(),
      PaymentGatewayCurrency.find().lean(),
    ]);
    return apiSuccess("Payment gateways loaded", { gateways, currencies });
  }

  if (resource === "crypto-assets") {
    const [assets, txns] = await Promise.all([
      CryptoAsset.find().populate("payment_gateway_id", "name alias").lean(),
      CryptoTransaction.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    return apiSuccess("Crypto assets loaded", { assets, transactions: txns });
  }

  if (resource === "push-notifications") {
    const [basic, records] = await Promise.all([
      BasicSettings.findOne().lean(),
      PushNotificationRecord.find().sort({ createdAt: -1 }).limit(50).lean(),
    ]);
    return apiSuccess("Push notification data loaded", {
      config: basic?.push_notification_config || {},
      broadcast: basic?.broadcast_config || {},
      records,
    });
  }

  if (resource === "contact-messages") {
    const messages = await ContactRequest.find().sort({ createdAt: -1 }).lean();
    return apiSuccess("Contact messages loaded", { messages });
  }

  if (resource === "contact-export") {
    const messages = await ContactRequest.find().sort({ createdAt: -1 }).lean();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Contact Requests");
    sheet.columns = [
      { header: "Name", key: "name", width: 25 },
      { header: "Email", key: "email", width: 32 },
      { header: "Message", key: "message", width: 60 },
      { header: "Replied", key: "reply", width: 12 },
      { header: "Created At", key: "createdAt", width: 24 },
    ];
    for (const m of messages) {
      sheet.addRow({
        name: m.name,
        email: m.email,
        message: m.message,
        reply: m.reply ? "Yes" : "No",
        createdAt: new Date(m.createdAt).toISOString(),
      });
    }
    const buf = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="contact-requests.xlsx"`,
      },
    });
  }

  if (resource === "subscribers") {
    const subscribers = await Subscribe.find().sort({ createdAt: -1 }).lean();
    return apiSuccess("Subscribers loaded", { subscribers });
  }

  if (resource === "cookie") {
    const section = await SiteSection.findOne({ key: SiteSectionConst.SITE_COOKIE }).lean();
    return apiSuccess("Cookie settings loaded", { cookie: section?.value || {} });
  }

  if (resource === "support-tickets") {
    const token = req.nextUrl.searchParams.get("token");
    if (token) {
      const ticket = await UserSupportTicket.findOne({ token }).lean();
      if (!ticket) return apiError("Ticket not found.", null, 404);
      const chats = await UserSupportChat.find({ user_support_ticket_id: ticket._id })
        .sort({ createdAt: 1 })
        .lean();
      return apiSuccess("Ticket conversation loaded", { ticket, chats });
    }
    const status = req.nextUrl.searchParams.get("status");
    const filter: Record<string, unknown> = {};
    if (status === "pending") filter.status = SupportTicketConst.PENDING;
    if (status === "active") filter.status = SupportTicketConst.ACTIVE;
    if (status === "solved") filter.status = SupportTicketConst.SOLVED;
    const [tickets, pendingCount, activeCount, solvedCount, allCount] = await Promise.all([
      UserSupportTicket.find(filter)
        .populate("user_id", "username")
        .populate("hospital_id", "username hospital_name")
        .sort({ updatedAt: -1 })
        .lean(),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.PENDING }),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.ACTIVE }),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.SOLVED }),
      UserSupportTicket.countDocuments(),
    ]);
    return apiSuccess("Support tickets loaded", {
      tickets,
      counts: { pending: pendingCount, active: activeCount, solved: solvedCount, all: allCount },
    });
  }

  if (resource === "coupons") {
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    return apiSuccess("Coupons loaded", { coupons });
  }

  if (resource === "reviews") {
    const reviews = await DoctorReview.find()
      .populate("doctor_id", "name slug specialty avg_rating review_count")
      .populate("hospital_id", "hospital_name")
      .populate("user_id", "firstname lastname email")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Doctor reviews loaded", { reviews });
  }

  if (resource === "server-info") {
    return apiSuccess("Server info loaded", {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      nextVersion: "15.3.0",
      database: "MongoDB (Mongoose)",
      storage: process.env.R2_ACCOUNT_ID ? "Cloudflare R2 (Configured)" : "Cloudflare R2 (Local Fallback Active)",
      appMode: process.env.APP_MODE || "live",
      timezone: process.env.APP_TIMEZONE || "Africa/Lagos",
    });
  }

  return apiError("Unsupported admin GET resource.", null, 404);
}

function revalidateAll() {
  revalidateTag("site-data");
  revalidateTag("i18n");
  revalidateTag("catalog-data");
  revalidatePath("/", "layout");
}

const REVALIDATE_RESOURCES = new Set([
  "currencies",
  "trx-settings",
  "web-settings",
  "web-settings-assets",
  "image-assets",
  "app-settings",
  "onboard-screens",
  "languages",
  "maintenance",
  "email-config",
  "push-notifications",
  "sections",
  "blogs",
  "hospitals",
  "setup-pages",
  "extensions",
  "useful-links",
  "setup-kyc",
  "payment-gateways",
  "cookie",
  "cache-clear",
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const { resource } = await context.params;
  const res = await handleAdminPost(req, context);
  if (res.ok && REVALIDATE_RESOURCES.has(resource)) {
    revalidateAll();
  }
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  return res;
}

async function handleAdminPost(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const admin = await getAuthenticatedAdmin(req);
  if (!admin) return apiError("Admin authentication required.", null, 401);
  const demoErr = checkDemoAppMode();
  if (demoErr) return demoErr;

  const { resource } = await context.params;
  await connectDB();

  const reqPerm = RESOURCE_PERMISSION_MAP[resource];
  if (reqPerm && !(await checkAdminPermission(admin, reqPerm))) {
    return apiError("You do not have permission to access this resource.", null, 403);
  }

  // Handle multipart routes first (image assets, blogs, profile)
  const ct = req.headers.get("content-type") || "";
  if (ct.includes("multipart/form-data")) {
    const fd = await req.formData();

    if (resource === "booking-logs") {
      const trxId = String(fd.get("trx_id") || "");
      const notes = String(fd.get("notes") || "").trim();
      const file = fd.get("prescription");
      if (!trxId) return apiError("Booking ID is required.", null, 422);
      if (!notes && !(file instanceof File && file.size > 0)) {
        return apiError("Please attach a prescription file or enter prescription notes.", null, 422);
      }
      const booking = await DoctorBooking.findOne({ trx_id: trxId })
        .populate("doctor_id", "name specialty")
        .populate("user_id", "firstname lastname email");
      if (!booking) return apiError("Booking not found.", null, 404);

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
        uploaded_by: admin.firstname ? `${admin.firstname} (Admin)` : "Administrator",
        uploaded_at: new Date(),
      };
      booking.markModified("prescription");
      await booking.save();

      const bData = (booking.booking_data as { data?: { email?: string; name?: string } })?.data;
      const uObj = booking.user_id as unknown as { _id?: unknown; email?: string; firstname?: string } | null;
      const docName = (booking.doctor_id as unknown as { name?: string } | null)?.name || "Doctor";
      const targetEmail = bData?.email || uObj?.email || "";

      if (booking.user_id) {
        await UserNotification.create({
          user_id: booking.user_id,
          message: {
            title: `Prescription shared for booking ${booking.trx_id}`,
            doctor: docName,
            date: booking.date,
            success: "Prescription Available",
          },
        }).catch(() => {});
      }

      if (targetEmail) {
        const basic = await BasicSettings.findOne().lean();
        if (basic?.email_notification) {
          await sendEmail({
            to: targetEmail,
            subject: `Prescription & Update - ${booking.trx_id}`,
            html: renderBrandedEmailHtml({
              siteName: basic?.site_name || "MedicsOnline",
              greeting: `Hello <strong>${bData?.name || uObj?.firstname || "Patient"}</strong>,`,
              title: "Prescription Shared",
              bodyHtml: `<p>An administrator has shared a prescription / update for your appointment <strong>${booking.trx_id}</strong>.</p>${
                notes ? `<p><strong>Notes:</strong><br/>${notes.replace(/\n/g, "<br/>")}</p>` : ""
              }${fileKey ? `<p>Sign in to your account under <strong>My Bookings</strong> to view or download the prescription file.</p>` : ""}`,
              details: [
                ["Booking ID", booking.trx_id],
                ["Doctor", docName],
                ["Date", booking.date],
              ],
            }),
          }).catch(() => {});
        }
      }

      return apiSuccess("Prescription shared & patient notified!", {
        booking,
        prescription_url: fileKey ? `/api/files/signed?key=${encodeURIComponent(fileKey)}` : null,
      });
    }

    if (resource === "image-assets") {
      const fields = [
        "site_logo",
        "site_logo_dark",
        "site_fav",
        "site_fav_dark",
        "hospital_site_logo",
        "hospital_site_logo_dark",
        "hospital_site_fav",
        "hospital_site_fav_dark",
      ];
      const update: Record<string, string> = {};
      for (const f of fields) {
        const file = fd.get(f);
        if (file instanceof File && file.size > 0) {
          const up = await uploadFileToStorage({
            buffer: Buffer.from(await file.arrayBuffer()),
            originalName: file.name,
            mimeType: file.type,
            category: "image-assets",
          });
          update[f] = up.key;
        }
      }
      await BasicSettings.findOneAndUpdate({}, update, { upsert: true });
      revalidateAll();
      return apiSuccess("Image assets updated!", update);
    }

    if (resource === "profile") {
      admin.firstname = String(fd.get("firstname") || admin.firstname).trim();
      admin.lastname = String(fd.get("lastname") || admin.lastname).trim();
      admin.phone = String(fd.get("phone") || admin.phone || "").trim() || null;
      admin.country = String(fd.get("country") || admin.country || "").trim() || null;
      admin.state = String(fd.get("state") || admin.state || "").trim() || null;
      admin.city = String(fd.get("city") || admin.city || "").trim() || null;
      admin.address = String(fd.get("address") || admin.address || "").trim() || null;
      const file = fd.get("image");
      if (file instanceof File && file.size > 0) {
        try {
          const up = await uploadFileToStorage({
            buffer: Buffer.from(await file.arrayBuffer()),
            originalName: file.name,
            mimeType: file.type,
            category: "admin-profile",
            oldKey: admin.image,
          });
          admin.image = up.key;
        } catch (err) {
          return apiError(
            err instanceof Error ? err.message : "Invalid profile image.",
            null,
            422
          );
        }
      }
      await admin.save();
      return apiSuccess("Admin profile updated!", {
        admin,
        image_url: getPublicAssetUrl(admin.image, "admin-profile"),
      });
    }

    if (resource === "app-settings") {
      const urlTitle = String(fd.get("url_title") || "").trim();
      const androidUrl = String(fd.get("android_url") || "").trim();
      const isoUrl = String(fd.get("iso_url") || "").trim();
      const syncDownload = String(fd.get("sync_download_section") || "1") !== "0";

      const isValidHttpUrl = (val: string) => {
        try {
          const u = new URL(val);
          return u.protocol === "http:" || u.protocol === "https:";
        } catch {
          return false;
        }
      };
      if (androidUrl && !isValidHttpUrl(androidUrl)) {
        return apiError("Android Store URL must be a valid http(s) URL.", null, 422);
      }
      if (isoUrl && !isValidHttpUrl(isoUrl)) {
        return apiError("iOS App Store URL must be a valid http(s) URL.", null, 422);
      }
      if (androidUrl && isoUrl && androidUrl === isoUrl) {
        return apiError("Android URL and iOS URL must be different.", null, 422);
      }

      const existingApp = await AppSettings.findOne().lean();
      const update: Record<string, unknown> = {
        version: String(fd.get("version") || "1.0.1").trim(),
        hospital_version: String(fd.get("hospital_version") || "1.0.1").trim(),
        url_title: urlTitle,
        android_url: androidUrl,
        iso_url: isoUrl,
      };
      const userSplash = fd.get("splash_screen_image");
      if (userSplash instanceof File && userSplash.size > 0) {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await userSplash.arrayBuffer()),
          originalName: userSplash.name,
          mimeType: userSplash.type,
          category: "app-images",
          oldKey: existingApp?.splash_screen_image || undefined,
        });
        update.splash_screen_image = up.key;
      }
      const hospSplash = fd.get("hospital_splash_screen_image");
      if (hospSplash instanceof File && hospSplash.size > 0) {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await hospSplash.arrayBuffer()),
          originalName: hospSplash.name,
          mimeType: hospSplash.type,
          category: "app-images",
          oldKey: existingApp?.hospital_splash_screen_image || undefined,
        });
        update.hospital_splash_screen_image = up.key;
      }
      await AppSettings.findOneAndUpdate({}, update, { upsert: true });

      // Sync store URLs & auto-QR to Home Page Download App Section when requested
      if (syncDownload && (androidUrl || isoUrl)) {
        const dlSec = await SiteSection.findOne({ key: SiteSectionConst.DOWNLOAD_APP_SECTION });
        const baseVal = (dlSec?.value as Record<string, unknown>) ||
          (DEFAULT_SITE_SECTIONS[SiteSectionConst.DOWNLOAD_APP_SECTION] as Record<string, unknown>) || {};
        const itemsObj = {
          ...((baseVal.items as Record<string, Record<string, unknown>>) || {}),
        };
        let modified = false;
        for (const [k, rawItem] of Object.entries(itemsObj)) {
          const item = { ...rawItem };
          const icon = String(item.icon || "").toLowerCase();
          if (androidUrl && (icon.includes("google-play") || icon.includes("android"))) {
            item.link = androidUrl;
            item.auto_qr = true;
            itemsObj[k] = item;
            modified = true;
          } else if (isoUrl && icon.includes("apple")) {
            item.link = isoUrl;
            item.auto_qr = true;
            itemsObj[k] = item;
            modified = true;
          }
        }
        if (modified) {
          await SiteSection.findOneAndUpdate(
            { key: SiteSectionConst.DOWNLOAD_APP_SECTION },
            {
              key: SiteSectionConst.DOWNLOAD_APP_SECTION,
              value: { ...baseVal, items: itemsObj },
              status: true,
            },
            { upsert: true }
          );
        }
      }

      return apiSuccess("App settings & home download QR links updated!");
    }

    if (resource === "languages") {
      const targetCode = String(fd.get("language") || "").toLowerCase().trim();
      const file = fd.get("file");
      if (!targetCode) {
        return apiError("Target language code is required.", null, 422);
      }
      if (!(file instanceof File) || file.size === 0) {
        return apiError("Please upload a .xlsx, .csv, or .json file.", null, 422);
      }

      const langDoc = await Language.findOne({ code: targetCode }).lean();
      if (!langDoc && !DEFAULT_LANGUAGES.some((l) => l.code === targetCode)) {
        return apiError("Selected language does not exist.", null, 404);
      }

      const existing = await getTranslationsMap(targetCode);
      const imported: Record<string, string> = {};
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const rawBuf = Buffer.from(await file.arrayBuffer());

      if (ext === "json") {
        try {
          const parsed = JSON.parse(rawBuf.toString("utf8"));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            for (const [k, v] of Object.entries(parsed)) {
              if (k.trim()) imported[k] = String(v ?? "");
            }
          }
        } catch {
          return apiError("Invalid JSON file uploaded.", null, 422);
        }
      } else if (ext === "csv" || ext === "xlsx") {
        try {
          const workbook = new ExcelJS.Workbook();
          if (ext === "csv") {
            const text = rawBuf.toString("utf8");
            const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
            const parseCsvLine = (line: string): string[] => {
              const out: string[] = [];
              let cur = "";
              let inQuotes = false;
              for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"' && line[i + 1] === '"') {
                  cur += '"';
                  i++;
                } else if (ch === '"') {
                  inQuotes = !inQuotes;
                } else if (ch === "," && !inQuotes) {
                  out.push(cur.trim());
                  cur = "";
                } else {
                  cur += ch;
                }
              }
              out.push(cur.trim());
              return out;
            };
            const header = lines[0] ? parseCsvLine(lines[0]) : [];
            if (!header[0] || header[0].toLowerCase() !== "key") {
              return apiError(
                'File upload with wrong format. Make sure column 1 header is "Key".',
                null,
                422
              );
            }
            const langColIdx = header.findIndex(
              (h) => h.toLowerCase() === targetCode
            );
            const valueColIdx = langColIdx >= 0 ? langColIdx : 1;
            for (let r = 1; r < lines.length; r++) {
              const cells = parseCsvLine(lines[r]);
              const key = cells[0]?.trim();
              if (key) imported[key] = (cells[valueColIdx] ?? "").trim();
            }
          } else {
            await workbook.xlsx.load(rawBuf as unknown as ArrayBuffer);
            const sheet = workbook.worksheets[0];
            if (!sheet) {
              return apiError("Spreadsheet has no worksheets.", null, 422);
            }
            const headerRow = sheet.getRow(1);
            const headers: string[] = [];
            headerRow.eachCell((cell, colNumber) => {
              headers[colNumber] = String(cell.value ?? "").trim();
            });
            if ((headers[1] || "").toLowerCase() !== "key") {
              return apiError(
                'File upload with wrong format. Make sure column 1 header is "Key".',
                null,
                422
              );
            }
            const matchCol = headers.findIndex(
              (h, idx) => idx > 1 && h.toLowerCase() === targetCode
            );
            const valCol = matchCol > 1 ? matchCol : 2;
            sheet.eachRow((row, rowNumber) => {
              if (rowNumber === 1) return;
              const key = String(row.getCell(1).value ?? "").trim();
              if (key) {
                imported[key] = String(row.getCell(valCol).value ?? "").trim();
              }
            });
          }
        } catch (err) {
          return apiError(
            err instanceof Error ? err.message : "Failed to parse spreadsheet.",
            null,
            422
          );
        }
      } else {
        return apiError("Unsupported file format. Upload .xlsx, .csv, or .json.", null, 422);
      }

      const merged = { ...existing, ...imported };
      await Translation.findOneAndUpdate(
        { code: targetCode },
        { code: targetCode, messages: merged },
        { upsert: true }
      );
      writeLangJsonFile(targetCode, merged);
      revalidatePath("/", "layout");
      return apiSuccess(
        `Language updated successfully! (${Object.keys(imported).length} keys imported)`,
        { count: Object.keys(imported).length }
      );
    }

    return apiError("Unsupported multipart admin resource.", null, 400);
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (resource === "cache-clear") {
    revalidatePath("/", "layout");
    return apiSuccess("Application cache cleared successfully!");
  }

  if (resource === "notifications-clear") {
    admin.notification_clear_at = new Date();
    await admin.save();
    return apiSuccess("Notifications cleared.");
  }

  if (resource === "currencies") {
    const op = String(body.op || "create");
    if (op === "status") {
      const cur = await Currency.findById(body.id);
      if (!cur) return apiError("Currency not found.", null, 404);
      if (cur.default) return apiError("Cannot disable default currency.", null, 400);
      cur.status = !cur.status;
      await cur.save();
      return apiSuccess("Currency status updated.");
    }
    if (op === "default") {
      const cur = await Currency.findById(body.id);
      if (!cur) return apiError("Currency not found.", null, 404);
      await Currency.updateMany({}, { default: false });
      cur.default = true;
      cur.status = true;
      cur.rate = 1;
      await cur.save();
      const allHospitals = await Hospital.find({ deleted_at: null }).select("_id").lean();
      if (allHospitals.length > 0) {
        const existingWallets = await HospitalWallet.find({ currency_id: cur._id })
          .select("hospital_id")
          .lean();
        const hasSet = new Set(existingWallets.map((w) => String(w.hospital_id)));
        const missing = allHospitals
          .filter((h) => !hasSet.has(String(h._id)))
          .map((h) => ({ hospital_id: h._id, currency_id: cur._id, balance: 0, status: true }));
        if (missing.length > 0) {
          await HospitalWallet.insertMany(missing, { ordered: false }).catch(() => {});
        }
      }
      revalidatePath("/", "layout");
      return apiSuccess(`${cur.code} (${cur.symbol}) is now the default currency!`);
    }
    if (op === "delete") {
      const cur = await Currency.findById(body.id);
      if (cur?.default) return apiError("Cannot delete default currency.", null, 400);
      await Currency.deleteOne({ _id: body.id });
      return apiSuccess("Currency deleted.");
    }
    const payload = {
      admin_id: admin._id,
      country: String(body.country || "Nigeria"),
      name: String(body.name || ""),
      code: String(body.code || "").toUpperCase(),
      symbol: String(body.symbol || "₦"),
      type: (body.type === "CRYPTO" ? "CRYPTO" : "FIAT") as "FIAT" | "CRYPTO",
      rate: Number(body.rate || 1),
      sender: Boolean(body.sender ?? true),
      receiver: Boolean(body.receiver ?? true),
      flag: body.flag ? String(body.flag) : undefined,
    };
    if (op === "update" && body.id) {
      await Currency.findByIdAndUpdate(body.id, payload);
      return apiSuccess("Currency updated!");
    }
    await Currency.create(payload);
    return apiSuccess("Currency created!");
  }

  if (resource === "trx-settings") {
    const slug = String(body.slug || "doctor");
    const fixedCharge = Math.max(0, Number(body.fixed_charge || 0));
    const percentCharge = Math.max(0, Number(body.percent_charge || 0));
    const minLimit = Math.max(0, Number(body.min_limit || 0));
    const maxLimit = Math.max(0, Number(body.max_limit || 0));
    if (maxLimit > 0 && minLimit > maxLimit) {
      return apiError("Minimum limit cannot exceed maximum limit.", null, 422);
    }
    const status = body.status !== undefined ? Boolean(body.status) : true;
    await TransactionSetting.findOneAndUpdate(
      { slug },
      {
        fixed_charge: fixedCharge,
        percent_charge: percentCharge,
        min_limit: minLimit,
        max_limit: maxLimit,
        status,
      },
      { upsert: true }
    );
    return apiSuccess("Fees & charges updated!");
  }

  if (resource === "booking-logs") {
    const op = String(body.op || "doctor-status");
    if (op === "home-service-status") {
      const trxId = String(body.trx_id || "");
      const status = Number(body.status);
      const allowedStatuses: number[] = [
        PaymentGatewayConst.STATUS_SUCCESS,
        PaymentGatewayConst.STATUS_PENDING,
        PaymentGatewayConst.STATUS_REJECTED,
      ];
      if (!allowedStatuses.includes(status)) {
        return apiError("Invalid home service status.", null, 422);
      }
      const existing = await ServiceBooking.findOne({ trx_id: trxId })
        .populate("user_id", "email firstname")
        .populate("hospital_id", "hospital_name");
      if (!existing) return apiError("Home service booking not found.", null, 404);
      const prevStatus = existing.status;
      existing.status = status;
      await existing.save();

      if (
        prevStatus !== PaymentGatewayConst.STATUS_SUCCESS &&
        status === PaymentGatewayConst.STATUS_SUCCESS &&
        existing.payment_method === GlobalConst.CASH_PAYMENT &&
        existing.hospital_id
      ) {
        const hid = (existing.hospital_id as unknown as { _id?: unknown })?._id || existing.hospital_id;
        await HospitalOfflineWallet.findOneAndUpdate(
          { hospital_id: hid },
          { $inc: { balance: existing.price } },
          { upsert: true }
        );
      }
      const statusLabel =
        status === PaymentGatewayConst.STATUS_SUCCESS
          ? "Completed"
          : status === PaymentGatewayConst.STATUS_PENDING
          ? "Pending"
          : "Canceled";
      if (existing.user_id) {
        const uid = (existing.user_id as unknown as { _id?: unknown })?._id || existing.user_id;
        await UserNotification.create({
          user_id: uid,
          message: {
            title: `Home Service ${existing.trx_id} ${statusLabel}`,
            date: existing.date,
            success: statusLabel,
          },
        }).catch(() => {});
        await broadcastUserNotification(String(uid), {
          title: `Home Service #${existing.trx_id} ${statusLabel}`,
          subtitle: `${existing.date}`,
          href: "/user/service-booking",
        });
      }
      return apiSuccess("Home service booking status updated!", { booking: existing });
    }

    const trxId = String(body.trx_id || "");
    const status = Number(body.status);
    const allowedStatuses: number[] = [
      PaymentGatewayConst.STATUS_SUCCESS,
      PaymentGatewayConst.STATUS_PENDING,
      PaymentGatewayConst.STATUS_REJECTED,
    ];
    if (!allowedStatuses.includes(status)) {
      return apiError("Invalid booking status.", null, 422);
    }

    const existing = await DoctorBooking.findOne({ trx_id: trxId })
      .populate("doctor_id", "name")
      .populate("schedule_id", "from_time to_time")
      .populate("user_id", "email firstname");
    if (!existing) return apiError("Booking not found.", null, 404);
    const prevStatus = existing.status;
    existing.status = status;
    if (status === PaymentGatewayConst.STATUS_REJECTED && body.reject_reason) {
      existing.reject_reason = String(body.reject_reason).trim();
    }
    await existing.save();

    if (
      prevStatus === PaymentGatewayConst.STATUS_PENDING &&
      status === PaymentGatewayConst.STATUS_SUCCESS &&
      existing.payment_method === GlobalConst.CASH_PAYMENT &&
      existing.hospital_id
    ) {
      await HospitalOfflineWallet.findOneAndUpdate(
        { hospital_id: existing.hospital_id },
        { $inc: { balance: existing.price } },
        { upsert: true }
      );
    }

    const bData = (existing.booking_data as { data?: { email?: string; name?: string } })?.data;
    const uObj = existing.user_id as unknown as { email?: string; firstname?: string } | null;
    const docName = (existing.doctor_id as unknown as { name?: string } | null)?.name || "Doctor";
    const schedObj = existing.schedule_id as unknown as { from_time?: string; to_time?: string } | null;
    const schedTime = schedObj?.from_time && schedObj?.to_time ? `${schedObj.from_time} - ${schedObj.to_time}` : "";
    const statusLabel =
      status === PaymentGatewayConst.STATUS_SUCCESS
        ? "Completed"
        : status === PaymentGatewayConst.STATUS_PENDING
        ? "Pending"
        : "Canceled";

    if (existing.user_id) {
      await UserNotification.create({
        user_id: existing.user_id,
        message: {
          title: `Appointment ${existing.trx_id} ${statusLabel}`,
          doctor: docName,
          date: existing.date,
          from_time: schedObj?.from_time || "",
          to_time: schedObj?.to_time || "",
          success: statusLabel,
        },
      }).catch(() => {});
    }

    const targetEmail = bData?.email || uObj?.email || "";
    if (targetEmail) {
      const [basic, defCur] = await Promise.all([BasicSettings.findOne().lean(), getDefaultCurrency()]);
      if (basic?.email_notification) {
        await sendEmail({
          to: targetEmail,
          subject: `Doctor Booking ${statusLabel} - ${existing.trx_id}`,
          html: renderBrandedEmailHtml({
            siteName: basic?.site_name || "MedicsOnline",
            greeting: `Hello <strong>${bData?.name || uObj?.firstname || "Patient"}</strong>,`,
            title: `Booking Status Updated: ${statusLabel}`,
            bodyHtml: `<p>Your doctor appointment booking status has been updated by an administrator.</p>`,
            details: [
              ["Booking ID", existing.trx_id],
              ["Doctor", docName],
              ["Date", existing.date],
              ...(schedTime ? [["Time", schedTime] as [string, string]] : []),
              ["Total Payable", `${Number(existing.payable_price || 0).toFixed(2)} ${defCur.code}`],
              ["Status", statusLabel],
            ],
          }),
        }).catch(() => {});
      }
    }
    return apiSuccess("Booking status updated!", { booking: existing });
  }

  if (resource === "money-out") {
    const op = String(body.op || "");
    const id = String(body.id || "");
    const reason = String(body.reason || "").trim();
    if (op === "approve") {
      const trx = await Transaction.findOneAndUpdate(
        { _id: id, status: PaymentGatewayConst.STATUS_PENDING },
        { status: PaymentGatewayConst.STATUS_SUCCESS, reject_reason: null },
        { new: true }
      )
        .populate("hospital_id")
        .populate("payment_gateway_currency_id");
      if (!trx) return apiError("Pending withdrawal not found.", null, 404);
      const hosp = trx.hospital_id as unknown as { email?: string; hospital_name?: string };
      const gwCur = trx.payment_gateway_currency_id as unknown as { name?: string };
      const basic = await BasicSettings.findOne().lean();
      if (basic?.hospital_email_notification && hosp?.email) {
        await sendEmail({
          to: hosp.email,
          subject: `Withdraw Money Via ${gwCur?.name || "Payout"} Approved - ${trx.trx_id}`,
          html: renderBrandedEmailHtml({
            siteName: "MedicsOnline",
            greeting: `Hello <strong>${hosp.hospital_name || "Hospital"}</strong>!`,
            title: `Withdraw Money Approved (${gwCur?.name || "Payout"})`,
            bodyHtml: `<p>Your withdraw money request has been approved successfully.</p>`,
            details: [
              ["Transaction ID", trx.trx_id],
              ["Request Amount", `${Number(trx.request_amount || 0).toFixed(2)} ${trx.request_currency || "NGN"}`],
              ["Exchange Rate", formatExchangeRateText(trx.request_currency || "NGN", trx.payment_currency || "NGN", Number(trx.exchange_rate || 1))],
              ["Fees & Charges", `${Number(trx.total_charge || 0).toFixed(2)} ${trx.request_currency || "NGN"}`],
              ["Will Get", `${Number(trx.receive_amount || 0).toFixed(2)} ${trx.payment_currency || "NGN"}`],
              ["Total Payable", `${Number(trx.total_payable || 0).toFixed(2)} ${trx.request_currency || "NGN"}`],
              ["Status", "Success"],
              ["Date & Time", new Date().toLocaleString()],
            ],
          }),
        });
      }
      return apiSuccess("Withdrawal approved!", { transaction: trx });
    }
    if (op === "reject") {
      if (!reason) return apiError("Rejection reason is required.", null, 422);
      const trx = await withTransaction(async (session) => {
        const found = await Transaction.findOne({
          _id: id,
          status: PaymentGatewayConst.STATUS_PENDING,
        }).session(session || null);
        if (!found) throw new Error("Pending withdrawal not found.");
        found.status = PaymentGatewayConst.STATUS_REJECTED;
        found.reject_reason = reason;
        found.available_balance = Number(
          (found.available_balance + Number(found.total_payable || 0)).toFixed(8)
        );
        await found.save({ session });
        if (found.wallet_id) {
          await HospitalWallet.findByIdAndUpdate(
            found.wallet_id,
            { $inc: { balance: Number(found.total_payable || 0) } },
            { session }
          );
        }
        return found;
      });
      const [hosp, basic] = await Promise.all([
        Hospital.findById(trx.hospital_id),
        BasicSettings.findOne().lean(),
      ]);
      if (basic?.hospital_email_notification && hosp?.email) {
        await sendEmail({
          to: hosp.email,
          subject: `Withdrawal Rejected - ${trx.trx_id}`,
          html: renderBrandedEmailHtml({
            siteName: "MedicsOnline",
            greeting: `Hello <strong>${hosp.hospital_name || "Hospital"}</strong>!`,
            title: "Withdraw Money Request Rejected",
            bodyHtml: `<p>Your withdraw money request was rejected and the full payable amount has been refunded to your hospital wallet.</p>`,
            details: [
              ["Transaction ID", trx.trx_id],
              ["Request Amount", `${Number(trx.request_amount || 0).toFixed(2)} ${trx.request_currency || "NGN"}`],
              ["Reason", reason],
              ["Status", "Rejected (Refunded)"],
              ["Date & Time", new Date().toLocaleString()],
            ],
          }),
        });
      }
      return apiSuccess("Withdrawal rejected and refunded to hospital wallet!", { transaction: trx });
    }
    return apiError("Invalid money-out action.", null, 400);
  }

  if (resource === "commission-settlements") {
    const op = String(body.op || "");
    const id = String(body.id || "");
    const reason = String(body.reason || "").trim();

    if (op === "deduct-wallet") {
      const hospitalId = String(body.hospital_id || "");
      const amount = Number(Number(body.amount || 0).toFixed(2));
      const note = String(body.note || "").trim();
      if (!hospitalId || !Number.isFinite(amount) || amount <= 0) {
        return apiError("Valid hospital and positive amount are required.", null, 422);
      }
      try {
        const res = await settleCashCommissionFromWallet({
          hospitalId,
          amount,
          initiatedBy: "admin",
          adminId: admin._id.toString(),
          note,
        });
        return apiSuccess("Commission collected from hospital online wallet!", res);
      } catch (err) {
        return apiError(
          err instanceof Error ? err.message : "Could not collect commission from wallet.",
          null,
          400
        );
      }
    }

    if (op === "approve") {
      const trx = await Transaction.findOneAndUpdate(
        {
          _id: id,
          type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
          status: PaymentGatewayConst.STATUS_PENDING,
        },
        { status: PaymentGatewayConst.STATUS_SUCCESS, reject_reason: null },
        { new: true }
      ).populate("hospital_id");
      if (!trx) return apiError("Pending commission settlement not found.", null, 404);

      const hosp = trx.hospital_id as unknown as {
        _id?: { toString(): string };
        email?: string;
        hospital_name?: string;
      };
      const hid = hosp?._id?.toString();
      const amtText = `${Number(trx.request_amount || 0).toFixed(2)} ${trx.request_currency || "NGN"}`;
      if (hid) {
        await broadcastHospitalNotification(hid, {
          title: `Cash Settlement Approved (#${trx.trx_id})`,
          subtitle: `${amtText} approved by Admin`,
          href: "/hospitals/cash-settlement",
        });
      }
      const basic = await BasicSettings.findOne().lean();
      if ((basic?.hospital_email_notification || basic?.email_notification) && hosp?.email) {
        const subject = `Cash Commission Settlement Approved - ${trx.trx_id}`;
        const html = renderBrandedEmailHtml({
          siteName: basic?.site_name || "MedicsOnline",
          greeting: `Hello <strong>${hosp.hospital_name || "Hospital"}</strong>!`,
          title: "Cash Commission Settlement Approved",
          bodyHtml: `<p>Your manual cash commission settlement proof has been verified and approved by Admin.</p>`,
          details: [
            ["Transaction ID", trx.trx_id],
            ["Amount Settled", amtText],
            ["Status", "Approved / Settled"],
            ["Date & Time", new Date().toLocaleString()],
          ],
        });
        await Promise.all([
          hid
            ? HospitalMailLog.create({
                hospital_id: hid,
                method: "SMTP",
                subject,
                message: html,
              }).catch(() => {})
            : Promise.resolve(),
          sendEmail({ to: hosp.email, subject, html }).catch(() => {}),
        ]);
      }
      return apiSuccess("Cash commission settlement approved!", { transaction: trx });
    }

    if (op === "reject") {
      if (!reason) return apiError("Rejection reason is required.", null, 422);
      const trx = await Transaction.findOneAndUpdate(
        {
          _id: id,
          type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
          status: PaymentGatewayConst.STATUS_PENDING,
        },
        { status: PaymentGatewayConst.STATUS_REJECTED, reject_reason: reason },
        { new: true }
      ).populate("hospital_id");
      if (!trx) return apiError("Pending commission settlement not found.", null, 404);

      const hosp = trx.hospital_id as unknown as {
        _id?: { toString(): string };
        email?: string;
        hospital_name?: string;
      };
      const hid = hosp?._id?.toString();
      const amtText = `${Number(trx.request_amount || 0).toFixed(2)} ${trx.request_currency || "NGN"}`;
      if (hid) {
        await broadcastHospitalNotification(hid, {
          title: `Cash Settlement Rejected (#${trx.trx_id})`,
          subtitle: reason,
          href: "/hospitals/cash-settlement",
        });
      }
      const basic = await BasicSettings.findOne().lean();
      if ((basic?.hospital_email_notification || basic?.email_notification) && hosp?.email) {
        const subject = `Cash Commission Settlement Rejected - ${trx.trx_id}`;
        const html = renderBrandedEmailHtml({
          siteName: basic?.site_name || "MedicsOnline",
          greeting: `Hello <strong>${hosp.hospital_name || "Hospital"}</strong>!`,
          title: "Cash Commission Settlement Rejected",
          bodyHtml: `<p>Your cash commission settlement submission was rejected. Please review the reason below and submit again.</p>`,
          details: [
            ["Transaction ID", trx.trx_id],
            ["Amount", amtText],
            ["Reason", reason],
            ["Status", "Rejected"],
            ["Date & Time", new Date().toLocaleString()],
          ],
        });
        await Promise.all([
          hid
            ? HospitalMailLog.create({
                hospital_id: hid,
                method: "SMTP",
                subject,
                message: html,
              }).catch(() => {})
            : Promise.resolve(),
          sendEmail({ to: hosp.email, subject, html }).catch(() => {}),
        ]);
      }
      return apiSuccess("Cash commission settlement rejected.", { transaction: trx });
    }

    return apiError("Invalid commission settlement action.", null, 400);
  }

  if (resource === "users") {
    const op = String(body.op || "update");
    if (op === "delete") {
      const user = await User.findOne({ username: body.username, deleted_at: null });
      if (!user) return apiError("User not found.", null, 404);
      user.status = false;
      user.deleted_at = new Date();
      await user.save();
      return apiSuccess("User deleted successfully!");
    }
    if (op === "send-mail") {
      const user = await User.findOne({ username: body.username });
      if (!user) return apiError("User not found.", null, 404);
      const basic = await BasicSettings.findOne().lean();
      const siteName = basic?.site_name || "MedicsOnline";
      const mailRes = await sendEmail({
        to: user.email,
        subject: String(body.subject || `Message from ${siteName}`),
        html: renderBrandedEmailHtml({
          siteName,
          greeting: `Hello <strong>${user.firstname} ${user.lastname || ""}</strong>,`,
          title: String(body.subject || "Message from Admin"),
          bodyHtml: String(body.message || ""),
        }),
      });
      if (!mailRes.sent) return apiError(mailRes.error || "Failed to send email.", null, 500);
      await UserMailLog.create({
        user_id: user._id,
        method: "SMTP",
        subject: String(body.subject || ""),
        message: String(body.message || ""),
      });
      return apiSuccess("Email sent to user!");
    }
    if (op === "bulk-mail") {
      const group = String(body.user_type || "all");
      const filter: Record<string, unknown> = { deleted_at: null };
      if (group === "active") filter.status = true;
      if (group === "banned") filter.status = false;
      if (group === "email-unverified" || group === "email_unverified") filter.email_verified = false;
      if (group === "email-verified" || group === "email_verified") filter.email_verified = true;
      const [targets, basic] = await Promise.all([
        User.find(filter).select("email firstname lastname _id").lean(),
        BasicSettings.findOne().lean(),
      ]);
      const siteName = basic?.site_name || "MedicsOnline";
      let sentCount = 0;
      for (const t of targets) {
        const res = await sendEmail({
          to: t.email,
          subject: String(body.subject || "Announcement"),
          html: renderBrandedEmailHtml({
            siteName,
            greeting: `Hello <strong>${t.firstname} ${t.lastname || ""}</strong>,`,
            title: String(body.subject || "Announcement"),
            bodyHtml: String(body.message || ""),
          }),
        });
        if (res.sent) {
          sentCount++;
          await UserMailLog.create({
            user_id: t._id,
            method: "SMTP",
            subject: String(body.subject || ""),
            message: String(body.message || ""),
          });
        }
      }
      return apiSuccess(`Email sent to ${sentCount} of ${targets.length} user(s).`);
    }
    const user = await User.findOne({ username: body.username });
    if (!user) return apiError("User not found.", null, 404);
    user.firstname = String(body.firstname ?? user.firstname).trim();
    user.lastname = String(body.lastname ?? user.lastname ?? "").trim();
    if ("mobile_code" in body) {
      const cleaned = String(body.mobile_code || "").trim().replace(/^\++/, "");
      user.mobile_code = cleaned ? `+${cleaned}` : undefined;
    }
    if ("mobile" in body) {
      user.mobile = String(body.mobile || "").trim() || undefined;
    }
    if ("mobile_code" in body || "mobile" in body) {
      user.full_mobile = user.mobile ? `${user.mobile_code || ""}${user.mobile}` : undefined;
    }
    user.status = Boolean(body.status ?? user.status);
    user.email_verified = Boolean(body.email_verified ?? user.email_verified);
    if ("sms_verified" in body) user.sms_verified = Boolean(body.sms_verified);
    if ("kyc_verified" in body) user.kyc_verified = Number(body.kyc_verified);
    if ("two_factor_verified" in body) user.two_factor_verified = Boolean(body.two_factor_verified);
    if ("two_factor_status" in body) user.two_factor_status = Boolean(body.two_factor_status);
    user.address = {
      country: String(body.country ?? user.address?.country ?? ""),
      state: String(body.state ?? user.address?.state ?? ""),
      city: String(body.city ?? user.address?.city ?? ""),
      zip: String(body.zip ?? body.zip_code ?? user.address?.zip ?? ""),
      address: String(body.address ?? user.address?.address ?? ""),
    };
    await user.save();
    return apiSuccess("User details updated!", { user });
  }

  if (resource === "hospitals") {
    const op = String(body.op || "update");
    if (op === "delete") {
      const h = await Hospital.findOne({ username: body.username, deleted_at: null });
      if (!h) return apiError("Hospital not found.", null, 404);
      h.status = false;
      h.deleted_at = new Date();
      await h.save();
      return apiSuccess("Hospital deleted successfully!");
    }
    if (op === "kyc-approve") {
      const existing = await Hospital.findOne({ username: body.username });
      if (!existing) return apiError("Hospital not found.", null, 404);
      if (!existing.kyc_data?.data || existing.kyc_data.data.length === 0) {
        return apiError("Hospital has not submitted any KYC documents.", null, 400);
      }
      if (existing.kyc_verified === GlobalConst.APPROVED) {
        return apiError("Hospital KYC is already approved.", null, 400);
      }
      existing.kyc_verified = GlobalConst.APPROVED;
      existing.kyc_data = { ...existing.kyc_data, reject_reason: null };
      existing.markModified("kyc_data");
      await existing.save();
      if (existing.email) {
        const basic = await BasicSettings.findOne().lean();
        await sendEmail({
          to: existing.email,
          subject: "Hospital KYC Verification Approved",
          html: renderBrandedEmailHtml({
            siteName: basic?.hospital_site_name || basic?.site_name || "MedicsOnline Hospital",
            greeting: `Hello <strong>${existing.hospital_name}</strong>!`,
            title: "KYC Verification Approved",
            bodyHtml: `<p>Your hospital KYC verification has been approved by our team. You now have full access to hospital services and payouts.</p>`,
          }),
        }).catch(() => {});
      }
      return apiSuccess("Hospital KYC approved!", { hospital: existing });
    }
    if (op === "kyc-reject") {
      const reason = String(body.reason || "").trim();
      if (!reason) return apiError("Reject reason is required.", null, 422);
      const existing = await Hospital.findOne({ username: body.username });
      if (!existing) return apiError("Hospital not found.", null, 404);
      if (!existing.kyc_data?.data || existing.kyc_data.data.length === 0) {
        return apiError("Hospital has not submitted any KYC documents.", null, 400);
      }
      existing.kyc_verified = GlobalConst.REJECTED;
      existing.kyc_data = { ...existing.kyc_data, reject_reason: reason };
      existing.markModified("kyc_data");
      await existing.save();
      if (existing.email) {
        const basic = await BasicSettings.findOne().lean();
        await sendEmail({
          to: existing.email,
          subject: "Hospital KYC Verification Rejected",
          html: renderBrandedEmailHtml({
            siteName: basic?.hospital_site_name || basic?.site_name || "MedicsOnline Hospital",
            greeting: `Hello <strong>${existing.hospital_name}</strong>!`,
            title: "KYC Verification Rejected",
            bodyHtml: `<p>Your KYC submission was not approved. Please review the reason below and resubmit your documents.</p>`,
            details: [["Reject Reason", reason]],
          }),
        }).catch(() => {});
      }
      return apiSuccess("Hospital KYC rejected.", { hospital: existing });
    }
    if (op === "wallet-balance") {
      const amount = Number(body.amount || 0);
      const type = String(body.type || "add");
      const remark = String(body.remark || "Admin balance adjustment").trim();
      const walletId = String(body.wallet_id || "");
      const username = String(body.username || "");
      if (!Number.isFinite(amount) || amount <= 0) {
        return apiError("Amount must be greater than zero.", null, 422);
      }
      const targetHospital = username ? await Hospital.findOne({ username }).lean() : null;
      if (username && !targetHospital) {
        return apiError("Hospital not found.", null, 404);
      }
      const defCur = await getDefaultCurrency();
      try {
        const trx = await withTransaction(async (session) => {
          const delta = type === "subtract" ? -amount : amount;
          if (walletId === "offline") {
            if (!targetHospital) throw new Error("Hospital not found.");
            let offWallet = await HospitalOfflineWallet.findOne({ hospital_id: targetHospital._id }).session(session || null);
            if (!offWallet) {
              const [createdOff] = await HospitalOfflineWallet.create(
                [{ hospital_id: targetHospital._id, balance: 0 }],
                { session }
              );
              offWallet = createdOff;
            }
            if (offWallet.balance + delta < 0) {
              throw new Error("Resulting offline wallet balance cannot be negative.");
            }
            offWallet.balance = Number((offWallet.balance + delta).toFixed(8));
            await offWallet.save({ session });
            const [created] = await Transaction.create(
              [
                {
                  type: PaymentGatewayConst.TYPEADDSUBTRACTBALANCE,
                  trx_id: generateTrxId("AB", 10),
                  user_type: GlobalConst.ADMIN,
                  hospital_id: targetHospital._id,
                  request_amount: amount,
                  request_currency: defCur.code,
                  available_balance: offWallet.balance,
                  remark: `${remark} (Offline Wallet)`,
                  status: PaymentGatewayConst.STATUS_SUCCESS,
                },
              ],
              { session }
            );
            return created;
          }
          const wallet = await HospitalWallet.findOne({
            _id: walletId,
            ...(targetHospital ? { hospital_id: targetHospital._id } : {}),
          })
            .populate("currency_id")
            .session(session || null);
          if (!wallet) throw new Error("Hospital wallet not found.");
          if (wallet.balance + delta < 0) throw new Error("Resulting wallet balance cannot be negative.");
          wallet.balance = Number((wallet.balance + delta).toFixed(8));
          await wallet.save({ session });
          const curCode = (wallet.currency_id as unknown as { code?: string })?.code || defCur.code;
          const [created] = await Transaction.create(
            [
              {
                type: PaymentGatewayConst.TYPEADDSUBTRACTBALANCE,
                trx_id: generateTrxId("AB", 10),
                user_type: GlobalConst.ADMIN,
                hospital_id: wallet.hospital_id,
                wallet_id: wallet._id,
                request_amount: amount,
                request_currency: curCode,
                available_balance: wallet.balance,
                remark,
                status: PaymentGatewayConst.STATUS_SUCCESS,
              },
            ],
            { session }
          );
          return created;
        });
        return apiSuccess("Hospital wallet balance updated!", { transaction: trx });
      } catch (err) {
        return apiError(err instanceof Error ? err.message : "Balance update failed.", null, 400);
      }
    }
    if (op === "send-mail") {
      const h = await Hospital.findOne({ username: body.username });
      if (!h) return apiError("Hospital not found.", null, 404);
      const basic = await BasicSettings.findOne().lean();
      const siteName = basic?.hospital_site_name || basic?.site_name || "MedicsOnline Hospital";
      const mailRes = await sendEmail({
        to: h.email,
        subject: String(body.subject || `Message from ${siteName}`),
        html: renderBrandedEmailHtml({
          siteName,
          greeting: `Hello <strong>${h.hospital_name}</strong>,`,
          title: String(body.subject || "Message from Admin"),
          bodyHtml: String(body.message || ""),
        }),
      });
      if (!mailRes.sent) return apiError(mailRes.error || "Failed to send email.", null, 500);
      await HospitalMailLog.create({
        hospital_id: h._id,
        method: "SMTP",
        subject: String(body.subject || ""),
        message: String(body.message || ""),
      });
      return apiSuccess("Email sent to hospital!");
    }
    if (op === "bulk-mail") {
      const group = String(body.user_type || "all");
      const filter: Record<string, unknown> = { deleted_at: null };
      if (group === "active") filter.status = true;
      if (group === "banned") filter.status = false;
      if (group === "email-unverified") filter.email_verified = false;
      if (group === "kyc-unverified") filter.kyc_verified = { $ne: GlobalConst.APPROVED };
      const [targets, basic] = await Promise.all([
        Hospital.find(filter).select("email hospital_name _id").lean(),
        BasicSettings.findOne().lean(),
      ]);
      const siteName = basic?.hospital_site_name || basic?.site_name || "MedicsOnline Hospital";
      let sentCount = 0;
      for (const t of targets) {
        const res = await sendEmail({
          to: t.email,
          subject: String(body.subject || "Hospital Announcement"),
          html: renderBrandedEmailHtml({
            siteName,
            greeting: `Hello <strong>${t.hospital_name}</strong>,`,
            title: String(body.subject || "Hospital Announcement"),
            bodyHtml: String(body.message || ""),
          }),
        });
        if (res.sent) {
          sentCount++;
          await HospitalMailLog.create({
            hospital_id: t._id,
            method: "SMTP",
            subject: String(body.subject || ""),
            message: String(body.message || ""),
          });
        }
      }
      return apiSuccess(`Broadcast sent to ${sentCount} of ${targets.length} hospital(s).`);
    }
    const h = await Hospital.findOne({ username: body.username });
    if (!h) return apiError("Hospital not found.", null, 404);
    h.hospital_name = String(body.hospital_name ?? h.hospital_name).trim();
    if ("mobile_code" in body) {
      const cleaned = String(body.mobile_code || "").trim().replace(/^\++/, "");
      h.mobile_code = cleaned ? `+${cleaned}` : null;
    }
    if ("mobile" in body) {
      h.mobile = String(body.mobile || "").trim() || null;
    }
    if ("mobile_code" in body || "mobile" in body) {
      h.full_mobile = h.mobile ? `${h.mobile_code || ""}${h.mobile}` : null;
    }
    h.status = Boolean(body.status ?? h.status);
    h.email_verified = Boolean(body.email_verified ?? h.email_verified);
    h.kyc_verified = Number(body.kyc_verified ?? h.kyc_verified);
    if ("two_factor_verified" in body) h.two_factor_verified = Boolean(body.two_factor_verified);
    if ("two_factor_status" in body) h.two_factor_status = Boolean(body.two_factor_status);
    h.address = {
      country: String(body.country ?? h.address?.country ?? ""),
      state: String(body.state ?? h.address?.state ?? ""),
      city: String(body.city ?? h.address?.city ?? ""),
      zip: String(body.zip ?? body.zip_code ?? h.address?.zip ?? ""),
      address: String(body.address ?? h.address?.address ?? ""),
    };
    await h.save();
    return apiSuccess("Hospital details updated!", { hospital: h });
  }

  if (resource === "admins") {
    const op = String(body.op || "create");
    if (op === "create") {
      const passwordPlain = String(body.password || "appdevs");
      const roleIds = Array.isArray(body.role_ids) ? body.role_ids : [];
      const created = await Admin.create({
        firstname: String(body.firstname || "").trim(),
        lastname: String(body.lastname || "").trim(),
        username: String(body.username || "").trim(),
        email: String(body.email || "").trim().toLowerCase(),
        password: await hashPassword(passwordPlain),
        role_ids: roleIds,
        status: true,
      });
      const assignedRoles = await AdminRole.find({ _id: { $in: roleIds } }).select("name").lean();
      const roleNames = assignedRoles.map((r) => r.name).join(", ") || "Admin";
      const appUrl = getAppBaseUrl(req);
      await sendEmail({
        to: created.email,
        subject: "Login Credentials — MedicsOnline Admin",
        html: renderBrandedEmailHtml({
          siteName: "MedicsOnline Admin",
          greeting: `Hello <strong>${created.firstname}</strong>!`,
          title: "New Admin Login Credentials",
          bodyHtml: `<p>Your administrator account has been created. Here are your login credentials:</p>`,
          details: [
            ["Username", created.username],
            ["Email", created.email],
            ["Password", passwordPlain],
            ["Role", roleNames],
          ],
          ctaLabel: "Login Now",
          ctaUrl: `${appUrl}/admin/login`,
        }),
      });
      return apiSuccess("Admin created!", { admin: created });
    }
    if (op === "bulk-mail") {
      const subject = String(body.subject || "").trim();
      const message = String(body.message || "").trim();
      if (!subject || !message) return apiError("Subject and message are required.", null, 422);
      const targets = await Admin.find({ status: true }).select("email firstname").lean();
      let sentCount = 0;
      for (const a of targets) {
        const res = await sendEmail({
          to: a.email,
          subject,
          html: renderBrandedEmailHtml({
            siteName: "MedicsOnline Admin",
            greeting: `Hello <strong>${a.firstname}</strong>,`,
            title: subject,
            bodyHtml: message,
          }),
        });
        if (res.sent) sentCount++;
      }
      return apiSuccess(`Email sent to ${sentCount} of ${targets.length} admin(s)!`);
    }
    if (op === "update") {
      await Admin.findByIdAndUpdate(body.id, {
        firstname: body.firstname,
        lastname: body.lastname,
        role_ids: body.role_ids,
        status: body.status,
      });
      return apiSuccess("Admin updated!");
    }
    if (op === "delete") {
      const target = await Admin.findById(body.id);
      if (!target) return apiError("Admin not found.", null, 404);
      if (target._id.equals(admin._id) || (await isSuperAdmin(target))) {
        return apiError("Cannot delete Super Admin or yourself.", null, 403);
      }
      await Admin.deleteOne({ _id: target._id });
      return apiSuccess("Admin deleted.");
    }
    if (op === "role-create") {
      const role = await AdminRole.create({
        admin_id: admin._id,
        name: String(body.name || "").trim(),
        status: true,
      });
      return apiSuccess("Role created!", { role });
    }
    if (op === "role-update") {
      await AdminRole.findByIdAndUpdate(body.id, { name: String(body.name || "").trim() });
      return apiSuccess("Role updated!");
    }
    if (op === "role-delete") {
      const r = await AdminRole.findById(body.id);
      if (r?.name === AdminRoleConst.SUPER_ADMIN) {
        return apiError("Super Admin role cannot be deleted.", null, 403);
      }
      await AdminRole.deleteOne({ _id: body.id });
      return apiSuccess("Role deleted.");
    }
    if (op === "permission-save") {
      const roleId = String(body.admin_role_id || "");
      const name = String(body.name || "Role Permission").trim();
      const slug = slugify(name, { lower: true, strict: true }) || uuidv4();
      const routes = Array.isArray(body.routes) ? body.routes : [];
      await AdminRolePermission.findOneAndUpdate(
        { admin_role_id: roleId },
        {
          admin_role_id: roleId,
          admin_id: admin._id,
          name,
          slug,
          status: true,
          permissions: routes.map((r: string) => ({
            route: r,
            title: r,
            last_edit_by: admin._id,
          })),
        },
        { upsert: true }
      );
      return apiSuccess("Role permissions saved!");
    }
  }

  if (resource === "web-settings") {
    const op = String(body.op || "basic");
    if (op === "seo") {
      await SetupSeo.findOneAndUpdate(
        {},
        {
          title: body.title,
          desc: body.desc,
          tags: Array.isArray(body.tags) ? body.tags : [],
          last_edit_by: admin._id,
        },
        { upsert: true }
      );
      return apiSuccess("SEO settings updated!");
    }
    if (op === "activation") {
      const allowedActivationKeys = new Set([
        "user_registration",
        "secure_password",
        "agree_policy",
        "force_ssl",
        "email_verification",
        "sms_verification",
        "email_notification",
        "push_notification",
        "kyc_verification",
        "hospital_registration",
        "hospital_secure_password",
        "hospital_agree_policy",
        "hospital_email_verification",
        "hospital_sms_verification",
        "hospital_email_notification",
        "hospital_push_notification",
        "hospital_kyc_verification",
      ]);
      const key = String(body.key || "");
      if (!allowedActivationKeys.has(key)) {
        return apiError("Invalid activation setting key.", null, 422);
      }
      const nextVal = Boolean(body.value);
      if (
        nextVal &&
        (key === "email_verification" || key === "hospital_email_verification")
      ) {
        const cur = await BasicSettings.findOne().lean();
        const hasMail =
          Boolean(cur?.mail_config?.host && cur?.mail_config?.from) ||
          Boolean(process.env.MAIL_HOST || process.env.SMTP_HOST);
        if (!hasMail) {
          return apiError("You have to configure your system mail first.", null, 400);
        }
      }
      await BasicSettings.findOneAndUpdate(
        {},
        { $set: { [key]: nextVal } },
        { upsert: true }
      );
      revalidateAll();
      return apiSuccess("Basic settings status updated successfully!");
    }
    const rawBasic = { ...((body.data as Record<string, unknown>) || body) };
    delete rawBasic._id;
    delete rawBasic.__v;
    delete rawBasic.createdAt;
    delete rawBasic.updatedAt;
    delete rawBasic.op;
    delete rawBasic.mail_config;
    delete rawBasic.push_notification_config;
    delete rawBasic.broadcast_config;
    delete rawBasic.sms_config;
    await BasicSettings.findOneAndUpdate({}, { $set: rawBasic }, { upsert: true });
    revalidateAll();
    return apiSuccess("Basic settings updated!");
  }

  if (resource === "onboard-screens") {
    const op = String(body.op || "create");
    if (op === "delete") {
      await AppOnboardScreen.deleteOne({ _id: body.id });
      return apiSuccess("Onboard screen deleted.");
    }
    if (op === "status") {
      const s = await AppOnboardScreen.findById(body.id);
      if (s) {
        s.status = !s.status;
        await s.save();
      }
      return apiSuccess("Status toggled.");
    }
    if (op === "update" && body.id) {
      await AppOnboardScreen.findByIdAndUpdate(body.id, {
        title: body.title,
        sub_title: body.sub_title,
        image: body.image,
        type: body.type,
      });
      return apiSuccess("Onboard screen updated!");
    }
    await AppOnboardScreen.create({
      title: body.title,
      sub_title: body.sub_title,
      image: body.image || "f4d49cdd-a5c5-4a31-b7b2-177a395889d8.webp",
      type: body.type === "HOSPITAL" ? "HOSPITAL" : "USER",
      status: true,
      last_edit_by: admin._id,
    });
    return apiSuccess("Onboard screen added!");
  }

  if (resource === "languages") {
    const op = String(body.op || "create");
    if (op === "create") {
      const code = String(body.code || "").toLowerCase().trim();
      const name = String(body.name || "").trim();
      const dir = body.dir === "rtl" ? "rtl" : "ltr";
      if (!code || !name) {
        return apiError("Language name and code are required.", null, 422);
      }
      const dup = await Language.findOne({ $or: [{ code }, { name }] }).lean();
      if (dup) {
        return apiError("Language name or code already exists.", null, 422);
      }
      const hasDefault = await Language.exists({ status: true });
      const created = await Language.create({
        name,
        code,
        dir,
        status: !hasDefault,
        last_edit_by: admin._id,
      });
      const baseKeys: Record<string, string> = {};
      for (const k of getPredefinedKeys()) baseKeys[k] = k;
      await Translation.findOneAndUpdate(
        { code },
        { $setOnInsert: { code, messages: baseKeys } },
        { upsert: true }
      );
      writeLangJsonFile(code, baseKeys);
      revalidatePath("/", "layout");
      return apiSuccess("Language created successfully!", { language: created });
    }
    if (op === "update") {
      const id = String(body.id || "");
      const code = String(body.code || "").toLowerCase().trim();
      const name = String(body.name || "").trim();
      const dir = body.dir === "rtl" ? "rtl" : "ltr";
      const existing = await Language.findById(id);
      if (!existing) return apiError("Language not found.", null, 404);
      if (!code || !name) {
        return apiError("Language name and code are required.", null, 422);
      }
      const dup = await Language.findOne({
        _id: { $ne: existing._id },
        $or: [{ code }, { name }],
      }).lean();
      if (dup) {
        return apiError("Another language already uses that name or code.", null, 422);
      }
      const oldCode = existing.code;
      existing.name = name;
      existing.code = oldCode === LanguageConst.NOT_REMOVABLE ? LanguageConst.NOT_REMOVABLE : code;
      existing.dir = dir;
      existing.last_edit_by = admin._id;
      await existing.save();

      if (oldCode !== existing.code) {
        const prevMessages = await getTranslationsMap(oldCode);
        await Translation.findOneAndUpdate(
          { code: existing.code },
          { code: existing.code, messages: prevMessages },
          { upsert: true }
        );
        await Translation.deleteOne({ code: oldCode });
        writeLangJsonFile(existing.code, prevMessages);
      }
      revalidatePath("/", "layout");
      return apiSuccess("Language updated successfully!", { language: existing });
    }
    if (op === "default" || op === "status") {
      const target = await Language.findById(body.id);
      if (!target) return apiError("Language not found.", null, 404);
      await Language.updateMany({}, { status: false });
      target.status = true;
      await target.save();
      revalidatePath("/", "layout");
      return apiSuccess("Default language updated!", { language: target });
    }
    if (op === "delete") {
      const lang = await Language.findById(body.id);
      if (!lang) return apiError("Language not found.", null, 404);
      if (lang.code === LanguageConst.NOT_REMOVABLE) {
        return apiError(
          `Language (${lang.name}) is not removable.`,
          null,
          400
        );
      }
      const wasDefault = lang.status;
      await Language.deleteOne({ _id: body.id });
      await Translation.deleteOne({ code: lang.code });
      try {
        const jsonPath = path.join(process.cwd(), "data", "lang", `${lang.code}.json`);
        if (fs.existsSync(jsonPath)) fs.unlinkSync(jsonPath);
      } catch {
        // Ignore on read-only filesystem
      }
      if (wasDefault) {
        await Language.findOneAndUpdate(
          { code: LanguageConst.NOT_REMOVABLE },
          { status: true }
        );
      }
      revalidatePath("/", "layout");
      return apiSuccess("Language deleted successfully!");
    }
    if (op === "translations") {
      const code = String(body.code || "en").toLowerCase().trim();
      const incoming =
        body.messages && typeof body.messages === "object"
          ? (body.messages as Record<string, string>)
          : {};
      await Translation.findOneAndUpdate(
        { code },
        { code, messages: incoming },
        { upsert: true }
      );
      writeLangJsonFile(code, incoming);
      revalidatePath("/", "layout");
      return apiSuccess("Translations saved!");
    }
  }

  if (resource === "maintenance") {
    await SystemMaintenance.findOneAndUpdate(
      { slug: GlobalConst.SYSTEM_MAINTENANCE },
      {
        title: String(body.title || ""),
        details: String(body.details || ""),
        status: Boolean(body.status),
      },
      { upsert: true }
    );
    revalidateAll();
    return apiSuccess("System maintenance settings updated!");
  }

  if (resource === "email-config") {
    if (body.op === "test") {
      const to = String(body.email || admin.email);
      const res = await sendEmail({
        to,
        subject: "MedicsOnline Test Email",
        html: renderBrandedEmailHtml({
          siteName: "MedicsOnline",
          greeting: "Hello!",
          title: "Test Email Configuration",
          bodyHtml: "<p>This is a test mail from MedicsOnline Admin. Your SMTP email configuration is working properly.</p>",
        }),
      });
      if (!res.sent) return apiError(res.error || "Test email failed.", null, 400);
      return apiSuccess(`Test email sent to ${to}!`);
    }
    await BasicSettings.findOneAndUpdate({}, { mail_config: body.mail_config }, { upsert: true });
    return apiSuccess("Email configuration saved!");
  }

  if (resource === "sections") {
    const key = String(body.key || "");
    if (!key) return apiError("Section key is required.", null, 422);
    await SiteSection.findOneAndUpdate(
      { key },
      { key, value: body.value || {}, status: true },
      { upsert: true }
    );
    revalidateAll();
    return apiSuccess("Section content saved!");
  }

  if (resource === "blogs") {
    const op = String(body.op || "create");
    if (op === "category-create") {
      const langMap =
        body.language && typeof body.language === "object"
          ? (body.language as Record<string, { name?: string }>)
          : { en: { name: String(body.name || "").trim() } };
      const primaryName =
        langMap.en?.name?.trim() ||
        Object.values(langMap).find((v) => v?.name?.trim())?.name?.trim() ||
        String(body.name || "").trim();
      const slug = slugify(primaryName, { lower: true, strict: true }) || uuidv4();
      await BlogCategory.create({
        slug,
        name: { language: langMap },
        status: true,
      });
      return apiSuccess("Blog category created!");
    }
    if (op === "category-update") {
      const langMap =
        body.language && typeof body.language === "object"
          ? (body.language as Record<string, { name?: string }>)
          : { en: { name: String(body.name || "").trim() } };
      const primaryName =
        langMap.en?.name?.trim() ||
        Object.values(langMap).find((v) => v?.name?.trim())?.name?.trim() ||
        String(body.name || "").trim();
      const slug = slugify(primaryName, { lower: true, strict: true }) || uuidv4();
      await BlogCategory.findByIdAndUpdate(body.id, {
        slug,
        name: { language: langMap },
      });
      return apiSuccess("Blog category updated!");
    }
    if (op === "category-status") {
      const cat = await BlogCategory.findById(body.id);
      if (cat) {
        cat.status = !cat.status;
        await cat.save();
      }
      return apiSuccess("Blog category status updated.");
    }
    if (op === "category-delete") {
      await BlogCategory.deleteOne({ _id: body.id });
      return apiSuccess("Blog category deleted.");
    }
    if (op === "delete") {
      await Blog.deleteOne({ _id: body.id });
      return apiSuccess("Blog post deleted.");
    }
    if (op === "status") {
      const b = await Blog.findById(body.id);
      if (b) {
        b.status = !b.status;
        await b.save();
      }
      return apiSuccess("Blog status updated.");
    }
    const incomingLang =
      body.language && typeof body.language === "object"
        ? (body.language as Record<
            string,
            { title?: string; description?: string; tags?: string[] }
          >)
        : {
            en: {
              title: String(body.title || "").trim(),
              description: String(body.description || ""),
              tags: Array.isArray(body.tags) ? body.tags : [],
            },
          };
    const primaryTitle =
      incomingLang.en?.title?.trim() ||
      Object.values(incomingLang).find((v) => v?.title?.trim())?.title?.trim() ||
      String(body.title || "").trim();
    const slug = slugify(primaryTitle, { lower: true, strict: true }) || uuidv4();

    if (op === "update" && body.id) {
      const existing = await Blog.findById(body.id);
      if (!existing) return apiError("Blog post not found.", null, 404);
      const nextImage =
        body.image || existing.data?.image || "10063a33-7031-4e52-b792-f381d02e744c.webp";
      await Blog.findByIdAndUpdate(body.id, {
        category_id: body.category_id || existing.category_id,
        slug: body.slug || existing.slug || slug,
        data: {
          image: nextImage,
          language: incomingLang,
        },
      });
      return apiSuccess("Blog post updated!");
    }
    const doc = {
      category_id: body.category_id,
      slug: body.slug || slug,
      status: true,
      data: {
        image: body.image || "10063a33-7031-4e52-b792-f381d02e744c.webp",
        language: incomingLang,
      },
    };
    await Blog.create(doc);
    return apiSuccess("Blog post published!");
  }

  if (resource === "setup-pages") {
    const p = await SetupPage.findOne({ slug: body.slug });
    if (!p) return apiError("Page not found.", null, 404);
    p.status = !p.status;
    await p.save();
    revalidatePath("/", "layout");
    return apiSuccess("Page visibility updated.");
  }

  if (resource === "extensions") {
    const ext = await Extension.findById(body.id);
    if (!ext) return apiError("Extension not found.", null, 404);
    if (body.op === "status") {
      ext.status = ext.status === 1 ? 2 : 1;
    } else if (body.shortcode) {
      ext.shortcode = body.shortcode as typeof ext.shortcode;
    }
    await ext.save();
    revalidateAll();
    return apiSuccess("Extension updated!");
  }

  if (resource === "useful-links") {
    const op = String(body.op || "create");
    if (op === "delete") {
      await UsefulLink.deleteOne({ _id: body.id, editable: true });
      return apiSuccess("Useful link deleted.");
    }
    if (op === "status") {
      const l = await UsefulLink.findById(body.id);
      if (l) {
        l.status = !l.status;
        await l.save();
      }
      return apiSuccess("Useful link status updated.");
    }
    const titleLangMap =
      body.title_language && typeof body.title_language === "object"
        ? (body.title_language as Record<string, { title?: string }>)
        : { en: { title: String(body.title || "").trim() } };
    const contentLangMap =
      body.content_language && typeof body.content_language === "object"
        ? (body.content_language as Record<string, { content?: string }>)
        : { en: { content: String(body.content || "") } };
    const primaryTitle =
      titleLangMap.en?.title?.trim() ||
      Object.values(titleLangMap).find((v) => v?.title?.trim())?.title?.trim() ||
      String(body.title || "").trim();
    const slug = slugify(primaryTitle, { lower: true, strict: true }) || uuidv4();
    if (op === "update" && body.id) {
      const existing = await UsefulLink.findById(body.id);
      if (!existing) return apiError("Useful link not found.", null, 404);
      await UsefulLink.findByIdAndUpdate(body.id, {
        title: { language: titleLangMap },
        content: { language: contentLangMap },
      });
      return apiSuccess("Useful link updated!");
    }
    await UsefulLink.create({
      slug: body.slug || slug,
      url: body.slug || slug,
      title: { language: titleLangMap },
      content: { language: contentLangMap },
      status: true,
      type: GlobalConst.UNKNOWN,
      editable: true,
    });
    return apiSuccess("Useful link created!");
  }

  if (resource === "setup-kyc") {
    const updatePayload: Record<string, unknown> = { last_edit_by: admin._id };
    if (Array.isArray(body.fields)) updatePayload.fields = body.fields;
    if (typeof body.status === "boolean") updatePayload.status = body.status;
    await SetupKyc.findOneAndUpdate(
      { slug: "hospital" },
      updatePayload,
      { upsert: true }
    );
    return apiSuccess("Hospital KYC configuration updated!");
  }

  if (resource === "payment-gateways") {
    const op = String(body.op || "update");
    if (op === "status") {
      const gw = await PaymentGateway.findById(body.id);
      if (gw) {
        gw.status = !gw.status;
        await gw.save();
      }
      return apiSuccess("Gateway status updated.");
    }
    if (op === "update-automatic") {
      await PaymentGateway.findByIdAndUpdate(body.id, {
        credentials: body.credentials,
        env: body.env,
        last_edit_by: admin._id,
      });
      if (Array.isArray(body.currencies)) {
        for (const c of body.currencies as Array<Record<string, unknown>>) {
          if (c._id) {
            await PaymentGatewayCurrency.findByIdAndUpdate(c._id, {
              min_limit: Number(c.min_limit || 0),
              max_limit: Number(c.max_limit || 0),
              fixed_charge: Number(c.fixed_charge || 0),
              percent_charge: Number(c.percent_charge || 0),
              rate: Number(c.rate || 1),
            });
          }
        }
      }
      return apiSuccess("Automatic payment gateway updated!");
    }
    if (op === "create-manual") {
      const defCur = await getDefaultCurrency();
      const name = String(body.name || "").trim();
      const gwCode = String(body.currency_code || defCur.code || "NGN").toUpperCase();
      const gwSym = String(body.currency_symbol || defCur.symbol || "₦");
      const alias = slugify(`${name}-${gwCode}-manual`, { lower: true, strict: true });
      const maxCode = await PaymentGateway.findOne().sort({ code: -1 }).lean();
      const gw = await PaymentGateway.create({
        slug: PaymentGatewayConst.MONEYOUT_SLUG,
        code: (maxCode?.code || 210) + 5,
        type: PaymentGatewayConst.MANUAL,
        name,
        title: `${name} Payout`,
        alias,
        desc: String(body.desc || ""),
        input_fields: body.input_fields || [],
        supported_currencies: [gwCode],
        status: true,
        last_edit_by: admin._id,
      });
      await PaymentGatewayCurrency.create({
        payment_gateway_id: gw._id,
        name: `${name} ${gwCode}`,
        alias: `money-out-${alias}`,
        currency_code: gwCode,
        currency_symbol: gwSym,
        min_limit: Number(body.min_limit || 1),
        max_limit: Number(body.max_limit || 1000000),
        fixed_charge: Number(body.fixed_charge || 0),
        percent_charge: Number(body.percent_charge || 0),
        rate: Number(body.rate || 1),
      });
      return apiSuccess("Manual payout gateway created!");
    }
    if (op === "update-manual") {
      await PaymentGateway.findByIdAndUpdate(body.id, {
        name: body.name,
        desc: body.desc,
        input_fields: body.input_fields,
        last_edit_by: admin._id,
      });
      if (Array.isArray(body.currencies)) {
        for (const c of body.currencies as Array<Record<string, unknown>>) {
          if (c._id) {
            await PaymentGatewayCurrency.findByIdAndUpdate(c._id, {
              min_limit: Number(c.min_limit || 0),
              max_limit: Number(c.max_limit || 0),
              fixed_charge: Number(c.fixed_charge || 0),
              percent_charge: Number(c.percent_charge || 0),
              rate: Number(c.rate || 1),
            });
          }
        }
      }
      return apiSuccess("Manual payout gateway updated!");
    }
    if (op === "delete") {
      await PaymentGatewayCurrency.deleteMany({ payment_gateway_id: body.id });
      await PaymentGateway.deleteOne({ _id: body.id });
      return apiSuccess("Payment gateway removed.");
    }
  }

  if (resource === "push-notifications") {
    if (body.op === "config") {
      await BasicSettings.findOneAndUpdate(
        {},
        {
          push_notification_config: body.push_notification_config,
          broadcast_config: body.broadcast_config,
        },
        { upsert: true }
      );
      return apiSuccess("Notification & Broadcasting configuration saved!");
    }
    if (body.op === "send") {
      const title = String(body.title || "").trim();
      const messageBody = String(body.body || "").trim();
      const audience = String(body.audience || "all");
      const [users, hospitals] = await Promise.all([
        audience === "hospitals"
          ? Promise.resolve([])
          : User.find({ status: true, deleted_at: null }).select("_id").lean(),
        audience === "users"
          ? Promise.resolve([])
          : Hospital.find({ status: true, deleted_at: null }).select("_id").lean(),
      ]);
      const ids = [
        ...users.map((u) => makePusherBeamsUserId("user", u._id.toString())),
        ...hospitals.map((h) => makePusherBeamsUserId("hospital", h._id.toString())),
      ];
      const result = await sendChunkedBeamsPush({
        userIds: ids,
        title,
        body: messageBody,
      });
      await Promise.all([
        ...users.slice(0, 50).map((u) =>
          broadcastUserNotification(u._id.toString(), { title, subtitle: messageBody })
        ),
        ...hospitals.slice(0, 50).map((h) =>
          broadcastHospitalNotification(h._id.toString(), { title, subtitle: messageBody })
        ),
      ]);
      await PushNotificationRecord.create({
        user_ids: JSON.stringify(ids.slice(0, 50)),
        method: "pusher",
        response: result as unknown as Record<string, unknown>,
        message: { title, body: messageBody },
        send_by: admin._id,
      });
      return apiSuccess(
        result.ok
          ? `Push notification sent across ${result.batches} batch(es)!`
          : `Live notification dispatched (${result.error}).`
      );
    }
  }

  if (resource === "contact-messages") {
    if (body.op === "reply") {
      const msg = await ContactRequest.findById(body.id);
      if (!msg) return apiError("Message not found.", null, 404);
      const mailRes = await sendEmail({
        to: msg.email,
        subject: String(body.subject || "Reply from MedicsOnline Support"),
        html: renderBrandedEmailHtml({
          siteName: "MedicsOnline",
          greeting: `Hello <strong>${msg.name}</strong>,`,
          title: String(body.subject || "Reply from Support"),
          bodyHtml: String(body.message || ""),
        }),
      });
      if (!mailRes.sent) return apiError(mailRes.error || "Failed to send reply email.", null, 500);
      msg.reply = true;
      await msg.save();
      return apiSuccess("Reply sent!");
    }
    if (body.op === "delete") {
      await ContactRequest.deleteOne({ _id: body.id });
      return apiSuccess("Contact message deleted.");
    }
    if (body.op === "delete-all") {
      await ContactRequest.deleteMany({});
      return apiSuccess("All contact messages cleared.");
    }
  }

  if (resource === "cookie") {
    await SiteSection.findOneAndUpdate(
      { key: SiteSectionConst.SITE_COOKIE },
      {
        key: SiteSectionConst.SITE_COOKIE,
        value: {
          status: Boolean(body.status),
          link: String(body.link || "privacy-policy"),
          desc: String(body.desc || ""),
        },
        status: true,
      },
      { upsert: true }
    );
    revalidateAll();
    return apiSuccess("GDPR cookie settings updated!");
  }

  if (resource === "support-tickets") {
    const op = String(body.op || "reply");
    const token = String(body.token || "");
    const ticket = await UserSupportTicket.findOne({ token });
    if (!ticket) return apiError("Support ticket not found.", null, 404);
    if (op === "solve") {
      ticket.status = SupportTicketConst.SOLVED;
      await ticket.save();
      await broadcastSupportMessage(ticket.token, {
        solved: true,
        status: SupportTicketConst.SOLVED,
        ticket: { token: ticket.token, status: SupportTicketConst.SOLVED },
      });
      if (ticket.user_id) {
        await UserNotification.create({
          user_id: ticket.user_id,
          message: {
            title: `Support Ticket #${ticket.token} Closed`,
            success: "Your support ticket has been marked as solved.",
          },
        }).catch(() => {});
        await broadcastUserNotification(ticket.user_id.toString(), {
          title: `Support Ticket #${ticket.token} Solved`,
          subtitle: ticket.subject,
          href: `/user/support-ticket/${ticket.token}`,
        });
      }
      if (ticket.hospital_id) {
        await broadcastHospitalNotification(ticket.hospital_id.toString(), {
          title: `Support Ticket #${ticket.token} Solved`,
          subtitle: ticket.subject,
          href: `/hospitals/support-ticket/${ticket.token}`,
        });
      }
      return apiSuccess("Support ticket marked as solved!");
    }
    if (ticket.status === SupportTicketConst.SOLVED) {
      return apiError("This support ticket is already solved and closed.", null, 400);
    }
    const message = String(body.message || "").trim();
    if (!message) return apiError("Reply cannot be empty.", null, 422);
    if (ticket.status === SupportTicketConst.PENDING) {
      ticket.status = SupportTicketConst.ACTIVE;
      await ticket.save();
    }
    const chat = await UserSupportChat.create({
      user_support_ticket_id: ticket._id,
      sender: admin._id,
      sender_type: "ADMIN",
      message,
      seen: true,
    });
    await broadcastSupportMessage(ticket.token, {
      chat,
      sender_type: "ADMIN",
      sender_image: getPublicAssetUrl(admin.image, "admin-profile"),
    });
    if (ticket.user_id) {
      await UserNotification.create({
        user_id: ticket.user_id,
        message: {
          title: `Support Reply (#${ticket.token})`,
          success: message.slice(0, 80),
        },
      }).catch(() => {});
      await broadcastUserNotification(ticket.user_id.toString(), {
        title: `New Support Reply (#${ticket.token})`,
        subtitle: message.slice(0, 80),
        href: `/user/support-ticket/${ticket.token}`,
      });
    }
    if (ticket.hospital_id) {
      await broadcastHospitalNotification(ticket.hospital_id.toString(), {
        title: `New Support Reply (#${ticket.token})`,
        subtitle: message.slice(0, 80),
        href: `/hospitals/support-ticket/${ticket.token}`,
      });
    }
    if (ticket.email) {
      await sendEmail({
        to: ticket.email,
        subject: `Support Ticket Reply (#${ticket.token}) - ${ticket.subject}`,
        html: renderBrandedEmailHtml({
          siteName: "MedicsOnline Support",
          greeting: `Hello <strong>${ticket.name}</strong>,`,
          title: `New Reply on Ticket #${ticket.token}`,
          bodyHtml: `<p>An administrator replied to your support ticket:</p><blockquote style="border-left:3px solid #637DFE;padding-left:12px;color:#333;">${message}</blockquote>`,
        }),
      });
    }
    return apiSuccess("Reply sent!", { chat });
  }

  if (resource === "password") {
    const current = String(body.current_password || "");
    const nextPass = String(body.password || "");
    const confirm = String(body.password_confirmation || "");
    if (nextPass.length < 6 || nextPass !== confirm) {
      return apiError("New password must match and be at least 6 characters.", null, 422);
    }
    const fullAdmin = await Admin.findById(admin._id).select("+password");
    if (!fullAdmin || !(await verifyPassword(current, fullAdmin.password))) {
      return apiError("Current password is incorrect.", null, 400);
    }
    fullAdmin.password = await hashPassword(nextPass);
    await fullAdmin.save();
    return apiSuccess("Admin password changed successfully!");
  }

  if (resource === "subscribers") {
    const op = String(body.op || "send-mail");
    if (op === "delete") {
      await Subscribe.deleteOne({ _id: body.id });
      return apiSuccess("Subscriber removed.");
    }
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();
    const plain = message.replace(/<[^>]*>/g, "").trim();
    if (!subject || !plain) {
      return apiError("Subject and message are required.", null, 422);
    }
    const [subs, basic] = await Promise.all([
      Subscribe.find().select("email").lean(),
      BasicSettings.findOne().lean(),
    ]);
    if (subs.length === 0) {
      return apiError("No subscribers found to email.", null, 422);
    }
    const siteName = basic?.site_name || "MedicsOnline";
    let sentCount = 0;
    for (const s of subs) {
      const res = await sendEmail({
        to: s.email,
        subject,
        html: renderBrandedEmailHtml({
          siteName,
          greeting: subject,
          title: "Newsletter Announcement",
          bodyHtml: message,
        }),
      });
      if (res.sent) sentCount++;
    }
    return apiSuccess(`Broadcast sent to ${sentCount} of ${subs.length} subscriber(s)!`);
  }

  if (resource === "crypto-assets") {
    const op = String(body.op || "create");
    if (op === "status") {
      const asset = await CryptoAsset.findById(body.id);
      if (asset) {
        asset.status = !asset.status;
        await asset.save();
      }
      return apiSuccess("Crypto asset status updated.");
    }
    if (op === "delete") {
      await CryptoAsset.deleteOne({ _id: body.id });
      return apiSuccess("Crypto asset removed.");
    }
    const gwId = String(body.payment_gateway_id || "");
    const coin = String(body.coin || "").trim().toUpperCase();
    const chain = String(body.chain || "").trim().toUpperCase();
    const address = String(body.address || "").trim();
    if (!gwId || !coin || !chain || !address) {
      return apiError("Gateway, coin, chain, and wallet address are required.", null, 422);
    }
    await CryptoAsset.create({
      payment_gateway_id: gwId,
      coin,
      chain,
      type: String(body.type || "MANUAL"),
      credentials: { credentials: [{ address }] },
      status: true,
    });
    return apiSuccess("Crypto wallet asset saved!");
  }

  if (resource === "coupons") {
    const op = String(body.op || "create");
    const id = String(body.id || "");
    if (op === "status") {
      const c = await Coupon.findById(id);
      if (!c) return apiError("Coupon not found.", null, 404);
      c.status = !c.status;
      await c.save();
      return apiSuccess("Coupon status updated.", { coupon: c });
    }
    if (op === "delete") {
      const del = await Coupon.findByIdAndDelete(id);
      if (!del) return apiError("Coupon not found.", null, 404);
      return apiSuccess("Coupon deleted.");
    }

    const code = String(body.code || "").trim().toUpperCase().replace(/\s+/g, "");
    const title = String(body.title || code).trim();
    const type = body.type === "fixed" ? "fixed" : "percent";
    const value = Number(body.value || 0);
    const minAmount = Math.max(0, Number(body.min_amount || 0));
    const maxDiscount =
      body.max_discount !== "" && body.max_discount != null ? Number(body.max_discount) : null;
    const maxUses = body.max_uses !== "" && body.max_uses != null ? Number(body.max_uses) : null;
    const rawScope = String(body.applies_to || "all");
    const appliesTo =
      rawScope === "doctor" || rawScope === "home-service" || rawScope === "health-package"
        ? rawScope
        : "all";
    const expiresAt = body.expires_at ? new Date(String(body.expires_at)) : null;

    if (!code || code.length < 3 || !Number.isFinite(value) || value <= 0) {
      return apiError("Valid promo code (min 3 chars) and positive discount value are required.", null, 422);
    }
    if (type === "percent" && value > 100) {
      return apiError("Percentage discount cannot exceed 100%.", null, 422);
    }

    if (op === "update" && id) {
      const dup = await Coupon.findOne({ code, _id: { $ne: id } });
      if (dup) return apiError("Another coupon with this code already exists.", null, 422);
      const updated = await Coupon.findByIdAndUpdate(
        id,
        {
          code,
          title,
          type,
          value,
          min_amount: minAmount,
          max_discount: maxDiscount,
          max_uses: maxUses,
          applies_to: appliesTo,
          expires_at: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
        },
        { new: true }
      );
      if (!updated) return apiError("Coupon not found.", null, 404);
      return apiSuccess("Coupon updated!", { coupon: updated });
    }

    const dup = await Coupon.findOne({ code });
    if (dup) return apiError("A coupon with this code already exists.", null, 422);
    const created = await Coupon.create({
      code,
      title,
      type,
      value,
      min_amount: minAmount,
      max_discount: maxDiscount,
      max_uses: maxUses,
      applies_to: appliesTo,
      expires_at: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
      status: true,
    });
    return apiSuccess("Promo coupon created!", { coupon: created });
  }

  if (resource === "reviews") {
    const op = String(body.op || "status");
    const id = String(body.id || "");
    const review = await DoctorReview.findById(id);
    if (!review) return apiError("Review not found.", null, 404);

    if (op === "delete") {
      const doctorId = review.doctor_id;
      await DoctorReview.deleteOne({ _id: review._id });
      await recomputeDoctorRating(doctorId);
      revalidateTag("catalog-data");
      return apiSuccess("Review deleted and doctor rating updated.");
    }

    review.status = !review.status;
    await review.save();
    await recomputeDoctorRating(review.doctor_id);
    revalidateTag("catalog-data");
    return apiSuccess(review.status ? "Review published." : "Review hidden.", { review });
  }

  return apiError("Unsupported admin POST resource.", null, 404);
}
