import nodemailer from 'nodemailer';
import { config } from '../lib/config.js';

let transporter = null;
if (config.smtp.host) {
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Branded HTML email wrapper. */
export function brandedEmail({ heading, paragraphs = [], button }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${escapeHtml(p)}</p>`).join('');
  const cta = button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="background:#123B75;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(button.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#EAF3FF;font-family:Inter,Arial,sans-serif;color:#071A35">
  <div style="max-width:560px;margin:24px auto;background:#fff;border-radius:18px;overflow:hidden">
    <div style="background:#071A35;color:#fff;padding:22px 28px;font-weight:800;letter-spacing:.06em">NEW LIFE COLLEGE</div>
    <div style="padding:28px"><h2 style="margin:0 0 16px;color:#123B75">${escapeHtml(heading)}</h2>${body}${cta}</div>
    <div style="background:#EAF3FF;padding:14px 28px;font-size:12px;color:#123B75">Empowering Minds. Transforming Futures.</div>
  </div></body></html>`;
}

/** Sends via SMTP when configured; otherwise logs to the console (development). */
export async function sendMail({ to, subject, heading, paragraphs, button }) {
  const html = brandedEmail({ heading: heading || subject, paragraphs, button });
  if (!transporter) {
    console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n[mail:dev] ${paragraphs?.join(' ')}${button ? `\n[mail:dev] Link: ${button.url}` : ''}\n`);
    return { delivered: false, logged: true };
  }
  await transporter.sendMail({ from: config.smtp.from, to, subject, html });
  return { delivered: true };
}
