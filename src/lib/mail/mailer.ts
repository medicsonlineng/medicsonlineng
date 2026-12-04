import nodemailer from "nodemailer";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db/mongoose";
import { BasicSettings } from "@/lib/models";

interface SendMailParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/td>/gi, " | ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractEmailAddress(val: string): string {
  const m = val.match(/<([^>]+)>/);
  return (m ? m[1] : val).trim();
}

async function createTransporter() {
  await connectDB();
  const settings = await BasicSettings.findOne().lean();
  const cfg = settings?.mail_config;

  const host = String(cfg?.host || process.env.SMTP_HOST || "").trim();
  const port = Number(cfg?.port || process.env.SMTP_PORT || 465);
  const user = String(cfg?.username || process.env.SMTP_USER || "").trim();
  const pass = String(cfg?.password || process.env.SMTP_PASS || "");
  const encryption = String(
    cfg?.encryption || (process.env.SMTP_SECURE === "false" ? "tls" : port === 465 ? "ssl" : "tls")
  )
    .trim()
    .toLowerCase();

  if (!host || !user) {
    return null;
  }

  const configuredFrom = String(
    cfg?.from || cfg?.mail_address || process.env.SMTP_FROM_EMAIL || user
  ).trim();
  // Gmail/DMARC strictly requires From domain to match authenticated SMTP user
  const userDomain = user.includes("@") ? user.split("@")[1]?.toLowerCase() : "";
  const cfgDomain = configuredFrom.includes("@")
    ? configuredFrom.split("@")[1]?.toLowerCase()
    : "";
  const fromEmail =
    !configuredFrom.includes("@") ||
    (host.toLowerCase().includes("gmail.com") && userDomain && cfgDomain !== userDomain)
      ? user
      : configuredFrom;

  const fromName = String(
    cfg?.app_name || settings?.site_name || process.env.SMTP_FROM_NAME || "MedicsOnline"
  )
    .replace(/["\r\n]/g, "")
    .trim();

  const useImplicitSsl = port === 465 || (encryption === "ssl" && port !== 587);

  const fromDomain = fromEmail.includes("@") ? fromEmail.split("@")[1]?.toLowerCase() : "";

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: useImplicitSsl,
    requireTLS: !useImplicitSsl && (encryption === "tls" || port === 587),
    auth: { user, pass },
    name: fromDomain || userDomain || "medicsonline.ng",
  });

  return {
    transporter,
    smtpUser: user,
    fromEmail,
    from: `"${fromName}" <${fromEmail}>`,
    domain: fromDomain || userDomain || "medicsonline.ng",
    siteName: fromName,
  };
}

