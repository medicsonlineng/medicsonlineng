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
  const encryption = String(cfg?.encryption || (port === 465 ? "ssl" : "tls")).toLowerCase();
  const fromEmail =
    cfg?.from || cfg?.mail_address || process.env.SMTP_FROM_EMAIL || "noreply@medicsonline.com";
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

  return { transporter, from: `"${fromName}" <${fromEmail}>` };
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
  return `
  <div style="font-family:Montserrat,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;border:1px solid #dfdfdf;border-radius:10px;background:#fcfcfc;color:#0a0a0a;">
    <h2 style="margin:0 0 16px;color:#203499;">${params.siteName} — Booking Confirmation</h2>
    <p>Hello <strong>${params.patientName}</strong>, your appointment booking has been recorded.</p>
    <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:14px;">
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Booking ID</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${params.trxId}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Doctor</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${params.doctorName}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Date & Time</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${params.date} (${params.scheduleTime})</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Doctor Fees</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${params.fees}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Fees & Charges</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${params.charge}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Payable Total</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;"><strong>${params.payable}</strong></td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Payment Method</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${params.paymentMethod}</td></tr>
      <tr><td style="padding:8px;"><strong>Status</strong></td><td style="padding:8px;text-align:right;">${params.status}</td></tr>
    </table>
  </div>`;
}
