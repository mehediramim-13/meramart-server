import nodemailer from "nodemailer";
import { env } from "./env.js";

const globalMailerCache = globalThis.__meramartMailerCache || {
  transporter: null,
};

globalThis.__meramartMailerCache = globalMailerCache;

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeResetUrlThroughClient(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const clientOrigin = new URL(env.CLIENT_URL).origin;
    return `${clientOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return rawUrl;
  }
}

export function isSmtpConfigured() {
  return Boolean(env.SMTP_USER && env.SMTP_PASS);
}

export function getMailTransporter() {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!globalMailerCache.transporter) {
    const port = Number(env.SMTP_PORT) || 465;
    globalMailerCache.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }

  return globalMailerCache.transporter;
}

export async function sendPasswordResetEmail({ to, name, url }) {
  const resetUrl = normalizeResetUrlThroughClient(url);
  const transporter = getMailTransporter();

  if (!transporter) {
    if (!env.isProduction) {
      console.info(`[MeraMart Password Reset] ${to}: ${resetUrl}`);
    } else {
      console.error(
        "[MeraMart Mailer] SMTP_USER/SMTP_PASS not configured; cannot send password reset email."
      );
    }
    return { sent: false, fallbackLogged: !env.isProduction };
  }

  const safeName = escapeHtml(name || "there");
  const safeUrl = escapeHtml(resetUrl);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1f2937; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #16a34a;">MeraMart Password Reset</h2>
      <p style="margin: 0 0 16px; line-height: 1.6;">Hi ${safeName},</p>
      <p style="margin: 0 0 20px; line-height: 1.6;">
        We received a request to reset your MeraMart account password. Click the button below to choose a new password:
      </p>
      <p style="margin: 0 0 24px;">
        <a href="${safeUrl}" style="display: inline-block; padding: 12px 24px; background-color: #16a34a; color: #ffffff; text-decoration: none; font-weight: 600; border-radius: 8px;">
          Reset Password
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 13px; color: #6b7280;">
        If the button does not work, copy and paste this link into your browser:
      </p>
      <p style="margin: 0 0 20px; font-size: 13px; word-break: break-all;">
        <a href="${safeUrl}" style="color: #16a34a;">${safeUrl}</a>
      </p>
      <p style="margin: 0; font-size: 12px; color: #9ca3af;">
        If you did not request a password reset, you can safely ignore this email.
      </p>
    </div>
  `.trim();

  const text = [
    `Hi ${name || "there"},`,
    "",
    "We received a request to reset your MeraMart account password.",
    "Open the link below to set a new password:",
    resetUrl,
    "",
    "If you did not request this, you can safely ignore this email.",
  ].join("\n");

  try {
    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject: "Reset your MeraMart password",
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error("[MeraMart Mailer] Failed to send password reset email via SMTP:", {
      to,
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      code: err?.code,
      responseCode: err?.responseCode,
      message: err?.message,
    });
    throw err;
  }
}