export async function sendEmail(params: SendMailParams): Promise<{ sent: boolean; error?: string }> {
  try {
    const setup = await createTransporter();
    if (!setup) {
      console.log(`[mailer-noop] To: ${params.to} | Subject: ${params.subject}`);
      return { sent: false, error: "SMTP is not configured" };
    }
    const recipients = Array.isArray(params.to) ? params.to : [params.to];
    const cleanText = params.text || htmlToPlainText(params.html);
    const msgId = `<${crypto.randomUUID()}@${setup.domain}>`;

    await setup.transporter.sendMail({
      from: setup.from,
      sender: setup.fromEmail,
      replyTo: setup.fromEmail,
      to: recipients,
      subject: params.subject,
      text: cleanText,
      html: params.html,
      messageId: msgId,
      envelope: {
        from: extractEmailAddress(setup.fromEmail),
        to: recipients.map(extractEmailAddress),
      },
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
  accentPrimary?: string;
  accentSecondary?: string;
  footerNote?: string;
}): string {
  const siteName = params.siteName || "MedicsOnline";
  const primary = params.accentPrimary || "#637DFE";
  const secondary = params.accentSecondary || "#203499";
  const rowsHtml =
    params.details && params.details.length > 0
      ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0;font-size:14px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">
          ${params.details
            .map(
              ([k, v]) =>
                `<tr><td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;color:#444444;"><strong>${k}</strong></td><td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;text-align:right;color:#111111;">${v}</td></tr>`
            )
            .join("")}
        </table>`
      : "";
  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px auto;">
          <tr>
            <td align="center" bgcolor="${secondary}" style="border-radius:6px;background-color:${secondary};background-image:linear-gradient(90.88deg,${primary} 0%,${secondary} 100%);">
              <a href="${params.ctaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 28px;border-radius:6px;color:#ffffff !important;font-family:Montserrat,Arial,sans-serif;font-weight:600;text-decoration:none;font-size:14px;line-height:1.2;">
                ${params.ctaLabel}
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#6b7280;word-break:break-all;">
          If you&rsquo;re having trouble clicking the &ldquo;${params.ctaLabel}&rdquo; button, copy and paste the URL below into your web browser:<br />
          <a href="${params.ctaUrl}" target="_blank" rel="noopener noreferrer" style="color:${secondary};text-decoration:underline;">${params.ctaUrl}</a>
        </p>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${params.title || siteName}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f4f6fb;font-family:Montserrat,Arial,sans-serif;color:#0a0a0a;">
  <div style="max-width:600px;margin:0 auto;padding:28px;border:1px solid #e5e7eb;border-radius:10px;background-color:#ffffff;">
    <div style="border-bottom:2px solid #eef1ff;padding-bottom:14px;margin-bottom:18px;">
      <h2 style="margin:0;color:${secondary};font-size:20px;">${siteName}</h2>
      ${params.title ? `<p style="margin:4px 0 0;font-size:13px;color:${primary};font-weight:600;">${params.title}</p>` : ""}
    </div>
    ${params.greeting ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.5;">${params.greeting}</p>` : ""}
    <div style="font-size:14px;line-height:1.6;color:#222222;">${params.bodyHtml}</div>
    ${rowsHtml}
    ${ctaHtml}
    <p style="font-size:12px;color:#666666;border-top:1px solid #ececec;padding-top:14px;margin-top:24px;margin-bottom:0;">
      ${params.footerNote || `You received this automated email from ${siteName}.`}
    </p>
  </div>
</body>
</html>`;
}

export function renderWelcomeEmailHtml(params: {
  siteName: string;
  recipientName: string;
  accountType: "Patient" | "Hospital" | "Admin";
  portalUrl: string;
  verified?: boolean;
}): string {
  const isHospital = params.accountType === "Hospital";
  return renderBrandedEmailHtml({
    siteName: params.siteName,
    greeting: `Hello <strong>${params.recipientName}</strong>,`,
    title: params.verified ? "Account Verified & Welcome" : `Welcome to ${params.siteName}`,
    bodyHtml: params.verified
      ? `<p>Your ${params.accountType.toLowerCase()} email address has been verified and your account is now active. You can sign in to your ${params.siteName} portal anytime.</p>`
      : `<p>Welcome to <strong>${params.siteName}</strong>. Your ${params.accountType.toLowerCase()} account has been created successfully.</p>`,
    ctaLabel: `Go to ${params.accountType} Dashboard`,
    ctaUrl: params.portalUrl,
    accentPrimary: isHospital ? "#7A3DDD" : "#637DFE",
    accentSecondary: isHospital ? "#552DD3" : "#203499",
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
  return renderBrandedEmailHtml({
    siteName: params.siteName,
    greeting: `Hello <strong>${params.recipientName}</strong>,`,
    title: "Verification Code",
    bodyHtml: `
      <p>${params.title}</p>
      <div style="margin:24px 0;padding:18px;text-align:center;border-radius:8px;background-color:#203499;background-image:linear-gradient(90.88deg,#637DFE 0%,#203499 100%);color:#ffffff;font-size:26px;font-weight:700;letter-spacing:6px;">
        ${params.code}
      </div>
    `,
    footerNote: params.note || "If you did not request this verification code, please ignore this email.",
  });
}

export function renderBookingConfirmationHtml(params: {
  siteName: string;
  trxId: string;
  patientName: string;
  doctorName: string;
  doctorContact?: string;
  doctorAddress?: string;
  supportEmail?: string;
  date: string;
  scheduleTime: string;
  fees: string;
  charge: string;
  payable: string;
  paymentMethod: string;
  status: string;
}): string {
  const details: Array<[string, string]> = [
    ["Booking ID", params.trxId],
    ["Doctor / Service", params.doctorName],
    ...(params.doctorContact ? [["Doctor Contact", params.doctorContact] as [string, string]] : []),
    ...(params.doctorAddress ? [["Location / Address", params.doctorAddress] as [string, string]] : []),
    ["Date & Time", `${params.date} (${params.scheduleTime})`],
    ["Service / Doctor Fees", params.fees],
    ["Fees & Charges", params.charge],
    ["Payable Total", `<strong>${params.payable}</strong>`],
    ["Payment Method", params.paymentMethod],
    ["Status", params.status],
  ];
  return renderBrandedEmailHtml({
    siteName: params.siteName,
    greeting: `Hello <strong>${params.patientName}</strong>,`,
    title: "Booking Confirmation",
    bodyHtml: `<p>Your appointment booking has been recorded. Here is your summary:</p>`,
    details,
    footerNote: params.supportEmail
      ? `Need assistance? Contact our support team at ${params.supportEmail}.`
      : undefined,
  });
}
