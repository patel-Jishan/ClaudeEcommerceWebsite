import { env } from '../config/env.js';
export const whatsappConfigured = () => !!(env.whatsapp.token && env.whatsapp.phoneId);
// Each template must be created and approved in Meta WhatsApp Manager with these names and body variables
export async function sendTemplate(phone, template, params) {
  if (!whatsappConfigured()) return 'skipped';
  const res = await fetch(`https://graph.facebook.com/${env.whatsapp.version}/${env.whatsapp.phoneId}/messages`, {
    method: 'POST', headers: { authorization: `Bearer ${env.whatsapp.token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ messaging_product: 'whatsapp', to: `91${phone}`, type: 'template', template: { name: template, language: { code: env.whatsapp.lang }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: String(text) })) }] } }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return 'sent';
}
