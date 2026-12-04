export const GlobalConst = {
  ACTIVE: true,
  BANNED: false,
  SUCCESS: true,
  VERIFIED: 1,
  APPROVED: 1,
  PENDING: 2,
  REJECTED: 3,
  DEFAULT: 0,
  UNVERIFIED: 0,

  STATUS_SUCCESS: 1,
  STATUS_PENDING: 2,
  STATUS_REJECTED: 3,
  STATUS_DISABLE: 4,

  COMPLETE: 1,
  RUNNING: 2,
  CANCEL: 3,

  USER: "USER",
  ADMIN: "ADMIN",
  HOSPITAL: "HOSPITAL",
  VENDOR: "VENDOR",

  PAYMENT: "payment",
  CASH_PAYMENT: "cash",
  ONLINE_PAYMENT: "online",
  PROFIT: "PROFIT",
  UNKNOWN: "UNKNOWN",

  HOME_SERVICE_CATEGORY_ID: 1,
  INVESTIGATION_CATEGORY_ID: 2,

  MALE: "Male",
  FEMALE: "Female",
  OTHERS: "Others",

  USER_PASS_RESEND_TIME_MINUTE: 1,
  DEFAULT_TOKEN_EXP_SEC: 3600,
  BOOKING_EXP_SEC: 20000,

  USEFUL_LINK_PRIVACY_POLICY: "PRIVACY_POLICY",
  SYSTEM_MAINTENANCE: "system-maintenance",
} as const;

export const PaymentGatewayConst = {
  ACTIVE: true,
  AUTOMATIC: "AUTOMATIC",
  MANUAL: "MANUAL",
  ENV_SANDBOX: "SANDBOX",
  ENV_PRODUCTION: "PRODUCTION",
  APP: "APP",

  PAYMENTMETHOD: "payment-method",
  MONEYOUT: "Money Out",
  MONEYOUT_SLUG: "money-out",
  TYPEWITHDRAW: "WITHDRAW",
  TYPEMONEYOUT: "MONEY-OUT",
  TYPEADDSUBTRACTBALANCE: "ADD-SUBTRACT-BALANCE",
  TYPECOMMISSIONSETTLEMENT: "COMMISSION-SETTLEMENT",

  STATUS_SUCCESS: 1,
  STATUS_PENDING: 2,
  STATUS_HOLD: 3,
  STATUS_REJECTED: 4,
  STATUS_WAITING: 5,

  PAYPAL: "paypal",
  COIN_GATE: "coingate",
  QRPAY: "qrpay",
  STRIPE: "stripe",
  FLUTTERWAVE: "flutterwave",
  TATUM: "tatum",
  SSLCOMMERZ: "sslcommerz",
  RAZORPAY: "razorpay",
  PERFECT_MONEY: "perfect-money",
  PAYSTACK: "paystack",

  FIAT: "FIAT",
  CRYPTO: "CRYPTO",
  CRYPTO_NATIVE: "CRYPTO_NATIVE",

  NOT_USED: "NOT-USED",
  USED: "USED",
  SENT: "SENT",

  REDIRECT_USING_HTML_FORM: "REDIRECT_USING_HTML_FORM",
  BTN_PAY: "BTN_PAY",
} as const;

export const SupportTicketConst = {
  DEFAULT: 0,
  SOLVED: 1,
  ACTIVE: 2,
  PENDING: 3,
} as const;

export const AdminRoleConst = {
  SUPER_ADMIN: "Super Admin",
  DASHBOARD: "admin.dashboard",
} as const;

export const LanguageConst = {
  NOT_REMOVABLE: "en",
  NOT_REMOVABLE_CODE: "English",
} as const;

export const NotificationConst = {
  SIDE_NAV: "SIDE_NAV",
} as const;

export const ExtensionConst = {
  TAWK_TO: "Tawk To",
  TAWK_TO_SLUG: "tawk-to",
  TAWK_TO_PROPERTY_ID: "property_id",
  TAWK_TO_WIDGET_ID: "widget_id",
} as const;

export const SiteSectionConst = {
  BANNER_SECTION: "banner-section",
  PROJECT_FEATURE: "project-feature",
  FEATURES_SECTION: "features-section",
  SERVICES_SECTION: "services-section",
  HOW_ITS_WORK_SECTION: "how-its-work-section",
  STATISTICS: "statistics",
  DOWNLOAD_APP_SECTION: "download-app",
  ABOUT_US_SECTION: "about-us-section",
  FAQ_SECTION: "faq",
  CONTACT_SECTION: "contact",
  BLOG_SECTION: "blog",
  CLIENT_FEEDBACK_SECTION: "client-feedback-section",
  FOOTER_SECTION: "footer-section",
  VENDOR_BANNER_SECTION: "hospital-banner-section",
  VENDOR_FEATURES_SECTION: "hospital-features-section",
  VENDOR_REQUIREMENTS_SECTION: "hospital-requirements-section",
  SITE_COOKIE: "site_cookie",
} as const;

export const WEEKDAYS = [
  { id: 0, name: "Sunday" },
  { id: 1, name: "Monday" },
  { id: 2, name: "Tuesday" },
  { id: 3, name: "Wednesday" },
  { id: 4, name: "Thursday" },
  { id: 5, name: "Friday" },
  { id: 6, name: "Saturday" },
] as const;

