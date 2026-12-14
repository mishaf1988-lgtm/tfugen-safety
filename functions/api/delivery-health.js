// POST /api/delivery-health (14/12/2026, Michael in the questionnaire via the main chat: "do it: a mail from the outside guard
// when delivery failures pile up"; the plan approved: a shared secret, its SHA-256 only in server_state). The tapugan-clock
// Worker (workers/clock.js) calls this every 5 minutes with header x-delivery-key. The server counts the WhatsApp messages to
// Michael that Meta reported failed (notifications_log wa_delivery, status failed) in the last DH_WINDOW_MIN minutes that no
// "not delivered" mail (wa_fail_mail) covered yet, at least DH_AGE_MIN minutes old (the server's own fail mail had its chance).
// DH_MIN or more = one mail to Michael's own mailbox through Outlook, at most once in DH_GAP_MIN (a channel that does not
// depend on WhatsApp: the case where the 5-minute watch that sends the fail mail stopped). Weekend: only the urgent kinds, as
// the fail mail. One word out:
//   200 "delivery ok"       nothing to tell
//   200 "delivery covered"  failures, but a fail mail already told them, or the hour is used
//   200 "delivery mailed"   the mail went out now
//   403 "forbidden"         no key or a wrong key
//   503 "delivery off"      no hash stored yet (server_state delivery_key_hash), or the database did not answer
//   502 "delivery mail failed"
// The key: the Worker secret DELIVERY_KEY; the server keeps only its SHA-256 hex in server_state delivery_key_hash, a key
// that STATE_READ does not list (no agent reads it). No Pages variable is written (Michael: a Pages API write can wipe secrets).
import { sbFrom } from '../_shared.js';
import { stateCas } from '../_cas.js';
import { accessToken, sendMailTo } from '../_onedrive.js';
import { failMailHtml, failUrgent, weekendIL } from '../_wa.js';

export const DH_KEY_HASH = 'delivery_key_hash', DH_LAST = 'delivery_alert_last';
export const DH_WINDOW_MIN = 30, DH_AGE_MIN = 15, DH_MIN = 2, DH_GAP_MIN = 60;
export const DH_EVENT = 'delivery_alert_mail';
const TIMEOUT_MS = 8000, HASH_CACHE_MS = 60000;
// the hash, kept a minute in memory (security review 14/12/2026: a stranger with a long header made one database read per call)
let hashCache = null;
export function resetCache() { hashCache = null; }
const sbH = (k, extra) => Object.assign(String(k).startsWith('sb_secret_') ? { apikey: k } : { apikey: k, Authorization: 'Bearer ' + k }, extra || {});
const word = (w, status) => new Response(w, { status, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });

