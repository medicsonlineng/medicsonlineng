import nodemailer from "nodemailer";
import { getSettingsMap } from "@/lib/settings";

export interface SmtpOverrideConfig {
  driver?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  encryption?: string;
  user?: string;
  pass?: string;
  fromEmail?: string;
  fromName?: string;
}

export interface SendMailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{
    filename: string;
    content?: Buffer | string;
    path?: string;
    contentType?: string;
  }>;
  overrideConfig?: SmtpOverrideConfig;
}

export interface SendMailResult {
  ok: boolean;
  error?: string;
}

function extractBareEmail(address: string): string {
  const trimmed = String(address || "").trim();
  const match = trimmed.match(/<([^>]+)>/);
  return (match ? match[1] : trimmed).trim();
}

async function resolveSmtpConfig(override?: SmtpOverrideConfig) {
  let db: Record<string, string> = {};
  try {
    db = await getSettingsMap();
  } catch {
    db = {};
  }

  const hasOverrideHost = Boolean(override?.host?.trim());
  const dbHost = (db.mail_host || "").trim();
  const driver = (override?.driver || db.mail_driver || process.env.SMTP_DRIVER || "smtp")
    .trim()
    .toLowerCase();

  const host = hasOverrideHost
    ? String(override?.host).trim()
    : dbHost || (process.env.SMTP_HOST || "").trim();

  const port = Number(
    (hasOverrideHost ? override?.port : undefined) ||
      (dbHost ? db.mail_port : undefined) ||
      process.env.SMTP_PORT ||
      465
  );

  const encryption = (
    (hasOverrideHost ? override?.encryption : undefined) ||
    (dbHost ? db.mail_encryption : undefined) ||
    process.env.SMTP_ENCRYPTION ||
    ""
  )
    .trim()
    .toLowerCase();

  const user = (
    (hasOverrideHost ? override?.user : undefined) ||
    (dbHost ? db.mail_username : undefined) ||
    process.env.SMTP_USER ||
    ""
  ).trim();

  let pass = "";
  if (hasOverrideHost) {
    pass = String(override?.pass || "");
    if (!pass && dbHost && host === dbHost) {
      pass = db.mail_password || "";
    }
    if (!pass && process.env.SMTP_HOST && host === process.env.SMTP_HOST) {
      pass = process.env.SMTP_PASS || "";
    }
  } else if (dbHost) {
    pass = db.mail_password || "";
    if (!pass && process.env.SMTP_HOST && host === process.env.SMTP_HOST) {
      pass = process.env.SMTP_PASS || "";
    }
  } else {
    pass = process.env.SMTP_PASS || "";
  }

  const rawFromEmail =
    (hasOverrideHost ? override?.fromEmail : undefined) ||
    (dbHost ? db.mail_from_address : undefined) ||
    db.mail_from_address ||
    process.env.SMTP_FROM_EMAIL ||
    user ||
    "noreply@medicsonline.ng";

  const fromEmail = extractBareEmail(rawFromEmail) || "noreply@medicsonline.ng";
  const fromName = String(
    (hasOverrideHost ? override?.fromName : undefined) ||
      (dbHost ? db.mail_from_name : undefined) ||
      db.mail_from_name ||
      db.app_name ||
      process.env.SMTP_FROM_NAME ||
      process.env.APP_NAME ||
      "MedicsOnline"
  )
    .replace(/"/g, "")
    .trim();

  const secure =
    override?.secure !== undefined
      ? override.secure
      : encryption === "ssl" || encryption === "smtps"
      ? true
      : encryption === "tls" || encryption === "starttls"
      ? false
      : process.env.SMTP_SECURE === "true" || port === 465;

  const requireTLS = !secure && (encryption === "tls" || encryption === "starttls" || port === 587);

  return {
    driver,
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    secure,
    requireTLS,
    user,
    pass: pass.trim(),
    fromEmail,
    fromName,
  };
}

export async function sendMailDetailed(opts: SendMailOptions): Promise<SendMailResult> {
  try {
    const cfg = await resolveSmtpConfig(opts.overrideConfig);

    if (cfg.driver === "log" || cfg.driver === "array") {
      console.info("[Mail] Mail driver set to log; skipping delivery to", opts.to);
      return { ok: true };
    }

    if (!cfg.host || !cfg.user || !cfg.pass) {
      const missing = [!cfg.host && "host", !cfg.user && "username", !cfg.pass && "password"]
        .filter(Boolean)
        .join(", ");
      const msg = `SMTP not fully configured (missing: ${missing}).`;
      console.warn(`[Mail] ${msg} Skipping email to`, opts.to);
      return { ok: false, error: msg };
    }

    const senderDomain = cfg.fromEmail.includes("@")
      ? cfg.fromEmail.split("@")[1]?.toLowerCase()
      : "medicsonline.ng";

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      requireTLS: cfg.requireTLS,
      name: senderDomain || "medicsonline.ng",
      auth: { user: cfg.user, pass: cfg.pass },
    });

    const recipientList = (Array.isArray(opts.to) ? opts.to : [opts.to])
      .flatMap((entry) => String(entry || "").split(","))
      .map(extractBareEmail)
      .filter(Boolean);

    await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      replyTo: cfg.fromEmail,
      to: recipientList.join(", "),
      envelope: {
        from: cfg.fromEmail,
        to: recipientList,
      },
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      attachments: opts.attachments,
    });
    return { ok: true };
  } catch (err) {
    const message = (err as Error)?.message || "SMTP delivery failed.";
    console.error("[Mail] Failed to send email:", err);
    return { ok: false, error: message };
  }
}

export async function sendMail(opts: SendMailOptions): Promise<boolean> {
  const res = await sendMailDetailed(opts);
  return res.ok;
}
