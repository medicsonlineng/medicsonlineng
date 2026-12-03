import nodemailer from "nodemailer";
import { connectDB } from "@/lib/db/mongoose";
import { BasicSettings } from "@/lib/models";

interface SendMailParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

async function createTransporter() {
  await connectDB();
  const settings = await BasicSettings.findOne().lean();
  const cfg = settings?.mail_config;

  const host = cfg?.host || process.env.SMTP_HOST;
  const port = Number(cfg?.port || process.env.SMTP_PORT || 465);
  const user = cfg?.username || process.env.SMTP_USER;
  const pass = cfg?.password || process.env.SMTP_PASS;
  const encryption = String(
    cfg?.encryption || (process.env.SMTP_SECURE === "false" ? "tls" : port === 465 ? "ssl" : "tls")
  ).toLowerCase();
  const fromEmail =
    cfg?.from || cfg?.mail_address || process.env.SMTP_FROM_EMAIL || user || "noreply@medicsonline.com";
  const fromName = cfg?.app_name || settings?.site_name || process.env.SMTP_FROM_NAME || "MedicsOnline";

  if (!host || !user) {
    return null;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: encryption === "ssl" || port === 465,
    auth: { user, pass },
  });

  return { transporter, from: `"${fromName}" <${fromEmail}>`, siteName: fromName };
}

export async function sendEmail(params: SendMailParams): Promise<{ sent: boolean; error?: string }> {
  try {
    const setup = await createTransporter();
    if (!setup) {
      console.log(`[mailer-noop] To: ${params.to} | Subject: ${params.subject}`);
      return { sent: false, error: "SMTP is not configured" };
    }
    await setup.transporter.sendMail({
      from: setup.from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Email delivery failed";
    console.error("[mailer-error]", message);
    return { sent: false, error: message };
  }
}

export function renderBrandedEmailHtml(params: {
  siteName?: string;
  greeting?: string;
  title?: string;
  bodyHtml: string;
  details?: Array<[string, string]>;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const siteName = params.siteName || "MedicsOnline";
  const rowsHtml =
    params.details && params.details.length > 0
      ? `<table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:14px;background:#fff;border:1px solid #ececec;border-radius:8px;">
          ${params.details
            .map(
              ([k, v]) =>
                `<tr><td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;color:#444;"><strong>${k}</strong></td><td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;text-align:right;color:#111;">${v}</td></tr>`
            )
            .join("")}
        </table>`
      : "";
  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin:24px 0;text-align:center;">
          <a href="${params.ctaUrl}" style="display:inline-block;padding:12px 28px;border-radius:6px;background:linear-gradient(90.88deg,#637DFE 0%,#203499 100%);color:#ffffff;font-weight:600;text-decoration:none;font-size:14px;">
            ${params.ctaLabel}
          </a>
        </div>`
      : "";

  return `
  <div style="font-family:Montserrat,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;border:1px solid #dfdfdf;border-radius:10px;background:#fcfcfc;color:#0a0a0a;">
    <div style="border-bottom:2px solid #eef1ff;padding-bottom:14px;margin-bottom:18px;">
      <h2 style="margin:0;color:#203499;font-size:20px;">${siteName}</h2>
      ${params.title ? `<p style="margin:4px 0 0;font-size:13px;color:#637DFE;font-weight:600;">${params.title}</p>` : ""}
    </div>
    ${params.greeting ? `<p style="margin:0 0 12px;">${params.greeting}</p>` : ""}
    <div style="font-size:14px;line-height:1.6;color:#222;">${params.bodyHtml}</div>
    ${rowsHtml}
    ${ctaHtml}
    <p style="font-size:12px;color:#666;border-top:1px solid #ececec;padding-top:14px;margin-top:24px;margin-bottom:0;">
      ${params.footerNote || `Thank you for choosing ${siteName}.`}
    </p>
  </div>`;
}

export function renderWelcomeEmailHtml(params: {
  siteName: string;
  recipientName: string;
  accountType: "Patient" | "Hospital" | "Admin";
  portalUrl: string;
  verified?: boolean;
}): string {
  return renderBrandedEmailHtml({
    siteName: params.siteName,
    greeting: `Hello <strong>${params.recipientName}</strong>!`,
    title: params.verified ? "Account Verified & Welcome" : `Welcome to ${params.siteName}`,
    bodyHtml: params.verified
      ? `<p>Your ${params.accountType.toLowerCase()} email address has been verified and your account is now active. You now have full access to your ${params.siteName} portal.</p>`
      : `<p>Welcome to <strong>${params.siteName}</strong>! Your ${params.accountType.toLowerCase()} account has been created successfully.</p>`,
    ctaLabel: `Go to ${params.accountType} Dashboard`,
    ctaUrl: params.portalUrl,
    footerNote: `Need help? Reply to this email or contact ${params.siteName} support anytime.`,
  });
}

export function renderOtpEmailHtml(params: {
  siteName: string;
  recipientName: string;
  title: string;
  code: number | string;
  note?: string;
}): string {
  return `
  <div style="font-family:Montserrat,Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px;border:1px solid #dfdfdf;border-radius:10px;background:#fcfcfc;color:#0a0a0a;">
    <h2 style="margin:0 0 12px;color:#203499;">${params.siteName}</h2>
    <p>Hello <strong>${params.recipientName}</strong>,</p>
    <p>${params.title}</p>
    <div style="margin:24px 0;padding:18px;text-align:center;border-radius:8px;background:linear-gradient(90.88deg,#637DFE 0%,#203499 100%);color:#ffffff;font-size:28px;font-weight:700;letter-spacing:6px;">
      ${params.code}
    </div>
    <p style="font-size:13px;color:#555;">${params.note || "If you did not request this code, please ignore this email."}</p>
  </div>`;
}

export function renderBookingConfirmationHtml(params: {
  siteName: string;
  trxId: string;
  patientName: string;
  doctorName: string;
  date: string;
  scheduleTime: string;
  fees: string;
  charge: string;
  payable: string;
  paymentMethod: string;
  status: string;
}): string {
  return renderBrandedEmailHtml({
    siteName: params.siteName,
    greeting: `Hello <strong>${params.patientName}</strong>,`,
    title: "Booking Confirmation",
    bodyHtml: `<p>Your appointment booking has been recorded. Here is your summary:</p>`,
    details: [
      ["Booking ID", params.trxId],
      ["Doctor / Service", params.doctorName],
      ["Date & Time", `${params.date} (${params.scheduleTime})`],
      ["Service / Doctor Fees", params.fees],
      ["Fees & Charges", params.charge],
      ["Payable Total", `<strong>${params.payable}</strong>`],
      ["Payment Method", params.paymentMethod],
      ["Status", params.status],
    ],
  });
}