export type BookingStatusInfo = {
  class: string;
  value: string;
};

export function getBookingStatusInfo(status?: number | null): BookingStatusInfo {
  switch (status) {
    case PaymentGatewayConst.STATUS_SUCCESS:
      return { class: "badge badge--success", value: "Success" };
    case PaymentGatewayConst.STATUS_PENDING:
      return { class: "badge badge--warning", value: "Pending" };
    case PaymentGatewayConst.STATUS_HOLD:
      return { class: "badge badge--warning", value: "Hold" };
    case PaymentGatewayConst.STATUS_REJECTED:
      return { class: "badge badge--danger", value: "Rejected" };
    case PaymentGatewayConst.STATUS_WAITING:
      return { class: "badge badge--danger", value: "Waiting" };
    default:
      return { class: "badge badge--warning", value: "Pending" };
  }
}

export function getKycStatusInfo(status?: number | null): BookingStatusInfo {
  switch (status) {
    case GlobalConst.APPROVED:
      return { class: "badge badge--success", value: "Verified" };
    case GlobalConst.PENDING:
      return { class: "badge badge--warning", value: "Pending" };
    case GlobalConst.REJECTED:
      return { class: "badge badge--danger", value: "Rejected" };
    default:
      return { class: "badge badge--warning", value: "Unverified" };
  }
}

export function getTicketStatusInfo(status?: number | null): BookingStatusInfo {
  switch (status) {
    case SupportTicketConst.SOLVED:
      return { class: "badge badge--success", value: "Solved" };
    case SupportTicketConst.ACTIVE:
      return { class: "badge badge--primary", value: "Active" };
    case SupportTicketConst.PENDING:
      return { class: "badge badge--warning", value: "Pending" };
    default:
      return { class: "badge badge--warning", value: "Pending" };
  }
}

export const ADMIN_PERMISSION_ROUTES = [
  { route: "admin.dashboard", title: "Dashboard" },
  { route: "admin.currency.index", title: "Setup Currency" },
  { route: "admin.trx.settings.index", title: "Fees & Charges" },
  { route: "admin.booking.log.index", title: "Booking Logs" },
  { route: "admin.money.out.index", title: "Money Out Logs" },
  { route: "admin.commission.settlement.index", title: "Cash Settlements" },
  { route: "admin.users.index", title: "User Care" },
  { route: "admin.hospitals.index", title: "Hospital Care" },
  { route: "admin.admins.index", title: "Admin Care" },
  { route: "admin.admins.role.index", title: "Admin Roles" },
  { route: "admin.admins.role.permission.index", title: "Role Permissions" },
  { route: "admin.web.settings.basic.settings", title: "Basic Settings" },
  { route: "admin.web.settings.image.assets", title: "Image Assets" },
  { route: "admin.web.settings.setup.seo", title: "Setup SEO" },
  { route: "admin.app.settings.splash.screen", title: "App Splash Screen" },
  { route: "admin.app.settings.onboard.index", title: "App Onboard Screens" },
  { route: "admin.languages.index", title: "Languages" },
  { route: "admin.system.maintenance.index", title: "System Maintenance" },
  { route: "admin.setup.email.config", title: "Setup Email" },
  { route: "admin.setup.sections.section", title: "Setup Sections & CMS" },
  { route: "admin.setup.pages.index", title: "Setup Pages" },
  { route: "admin.extensions.index", title: "Extensions" },
  { route: "admin.useful.links.index", title: "Useful Links" },
  { route: "admin.setup.kyc.index", title: "Setup KYC" },
  { route: "admin.payment.gateway.view", title: "Payment Methods" },
  { route: "admin.crypto.assets.gateway.index", title: "Crypto Assets" },
  { route: "admin.push.notification.config", title: "Push Notification" },
  { route: "admin.contact.messages.index", title: "Contact Messages" },
  { route: "admin.subscriber.index", title: "Subscribers" },
  { route: "admin.cookie.index", title: "GDPR Cookie" },
  { route: "admin.server.info.index", title: "Server Info" },
  { route: "admin.support.ticket.index", title: "Support Tickets" },
] as const;

/**
 * Formats exchange rates cleanly across hospital/admin UIs.
 * Handles both 1:1 local Naira rates and fractional NGN->USD/foreign rates with readable inverse units.
 */
export function formatExchangeRateText(
  fromCode: string,
  toCode: string,
  rawRate: number
): string {
  const from = String(fromCode || "NGN").toUpperCase();
  const to = String(toCode || "NGN").toUpperCase();
  const rate = Number(rawRate || 0);
  if (from === to || Math.abs(rate - 1) < 0.00001) {
    return `1 ${from} = 1.0000 ${to}`;
  }
  if (!Number.isFinite(rate) || rate <= 0) {
    return `1 ${from} = 0.0000 ${to}`;
  }
  const decimals = rate < 0.01 ? 6 : 4;
  const baseText = `1 ${from} = ${rate.toFixed(decimals)} ${to}`;
  if (rate < 1) {
    const inverse = 1 / rate;
    return `${baseText} (${inverse.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${from} = 1 ${to})`;
  }
  return baseText;
}
