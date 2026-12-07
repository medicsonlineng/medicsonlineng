import nodemailer from "nodemailer";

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
  overrideConfig?: {
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    pass?: string;
    fromEmail?: string;
    fromName?: string;
  };
}

export async function sendMail(opts: SendMailOptions): Promise<boolean> {
  try {
    const host = opts.overrideConfig?.host || process.env.SMTP_HOST;
    const port = Number(opts.overrideConfig?.port || process.env.SMTP_PORT || 465);
    const secure =
      opts.overrideConfig?.secure !== undefined
        ? opts.overrideConfig.secure
        : process.env.SMTP_SECURE === "true" || port === 465;
    const user = opts.overrideConfig?.user || process.env.SMTP_USER;
    const pass = opts.overrideConfig?.pass || process.env.SMTP_PASS;
    const fromEmail =
      opts.overrideConfig?.fromEmail ||
      process.env.SMTP_FROM_EMAIL ||
      user ||
      "noreply@medicsonline.com";
    const fromName =
      opts.overrideConfig?.fromName ||
      process.env.SMTP_FROM_NAME ||
      process.env.APP_NAME ||
      "MedicsOnline";

    if (!host || !user) {
      console.warn("[Mail] SMTP not configured; skipping email to", opts.to);
      return false;
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: Array.isArray(opts.to) ? opts.to.join(", ") : opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      attachments: opts.attachments,
    });
    return true;
  } catch (err) {
    console.error("[Mail] Failed to send email:", err);
    return false;
  }
}
