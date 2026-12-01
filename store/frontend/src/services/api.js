export const API = import.meta.env.VITE_API_URL || '';
export const asset = (u) => (u?.startsWith('/demo/') ? API + u : u);
export async function api(path, { method = 'GET', body, form, signal } = {}) {
  let res;
  try {
    res = await fetch(`${API}/api${path}`, { method, signal, credentials: 'include', headers: { 'x-requested-with': 'vyra', ...(body && { 'content-type': 'application/json' }) }, body: form || (body && JSON.stringify(body)) });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch((e) => {
    // A request cancelled while its body was arriving must not look like an empty success
    if (signal?.aborted || e.name === 'AbortError') throw new DOMException('Request cancelled', 'AbortError');
    if (res.ok) throw new Error('The server sent an unreadable response. Please try again.');
    return null;
  });
  if (!res.ok) { const e = new Error(data?.message || `Request failed (${res.status})`); e.status = res.status; e.details = data?.details; throw e; }
  return data;
}
export const qs = (o) => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)); return p.size ? `?${p}` : ''; };
