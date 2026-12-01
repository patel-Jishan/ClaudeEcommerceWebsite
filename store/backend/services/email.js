import { env } from '../config/env.js';
import { escapeHtml as h } from '../utils/helpers.js';
export const emailConfigured = () => !!(env.brevo.apiKey && env.brevo.senderEmail);
export const layout = (title, body, cta) => `<!doctype html><body style="margin:0;background:#f2f2ef;font-family:Arial,sans-serif;color:#17181a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table width="100%" style="max-width:560px;background:#fff" cellpadding="0" cellspacing="0">
<tr><td style="background:#17181a;color:#fff;padding:22px 32px;font-size:20px;font-weight:bold">${h(env.brevo.senderName)}</td></tr>
<tr><td style="padding:32px"><h1 style="font-size:26px;margin:0 0 16px">${h(title)}</h1><div style="font-size:15px;line-height:1.6">${body}</div>
${cta ? `<p style="margin-top:28px"><a href="${h(cta.url)}" style="background:#4328e0;color:#fff;padding:13px 24px;text-decoration:none;display:inline-block">${h(cta.label)}</a></p>` : ''}</td></tr>
</table></td></tr></table></body>`;
export async function sendEmail({ to, name, subject, html }) {
  if (!emailConfigured()) return 'skipped';
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': env.brevo.apiKey, 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ sender: { email: env.brevo.senderEmail, name: env.brevo.senderName }, to: [{ email: to, name }], subject, htmlContent: html }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return 'sent';
}