export async function sha256Hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// constant time over the 64 hex characters (both sides are hashes, so the length is fixed)
export function sameHex(a, b) {
  const x = String(a || '').toLowerCase(), y = String(b || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(x) || !/^[0-9a-f]{64}$/.test(y)) return false;
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
// Pure. fails = wa_delivery rows {ts, payload}; mails = wa_fail_mail rows {payload: {wamids}}; lastMs = the last alert mail.
// Returns {send: [entries for failMailHtml], word}.
export function dhPlan(fails, mails, lastMs, nowMs) {
  const told = new Set();
  (Array.isArray(mails) ? mails : []).forEach((m) => { const w = m && m.payload && m.payload.wamids; if (Array.isArray(w)) w.forEach((x) => told.add(String(x))); });
  const wk = weekendIL(nowMs);
  const seen = new Set();
  const open = (Array.isArray(fails) ? fails : []).filter((r) => {
    const p = r && r.payload, t = Date.parse(r && r.ts);
    if (!p || p.status !== 'failed' || !p.wamid || !t || seen.has(p.wamid)) return false;
    seen.add(p.wamid);
    const age = nowMs - t;
    return age >= DH_AGE_MIN * 60000 && age <= DH_WINDOW_MIN * 60000 && !told.has(String(p.wamid)) && (!wk || failUrgent(p.okind));
  });
  if (open.length < DH_MIN) return { send: [], word: open.length || told.size ? 'delivery covered' : 'delivery ok', open: open.length };
  if (lastMs && nowMs - lastMs >= -60000 && nowMs - lastMs < DH_GAP_MIN * 60000) return { send: [], word: 'delivery covered', open: open.length };
  const send = open.map((r) => {
    const p = r.payload, t = String(p.title || '');
    return { wamid: p.wamid, at: p.meta_at || r.ts, code: p.code, title: p.detail || null, text: t.indexOf(': ') > 0 ? t.slice(t.indexOf(': ') + 2) : '', kind: p.okind || null };
  });
  return { send, word: 'delivery mailed', open: open.length };
}
export function dhSubject(n) {
  return '\u05d4\u05e9\u05d5\u05de\u05e8 \u05d4\u05d7\u05d9\u05e6\u05d5\u05e0\u05d9: ' + n + ' \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05d0\u05dc\u05d9\u05da \u05dc\u05d0 \u05e0\u05de\u05e1\u05e8\u05d5 \u05d1-30 \u05d4\u05d3\u05e7\u05d5\u05ea \u05d4\u05d0\u05d7\u05e8\u05d5\u05e0\u05d5\u05ea';
}

export async function onRequest(context, deps) {
  const { request, env } = context;
  const d = Object.assign({ accessToken, sendMailTo }, deps || {});
  if (request.method !== 'POST') return word('method', 405);
  // no key at all = refused before any read (a stranger touches nothing)
  const given = request.headers.get('x-delivery-key');
  if (!given || given.length < 16 || given.length > 512) return word('forbidden', 403);
  const k = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k) return word('delivery off', 503);
  const SB = sbFrom(env), now = Date.now();
  const read = async (key) => {
    const r = await fetch(SB + '/rest/v1/server_state?select=value&key=eq.' + key, { headers: sbH(k), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) throw new Error(String(r.status));
    const rows = await r.json();
    return Array.isArray(rows) && rows[0] ? rows[0].value : null;
  };
  let hash;
  if (hashCache && now - hashCache.at < HASH_CACHE_MS) hash = hashCache.v;
  else {
    try { hash = await read(DH_KEY_HASH); } catch (e) { return word('delivery off', 503); }
    hashCache = { at: now, v: hash };
  }
  if (!/^[0-9a-f]{64}$/i.test(String(hash || '').trim())) return word('delivery off', 503);
  if (!sameHex(await sha256Hex(given), String(hash).trim())) return word('forbidden', 403);
  const since = new Date(now - DH_WINDOW_MIN * 60000).toISOString();
  let fails, mails;
  try {
    const q = (path) => fetch(SB + '/rest/v1/notifications_log?' + path, { headers: sbH(k), signal: AbortSignal.timeout(TIMEOUT_MS) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    [fails, mails] = await Promise.all([
      q('select=ts,payload&event_type=eq.wa_delivery&payload->>status=eq.failed&ts=gte.' + encodeURIComponent(since) + '&order=ts.asc&limit=50'),
      q('select=ts,payload&event_type=eq.wa_fail_mail&ts=gte.' + encodeURIComponent(new Date(now - 2 * DH_WINDOW_MIN * 60000).toISOString()) + '&limit=50'),
    ]);
  } catch (e) { return word('delivery off', 503); }
  let lastRaw;
  try { lastRaw = await read(DH_LAST); } catch (e) { return word('delivery off', 503); }
  const lastMs = Date.parse(String(lastRaw || '').replace(/^"|"$/g, '')) || 0;
  const plan = dhPlan(fails, mails, lastMs, now);
  if (!plan.send.length) return word(plan.word, 200);
  // the hour is taken before the mail (compare-and-swap), so two calls at once send one mail; given back when the mail fails
  let prev;
  const claim = await stateCas(SB, sbH(k, { 'Content-Type': 'application/json' }), DH_LAST, (raw) => {
    prev = raw;
    const t = Date.parse(String(raw || '').replace(/^"|"$/g, ''));
    if (t && now - t >= -60000 && now - t < DH_GAP_MIN * 60000) return { write: false };
    return { value: new Date(now).toISOString() };
  }).catch(() => ({ written: false }));
  if (!claim.written) return word('delivery covered', 200);
  try {
    const od = await d.accessToken(env);
    if (!od || !od.token || !od.email) throw new Error('no mailbox');
    await d.sendMailTo(od.token, [od.email], [], dhSubject(plan.send.length), failMailHtml(plan.send), []);
  } catch (e) {
    await stateCas(SB, sbH(k, { 'Content-Type': 'application/json' }), DH_LAST, () => ({ value: prev == null ? '1970-01-01T00:00:00.000Z' : prev })).catch(() => null);
    return word('delivery mail failed', 502);
  }
  await fetch(SB + '/rest/v1/notifications_log', { method: 'POST', headers: sbH(k, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify([{ id: 'dh' + now.toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: new Date(now).toISOString(), event_type: DH_EVENT, channel: 'email',
      payload: { title: dhSubject(plan.send.length), n: plan.send.length, wamids: plan.send.map((x) => x.wamid) } }]), signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
  return word('delivery mailed', 200);
}
