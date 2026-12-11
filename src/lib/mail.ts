import nodemailer from "nodemailer";
import { getSettingsMap, resolveEmailBaseUrl } from "@/lib/settings";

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
  baseUrl?: string;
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

export function normalizeEmailHtmlLinks(html: string, baseUrl: string): string {
  const cleanBase = String(baseUrl || "https://medicsonline.ng").trim().replace(/\/+$/, "");
  let out = String(html || "");

  // Rewrite accidental localhost URLs when sending against a public web origin
  if (!/https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(cleanBase)) {
    out = out.replace(/https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?/gi, cleanBase);
  }

  // Convert relative anchor href="/..." into full clickable URLs
  out = out.replace(/(<a\b[^>]*\bhref\s*=\s*["'])(\/(?!\/)[^"']*)(["'])/gi, (_m, pre, path, post) => {
    return `${pre}${cleanBase}${path}${post}`;
  });

  // Convert <code>/path</code> into full clickable links
  out = out.replace(/<code>(\/(?!\/)[a-zA-Z0-9_/?=&.%-]+)<\/code>/gi, (_m, path) => {
    const full = `${cleanBase}${path}`;
    return `<a href="${full}" style="color:#5670CC;text-decoration:underline;">${full}</a>`;
  });

  // Wrap any bare URLs outside existing <a>...</a> tags and HTML tag attributes so all links are clickable
  const parts = out.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>)/gi);
  return parts
    .map((part) => {
      if (!part || part.startsWith("<")) return part;
      return part.replace(/(https?:\/\/[^\s<>"')]+[^\s<>"').,;!?])/gi, (url) => {
        return `<a href="${url}" style="color:#5670CC;text-decoration:underline;word-break:break-all;">${url}</a>`;
      });
    })
    .join("");
}

export async function sendMailDetailed(opts: SendMailOptions): Promise<SendMailResult> {
  try {
    let dbSettings: Record<string, string> = {};
    try {
      dbSettings = await getSettingsMap();
    } catch {
      dbSettings = {};
    }
    const cfg = await resolveSmtpConfig(opts.overrideConfig);
    const effectiveBaseUrl = (
      opts.baseUrl || resolveEmailBaseUrl(undefined, dbSettings)
    ).replace(/\/+$/, "");
    const normalizedHtml = normalizeEmailHtmlLinks(opts.html, effectiveBaseUrl);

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
      html: normalizedHtml,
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
