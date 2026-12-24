// New-incident alert (13/12/2026, Michael in the questionnaire: "do it: an alert for a new incident only").
// A new row in `inc` = one WhatsApp to Michael, once per incident. wa-morning's watch (part 2) calls incArrivalStep.
// The seen ids are kept in server_state INC_ARRIVE_KEY (ids only). The first run (no key yet) only marks what exists, sends nothing.
// The text holds the type, the place, the date DD/MM/YYYY and the severity: never `d` (the description) and never a name.
// Kind 'incident' is a NOW kind: an accident is the exception to the Friday and Saturday quiet (_wa.js OWNER_NOW_KINDS).
// A row created more than a day ago (a back-dated import, a restore) is marked seen without a message.
import { stateCas } from './_cas.js';
import { SB_TIMEOUT_MS, sbFrom, tmo } from './_shared.js';
import { keyboardText, ownerWa, ownerWindowOpen, sendToOwner, waOneLine } from './_wa.js';
const sbH = (env, extra) => { const k = env.SUPABASE_SERVICE_ROLE_KEY; return { apikey: k, Authorization: 'Bearer ' + k, ...(extra || {}) }; };
export const INC_ARRIVE_KEY = 'inc_arrival_seen';
export const INC_ARRIVE_FRESH_MS = 86400000, INC_ARRIVE_READ = 50, INC_ARRIVE_KEEP = 200, INC_ARRIVE_SHOW = 3;
const IL_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' });
const parseSeen = (raw) => { let v = null; try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; } return v && Array.isArray(v.ids) ? v.ids.map(String) : null; };
// Pure: rows = the newest `inc` rows [{id, created_at, ...}]. first = no key yet: everything is marked, nothing is sent.
// fresh = new rows created within a day (oldest first); all = every new id (to mark seen once the message went out).
// 15/12/2026 (retro 14/12): a key that is THERE but broken or wiped to {} used to read as "no key", so the next accident was marked seen in silence.
// Only a missing key (null, undefined, empty) is the first run. A broken one starts from an empty list: every row of the last day is alerted once (an extra alert
// beats a missed accident), the older ones are marked silently, and the answer says corrupt:true.
export function incArriveNew(raw, rows, nowMs) {
  const missing = raw === undefined || raw === null || String(raw).trim() === '';
  let seen = parseSeen(raw);
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && r.id);
  if (!seen && missing) return { first: true, fresh: [], ids: list.map((r) => String(r.id)) };
  const corrupt = !seen;
  if (!seen) seen = [];
  const have = new Set(seen);
  const neu = list.filter((r) => !have.has(String(r.id)));
  const fresh = neu.filter((r) => nowMs - Date.parse(r.created_at) < INC_ARRIVE_FRESH_MS)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  return { first: false, fresh, ids: neu.map((r) => String(r.id)), corrupt };
}
// Pure: the new list of seen ids (the newest INC_ARRIVE_KEEP).
export const incArriveMark = (raw, ids) => JSON.stringify({ ids: (parseSeen(raw) || []).concat(ids.map(String)).filter((x, i, a) => a.indexOf(x) === i).slice(-INC_ARRIVE_KEEP) });
// links and hidden direction characters out of free text (security review 13/12/2026)
const clean = (x) => keyboardText(String(x || '')).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\r]/g, '').replace(/https?:\/\/\S*/gi, '[link]');
const line = (r) => {
  const t = Date.parse(r.dt);
  return '- ' + waOneLine(clean(r.ty || '\u05d0\u05d9\u05e8\u05d5\u05e2'), 60)
    + (r.l ? ', ' + waOneLine(clean(r.l), 80) : '')
    + (t ? ', ' + IL_DATE.format(new Date(t)) : '')
    + (r.sv ? ', \u05d7\u05d5\u05de\u05e8\u05d4: ' + waOneLine(clean(r.sv), 20) : '');
};
// Pure: the WhatsApp text. Type, place, date, severity. No description and no names, whatever the row holds.
export function incArriveText(fresh) {
  if (!Array.isArray(fresh) || !fresh.length) return null;
  const lines = fresh.slice(0, INC_ARRIVE_SHOW).map(line);
  if (fresh.length > INC_ARRIVE_SHOW) lines.push('- \u05d5\u05e2\u05d5\u05d3 ' + (fresh.length - INC_ARRIVE_SHOW));
  return (fresh.length > 1 ? '\u05e0\u05d5\u05e1\u05e4\u05d5 \u05d0\u05d9\u05e8\u05d5\u05e2\u05d9\u05dd \u05d7\u05d3\u05e9\u05d9\u05dd \u05d1\u05de\u05e2\u05e8\u05db\u05ea:' : '\u05e0\u05d5\u05e1\u05e3 \u05d0\u05d9\u05e8\u05d5\u05e2 \u05d7\u05d3\u05e9 \u05d1\u05de\u05e2\u05e8\u05db\u05ea:') + '\n' + lines.join('\n');
}
// The step of one tick. Marked seen only after the message went out (a failed send is tried again next tick).
export async function incArrivalStep(env, nowMs, deps) {
  const SB = sbFrom(env);
  const now = nowMs || Date.now();
  const d = Object.assign({ ownerWa, ownerWindowOpen, sendToOwner }, deps || {});
  const H = sbH(env, { 'Content-Type': 'application/json' });
  const rr = await fetch(SB + '/rest/v1/inc?select=id,dt,ty,sv,l,created_at&created_at=not.is.null&order=created_at.desc&limit=' + INC_ARRIVE_READ, { headers: sbH(env), signal: tmo(SB_TIMEOUT_MS) });
  if (!rr.ok) return { error: 'inc ' + rr.status };
  const rows = await rr.json();
  const sr = await fetch(SB + '/rest/v1/server_state?select=value&key=eq.' + INC_ARRIVE_KEY, { headers: sbH(env), signal: tmo(SB_TIMEOUT_MS) });
  if (!sr.ok) return { error: 'state ' + sr.status };
  const raw = ((await sr.json())[0] || {}).value;
  const n = incArriveNew(raw, rows, now);
  if (!n.ids.length && !n.first) return null; // first run with an empty table still creates the key (retro 14/12/2026)
  const mark = () => stateCas(SB, H, INC_ARRIVE_KEY, (cur) => ({ value: incArriveMark(cur, n.ids) }));
  if (n.first || !n.fresh.length) { await mark(); return { marked: n.ids.length, sent: false, corrupt: n.corrupt || undefined }; }
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { error: 'whatsapp not configured' };
  const to = await d.ownerWa(env, SB);
  if (!to) return { error: 'no owner number' };
  // the ids are taken BEFORE the send (security review 13/12/2026): two ticks at once cannot both send; a failed send gives them back
  const claim = await stateCas(SB, H, INC_ARRIVE_KEY, (cur) => (incArriveNew(cur, rows, now).ids.length === n.ids.length ? { value: incArriveMark(cur, n.ids) } : { write: false }));
  if (!claim.written) return { sent: false, skipped: 'claimed' };
  const give = () => stateCas(SB, H, INC_ARRIVE_KEY, (cur) => ({ value: JSON.stringify({ ids: (parseSeen(cur) || []).filter((x) => n.ids.indexOf(x) < 0) }) })).catch(() => null);
  let r;
  try { r = await d.sendToOwner(env, to, incArriveText(n.fresh), { kind: 'incident', ref: 'inc ' + n.fresh.map((x) => x.id).join(' ').slice(0, 150), repeat: true, windowOpen: await d.ownerWindowOpen(env, SB, now) }); } catch (e) { r = { ok: false, error: String(e.message || e).slice(0, 80) }; }
  if (!(r && r.ok)) { await give(); return { sent: false, error: (r && r.error) || 'send' }; }
  return { sent: true, count: n.fresh.length };
}
