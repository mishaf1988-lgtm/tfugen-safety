// Cloudflare Pages Function: the requester's link (11/12/2026, the plant shutdown of January 2027; DECISIONS 11/12/2026
// "עצירת מפעל: קישור מזמין עבודה"). Michael: "I need to have them signed through whoever manages the project in the
// plant, the one who orders the work ... I do not want to run after the orderer and the contractor, but they must be
// registered and signed with all the papers and all the workers signed".
//
//   routine-db op ctr_req_link  Michael (through the assistant) gives a requester (the plant's project manager) a link of
//                               his own: name, mobile, mail, until (its last day), ins (his contractors attach insurance),
//                               ev / evn (the event: a slug and its name). The text comes back for Michael to forward.
//   routine-db op ctr_req_off   a requester's link stops at once (a leak, a person who left).
//   routine-db op ctr_batch     a list Michael gave the assistant (an Excel, a WhatsApp message): a request per row.
//   GET  ?k=<token>             the requester's page: a form to register a contractor (company, contact, mobile, mail,
//                               works, dates) and the list of his contractors with where each one stands.
//   POST (form) op=add          checked on the server; a contractor request (ctr-link.js ctrLinkCreate, a temporary job,
//                               the requester's ins) whose contractor's page opens filled with what the requester typed;
//                               the link is shown with buttons that open the requester's own WhatsApp and mail.
//
// The token (ctr-req:v1, its own prefix) is the only gate, like /api/ctr-link; the requester must also still be in
// server_state ctr_reqs and not turned off, so ctr_req_off closes a leaked link at once. The page shows only the
// requester's own contractors. Posts are counted per address (guess_hit, REQ_POSTS_HOUR) and per requester per day
// (REQ_DAY_ADDS). A company already registered for the same event is shown, not made twice.
import { sbFrom, SITE, SB_LIVE, ipBucket, sbKey, sbHdr } from '../_shared.js';
import { makeLinkToken, readLinkToken } from '../_closelink.js';
import { stateCas } from '../_cas.js';
import { accessToken, sendMailTo } from '../_onedrive.js';
import { metaPost, waOneLine, ownerWa } from '../_wa.js';
import { clean, page, dmy, ctrKey } from './works.js';
import { onRequest as ctrLinkRequest, workerLink, ctrLinkCreate, makeCtrToken, ctrUrl, workLabel, ilDay, MOBILE_RE, EMAIL_RE, CTR_DAY_MAX_EVENT, FETCH_MS } from './ctr-link.js';
import { CTR_STATE, CTR_WORKS, CTR_DOC_L, ctrLinkId, stateList, statePatch, addDays, CTR_TTL_DAYS } from '../_ctr.js';
import { goUrl } from '../_golink.js';

let SB = SB_LIVE;
export const REQ_PREFIX = 'ctr-req:v1:';
export const REQ_STATE = 'ctr_reqs';
export const REQ_MAX = 40;            // requesters kept (the newest)
export const REQ_DAY_ADDS = 30;       // contractors one requester registers in a day
export const REQ_POSTS_HOUR = 30;
export const BATCH_MAX = 80;
export const REQ_UNTIL_MAX = 150;     // days ahead a requester's link may run
export const REQ_ID_RE = /^q[0-9a-z]{6,16}$/;
const MAX_BODY = 16 * 1024;
const TZ_END = (ymd) => Date.parse(addDays(ymd, 1) + 'T00:00:00+02:00');   // the end of that day, Israel winter time

function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function sbH(env, extra) { const k = sbKey(env); return { ...sbHdr(k), ...(extra || {}) }; }
const newNonce = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');
const isDay = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
export const normMobile = (s) => String(s || '').replace(/[\s.()-]/g, '');
// 972XXXXXXXXX for WhatsApp from 05..., 9725... or +9725... (security review 11/12/2026: +972 lost its country code)
export const intlMobile = (s) => { const d = normMobile(s).replace(/^\+/, ''); return d[0] === '0' ? '972' + d.slice(1) : d; };

// ---- the requesters ----
export function reqList(raw) {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && REQ_ID_RE.test(String(x.id || ''))) : [];
}
// Pure. b = the op body; today = YYYY-MM-DD (Israel). {v} or {error} (English: the assistant reads it).
export const REQ_OP_FIELDS = ['op', 'agent', 'why', 'name', 'mobile', 'email', 'until', 'ins', 'ev', 'evn'];
export function reqCheck(b, today) {
  for (const k of Object.keys(b || {})) if (REQ_OP_FIELDS.indexOf(k) < 0) return { error: 'field not allowed: ' + k };
  const name = clean(b.name, 60);
  if (name.length < 2 || name.length > 60) return { error: 'name: 2 to 60 characters' };
  const mobile = normMobile(b.mobile);
  if (!MOBILE_RE.test(mobile)) return { error: 'mobile: an Israeli mobile number (05XXXXXXXX)' };
  const email = String(b.email == null ? '' : b.email).trim();
  if (email && !EMAIL_RE.test(email)) return { error: 'email not valid' };
  const until = String(b.until || '');
  if (!isDay(until)) return { error: 'until (YYYY-MM-DD) is required: the last day the link works' };
  if (until < today) return { error: 'until is in the past' };
  if (until > addDays(today, REQ_UNTIL_MAX)) return { error: 'until is more than ' + REQ_UNTIL_MAX + ' days ahead' };
  if (b.ins !== true && b.ins !== false) return { error: 'ins must be true or false (do his contractors attach insurance)' };
  const ev = String(b.ev || '');
  if (!/^[a-z0-9-]{2,24}$/.test(ev)) return { error: 'ev: a short slug, e.g. stop-2027-01' };
  const evn = clean(b.evn, 40);
  if (evn.length > 40) return { error: 'evn too long' };
  return { v: { name, mobile, email: email || null, until, ins: b.ins, ev, evn } };
}
export function makeReqToken(env, id, ttlDays, nowMs) { return makeLinkToken(env, REQ_PREFIX, id, ttlDays, nowMs); }
export async function readReqToken(env, tok, nowMs) {
  const r = await readLinkToken(env, REQ_PREFIX, String(tok || '').slice(0, 300), nowMs);
  if (r.error) return r;
  return REQ_ID_RE.test(r.id) ? r : { error: 'bad' };
}
export const reqUrl = (tok) => goUrl(SITE.appUrl, 'req', tok);
// The text Michael forwards to the requester (keyboard characters only, people-text.md).
export function reqText(v, url) {
  return '\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05de\u05d6\u05de\u05d9\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 ' + v.name + (v.evn ? ' (' + v.evn + ')' : '') + ', \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + dmy(v.until) + ':\n' + url + '\n'
    + '\u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e8\u05d5\u05e9\u05de\u05d9\u05dd \u05db\u05dc \u05e7\u05d1\u05dc\u05df \u05e9\u05de\u05d2\u05d9\u05e2 \u05dc\u05e2\u05d1\u05d5\u05d3: \u05e9\u05dd \u05d4\u05d7\u05d1\u05e8\u05d4, \u05d0\u05d9\u05e9 \u05e7\u05e9\u05e8, \u05e0\u05d9\u05d9\u05d3, \u05de\u05d9\u05d9\u05dc, \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05d5\u05d4\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd. \u05de\u05d9\u05d3 \u05de\u05e7\u05d1\u05dc\u05d9\u05dd \u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e7\u05d1\u05dc\u05df. '
    + '\u05d4\u05e7\u05d1\u05dc\u05df \u05de\u05de\u05dc\u05d0 \u05e4\u05e8\u05d8\u05d9\u05dd, \u05de\u05e6\u05e8\u05e3 \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05e4\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea, \u05d5\u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05dc\u05d5 \u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea. \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e8\u05d5\u05d0\u05d9\u05dd \u05d2\u05dd \u05de\u05d4 \u05db\u05dc \u05e7\u05d1\u05dc\u05df \u05db\u05d1\u05e8 \u05d4\u05e9\u05dc\u05d9\u05dd.';
}
export async function reqCreate(env, url, h, v, nowMs) {
  const id = 'q' + nowMs.toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(3))).map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!REQ_ID_RE.test(id)) return { error: 'id' };
  const ttl = (TZ_END(v.until) - nowMs) / 86400000;
  if (!(ttl > 0)) return { error: 'until is in the past' };
  const tok = await makeReqToken(env, id, ttl, nowMs);
  if (!tok) return { error: 'links not configured (TRUSTEE_NOTIFY_SECRET)' };
  const entry = { id, name: v.name, mobile: v.mobile, email: v.email, until: v.until, ins: v.ins, ev: v.ev, evn: v.evn || '', created_at: new Date(nowMs).toISOString() };
  const w = await stateCas(url, h, REQ_STATE, (cur) => ({ value: JSON.stringify([entry].concat(reqList(cur).filter((x) => x.id !== id)).slice(0, REQ_MAX)) }), () => AbortSignal.timeout(FETCH_MS));
  if (!w.written) return { error: 'state write failed' };
  const link = reqUrl(tok);
  return { ok: true, id, url: link, until: v.until, text: reqText(v, link) };
}
export async function reqOff(env, url, h, id, why, nowMs) {
  if (!REQ_ID_RE.test(String(id || ''))) return { ok: false, error: 'bad id' };
  let found = false;
  const w = await stateCas(url, h, REQ_STATE, (cur) => {
    const list = reqList(cur);
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return { write: false };
    found = true;
    list[i] = Object.assign({}, list[i], { off: new Date(nowMs).toISOString(), off_why: clean(why, 200) });
    return { value: JSON.stringify(list) };
  }, () => AbortSignal.timeout(FETCH_MS));
  if (!found) return { ok: false, error: 'no such requester' };
  return w.written ? { ok: true, id, off: true } : { ok: false, error: 'state write failed' };
}

// ---- one contractor (the requester's form, or a row of a list) ----
// Pure. f = {company, contact, mobile, email, works: [], ds, de}; need = 'both' (the requester's form: he is asked for
// both) or 'one' (a list: a mobile or a mail at least). {v, extra} or {errors: [Hebrew sentences]}.
// security review 11/12/2026: the names go into a mail from Michael's mailbox, so no web address and no long number
export const LINKISH = /(https?:|www\.|@|[a-z0-9-]+\.(?:com|co|il|ly|me|net|org|io|info|link|xyz|app|site|online|ru|cn|biz|to|gl|tk)\b|\d{7,})/i;
export const plainName = (s) => String(s || '').replace(new RegExp('\\S*' + LINKISH.source + '\\S*', 'gi'), '').replace(/\s+/g, ' ').trim();
export function addCheck(f, today, need) {
  const errors = [];
  if (LINKISH.test(String(f.company || '')) || LINKISH.test(String(f.contact || ''))) errors.push('\u05d1\u05e9\u05dd \u05d4\u05d7\u05d1\u05e8\u05d4 \u05d5\u05d1\u05e9\u05dd \u05d0\u05d9\u05e9 \u05d4\u05e7\u05e9\u05e8 \u05d0\u05e1\u05d5\u05e8 \u05dc\u05db\u05ea\u05d5\u05d1 \u05db\u05ea\u05d5\u05d1\u05ea \u05d0\u05ea\u05e8, \u05de\u05d9\u05d9\u05dc \u05d0\u05d5 \u05de\u05e1\u05e4\u05e8 \u05d0\u05e8\u05d5\u05da.');
  const company = clean(f.company, 80);
  if (company.length < 2 || company.length > 80) errors.push('\u05d7\u05e1\u05e8 \u05e9\u05dd \u05d4\u05d7\u05d1\u05e8\u05d4 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df.');
  const contact = clean(f.contact, 60);
  if (need === 'both' && (contact.length < 2 || contact.length > 60)) errors.push('\u05d7\u05e1\u05e8 \u05e9\u05dd \u05d0\u05d9\u05e9 \u05d4\u05e7\u05e9\u05e8 \u05d0\u05e6\u05dc \u05d4\u05e7\u05d1\u05dc\u05df.');
  const mobile = normMobile(f.mobile), email = String(f.email == null ? '' : f.email).trim();
  if ((need === 'both' || mobile) && !MOBILE_RE.test(mobile)) errors.push('\u05de\u05e1\u05e4\u05e8 \u05d4\u05e0\u05d9\u05d9\u05d3 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df (\u05e6\u05e8\u05d9\u05da \u05dc\u05d4\u05d9\u05d5\u05ea 05 \u05d5\u05e2\u05d5\u05d3 8 \u05e1\u05e4\u05e8\u05d5\u05ea).');
  if ((need === 'both' || email) && !EMAIL_RE.test(email)) errors.push('\u05db\u05ea\u05d5\u05d1\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df \u05dc\u05d0 \u05ea\u05e7\u05d9\u05e0\u05d4.');
  if (need !== 'both' && !mobile && !email) errors.push('\u05d7\u05e1\u05e8 \u05e0\u05d9\u05d9\u05d3 \u05d0\u05d5 \u05de\u05d9\u05d9\u05dc \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df.');
  const works = Array.isArray(f.works) ? f.works.map(String) : [];
  if (works.some((k) => CTR_WORKS.indexOf(k) < 0)) errors.push('\u05e1\u05d5\u05d2 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05d0 \u05de\u05d5\u05db\u05e8.');
  const ds = String(f.ds || ''), de = String(f.de || '');
  if (!isDay(ds) || !isDay(de)) errors.push('\u05d7\u05e1\u05e8\u05d9\u05dd \u05ea\u05d0\u05e8\u05d9\u05db\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 (\u05d4\u05ea\u05d7\u05dc\u05d4 \u05d5\u05e1\u05d9\u05d5\u05dd).');
  else if (de < ds) errors.push('\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05dc\u05e4\u05e0\u05d9 \u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05d4\u05ea\u05d7\u05dc\u05d4.');
  else if (de < today) errors.push('\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05db\u05d1\u05e8 \u05e2\u05d1\u05e8.');
  else if (ds > addDays(today, 366) || de > addDays(ds, 366)) errors.push('\u05d4\u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd \u05e8\u05d7\u05d5\u05e7\u05d9\u05dd \u05de\u05d3\u05d9.');
  if (errors.length) return { errors };
  return { v: { kind: 'temp', ds, de, company }, extra: { contact: contact.length >= 2 ? contact : '', mobile, email, works: Array.from(new Set(works)) } };
}
// An open request of the same company for the same event (not closed): the one to show instead of making another.
const OPEN = ['sent', 'filled', 'rejecting', 'approved'];
export function sameOpen(list, ev, company) {
  const k = ctrKey(company);
  return (list || []).find((e) => e.ev === ev && OPEN.indexOf(e.status) >= 0 && ctrKey(e.company) === k) || null;
}
// The contractor's link again, from the request (its own expiry). null = expired.
export async function linkOf(env, e, nowMs) {
  const ttl = (Date.parse(e.exp || '') - nowMs) / 86400000;
  if (!(ttl > 0)) return null;
  const tok = await makeCtrToken(env, ctrLinkId(e.id, e.kind, e.ins, e.ds, e.de), ttl, nowMs);
  return tok ? ctrUrl(tok) : null;
}
// The message the requester sends the contractor himself (his own WhatsApp or mail; keyboard characters only).
export function inviteText(e, url) {
  return '\u05e9\u05dc\u05d5\u05dd' + (e.contact ? ' ' + e.contact : '') + ', \u05d6\u05d4 \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc ' + e.company + ' \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1' + SITE.company
    + ' (' + dmy(e.ds) + ' \u05e2\u05d3 ' + dmy(e.de) + '). \u05e6\u05e8\u05d9\u05da \u05dc\u05de\u05dc\u05d0 \u05e4\u05e8\u05d8\u05d9\u05dd \u05d5\u05dc\u05e6\u05e8\u05e3 \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05e4\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea. \u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05d9\u05d9\u05db\u05e0\u05e1\u05d5 \u05dc\u05de\u05e4\u05e2\u05dc \u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d0\u05d5\u05ea\u05d5 \u05e7\u05d9\u05e9\u05d5\u05e8, \u05dc\u05e4\u05e0\u05d9 \u05d4\u05db\u05e0\u05d9\u05e1\u05d4. '
    + '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8: ' + url;
}
export const STATUS_L = { sent: '\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d9\u05dc\u05d0', rejecting: '\u05d4\u05d5\u05d7\u05d6\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df', filled: '\u05de\u05d9\u05dc\u05d0, \u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05de\u05de\u05d5\u05e0\u05d4', approved: '\u05de\u05d0\u05d5\u05e9\u05e8', closed: '\u05d1\u05d5\u05d8\u05dc' };
export const waLink = (mobile, text) => 'https://wa.me/' + intlMobile(mobile) + '?text=' + encodeURIComponent(text);
export const mailLink = (email, subject, text) => 'mailto:' + encodeURIComponent(email).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);

// ---- the list op (routine-db ctr_batch) ----
// 24/12/2026 (dev-20261224103326-cits, Michael: "why did I not get the option to send by WhatsApp as well as by mail?"): a
// message to a contractor that Michael sends from his own phone. The server sends nothing: it keeps the text (server_state,
// not in STATE_READ) and gives Michael a short /go/wa link, which opens WhatsApp on the contractor's number with the text.
export const CTR_WA_KEY = 'ctr_wa_msgs', CTR_WA_PREFIX = 'ctr-wa:v1:';
export const CTR_WA_DAYS = 7, CTR_WA_KEEP = 100, CTR_WA_MAX = 1800;   // KEEP per source, above a whole batch (BATCH_MAX 80); MAX: a 600-character reason with its frame and link
export const ctrWaMobileOk = (m) => MOBILE_RE.test(normMobile(m));
async function ctrWaState(env, key) {
  const r = await fetch(sbFrom(env) + '/rest/v1/server_state?select=value&key=eq.' + key, { headers: sbH(env), signal: AbortSignal.timeout(FETCH_MS) });
  if (!r.ok) throw new Error('server_state ' + r.status);
  return ((await r.json()) || [])[0] || null;
}
async function ctrWaList(env) {
  const r = await fetch(sbFrom(env) + '/rest/v1/server_state?select=value&key=eq.' + CTR_WA_KEY, { headers: sbH(env), signal: AbortSignal.timeout(FETCH_MS) });
  if (!r.ok) throw new Error('server_state ' + r.status);
  const rows = await r.json();
  let v = null; try { v = JSON.parse(rows && rows[0] ? rows[0].value : 'null'); } catch (e) { v = null; }
  return Array.isArray(v) ? v.filter((x) => x && x.id && x.to && x.text) : [];
}
export const ctrWaShort = async (env, id, nowMs) => { const t = await makeLinkToken(env, CTR_WA_PREFIX, id, CTR_WA_DAYS, nowMs); return t ? goUrl(SITE.appUrl, 'wa', t) : null; };
// {id, url} or null (no valid mobile, an empty or too long text, the write failed).
export async function ctrWaSave(env, m, nowMs) {
  const text = String((m && m.text) || '').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').trim();   // a lone surrogate breaks encodeURIComponent
  if (!ctrWaMobileOk(m && m.mobile) || !text || text.length > CTR_WA_MAX) return null;
  const id = 'w' + nowMs.toString(36) + Math.random().toString(36).slice(2, 6);
  const url = await ctrWaShort(env, id, nowMs);
  if (!url) return null;
  const rec = { id, rid: String(m.rid || ''), src: m.src === 'fix' ? 'fix' : 'agent', to: normMobile(m.mobile), text, at: new Date(nowMs).toISOString() };
  const w = await stateCas(sbFrom(env), sbH(env, { 'Content-Type': 'application/json' }), CTR_WA_KEY, (cur) => {
    let v = null; try { v = JSON.parse(typeof cur === 'string' ? cur : JSON.stringify(cur)); } catch (e) { v = null; }
    const live = (Array.isArray(v) ? v : []).filter((x) => x && nowMs - (Date.parse(x.at) || 0) <= CTR_WA_DAYS * 864e5);
    const n = {};   // counted per source: agent links never push out a waiting fix message
    return { value: JSON.stringify([rec, ...live].filter((x) => (n[x.src] = (n[x.src] || 0) + 1) <= CTR_WA_KEEP)) };
  }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  return w && w.written ? { id, url } : null;
}
// The newest fix message (the server's own, not an agent's) kept for a request, not older than maxMs.
export async function ctrWaLast(env, rid, nowMs, maxMs) {
  return (await ctrWaList(env)).find((x) => x.rid === rid && x.src === 'fix' && nowMs - (Date.parse(x.at) || 0) <= maxMs) || null;
}
// GET /api/ctr-req?w=<token> (through /go/wa): on to WhatsApp. Reads only.
async function ctrWaOpen(env, tok, nowMs) {
  const t = await readLinkToken(env, CTR_WA_PREFIX, tok, nowMs);
  const rec = t && t.id ? (await ctrWaList(env)).find((x) => x.id === t.id) : null;
  // a request closed or revoked since (security review 24/12/2026): the link shows nothing
  const e = rec ? stateList(((await ctrWaState(env, CTR_STATE)) || {}).value).find((x) => x.id === rec.rid) : null;
  if (!rec || !e || e.status === 'closed') return errPage('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d4\u05d5\u05d3\u05e2\u05d4 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9.', 404);
  return new Response(null, { status: 302, headers: { Location: waLink(rec.to, rec.text), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
export const BATCH_FIELDS = ['op', 'agent', 'why', 'rows', 'ins', 'ev', 'evn', 'req'];
export const ROW_FIELDS = ['company', 'contact', 'mobile', 'email', 'works', 'ds', 'de'];
export function batchCheck(b, today) {
  for (const k of Object.keys(b || {})) if (BATCH_FIELDS.indexOf(k) < 0) return { error: 'field not allowed: ' + k };
  if (!Array.isArray(b.rows) || !b.rows.length) return { error: 'rows: a list of contractors' };
  if (b.rows.length > BATCH_MAX) return { error: 'at most ' + BATCH_MAX + ' rows at once' };
  if (b.ins !== true && b.ins !== false) return { error: 'ins must be true or false' };
  if (!/^[a-z0-9-]{2,24}$/.test(String(b.ev || ''))) return { error: 'ev: a short slug, e.g. stop-2027-01' };
  if (b.req != null && !REQ_ID_RE.test(String(b.req))) return { error: 'req: a requester id from ctr_reqs' };
  const ok = [], bad = [];
  b.rows.forEach((r, i) => {
    const extraKey = Object.keys(r || {}).find((k) => ROW_FIELDS.indexOf(k) < 0);
    if (extraKey) { bad.push({ i, company: clean(r && r.company, 80), error: 'field not allowed: ' + extraKey }); return; }
    const c = addCheck(r || {}, today, 'one');
    if (c.errors) bad.push({ i, company: clean(r && r.company, 80), error: c.errors.join(' ') });
    else ok.push({ i, v: Object.assign(c.v, { ins: b.ins }), extra: c.extra });
  });
  return { ok, bad, ev: String(b.ev), evn: clean(b.evn, 40).slice(0, 40), req: b.req || null };
}
// Makes the requests of a checked list, one after another (each its own state write). url/h = routine-db's.
// Pure. The one message to Michael after a list went out (keyboard characters only).
export function batchSentText(evn, made) {
  const yes = '\u05db\u05df', no = '\u05dc\u05d0';
  const lines = ['\u05e0\u05e9\u05dc\u05d7 \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9 ' + (evn || '\u05d4\u05e2\u05e6\u05d9\u05e8\u05d4') + ': ' + made.length + ' \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd.'];
  for (const m of made) lines.push(plainName(m.company) + ': \u05de\u05d9\u05d9\u05dc ' + (m.sent_now ? yes : no) + ', \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 ' + (!MOBILE_RE.test(normMobile(m.mobile)) ? '\u05d0\u05d9\u05df \u05e0\u05d9\u05d9\u05d3' : m.wa_now ? yes : no));
  lines.push('\u05d4\u05de\u05d9\u05d9\u05dc\u05d9\u05dd \u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5 \u05e9\u05dc\u05da. \u05ea\u05de\u05d5\u05e0\u05ea \u05de\u05e6\u05d1 \u05db\u05dc \u05d1\u05d5\u05e7\u05e8.');
  return lines.join('\n');
}
export async function batchCreate(env, url, h, c, nowMs, say) {
  const rr = await globalThis.fetch(url + '/rest/v1/server_state?select=key,value&key=in.(' + CTR_STATE + ',' + REQ_STATE + ')', { headers: h, signal: AbortSignal.timeout(FETCH_MS) });
  if (!rr.ok) return { ok: false, error: 'state read ' + rr.status };
  const rows = await rr.json();
  const val = (k) => { const x = (rows || []).find((y) => y.key === k); return x ? x.value : null; };
  const links = stateList(val(CTR_STATE));
  let rname = '';
  if (c.req) {
    const q = reqList(val(REQ_STATE)).find((x) => x.id === c.req);
    if (!q) return { ok: false, error: 'no such requester' };
    rname = q.name;
  }
  const made = [], exists = [], failed = [];
  for (const x of c.ok) {
    const e = sameOpen(links, c.ev, x.v.company);
    if (e) { exists.push({ i: x.i, company: e.company, id: e.id, status: e.status, url: e.status === 'sent' ? await linkOf(env, e, nowMs) : null }); continue; }
    const r = await ctrLinkCreate(env, url, h, x.v, nowMs + made.length, Object.assign({}, x.extra, { req: c.req, rname, ev: c.ev, evn: c.evn, src: 'list' }), CTR_DAY_MAX_EVENT);
    if (r.error) { failed.push({ i: x.i, company: x.v.company, error: r.error }); if (/max \d+ contractor links a day/.test(r.error)) break; continue; }
    made.push({ i: x.i, company: x.v.company, id: r.id, url: r.url, exp: r.exp, mobile: x.extra.mobile || null, email: x.extra.email || null });
    links.unshift({ id: r.id, ev: c.ev, status: 'sent', company: x.v.company });
  }
  // 20/12/2026 (Michael: "I want to start sending everything now"): the approved first message right away, as when the
  // requester registers on his page (DECISIONS 11/12/2026: "the first message to the contractor at once when registered").
  // Only while ctr_remind_mode is on / test; a failed send never undoes the registration (the morning tick tries again).
  // one run for the whole list (security review 20/12/2026): one state read and one token, REMIND_MAX still bounds it
  if (made.length) {
    const t = await remindTick(env, nowMs, null, made.map((m) => m.id)).catch(() => null);
    const sentIds = (t && t.ids) || [], wa = (t && t.wa_ids) || {};
    for (const m of made) { m.sent_now = sentIds.indexOf(m.id) >= 0; m.wa_now = wa[m.id] === true; }
    // 20/12/2026 (Michael: "I want one message to reach me to confirm it was sent"): one WhatsApp to him with every contractor
    if (say && t && (t.mode === 'on' || t.mode === 'test')) {
      const text = batchSentText(c.evn, made);
      const s = await say(env, text).catch(() => null);
      return { ok: true, made, exists, bad: c.bad, failed, instructions_missing: false, told_owner: !!(s && s.ok) };
    }
  }
  return { ok: true, made, exists, bad: c.bad, failed, instructions_missing: false };
}

// ---- the page ----
async function readStates(env) {
  const r = await fetch(SB + '/rest/v1/server_state?select=key,value&key=in.(' + CTR_STATE + ',' + REQ_STATE + ')', { headers: sbH(env), signal: AbortSignal.timeout(FETCH_MS) });
  if (!r.ok) throw new Error('state ' + r.status);
  const rows = await r.json();
  const val = (k) => { const x = (rows || []).find((y) => y.key === k); return x ? x.value : null; };
  return { links: stateList(val(CTR_STATE)), reqs: reqList(val(REQ_STATE)) };
}
const errPage = (msg, status) => page('\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05e4\u05ea\u05d5\u05d7', '<p>' + esc(msg) + '</p>', 'err', status || 400);
const GONE = '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.';
// The requester behind a token, or an error page. today = Israel's day.
async function who(env, tok, nowMs) {
  const t = await readReqToken(env, tok, nowMs);
  if (t.error) return { err: errPage(GONE, 403) };
  const st = await readStates(env);
  const q = st.reqs.find((x) => x.id === t.id);
  if (!q || q.off || String(q.until || '') < ilDay(nowMs)) return { err: errPage(GONE, 410) };
  return { q, st };
}
const workBoxes = (on) => CTR_WORKS.map((k) => '<label class="ck"><input type="checkbox" name="works" value="' + k + '"' + (on && on.indexOf(k) >= 0 ? ' checked' : '') + '>' + esc(workLabel(k)) + '</label>').join('');
const CSS = '<style>.rq{border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;margin:8px 0;background:#fafafa}.rq b{display:block}.st{font-size:14px;color:#374151}'
  + '.lk{word-break:break-all;direction:ltr;text-align:left;font-size:13px}.bt{display:inline-block;margin:6px 6px 0 0;padding:8px 12px;border-radius:8px;background:#15803d;color:#fff;text-decoration:none}.bt.m{background:#1e3a8a}</style>';
async function rowHtml(env, e, nowMs) {
  const st = STATUS_L[e.status] || e.status || '';
  let h = '<div class="rq"><b>' + esc(e.company || '') + '</b><div class="st">' + esc(dmy(e.ds)) + ' \u05e2\u05d3 ' + esc(dmy(e.de)) + ' | ' + esc(st)
    + (e.workers ? ' | ' + esc(String(e.workers)) + ' \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05d7\u05ea\u05de\u05d5' : '') + '</div>';
  if (e.status === 'sent') {
    const url = await linkOf(env, e, nowMs);
    if (url) h += sendButtons(e, url);
    else h += '<div class="st">\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df \u05e4\u05d2. \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d9\u05db\u05d9\u05df \u05d7\u05d3\u05e9.</div>';
  }
  return h + '</div>';
}
function sendButtons(e, url) {
  const text = inviteText(e, url), subject = '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1' + SITE.company + ': ' + (e.company || '');
  return '<div class="lk"><a href="' + esc(url) + '">' + esc(url) + '</a></div>'
    + (e.mobile ? '<a class="bt" href="' + esc(waLink(e.mobile, text)) + '">\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4</a>' : '')
    + (e.email ? '<a class="bt m" href="' + esc(mailLink(e.email, subject, text)) + '">\u05e9\u05dc\u05d9\u05d7\u05d4 \u05d1\u05de\u05d9\u05d9\u05dc</a>' : '');
}
export function formHtml(q, tok) {
  const inp = (n, l, type, extra) => '<label for="' + n + '">' + esc(l) + '</label><input type="' + (type || 'text') + '" id="' + n + '" name="' + n + '"' + (extra || '') + ' required>';
  return '<form method="POST" action="/api/ctr-req"><input type="hidden" name="k" value="' + esc(tok) + '"><input type="hidden" name="op" value="add">'
    + '<div class="sec"><b>\u05e8\u05d9\u05e9\u05d5\u05dd \u05e7\u05d1\u05dc\u05df</b>'
    + inp('company', '\u05e9\u05dd \u05d4\u05d7\u05d1\u05e8\u05d4 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05df', 'text', ' maxlength="80"')
    + inp('contact', '\u05d0\u05d9\u05e9 \u05d4\u05e7\u05e9\u05e8 \u05d0\u05e6\u05dc \u05d4\u05e7\u05d1\u05dc\u05df', 'text', ' maxlength="60"')
    + inp('mobile', '\u05d4\u05e0\u05d9\u05d9\u05d3 \u05e9\u05dc \u05d0\u05d9\u05e9 \u05d4\u05e7\u05e9\u05e8', 'tel', ' maxlength="15" dir="ltr" inputmode="tel"')
    + inp('email', '\u05d4\u05de\u05d9\u05d9\u05dc \u05e9\u05dc \u05d0\u05d9\u05e9 \u05d4\u05e7\u05e9\u05e8', 'email', ' maxlength="100" dir="ltr"')
    + '<label>\u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea \u05e9\u05d4\u05d5\u05d0 \u05d9\u05d1\u05e6\u05e2 (\u05d0\u05e4\u05e9\u05e8 \u05db\u05de\u05d4)</label>' + workBoxes(null)
    + inp('ds', '\u05d4\u05d9\u05d5\u05dd \u05d4\u05e8\u05d0\u05e9\u05d5\u05df \u05e9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', 'date', ' dir="ltr"') + inp('de', '\u05d4\u05d9\u05d5\u05dd \u05d4\u05d0\u05d7\u05e8\u05d5\u05df \u05e9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', 'date', ' dir="ltr"')
    + '</div><button type="submit" class="btn g">\u05e8\u05d9\u05e9\u05d5\u05dd \u05d5\u05e7\u05d1\u05dc\u05ea \u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e7\u05d1\u05dc\u05df</button></form>';
}
async function showPage(env, tok, nowMs) {
  const w = await who(env, tok, nowMs);
  if (w.err) return w.err;
  const q = w.q, mine = w.st.links.filter((e) => e.req === q.id);
  let list = '';
  for (const e of mine) list += await rowHtml(env, e, nowMs);
  const inner = CSS + '<p>\u05e9\u05dc\u05d5\u05dd ' + esc(q.name) + '. \u05db\u05d0\u05df \u05e8\u05d5\u05e9\u05de\u05d9\u05dd \u05db\u05dc \u05e7\u05d1\u05dc\u05df \u05e9\u05de\u05d2\u05d9\u05e2 \u05dc\u05e2\u05d1\u05d5\u05d3' + (q.evn ? ' \u05d1' + esc(q.evn) : '') + '. \u05d4\u05e7\u05d1\u05dc\u05df \u05de\u05e7\u05d1\u05dc \u05e7\u05d9\u05e9\u05d5\u05e8, \u05de\u05de\u05dc\u05d0 \u05e4\u05e8\u05d8\u05d9\u05dd, \u05de\u05e6\u05e8\u05e3 \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05e4\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea, \u05d5\u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05dc\u05d5 \u05d7\u05d5\u05ea\u05de\u05d9\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e4\u05e0\u05d9 \u05d4\u05db\u05e0\u05d9\u05e1\u05d4 \u05dc\u05de\u05e4\u05e2\u05dc.</p>'
    + formHtml(q, tok)
    + '<div class="sec"><b>\u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e9\u05e8\u05e9\u05de\u05ea (' + mine.length + ')</b>' + (list || '<p class="st">\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05e8\u05e9\u05dd \u05e7\u05d1\u05dc\u05df.</p>') + '</div>';
  return page('\u05e8\u05d9\u05e9\u05d5\u05dd \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd' + (q.evn ? ': ' + q.evn : ''), inner, '', 200);
}
async function guessCount(env, request) {
  const ip = ipBucket(request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip'));
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ctrreq|' + ip)));
  const key = 'guess:ctrreq:' + Array.from(d.slice(0, 8)).map((b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const r = await fetch(SB + '/rest/v1/rpc/guess_hit', { method: 'POST', headers: sbH(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ p_key: key, p_window_s: 3600 }), signal: AbortSignal.timeout(FETCH_MS) });
    const n = r.ok ? await r.json() : 0;
    return typeof n === 'number' ? n : 0;
  } catch (e) { return 0; }
}
const backBtn = (nonce) => '<p><button type="button" id="bk" class="btn p">\u05d7\u05d6\u05e8\u05d4 \u05dc\u05d8\u05d5\u05e4\u05e1</button></p><script nonce="' + nonce + '">document.getElementById("bk").addEventListener("click",function(){history.back();});</script>';
async function add(env, request, nowMs) {
  const ct = request.headers.get('content-type') || '';
  if (!/application\/x-www-form-urlencoded|multipart\/form-data/i.test(ct)) return errPage('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05db\u05e8\u05d0\u05d5\u05d9. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05de\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8.', 415);
  const len = Number(request.headers.get('content-length') || 0);
  if (!len) return errPage('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05db\u05e8\u05d0\u05d5\u05d9. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05de\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8.', 411);
  if (len > MAX_BODY) return errPage('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05d2\u05d3\u05d5\u05dc \u05de\u05d3\u05d9.', 413);
  let form; try { form = await request.formData(); } catch (e) { return errPage('\u05d4\u05d8\u05d5\u05e4\u05e1 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05db\u05e8\u05d0\u05d5\u05d9. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1.', 400); }
  const tok = String(form.get('k') || '');
  if ((await guessCount(env, request)) > REQ_POSTS_HOUR) return errPage('\u05d9\u05d5\u05ea\u05e8 \u05de\u05d3\u05d9 \u05e0\u05d9\u05e1\u05d9\u05d5\u05e0\u05d5\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05e9\u05e2\u05d4.', 429);
  const w = await who(env, tok, nowMs);
  if (w.err) return w.err;
  const q = w.q, today = ilDay(nowMs);
  if (w.st.links.filter((e) => e.req === q.id && ilDay(Date.parse(e.created_at) || 0) === today).length >= REQ_DAY_ADDS) return errPage('\u05d0\u05e4\u05e9\u05e8 \u05dc\u05e8\u05e9\u05d5\u05dd \u05e2\u05d3 ' + REQ_DAY_ADDS + ' \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05d1\u05d9\u05d5\u05dd. \u05de\u05d7\u05e8 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05de\u05e9\u05d9\u05da.', 429);
  const f = { works: form.getAll('works').map(String).slice(0, 20) };
  for (const k of ['company', 'contact', 'mobile', 'email', 'ds', 'de']) f[k] = form.get(k) == null ? '' : String(form.get(k)).slice(0, 200);
  const c = addCheck(f, today, 'both');
  const nonce = newNonce();
  if (c.errors) return page('\u05e6\u05e8\u05d9\u05da \u05dc\u05d4\u05e9\u05dc\u05d9\u05dd', '<ul>' + c.errors.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ul>' + backBtn(nonce), 'err', 400, nonce);
  const back = '<p><a class="btn p" href="' + esc(reqUrl(tok)) + '">\u05d7\u05d6\u05e8\u05d4 \u05dc\u05e8\u05e9\u05d9\u05de\u05ea \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd</a></p>';
  const dup = sameOpen(w.st.links, q.ev, c.v.company);
  if (dup) {
    const mineDup = dup.req === q.id;
    return page('\u05d4\u05e7\u05d1\u05dc\u05df \u05db\u05d1\u05e8 \u05e8\u05e9\u05d5\u05dd', CSS + '<p>' + esc(dup.company) + ' \u05db\u05d1\u05e8 \u05e8\u05e9\u05d5\u05dd' + (mineDup ? '' : ' (\u05e2\u05dc \u05d9\u05d3\u05d9 \u05de\u05d6\u05de\u05d9\u05df \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d0\u05d7\u05e8)') + '. ' + esc(STATUS_L[dup.status] || '') + '.</p>'
      + (mineDup && dup.status === 'sent' ? await rowHtml(env, dup, nowMs) : '') + back, 'ok', 200);
  }
  const r = await ctrLinkCreate(env, SB, sbH(env, { 'Content-Type': 'application/json' }), Object.assign(c.v, { ins: q.ins }), nowMs,
    Object.assign({}, c.extra, { req: q.id, rname: q.name, ev: q.ev, evn: q.evn, src: 'req' }), CTR_DAY_MAX_EVENT);
  if (r.error) return errPage('\u05d4\u05e8\u05d9\u05e9\u05d5\u05dd \u05dc\u05d0 \u05d4\u05e6\u05dc\u05d9\u05d7 (\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea). \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05db\u05de\u05d4 \u05d3\u05e7\u05d5\u05ea.', 503);
  const e = Object.assign({ id: r.id, company: c.v.company, ds: c.v.ds, de: c.v.de }, c.extra);
  // stage 3: the approved first message right away (only while ctr_remind_mode is on / test; never undoes the registration)
  await remindTick(env, nowMs, null, r.id).catch(() => null);
  return page('\u05d4\u05e7\u05d1\u05dc\u05df \u05e0\u05e8\u05e9\u05dd', CSS + '<p>' + esc(c.v.company) + ' \u05e0\u05e8\u05e9\u05dd. \u05d6\u05d4 \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05d5. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05d5 \u05d0\u05d5\u05ea\u05d5 \u05e2\u05db\u05e9\u05d9\u05d5 \u05d1\u05db\u05e4\u05ea\u05d5\u05e8:</p>' + sendButtons(e, r.url) + back, 'ok', 200);
}

// ---- the reminders to the contractor (stage 3, 11/12/2026, DECISIONS "עצירת מפעל: נוסח התזכורות, התדירות וחסימת היתר") ----
// Michael approved in the questionnaire, directly: the wording below, sent by itself until the contractor is complete,
// only to the contractors of a shutdown event (a standing exception to rule 9 for these messages only). By mail from
// Michael's own mailbox (the server's Microsoft connection, Mail.Send); WhatsApp follows once Meta approves a template.
// The first message right after a requester registers him (or at the next morning, for a list); then once a week, on Sunday
// (01/01/2027, Michael's card: weekly for all, in place of every two days); never on Friday or Saturday; it stops once he filled
// the form. A permanent contractor (kind perm, no event) with a mail gets the same weekly reminder in the annual wording,
// never a first message (Michael sends him the link himself).
// A switch in server_state ctr_remind_mode (routine-db op ctr_remind): off (the default), test (only to Michael's own
// mailbox, i.e. a request whose mail is his), on.
export const REMIND_MODE = 'ctr_remind_mode';
export const REMIND_MAX = 25;         // mails in one run
export const REMIND_N = 12;           // reminders to one request, in all
export const FIRST_PER_REQ = 5;       // first mails a day to contractors one requester registered (security review 11/12/2026)
const WAITING = ['sent', 'rejecting'];
export const REMIND_FROM = SITE.owner + ', ' + SITE.ownerTitle + ', ' + SITE.company;   // the approved sign-off, from the site's settings
// Pure. The approved wording (keyboard characters only). kind = 'first' | 'again'.
export function remindText(e0, url, kind) {
  const e = Object.assign({}, e0, { company: plainName(e0.company), contact: plainName(e0.contact), rname: plainName(e0.rname) });
  if (isPermRemind(e)) {
    return ['\u05e9\u05dc\u05d5\u05dd' + (e.contact ? ' ' + e.contact : '') + ',',
      '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea: \u05d8\u05d5\u05e4\u05e1 \u05d4\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e9\u05e0\u05ea\u05d9 \u05dc\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05e9\u05dc ' + e.company + ' \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05e9\u05dc\u05dd.',
      '\u05de\u05d4 \u05e6\u05e8\u05d9\u05da \u05dc\u05e2\u05e9\u05d5\u05ea \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8: \u05dc\u05de\u05dc\u05d0 \u05d0\u05ea \u05e4\u05e8\u05d8\u05d9 \u05d4\u05d7\u05d1\u05e8\u05d4 \u05d5\u05d0\u05ea \u05ea\u05d9\u05d0\u05d5\u05e8 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4, \u05dc\u05e6\u05e8\u05e3 \u05d0\u05ea \u05d4\u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05e4\u05d9 \u05e1\u05d5\u05d2 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4, \u05d5\u05dc\u05d4\u05d7\u05ea\u05d9\u05dd \u05d0\u05ea \u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05de\u05d2\u05d9\u05e2\u05d9\u05dd \u05dc\u05de\u05e4\u05e2\u05dc \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05dc\u05e7\u05d1\u05dc\u05df.',
      '\u05d1\u05dc\u05d9 \u05d8\u05d5\u05e4\u05e1 \u05e9\u05dc\u05dd \u05d5\u05d7\u05ea\u05d9\u05de\u05d4 \u05e9\u05dc \u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e4\u05ea\u05d7 \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4.', '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8: ' + url, REMIND_FROM];
  }
  if (kind === 'first') {
    return ['\u05e9\u05dc\u05d5\u05dd' + (e.contact ? ' ' + e.contact : '') + ', ' + (e.rname ? e.rname + ' \u05d1' : '') + SITE.company + ' \u05e8\u05e9\u05dd \u05d0\u05ea ' + e.company + ' \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc (' + dmy(e.ds) + ' \u05e2\u05d3 ' + dmy(e.de) + ').',
      '\u05dc\u05e4\u05e0\u05d9 \u05d4\u05db\u05e0\u05d9\u05e1\u05d4 \u05e6\u05e8\u05d9\u05da:', '1. \u05dc\u05de\u05dc\u05d0 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8.', '2. \u05dc\u05e6\u05e8\u05e3 \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05e4\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea.', '3. \u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05e9\u05d9\u05d9\u05db\u05e0\u05e1 \u05dc\u05de\u05e4\u05e2\u05dc \u05d7\u05d5\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d0\u05d5\u05ea\u05d5 \u05e7\u05d9\u05e9\u05d5\u05e8.',
      '\u05e7\u05d1\u05dc\u05df \u05e9\u05dc\u05d0 \u05d4\u05e9\u05dc\u05d9\u05dd \u05dc\u05d0 \u05d9\u05e7\u05d1\u05dc \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4.', '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8: ' + url, REMIND_FROM];
  }
  return ['\u05ea\u05d6\u05db\u05d5\u05e8\u05ea: \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05dc ' + e.company + ' \u05dc\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05e9\u05dc\u05dd. \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05de\u05ea\u05d7\u05d9\u05dc\u05d4 \u05d1-' + dmy(e.ds) + '.',
    '\u05d1\u05dc\u05d9 \u05d8\u05d5\u05e4\u05e1 \u05e9\u05dc\u05dd \u05d5\u05d7\u05ea\u05d9\u05de\u05d4 \u05e9\u05dc \u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e4\u05ea\u05d7 \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4.', '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8: ' + url, REMIND_FROM];
}
// 01/01/2027: a permanent contractor (annual approval): his request has no event.
export const isPermRemind = (e) => !!e && !e.ev && e.kind === 'perm';
// security review 01/01/2027: a permanent reminder goes only to rem_mail, which only ctr_link writes; the mail typed in the form
// (anyone who holds the link) never gets it. A shutdown request keeps its own mail.
export const remindTo = (e) => String((isPermRemind(e) ? e.rem_mail : e && e.email) || '');
export const remindSubject = (e, kind) => (isPermRemind(e) ? '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea: \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e7\u05d1\u05dc\u05df \u05e9\u05e0\u05ea\u05d9, ' : kind === 'first' ? '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc: ' : '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea: \u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc: ') + plainName(e.company).slice(0, 60);
// The mail: the approved lines, and the site's own signature block in place of the plain sign-off line (every mail
// to a person outside carries SITE.signature, server-mail-format-test).
export function remindHtml(lines, url) {
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6">' + lines.filter((l) => l !== REMIND_FROM).map((l) => l.indexOf(url) >= 0
    ? '<p>' + esc(l.replace(url, '')) + '<a href="' + esc(url) + '">' + esc(url) + '</a></p>' : '<p>' + esc(l) + '</p>').join('') + SITE.signature + '</div>';
}
const isWeekend = (nowMs) => { const d = new Date(nowMs).toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' }); return d === 'Fri' || d === 'Sat'; };
// Pure. What each waiting request needs today: [{e, kind}]. today = YYYY-MM-DD. "again" is due once a week: when nothing went
// to it since the last Sunday (a run that failed on Sunday is caught up in the next days).
export function remindDue(links, today) {
  const out = [];
  const sunday = addDays(today, -new Date(today + 'T00:00:00Z').getUTCDay());
  for (const e of links || []) {
    if (!e || WAITING.indexOf(e.status) < 0 || e.mail_bad || !EMAIL_RE.test(remindTo(e))) continue;
    const perm = isPermRemind(e);
    // returned for fixes and still without a reason: his form is closed, a reminder would lead nowhere
    if (perm && e.status !== 'sent') continue;
    if (!perm && (!e.ev || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.de || '')) || e.de < today)) continue;
    // 22/12/2026 (dev-20261222083525-6ohc, Michael: the contractor does not know his workers yet, remind about a week or two
    // ahead and not every day): rem_from = the first day reminders may go again (ctr_rem_from); before it, nothing
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(e.rem_from || '')) && today < e.rem_from) continue;
    if (!perm && !e.inv_at) { out.push({ e, kind: 'first' }); continue; }
    // security review 11/12/2026: no reminder after the job started (the permit is blocked anyway; Michael sees the
    // picture), and at most REMIND_N, so a fake request with a far end cannot make a mail for a year
    if ((!perm && String(e.ds || '') < today) || (Number(e.rem_n) || 0) >= REMIND_N) continue;
    const last = String(e.rem_at || e.inv_at || e.created_at || '').slice(0, 10);
    if (last < sunday) out.push({ e, kind: 'again' });
  }
  return out.sort((a, b) => String(a.e.ds || '9').localeCompare(String(b.e.ds || '9')));
}
async function readMode(url, h) {
  const r = await globalThis.fetch(url + '/rest/v1/server_state?select=value&key=eq.' + REMIND_MODE, { headers: h, signal: AbortSignal.timeout(FETCH_MS) });
  const rows = r.ok ? await r.json() : [];
  const v = String((rows && rows[0] && rows[0].value) || 'off');
  return ['off', 'test', 'on'].indexOf(v) >= 0 ? v : 'off';
}
export const remindDeps = { accessToken, sendMailTo };
// 24/12/2026: taken under compare-and-swap before the mail (mail_try, a lease like okClaim below), so two runs together send one
// message. Only while the request is still as this run read it: another run that already sent changed inv_at / rem_at / rem_n.
// The WhatsApp of the same message goes only after a mail of this run, so this one mark holds both.
// {v} = ours | {busy} = another run is sending or has sent it | {err} = the state could not be written: nothing is sent.
async function mailClaim(url, h, e, nowMs) {
  const v = new Date(nowMs).toISOString() + '#' + newNonce();
  let no = 'err';
  const w = await stateCas(url, h, CTR_STATE, (cur) => {
    no = 'err';
    const c = stateList(cur).find((x) => x.id === e.id);
    if (!c || WAITING.indexOf(c.status) < 0 || ['inv_at', 'rem_at', 'rem_n', 'mail_bad'].some((k) => (c[k] || null) !== (e[k] || null))
      || nowMs - Date.parse(String(c.mail_try || '').split('#')[0]) < STOP_OK_TRY_MS) { no = 'busy'; return { write: false }; }
    return { value: JSON.stringify(statePatch(cur, e.id, { mail_try: v }).list) };
  }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  return w && w.written ? { v } : { [w && !w.status && !w.conflict ? no : 'err']: true };
}
// One mail, and its mark on the request (inv_at / rem_at / rem_n, or mail_bad on a refused address).
async function sendOne(env, url, h, od, x, nowMs, deps) {
  // a permanent contractor's link lasts 14 days: the reminder carries one that is open another 14 (at most REMIND_N times)
  const longer = isPermRemind(x.e) && (Date.parse(x.e.exp || '') || 0) < nowMs + CTR_TTL_DAYS * 86400000 ? new Date(nowMs + CTR_TTL_DAYS * 86400000).toISOString() : null;
  const link = await linkOf(env, longer ? Object.assign({}, x.e, { exp: longer }) : x.e, nowMs);
  if (!link) return { skip: 'expired' };
  const lines = remindText(x.e, link, x.kind);
  const c = await mailClaim(url, h, x.e, nowMs);
  if (!c.v) return c.busy ? { busy: true } : { err: 'state not written' };
  let err = null;
  err = (await mailOut(deps, od, remindTo(x.e), remindSubject(x.e, x.kind), remindHtml(lines, link))) || null;
  const at = new Date(nowMs).toISOString();
  const patch = err ? (/ErrorInvalidRecipients|invalid recipient/i.test(err) ? { mail_bad: err } : { mail_err: err }) : (x.kind === 'first' ? { inv_at: at, rem_n: 0 } : { rem_at: at, rem_n: (Number(x.e.rem_n) || 0) + 1 });
  if (!err && longer) patch.exp = longer;
  // sent = marked, failed = the lease is given back (only our own) so the next run tries again
  await stateCas(url, h, CTR_STATE, (cur) => { const p = statePatch(cur, x.e.id, Object.assign({ mail_try: null }, patch), err ? (e) => e.mail_try === c.v : (e) => WAITING.indexOf(e.status) >= 0); return p.error ? { write: false } : { value: JSON.stringify(p.list) }; }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  await globalThis.fetch(url + '/rest/v1/notifications_log', { method: 'POST', headers: Object.assign({}, h, { Prefer: 'return=minimal' }), signal: AbortSignal.timeout(FETCH_MS),
    body: JSON.stringify([{ id: 'cr' + nowMs.toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: at, event_type: 'ctr_remind', channel: err ? 'email_error' : 'email',
      payload: { ref: x.e.id, kind: x.kind, company: String(x.e.company || '').slice(0, 80), to_domain: remindTo(x.e).split('@')[1] || '', detail: err ? err.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '<mail>') : null } }]) }).catch(() => {});
  return err ? { err } : { ok: true };
}

export const CTR_TPL_FIRST = 'safety_ctr_stop_first', CTR_TPL_AGAIN = 'safety_ctr_stop_again', CTR_TPL_OK = 'safety_ctr_stop_ok';
// ---- the same messages on WhatsApp (stage 3b, 11/12/2026, DECISIONS "עצירת מפעל: נוסח התזכורות") ----
// A person who never wrote to the assistant's number gets only an approved template (UTILITY, about 0.0053 USD a
// message to Israel). Michael's failure plan (a): the templates go to Meta in the first week, and until Meta approves
// them only the mail goes. The wording is the approved one, with the names and the link as the variables.
export const CTR_TEMPLATES = [
  { name: CTR_TPL_FIRST, category: 'UTILITY', language: 'he', components: [{ type: 'BODY',
    text: '\u05e9\u05dc\u05d5\u05dd {{1}}, {{2}} \u05e8\u05e9\u05dd \u05d0\u05ea {{3}} \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc ({{4}}).\n\u05dc\u05e4\u05e0\u05d9 \u05d4\u05db\u05e0\u05d9\u05e1\u05d4 \u05e6\u05e8\u05d9\u05da:\n1. \u05dc\u05de\u05dc\u05d0 \u05d0\u05ea \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8.\n2. \u05dc\u05e6\u05e8\u05e3 \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05dc\u05e4\u05d9 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea.\n3. \u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05e9\u05d9\u05d9\u05db\u05e0\u05e1 \u05dc\u05de\u05e4\u05e2\u05dc \u05d7\u05d5\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d1\u05d0\u05d5\u05ea\u05d5 \u05e7\u05d9\u05e9\u05d5\u05e8.\n\u05e7\u05d1\u05dc\u05df \u05e9\u05dc\u05d0 \u05d4\u05e9\u05dc\u05d9\u05dd \u05dc\u05d0 \u05d9\u05e7\u05d1\u05dc \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4.\n\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8: {{5}}\n' + REMIND_FROM,
    example: { body_text: [['\u05d3\u05e0\u05d9', '\u05d9\u05d5\u05e1\u05d9 \u05dc\u05d5\u05d9 \u05d1' + SITE.company, '\u05d0\u05dc\u05e7\u05d8\u05e8\u05d5 \u05d1\u05e2"\u05de', '11/01/2027 \u05e2\u05d3 14/01/2027', SITE.appUrl + '/go/ctr/abc']] } }] },
  { name: CTR_TPL_AGAIN, category: 'UTILITY', language: 'he', components: [{ type: 'BODY',
    text: '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea: \u05d8\u05d5\u05e4\u05e1 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05df \u05e9\u05dc {{1}} \u05dc\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05e9\u05dc\u05dd. \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05de\u05ea\u05d7\u05d9\u05dc\u05d4 \u05d1-{{2}}.\n\u05d1\u05dc\u05d9 \u05d8\u05d5\u05e4\u05e1 \u05e9\u05dc\u05dd \u05d5\u05d7\u05ea\u05d9\u05de\u05d4 \u05e9\u05dc \u05db\u05dc \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e4\u05ea\u05d7 \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4.\n\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8: {{3}}\n' + REMIND_FROM,
    example: { body_text: [['\u05d0\u05dc\u05e7\u05d8\u05e8\u05d5 \u05d1\u05e2"\u05de', '11/01/2027', SITE.appUrl + '/go/ctr/abc']] } }] },
  // 20/12/2026 (dev-20261220132857-1616, Michael approved the wording word for word): the approval of a shutdown contractor
  { name: CTR_TPL_OK, category: 'UTILITY', language: 'he', components: [{ type: 'BODY',
    text: '\u05e9\u05dc\u05d5\u05dd {{1}}, {{2}} \u05d0\u05d5\u05e9\u05e8\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc \u05d1' + SITE.shortName + ' ({{3}}).\n\u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4: {{4}}.\n\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05e9\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d7\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e0\u05e8\u05e9\u05dd \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8: {{5}}\n' + REMIND_FROM,
    example: { body_text: [['\u05d3\u05e0\u05d9', '\u05d0\u05dc\u05e7\u05d8\u05e8\u05d5 \u05d1\u05e2"\u05de', '11/01/2027 \u05e2\u05d3 31/01/2027', '\u05d0\u05d9\u05df \u05ea\u05e0\u05d0\u05d9\u05dd \u05e0\u05d5\u05e1\u05e4\u05d9\u05dd', SITE.appUrl + '/go/talk/abc']] } }] },
];
// Pure. The template message for one request (to = 972XXXXXXXXX).
export function waRemind(e0, url, kind) {
  const e = Object.assign({}, e0, { company: plainName(e0.company), contact: plainName(e0.contact), rname: plainName(e0.rname) });
  const to = intlMobile(e.mobile);
  const p = (t) => ({ type: 'text', text: waOneLine(t, 200) || '-' });
  const params = kind === 'first'
    ? [p(e.contact || '\u05e9\u05dc\u05d5\u05dd'), p(e.rname ? e.rname + ' \u05d1' + SITE.company : SITE.company), p(e.company), p(dmy(e.ds) + ' \u05e2\u05d3 ' + dmy(e.de)), p(url)]
    : [p(e.company), p(dmy(e.ds)), p(url)];
  return { messaging_product: 'whatsapp', to, type: 'template',
    template: { name: kind === 'first' ? CTR_TPL_FIRST : CTR_TPL_AGAIN, language: { code: 'he' }, components: [{ type: 'body', parameters: params }] } };
}
const tplUrl = (env) => 'https://graph.facebook.com/v25.0/' + encodeURIComponent(env.META_WABA_ID || SITE.wabaId) + '/message_templates';
// routine-db op ctr_tpl: send the two templates to Meta once, or say their status. {ok, templates: [{name, status}]}.
export async function ctrTemplates(env, create) {
  if (!env.META_ACCESS_TOKEN) return { ok: false, error: 'whatsapp not configured' };
  const auth = { Authorization: 'Bearer ' + env.META_ACCESS_TOKEN, 'Content-Type': 'application/json' };
  const out = [];
  for (const t of CTR_TEMPLATES) {
    const g = await globalThis.fetch(tplUrl(env) + '?name=' + encodeURIComponent(t.name) + '&fields=name,status,category', { headers: auth, signal: AbortSignal.timeout(FETCH_MS) });
    const gj = await g.json().catch(() => ({}));
    const have = gj && Array.isArray(gj.data) && gj.data.find((x) => x.name === t.name);
    if (have || !create) { out.push({ name: t.name, status: have ? have.status : 'NONE', category: have ? have.category : null }); continue; }
    const mk = await globalThis.fetch(tplUrl(env), { method: 'POST', headers: auth, body: JSON.stringify(t), signal: AbortSignal.timeout(FETCH_MS) });
    const mj = await mk.json().catch(() => ({}));
    out.push(mk.ok ? { name: t.name, status: mj.status || 'PENDING', category: mj.category || null, created: true } : { name: t.name, status: 'ERROR', error: 'create ' + mk.status + ' ' + String((mj.error && mj.error.message) || '').slice(0, 160) });
  }
  return { ok: true, templates: out };
}
// The daily run (wa-morning.js, after the picture) and the requester page right after a registration (only = one id).
// opts.force (11/12/2026, Michael: "run a full trial now, do not wait for Sunday"): only from ctr_probe, only while the
// switch is test (so only to Michael's own mailbox and number): Friday and Saturday do not hold it back.
export async function remindTick(env, nowMs, deps, only, opts) {
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' });
  const force = !!(opts && opts.force);
  if (isWeekend(nowMs) && env.WEEKEND_QUIET !== 'off' && !force) return { sent: 0, skipped: 'weekend' };
  const mode = await readMode(url, h);
  if (mode === 'off') return { sent: 0, mode };
  if (force && mode !== 'test') return { sent: 0, mode, error: 'force only while the switch is test' };
  const rr = await globalThis.fetch(url + '/rest/v1/server_state?select=value&key=eq.' + CTR_STATE, { headers: h, signal: AbortSignal.timeout(FETCH_MS) });
  if (!rr.ok) return { error: 'state ' + rr.status };
  const rows = await rr.json();
  const all = stateList(rows && rows[0] && rows[0].value);
  let due = remindDue(all, ilDay(nowMs));
  if (only) due = due.filter((x) => (Array.isArray(only) ? only.indexOf(x.e.id) >= 0 : x.e.id === only));
  if (!due.length && only) return { sent: 0, mode };
  const d = deps || remindDeps;
  const od = await d.accessToken(env);
  if (mode === 'test') due = due.filter((x) => remindTo(x.e).toLowerCase() === String(od.email || '').toLowerCase());
  const today = ilDay(nowMs), firsts = {};
  // the cap guards against a requester's own page (a leaked link, a fake list typed in it): it counts and holds only what came
  // from that page (src 'req'). A list Michael hands the assistant (ctr_batch, src 'list', behind ROUTINE_KEY) is not capped (20/12/2026).
  const capped = (e) => e.req && e.src !== 'list';
  for (const e of all) if (capped(e) && String(e.inv_at || '').slice(0, 10) === today) firsts[e.req] = (firsts[e.req] || 0) + 1;
  due = due.filter((x) => { if (x.kind !== 'first' || !capped(x.e)) return true; firsts[x.e.req] = (firsts[x.e.req] || 0) + 1; return firsts[x.e.req] <= FIRST_PER_REQ; });
  const out = { sent: 0, err: 0, mode };
  // WhatsApp too, only once Meta approved the template (UTILITY), and only to a valid mobile (stage 3b).
  // In test mode only to the owner's own number (d.ownerMobile, the WhatsApp of the alerts).
  const waOk = {};
  if (env.META_ACCESS_TOKEN && env.META_PHONE_NUMBER_ID) {
    const t = await (d.templates || ctrTemplates)(env, false).catch(() => null);
    for (const x of (t && t.templates) || []) waOk[x.name] = x.status === 'APPROVED' && x.category === 'UTILITY';
  }
  const owner = mode === 'test' ? normMobile(await (d.ownerWa || ownerWa)(env, url).catch(() => '')).replace(/^972/, '0') : '';
  for (const x of due.slice(0, REMIND_MAX)) {
    const r = await sendOne(env, url, h, od, x, nowMs, d);
    if (r.ok) { out.sent++; (out.ids = out.ids || []).push(x.e.id); } else if (r.err) out.err++;
    const tn = x.kind === 'first' ? CTR_TPL_FIRST : CTR_TPL_AGAIN;
    // only after the mail of the same message went out: its mark (inv_at / rem_at / rem_n) is what keeps the caps
    // the approved WhatsApp templates speak of the shutdown only: a permanent contractor gets the mail
    if (r.ok && x.e.ev && waOk[tn] && MOBILE_RE.test(normMobile(x.e.mobile)) && (mode === 'on' || (owner && normMobile(x.e.mobile) === owner))) {
      const link = await linkOf(env, x.e, nowMs);
      const w = link ? await (d.metaPost || metaPost)(env, waRemind(x.e, link, x.kind)).catch(() => ({ ok: false })) : { ok: false };
      if (w.ok) out.wa = (out.wa || 0) + 1; else out.wa_err = (out.wa_err || 0) + 1;
      // 20/12/2026: per contractor, so the daily picture can say whose WhatsApp did not go (Meta accepted it = wa_at)
      // 20/12/2026 (Michael: "check delivery"): Meta's message id is kept so its delivered / failed status can be matched later (ctrWaStatus)
      const wid = w.ok && w.parsed && Array.isArray(w.parsed.messages) && w.parsed.messages[0] && /^wamid\.[A-Za-z0-9=_\-.]{8,200}$/.test(String(w.parsed.messages[0].id || '')) ? String(w.parsed.messages[0].id) : null;
      const wp = w.ok ? { wa_at: new Date(nowMs).toISOString(), wa_err: null, wa_id: wid, wa_deliv: null, wa_fail: null } : { wa_err: new Date(nowMs).toISOString() };
      await stateCas(url, h, CTR_STATE, (cur) => { const p = statePatch(cur, x.e.id, wp, () => true); return p.error ? { write: false } : { value: JSON.stringify(p.list) }; }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
      (out.wa_ids = out.wa_ids || {})[x.e.id] = !!w.ok;
    }
  }
  // 11/12/2026: the requester's mail, in the daily run only (not right after a registration)
  // 20/12/2026: the approval on WhatsApp for approved shutdown contractors that got it only by mail
  if (!only) out.ok_wa = await stopOkCatchup(env, url, h, all, nowMs, d, mode).catch((e) => ({ error: String((e && e.message) || e).slice(0, 120) }));
  if (!only) out.req = await reqDigest(env, url, h, od, d, mode, nowMs, null).catch((e) => ({ error: String((e && e.message) || e).slice(0, 120) }));
  return out;
}

// ---- the approval of a shutdown contractor, sent by itself (20/12/2026, dev-20261220132857-1616) ----
// Michael in the questionnaire: "\u05d1\u05e6\u05e2: \u05de\u05d9\u05d9\u05dc \u05d5\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05d9\u05dd (\u05de\u05d5\u05de\u05dc\u05e5)" and "\u05d1\u05e6\u05e2: \u05de\u05d0\u05e9\u05e8 \u05e0\u05d5\u05e1\u05d7 \u05d5\u05e9\u05dc\u05d9\u05d7\u05d4 (\u05de\u05d5\u05de\u05dc\u05e5)": when he approves a
// contractor of a shutdown event (ev stop-...), the server mails the contractor from his mailbox (kept in Sent Items) and, once
// Meta approved the template, sends it on WhatsApp too, in place of the draft of ctrWorkerSend. A standing exception to rule 9,
// only for this wording and only for shutdown contractors (DECISIONS 20/12/2026). Same switch as the reminders (ctr_remind_mode):
// off = the old draft; test = only to Michael's own mailbox and number. A contractor outside a shutdown keeps the draft.
export const NO_COND = '\u05d0\u05d9\u05df \u05ea\u05e0\u05d0\u05d9\u05dd \u05e0\u05d5\u05e1\u05e4\u05d9\u05dd';
export const STOP_OK_WA_N = 3;   // WhatsApp tries for one approval, in all
export const isStopEv = (ev) => /^stop-[a-z0-9-]{1,20}$/.test(String(ev || ''));
// Pure. Michael's conditions (ctr_links .cond) in one line, or the approved "no further conditions".
export function stopOkCond(e) {
  const c = (Array.isArray(e && e.cond) ? e.cond : []).map((x) => waOneLine(String(x || ''), 200).replace(/[.\s]+$/, '')).filter(Boolean);
  return c.length ? c.join('; ') : NO_COND;
}
// Pure. The approved wording, line by line (keyboard characters only).
export function stopOkText(e0, url) {
  const e = Object.assign({}, e0, { company: plainName(e0.company), contact: plainName(e0.contact) });
  return ['\u05e9\u05dc\u05d5\u05dd' + (e.contact ? ' ' + e.contact : '') + ', ' + e.company + ' \u05d0\u05d5\u05e9\u05e8\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc \u05d1' + SITE.shortName + ' (' + dmy(e.ds) + ' \u05e2\u05d3 ' + dmy(e.de) + ').',
    '\u05ea\u05e0\u05d0\u05d9 \u05d4\u05de\u05de\u05d5\u05e0\u05d4: ' + stopOkCond(e) + '.', '\u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9 \u05e9\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d7\u05ea\u05dd \u05e2\u05dc \u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05e0\u05e8\u05e9\u05dd \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8: ' + url, REMIND_FROM];
}
export const stopOkSubject = (e) => '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc: ' + plainName(e.company).slice(0, 60);
// Pure. The template message (to = 972XXXXXXXXX).
export function waStopOk(e0, url) {
  const e = Object.assign({}, e0, { company: plainName(e0.company), contact: plainName(e0.contact) });
  const p = (t) => ({ type: 'text', text: waOneLine(t, 600) || '-' });
  return { messaging_product: 'whatsapp', to: intlMobile(e.mobile), type: 'template',
    template: { name: CTR_TPL_OK, language: { code: 'he' }, components: [{ type: 'body', parameters: [p(e.contact || '\u05e9\u05dc\u05d5\u05dd'), p(e.company), p(dmy(e.ds) + ' \u05e2\u05d3 ' + dmy(e.de)), p(stopOkCond(e)), p(url)] }] } };
}
// Pure. Approved shutdown contractors still without the approval on WhatsApp (Michael: "once all the templates are approved,
// complete the approval on WhatsApp for everyone who got it only by mail"): once each, while the job has not ended.
export function stopOkWaDue(links, today) {
  return (links || []).filter((e) => e && e.status === 'approved' && isStopEv(e.ev) && !e.ok_wa_at && (e.ok_mail_at || e.wlink === 'mail') && (Number(e.ok_wa_n) || 0) < STOP_OK_WA_N
    && MOBILE_RE.test(normMobile(e.mobile)) && /^\d{4}-\d{2}-\d{2}$/.test(String(e.de || '')) && e.de >= today);
}
const okPatch = (url, h, id, patch) => stateCas(url, h, CTR_STATE, (cur) => { const p = statePatch(cur, id, patch, (e) => e.status === 'approved'); return p.error ? { write: false } : { value: JSON.stringify(p.list) }; }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
// 24/12/2026: taken under compare-and-swap before the send (what = 'mail' | 'wa'), so two runs together send one approval.
// The mark is a lease (ok_mail_try / ok_wa_try), not ok_*_at itself: a run that died in the middle does not leave "sent" on an
// approval that never went; after STOP_OK_TRY_MS it can be taken again. A mark older than ok_at belongs to an earlier approval.
// A WhatsApp try is counted here, once per send (security review 20/12/2026: a lost write cannot resend past STOP_OK_WA_N).
// {v} = ours | {busy} = another run is sending, or it was sent | {err} = the state could not be written: nothing may be sent.
export const STOP_OK_TRY_MS = 15 * 60000;
async function okClaim(url, h, id, what, nowMs, max) {
  const at = 'ok_' + what + '_at', tr = 'ok_' + what + '_try', v = new Date(nowMs).toISOString() + '#' + newNonce();
  let no = 'err';
  const w = await stateCas(url, h, CTR_STATE, (cur) => {
    no = 'err';
    const c = stateList(cur).find((x) => x.id === id);
    if (!c || c.status !== 'approved') return { write: false };
    const n = Number(c.ok_wa_n) || 0, sent = c[at] && !(c.ok_at && String(c[at]) < String(c.ok_at));
    if (sent || nowMs - Date.parse(String(c[tr] || '').split('#')[0]) < STOP_OK_TRY_MS || (max && n >= max)) { no = 'busy'; return { write: false }; }
    return { value: JSON.stringify(statePatch(cur, id, Object.assign({ [tr]: v }, what === 'wa' ? { ok_wa_n: n + 1 } : {})).list) };
  }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  return w && w.written ? { v } : { [w && !w.status && !w.conflict ? no : 'err']: true };
}
// The send failed: the lease is given back (only our own), so the next run can try.
const okRelease = (url, h, id, what, v, patch) => stateCas(url, h, CTR_STATE, (cur) => { const p = statePatch(cur, id, Object.assign({ ['ok_' + what + '_try']: null }, patch || {}), (e) => e['ok_' + what + '_try'] === v); return p.error ? { write: false } : { value: JSON.stringify(p.list) }; }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
async function tplApproved(env, d, name) {
  if (!env.META_ACCESS_TOKEN || !env.META_PHONE_NUMBER_ID) return false;
  const t = await (d.templates || ctrTemplates)(env, false).catch(() => null);
  return !!((t && t.templates) || []).find((x) => x.name === name && x.status === 'APPROVED' && x.category === 'UTILITY');
}
// One WhatsApp of the approval. 'sent' | 'pending' (template not approved yet) | 'no mobile' | 'test' | 'busy' (another run) | 'err'.
async function stopOkWa(env, url, h, e, link, nowMs, d, mode, okTpl, max) {
  if (!MOBILE_RE.test(normMobile(e.mobile))) return 'no mobile';
  if (!okTpl) return 'pending';
  if (mode === 'test') {
    const owner = normMobile(await (d.ownerWa || ownerWa)(env, url).catch(() => '')).replace(/^972/, '0');
    if (!owner || normMobile(e.mobile) !== owner) return 'test';
  }
  const c = await okClaim(url, h, e.id, 'wa', nowMs, max);
  if (!c.v) return c.busy ? 'busy' : 'err';
  const w = await (d.metaPost || metaPost)(env, waStopOk(e, link)).catch(() => ({ ok: false }));
  const wid = w.ok && w.parsed && Array.isArray(w.parsed.messages) && w.parsed.messages[0] && /^wamid\.[A-Za-z0-9=_\-.]{8,200}$/.test(String(w.parsed.messages[0].id || '')) ? String(w.parsed.messages[0].id) : null;
  const at = new Date(nowMs).toISOString();
  if (w.ok) await okPatch(url, h, e.id, { ok_wa_at: at, ok_wa_id: wid, ok_wa_err: null, ok_wa_deliv: null, ok_wa_fail: null, ok_wa_try: null });
  else await okRelease(url, h, e.id, 'wa', c.v, { ok_wa_err: at });
  return w.ok ? 'sent' : 'err';
}
// Right after Michael's "\u05d1\u05e6\u05e2" (_ctrok.js fastCtrOk). {ok, wa} when the mail went out; {skip} / {err} = the caller keeps the draft.
// {busy} = another run is sending this approval or has sent it: no second mail and no draft.
export async function stopOkSend(env, e, nowMs, deps) {
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' });
  const d = Object.assign({}, remindDeps, deps || {});
  if (!isStopEv(e.ev)) return { skip: 'not a shutdown' };
  if (!EMAIL_RE.test(String(e.email || ''))) return { skip: 'no mail' };
  const mode = await readMode(url, h).catch(() => 'off');
  if (mode === 'off') return { skip: 'off' };
  const od = await d.accessToken(env).catch(() => null);
  if (!od || !od.token) return { skip: 'no mailbox' };
  if (mode === 'test' && String(e.email).toLowerCase() !== String(od.email || '').toLowerCase()) return { skip: 'test' };
  const link = await (d.workerLink || workerLink)(env, { kind: e.kind, de: e.de }, e, nowMs).catch(() => null);
  if (!link) return { skip: 'no link' };
  const c = await okClaim(url, h, e.id, 'mail', nowMs);
  if (!c.v) return c.busy ? { busy: true } : { err: 'state not written' };
  const err = await mailOut(d, od, e.email, stopOkSubject(e), remindHtml(stopOkText(e, link), link));
  if (err) await okRelease(url, h, e.id, 'mail', c.v);
  const at = new Date(nowMs).toISOString();
  await globalThis.fetch(url + '/rest/v1/notifications_log', { method: 'POST', headers: Object.assign({}, h, { Prefer: 'return=minimal' }), signal: AbortSignal.timeout(FETCH_MS),
    body: JSON.stringify([{ id: 'co' + nowMs.toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: at, event_type: 'ctr_ok_mail', channel: err ? 'email_error' : 'email',
      payload: { ref: e.id, company: String(e.company || '').slice(0, 80), to_domain: String(e.email).split('@')[1] || '', detail: err ? err.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '<mail>') : null } }]) }).catch(() => {});
  if (err) return { err };
  await okPatch(url, h, e.id, { wlink: 'mail', wlink_at: at, ok_mail_at: at, ok_mail_try: null });
  const wa = await stopOkWa(env, url, h, e, link, nowMs, d, mode, await tplApproved(env, d, CTR_TPL_OK));
  return { ok: true, wa };
}
// The daily run: the approval on WhatsApp for whoever has not got it yet, once the template is approved.
async function stopOkCatchup(env, url, h, all, nowMs, d, mode) {
  const due = stopOkWaDue(all, ilDay(nowMs)).slice(0, REMIND_MAX);
  if (!due.length) return null;
  if (!(await tplApproved(env, d, CTR_TPL_OK))) return { pending: due.length };
  const out = { sent: 0, err: 0 };
  for (const e of due) {
    const link = await (d.workerLink || workerLink)(env, { kind: e.kind, de: e.de }, e, nowMs).catch(() => null);
    if (!link) { out.err++; continue; }
    const r = await stopOkWa(env, url, h, e, link, nowMs, d, mode, true, STOP_OK_WA_N);
    if (r === 'sent') out.sent++; else if (r === 'err') out.err++;
  }
  return out;
}

// ---- the weekly status report (20/12/2026, Michael: "a status report on the contractors, once a week, to Shlomi, copy to Tzachi") ----
// Replaces the mail every two days. One table, a row per contractor: status, workers who signed, what is missing. To the requester
// (his own mail from ctr_reqs), copy to the address kept on the requester (cc, set by ctr_req_cc), from Michael's mailbox, kept in
// his Sent Items. Weekly = every Sunday morning (not Friday or Saturday); the first one goes out at once (ctr_req_report).
// Same switch as the contractors' mails (ctr_remind_mode): test = only to Michael's own mailbox, no copy.
export const REQ_REPORT_STATUS = { sent: '\u05dc\u05d0 \u05de\u05d9\u05dc\u05d0', rejecting: '\u05d4\u05d5\u05d7\u05d6\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df', filled: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8', approved: '\u05de\u05d0\u05d5\u05e9\u05e8' };
export const REQ_REPORT_GAP_MS = 3600000;   // ctr_req_report: not twice within an hour
const CC_RE = /^[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const sundayOf = (ymd) => addDays(ymd, -new Date(ymd + 'T00:00:00Z').getUTCDay());   // the Sunday on or before that day
export const reqReportSubject = (today) => '\u05d3\u05d5\u05d7 \u05de\u05e6\u05d1 \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05dc\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc, ' + dmy(today);
export function reqReportRows(q, links, signed) {
  return boardRows((links || []).filter((e) => e && e.req === q.id), q.ev, signed || {});
}
export function reqReportHtml(q, rows, url, today) {
  const done = rows.filter((r) => r.done).length;
  const td = 'style="border:1px solid #999;padding:4px 8px;vertical-align:top;text-align:right"';
  let t = '<table dir="rtl" style="border-collapse:collapse;direction:rtl;font-family:Arial,sans-serif;font-size:14px"><tr>'
    + ['\u05e7\u05d1\u05dc\u05df', '\u05e1\u05d8\u05d8\u05d5\u05e1', '\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05d7\u05ea\u05de\u05d5', '\u05de\u05d4 \u05d7\u05e1\u05e8'].map((c) => '<th ' + td.replace('text-align:right', 'text-align:right;background:#eee') + '>' + c + '</th>').join('') + '</tr>';
  for (const r of rows) {
    const miss = r.miss.filter((m) => m !== '\u05dc\u05d0 \u05de\u05d9\u05dc\u05d0 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1');
    const st = r.status === 'approved' && r.miss.length ? REQ_REPORT_STATUS.approved + ' (\u05d9\u05e9 \u05d7\u05d5\u05e1\u05e8\u05d9\u05dd)' : (REQ_REPORT_STATUS[r.status] || r.status);
    t += '<tr><td ' + td + '>' + esc(plainName(r.company)) + '</td><td ' + td + '>' + esc(st) + '</td><td ' + td + '>' + r.workers + '</td><td ' + td + '>'
      + esc((r.status === 'sent' ? ['\u05dc\u05d0 \u05de\u05d9\u05dc\u05d0 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1'].concat(miss) : miss).map((m) => plainName(m).slice(0, 90)).join('; ') || '-') + '</td></tr>';
  }
  t += '</table>';
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">'
    + '<p>\u05e9\u05dc\u05d5\u05dd ' + esc(plainName(q.name)) + ',</p>'
    + '<p>\u05d3\u05d5\u05d7 \u05de\u05e6\u05d1 \u05e9\u05d1\u05d5\u05e2\u05d9 \u05e9\u05dc \u05d4\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05dc\u05e2\u05e6\u05d9\u05e8\u05ea \u05d4\u05de\u05e4\u05e2\u05dc, \u05e0\u05db\u05d5\u05df \u05dc-' + esc(dmy(today)) + ': ' + done + ' \u05e9\u05dc\u05de\u05d9\u05dd \u05de\u05ea\u05d5\u05da ' + rows.length + '.</p>' + t
    + '<p>\u05e7\u05d1\u05dc\u05df \u05e9\u05dc\u05d0 \u05d4\u05e9\u05dc\u05d9\u05dd \u05dc\u05d0 \u05d9\u05e7\u05d1\u05dc \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4.</p>'
    + '<p>\u05d4\u05d3\u05e3 \u05d4\u05de\u05dc\u05d0 \u05e9\u05dc\u05da, \u05e9\u05dd \u05e8\u05d5\u05d0\u05d9\u05dd \u05de\u05d4 \u05d7\u05e1\u05e8 \u05dc\u05db\u05dc \u05d0\u05d7\u05d3: <a href="' + esc(url) + '">' + esc(url) + '</a></p>' + SITE.signature + '</div>';
}
// Pure. [{q, mine}] whose report is due today: not sent since the last Sunday (a missed Sunday goes out the next working day).
// force (ctr_req_report): the cadence is skipped, not the rest.
export function reqDigestDue(reqs, links, today, force) {
  const out = [];
  for (const q of reqs || []) {
    if (!q || q.off || String(q.until || '') < today || !EMAIL_RE.test(String(q.email || ''))) continue;
    if (!force && q.rm_at && String(q.rm_at).slice(0, 10) >= sundayOf(today)) continue;
    const mine = (links || []).filter((e) => e && e.req === q.id && e.status !== 'closed');
    if (force ? mine.length : mine.some((e) => WAITING.indexOf(e.status) >= 0)) out.push({ q, mine });
  }
  return out;
}
// only = one requester id (ctr_req_report): sent now.
async function reqDigest(env, url, h, od, d, mode, nowMs, only) {
  const rr = await globalThis.fetch(url + '/rest/v1/server_state?select=key,value&key=in.(' + CTR_STATE + ',' + REQ_STATE + ')', { headers: h, signal: AbortSignal.timeout(FETCH_MS) });
  if (!rr.ok) return { error: 'state ' + rr.status };
  const rows = await rr.json();
  const val = (k) => { const x = (rows || []).find((y) => y.key === k); return x ? x.value : null; };
  let due = reqDigestDue(reqList(val(REQ_STATE)), stateList(val(CTR_STATE)), ilDay(nowMs), !!only);
  if (only) due = due.filter((x) => x.q.id === only);
  if (mode === 'test') due = due.filter((x) => String(x.q.email).toLowerCase() === String(od.email || '').toLowerCase());
  const out = { sent: 0, err: 0 };
  for (const x of due.slice(0, REQ_MAX)) {
    const ttl = (TZ_END(x.q.until) - nowMs) / 86400000;
    const tok = ttl > 0 ? await makeReqToken(env, x.q.id, ttl, nowMs) : null;
    if (!tok) continue;
    const link = reqUrl(tok), today = ilDay(nowMs);
    const signed = await signedOf(url, h, x.mine.map((e) => e.talk)).catch(() => ({}));
    const list = reqReportRows(x.q, x.mine, signed);
    // the copy: only in the real mode, and only an address that is valid and not the same as the requester's
    const cc = mode === 'on' && CC_RE.test(String(x.q.cc || '')) && String(x.q.cc).toLowerCase() !== String(x.q.email).toLowerCase() ? [String(x.q.cc)] : [];
    // security review 20/12/2026: the day is taken BEFORE the mail (compare-and-swap), so two runs at once (the morning run and
    // ctr_req_report) send one mail; a failed send gives it back, so the next run tries again
    const prev = x.q.rm_at || null, nowIso = new Date(nowMs).toISOString();
    // refute 20/12/2026: only a real send (switch on) takes the day; a trial to Michael's own mailbox must not use up the week
    let took = false;
    const tw = mode !== 'on' ? { written: true } : await stateCas(url, h, REQ_STATE, (cur) => {
      const l = reqList(cur), i = l.findIndex((y) => y.id === x.q.id);
      if (i < 0) return { write: false };
      const last = l[i].rm_at ? String(l[i].rm_at) : '';
      if (last && (only ? nowMs - Date.parse(last) < REQ_REPORT_GAP_MS : last.slice(0, 10) >= sundayOf(today))) return { write: false };
      took = true;
      l[i] = Object.assign({}, l[i], { rm_at: nowIso });
      return { value: JSON.stringify(l) };
    }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
    if (!tw || !tw.written || (mode === 'on' && !took)) { out.skipped = (out.skipped || 0) + 1; continue; }
    const err = await mailOut(d, od, x.q.email, reqReportSubject(today), reqReportHtml(x.q, list, link, today), cc);
    if (err) { out.err++; out.error = err; }
    else out.sent++;
    await globalThis.fetch(url + '/rest/v1/notifications_log', { method: 'POST', headers: Object.assign({}, h, { Prefer: 'return=minimal' }), signal: AbortSignal.timeout(FETCH_MS),
      body: JSON.stringify([{ id: 'cq' + nowMs.toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: new Date(nowMs).toISOString(), event_type: 'ctr_req_report', channel: err ? 'email_error' : 'email',
        payload: { ref: x.q.id, ev: x.q.ev, rows: list.length, done: list.filter((r) => r.done).length, to_domain: String(x.q.email).split('@')[1] || '', cc: cc.length, detail: err ? err.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '<mail>') : null } }]) }).catch(() => {});
    if (err && mode === 'on') await stateCas(url, h, REQ_STATE, (cur) => { const l = reqList(cur); const i = l.findIndex((y) => y.id === x.q.id); if (i < 0 || l[i].rm_at !== nowIso) return { write: false }; l[i] = Object.assign({}, l[i], { rm_at: prev }); return { value: JSON.stringify(l) }; }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  }
  return out;
}
// routine-db op ctr_req_report {id}: this requester's report now (the first one; the cadence is skipped, the switch is not).
export async function reqReportNow(env, id, nowMs, deps) {
  if (!REQ_ID_RE.test(String(id || ''))) return { ok: false, error: 'bad id' };
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' });
  const mode = await readMode(url, h);
  if (mode === 'off') return { ok: false, error: 'the switch is off' };
  const d = deps || remindDeps;
  const od = await d.accessToken(env);
  const r = await reqDigest(env, url, h, od, d, mode, nowMs, id);
  return Object.assign({ ok: !r.error && r.sent > 0, mode }, r);
}
// routine-db op ctr_req_cc {id, cc}: the copy address of a requester's report ('' = none).
export async function reqSetCc(env, url, h, id, cc) {
  if (!REQ_ID_RE.test(String(id || ''))) return { ok: false, error: 'bad id' };
  const c = String(cc == null ? '' : cc).trim();
  if (c && (!CC_RE.test(c) || c.length > 100)) return { ok: false, error: 'cc: one valid mail address, or empty' };
  let found = false;
  const w = await stateCas(url, h, REQ_STATE, (cur) => {
    const list = reqList(cur), i = list.findIndex((x) => x.id === id);
    if (i < 0) return { write: false };
    found = true;
    list[i] = Object.assign({}, list[i], { cc: c || null });
    return { value: JSON.stringify(list) };
  }, () => AbortSignal.timeout(FETCH_MS));
  if (!found) return { ok: false, error: 'no such requester' };
  return w.written ? { ok: true, id, cc: c || null } : { ok: false, error: 'state write failed' };
}
// 22/12/2026 (dev-20261222083525-6ohc): routine-db ctr_rem_from {id, from, why}. The automatic mails to one waiting contractor
// request (the first one and the reminders) pause until from (YYYY-MM-DD, after today and not after the first day of the
// work); from null or '' = the pause is lifted. Only a request still waiting (sent, rejecting). Nothing else changes.
export function remFromCheck(e, from, today) {
  if (!e) return { error: 'no such contractor request' };
  if (!e.ev && !(isPermRemind(e) && e.rem_mail)) return { error: 'not a shutdown request (no event) and not a permanent one with a mail: there are no automatic reminders to pause' };
  if (WAITING.indexOf(e.status) < 0) return { error: 'the request does not wait for the contractor (status ' + e.status + '): no reminders go to it' };
  if (from == null || from === '') return { from: null };
  const f = String(from);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || isNaN(Date.parse(f + 'T00:00:00Z'))) return { error: 'from: YYYY-MM-DD, or null to lift the pause' };
  if (f <= today) return { error: 'from: a day after today (' + today + ')' };
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(e.ds || '')) && f > e.ds) return { error: 'from: not after the first day of the work (' + e.ds + ')' };
  return { from: f };
}
export async function remFromSet(env, url, h, body, nowMs) {
  const id = String(body.id || '');
  if (!/^c[0-9a-z]{6,16}$/.test(id)) return { ok: false, error: 'id: a contractor request id like cmxvu0b2j184127 (ctr_links)' };
  if (String(body.why || '').trim().length < 5) return { ok: false, error: 'why required' };
  const today = ilDay(nowMs);
  let res = null;
  const w = await stateCas(url, h, CTR_STATE, (cur) => {
    const list = stateList(cur), i = list.findIndex((x) => x && x.id === id);
    const c = remFromCheck(i < 0 ? null : list[i], body.from, today);
    if (c.error) { res = { ok: false, error: c.error }; return { write: false }; }
    const prev = list[i].rem_from || null;
    list[i] = Object.assign({}, list[i], { rem_from: c.from, rem_why: c.from ? String(body.why).replace(/\s+/g, ' ').trim().slice(0, 200) : null });
    res = { ok: true, id, company: plainName(list[i].company), from: c.from, prev, ds: list[i].ds || null };
    return { value: JSON.stringify(list) };
  }, () => AbortSignal.timeout(FETCH_MS));
  if (res && !res.ok) return res;
  return w && w.written && res ? res : { ok: false, error: 'state write failed' };
}
// The one place a mail leaves this file (graph-writes-test counts it). '' = sent, else the error.
async function mailOut(d, od, to, subject, html, cc) {
  // 20/12/2026 (Michael: "where will I see that it really went?"): kept in his Sent Items, like every mail to other people
  try { await d.sendMailTo(od.token, [to], cc || [], subject, html, [], { save: true }); return ''; } catch (e) { return String((e && e.message) || e).slice(0, 120) || 'error'; }
}

// ---- the live check from inside the server (11/12/2026, Michael: "you need to run the tests yourself") ----
// The pages answer only from Israel, so a cloud session cannot open them. routine-db op ctr_probe {id}: with a requester
// of a test event (ev test-...), the server opens his page, registers a trial contractor with his own mobile and mail
// (the first mail goes out to him while the switch is test), opens that contractor's page and the event's picture, and
// says what each step returned. Never on a real event.
export async function ctrProbe(env, id, nowMs, force, say) {
  SB = sbFrom(env);
  const st = await readStates(env);
  const q = st.reqs.find((x) => x.id === id);
  if (!q) return { ok: false, error: 'no such requester' };
  if (!/^test-/.test(String(q.ev || '')) || q.off) return { ok: false, error: 'only a requester of a test event (ev test-...), not turned off' };
  const steps = [], add = (step, ok, detail) => steps.push({ step, ok: !!ok, detail: detail || null });
  const tok = await makeReqToken(env, id, 1, nowMs);
  const g = await onRequest({ request: new Request(SITE.appUrl + '/api/ctr-req?k=' + encodeURIComponent(tok)), env });
  const gh = await g.text();
  add('requester page', g.status === 200 && /name="company"/.test(gh), 'status ' + g.status);
  const today = ilDay(nowMs), ds = addDays(today, 3) <= q.until ? addDays(today, 3) : q.until;
  const company = '\u05e0\u05d9\u05e1\u05d9\u05d5\u05df \u05d1\u05d3\u05d9\u05e7\u05d4 ' + new Date(nowMs).toISOString().slice(11, 16).replace(':', '');
  const p = new URLSearchParams();
  p.set('k', tok); p.set('op', 'add'); p.set('company', company); p.set('contact', plainName(q.name) || '\u05e0\u05d9\u05e1\u05d9\u05d5\u05df');
  p.set('mobile', q.mobile || ''); p.set('email', q.email || ''); p.set('ds', ds); p.set('de', ds); p.append('works', 'hgt');
  const body = p.toString();
  const r = await onRequest({ request: new Request(SITE.appUrl + '/api/ctr-req', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(body.length) }, body }), env });
  const rh = await r.text();
  const m = /href="([^"]*\/go\/ctr\/[^"]+)"/.exec(rh);
  add('register a contractor', r.status === 200 && !!m, 'status ' + r.status);
  if (m) {
    const ctok = decodeURIComponent(m[1].replace(/&amp;/g, '&').split('/go/ctr/')[1]);
    const c = await ctrLinkRequest({ request: new Request(SITE.appUrl + '/api/ctr-link?k=' + encodeURIComponent(ctok)), env });
    const ch = await c.text();
    add('contractor page, filled', c.status === 200 && ch.indexOf('value="' + esc(normMobile(q.mobile)) + '"') >= 0, 'status ' + c.status);
  }
  const bt = await makeBoardToken(env, q.ev, nowMs);
  const b = await onRequest({ request: new Request(SITE.appUrl + '/api/ctr-req?b=' + encodeURIComponent(bt)), env });
  const bh = await b.text();
  add('daily picture page', b.status === 200 && bh.indexOf(esc(company)) >= 0, 'status ' + b.status);
  const after = (await readStates(env)).links.find((e) => e.req === id && e.company === company);
  add('first mail (switch ' + (await readMode(SB, sbH(env)).catch(() => '?')) + ')', !!(after && after.inv_at), after ? (after.inv_at || after.mail_err || after.mail_bad || 'not sent') : 'no request');
  // force: the messages too, now (only while the switch is test: Michael's own mailbox and WhatsApp)
  let sent = null;
  if (force) {
    const mode = await readMode(SB, sbH(env)).catch(() => 'off');
    if (mode !== 'test') add('messages now', false, 'the switch is ' + mode + ', not test');
    else {
      const t = await remindTick(env, nowMs, null, null, { force: true }).catch((e) => ({ error: String((e && e.message) || e).slice(0, 120) }));
      add('contractor mails (test)', !t.error && (t.sent || 0) > 0, JSON.stringify(t).slice(0, 200));
      add('requester mail (test)', !!(t.req && t.req.sent > 0), JSON.stringify(t.req || null).slice(0, 120));
      const b = say ? await eventBoard(env, nowMs, say, { ev: q.ev }).catch((e) => ({ error: String((e && e.message) || e).slice(0, 120) })) : { error: 'no say' };
      add('daily picture on WhatsApp (test event)', (b.sent || 0) > 0, JSON.stringify(b).slice(0, 120));
      sent = t;
    }
  }
  return { ok: steps.every((s) => s.ok), company, steps, sent };
}
export function remindModeCheck(b) {
  for (const k of Object.keys(b || {})) if (['op', 'agent', 'why', 'mode', 'approved'].indexOf(k) < 0) return { error: 'field not allowed: ' + k };
  if (['off', 'test', 'on'].indexOf(String(b.mode)) < 0) return { error: 'mode: off, test or on' };
  if (String(b.why || '').trim().length < 3) return { error: 'why required' };
  return { mode: String(b.mode) };
}

// ---- the daily picture of an event (stage 2, 11/12/2026, DECISIONS "עצירת מפעל: תמונת מצב יומית") ----
// Michael: "a daily picture of the shutdown: for each contractor, who ordered him, what is missing, which workers signed,
// and what is valid". One WhatsApp a day after the morning update (wa-morning.js, after ctrMorning): a summary and a link
// to the full page. The page is Michael's own (ctr-board:v1, id = the event, BOARD_TTL_DAYS) and lists every contractor.
export const BOARD_PREFIX = 'ctr-board:v1:';
export const BOARD_TTL_DAYS = 2;   // security review 11/12/2026: no weekend picture, so two days cover it
export const BOARD_LAST = 'ctr_board_last';   // server_state: {ev: the day its picture went out}
export const BOARD_MAX_EVENTS = 3;
export const REACH_L = '\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05d9\u05d2 (\u05d0\u05d9\u05df \u05e0\u05d9\u05d9\u05d3 \u05d5\u05de\u05d9\u05d9\u05dc \u05ea\u05e7\u05d9\u05e0\u05d9\u05dd)';
export function makeBoardToken(env, ev, nowMs) { return makeLinkToken(env, BOARD_PREFIX, ev, BOARD_TTL_DAYS, nowMs); }
export async function readBoardToken(env, tok, nowMs) {
  const r = await readLinkToken(env, BOARD_PREFIX, String(tok || '').slice(0, 300), nowMs);
  if (r.error) return r;
  return /^[a-z0-9-]{2,24}$/.test(r.id) ? r : { error: 'bad' };
}
export const boardUrl = (tok) => goUrl(SITE.appUrl, 'board', tok);
// Pure. links = ctr_links; signed = {talkId: [names]}. The event's requests that are not closed, worst first.
export function boardRows(links, ev, signed) {
  const rows = (links || []).filter((e) => e && e.ev === ev && e.status !== 'closed').map((e) => {
    const miss = [];
    if (e.status === 'sent') miss.push('\u05dc\u05d0 \u05de\u05d9\u05dc\u05d0 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1');
    else if (e.status === 'rejecting') miss.push('\u05d4\u05d5\u05d7\u05d6\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df');
    else if (e.status === 'filled') miss.push('\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05da');
    // stage 3: an address the mail server refused (mail_bad) does not count
    const reach = MOBILE_RE.test(String(e.mobile || '')) || (EMAIL_RE.test(String(e.email || '')) && !e.mail_bad);
    if (!reach) miss.push(REACH_L);
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(e.first_e || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(e.de || '')) && e.first_e < e.de)
      // 22/12/2026: before the job even starts says so (dev-20261222062348-qmzp: the crane report ended 01/01, the job starts 11/01)
      miss.push((e.first_doc || '\u05de\u05e1\u05de\u05da') + ' \u05e4\u05d2 \u05d1-' + dmy(e.first_e) + ', \u05dc\u05e4\u05e0\u05d9 ' + (/^\d{4}-\d{2}-\d{2}$/.test(String(e.ds || '')) && e.first_e < e.ds ? '\u05ea\u05d7\u05d9\u05dc\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4' : '\u05e1\u05d5\u05e3 \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4'));
    // 22/12/2026 (dev-20261222063304-qm76): a slot whose file Michael found wrong (routine-db ctr_doc_bad) is missing
    for (const k of Array.isArray(e.bad_docs) ? e.bad_docs : []) if (Object.prototype.hasOwnProperty.call(CTR_DOC_L, k) && k !== 'oth') miss.push('\u05d7\u05e1\u05e8 ' + CTR_DOC_L[k] + ' (\u05d4\u05e7\u05d5\u05d1\u05e5 \u05e9\u05d4\u05d5\u05e2\u05dc\u05d4 \u05dc\u05d0 \u05de\u05ea\u05d0\u05d9\u05dd)');
    const names = (signed && signed[e.talk]) || [];
    return { id: e.id, company: e.company || '', rname: e.rname || '', status: e.status, ds: e.ds, de: e.de, miss, reach, names,
      workers: Math.max(Number(e.workers) || 0, names.length), first_e: e.first_e || null, first_doc: e.first_doc || null, ins_e: e.ins_e || null,
      done: e.status === 'approved' && miss.length === 0,
      // 20/12/2026: did the first message go out (mail: inv_at; WhatsApp: wa_at, only when there is a mobile)
      mail_out: !!e.inv_at, mail_fail: !!(e.mail_bad || e.mail_err) && !e.inv_at,
      wa_due: !!e.inv_at && MOBILE_RE.test(normMobile(e.mobile)), wa_out: !!e.wa_at, wa_deliv: !!e.wa_deliv, wa_fail: !!e.wa_fail && !e.wa_deliv };
  });
  const rank = (r) => (r.done ? 3 : !r.reach ? 0 : r.status === 'sent' || r.status === 'rejecting' ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || String(a.ds || '').localeCompare(String(b.ds || '')) || a.company.localeCompare(b.company));
}
// The WhatsApp summary (keyboard characters only). today = YYYY-MM-DD; url = the page.
export function boardText(evn, rows, today, url) {
  const n = (f) => rows.filter(f).length;
  const names = (list) => list.map((r) => r.company).slice(0, 8).join(', ') + (list.length > 8 ? ' \u05d5\u05e2\u05d5\u05d3 ' + (list.length - 8) : '');
  const lines = [(evn || '\u05d4\u05e2\u05e6\u05d9\u05e8\u05d4') + ', \u05ea\u05de\u05d5\u05e0\u05ea \u05de\u05e6\u05d1 \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd: ' + rows.length + ' \u05e8\u05e9\u05d5\u05de\u05d9\u05dd.',
    '\u05e9\u05dc\u05de\u05d9\u05dd \u05d5\u05de\u05d0\u05d5\u05e9\u05e8\u05d9\u05dd: ' + n((r) => r.done) + '. \u05de\u05d7\u05db\u05d9\u05dd \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05da: ' + n((r) => r.status === 'filled') + '. \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d9\u05dc\u05d0\u05d5: ' + n((r) => r.status === 'sent' || r.status === 'rejecting') + '.'];
  // 22/12/2026 (dev-20261222062348-qmzp): approved but something is missing (a document that ends before or during the job,
  // no way to reach him) was in no group, so the groups summed to 11 of 12. Now every row is in exactly one group.
  const apprMiss = rows.filter((r) => r.status === 'approved' && !r.done);
  if (apprMiss.length) lines[1] += ' \u05de\u05d0\u05d5\u05e9\u05e8\u05d9\u05dd, \u05d0\u05d1\u05dc \u05d7\u05e1\u05e8: ' + apprMiss.length + '.';
  const other = rows.filter((r) => !r.done && ['approved', 'filled', 'sent', 'rejecting'].indexOf(r.status) < 0);
  if (other.length) lines[1] += ' \u05d1\u05de\u05e6\u05d1 \u05d0\u05d7\u05e8: ' + other.length + '.';
  for (const r of apprMiss.slice(0, 8)) lines.push('\u05de\u05d0\u05d5\u05e9\u05e8, \u05d0\u05d1\u05dc \u05d7\u05e1\u05e8: ' + r.company + ': ' + r.miss.join('; '));
  const unreach = rows.filter((r) => !r.reach);
  if (unreach.length) lines.push('\u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05e9\u05d9\u05d2: ' + names(unreach));
  // 20/12/2026: what really went out (Michael: "where will I see that it really went?")
  const sentMail = rows.filter((r) => r.mail_out), failMail = rows.filter((r) => r.mail_fail), noWa = rows.filter((r) => r.wa_due && !r.wa_out), waLost = rows.filter((r) => r.wa_fail);
  lines.push('\u05de\u05d9\u05d9\u05dc \u05e8\u05d0\u05e9\u05d5\u05df \u05d9\u05e6\u05d0 \u05dc-' + sentMail.length + ' \u05de\u05ea\u05d5\u05da ' + rows.length + ' (\u05d1\u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05e0\u05e9\u05dc\u05d7\u05d5 \u05e9\u05dc\u05da). \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05d9\u05e6\u05d0 \u05dc-' + sentMail.filter((r) => r.wa_out).length + '.');
  if (failMail.length) lines.push('\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05d9\u05e6\u05d0: ' + names(failMail));
  // 20/12/2026: Meta took it but could not deliver it to the phone (status failed): said by name, the mail still stands
  if (waLost.length) lines.push('\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05dc\u05d0 \u05d4\u05d2\u05d9\u05e2 \u05dc\u05d8\u05dc\u05e4\u05d5\u05df: ' + names(waLost));
  if (noWa.length) lines.push('\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05dc\u05d0 \u05d9\u05e6\u05d0: ' + names(noWa));
  const soon = rows.filter((r) => !r.done && r.ds && r.ds <= addDays(today, 3));
  if (soon.length) lines.push('\u05de\u05ea\u05d7\u05d9\u05dc\u05d9\u05dd \u05ea\u05d5\u05da 3 \u05d9\u05de\u05d9\u05dd \u05d5\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e9\u05dc\u05de\u05d9\u05dd: ' + names(soon));
  lines.push('\u05d4\u05e4\u05d9\u05e8\u05d5\u05d8 (\u05de\u05d9 \u05d4\u05d6\u05de\u05d9\u05df, \u05de\u05d4 \u05d7\u05e1\u05e8, \u05de\u05d9 \u05d7\u05ea\u05dd, \u05de\u05d4 \u05d1\u05ea\u05d5\u05e7\u05e3): ' + url);
  return lines.join('\n');
}
// The events whose picture is due today: a request not closed whose job has not ended, picture not sent today.
export function boardDue(links, last, today) {
  const evs = [];
  for (const e of links || []) if (e && e.ev && e.status !== 'closed' && String(e.de || '') >= today && evs.indexOf(e.ev) < 0) evs.push(e.ev);
  return evs.filter((ev) => !(last && last[ev] === today)).slice(0, BOARD_MAX_EVENTS);
}
// The names that signed each contractor talk (toolbox_reads of ctr-<request>). url/h = a service-role reader.
async function signedOf(url, h, talks) {
  const out = {};
  const ids = talks.filter((t) => /^ctr-c[0-9a-z]{6,16}$/.test(String(t || '')));
  for (let i = 0; i < ids.length; i += 60) {
    const r = await globalThis.fetch(url + '/rest/v1/toolbox_reads?select=talk_id,emp_name&limit=5000&talk_id=in.(' + ids.slice(i, i + 60).join(',') + ')', { headers: h, signal: AbortSignal.timeout(FETCH_MS) });
    if (!r.ok) throw new Error('reads ' + r.status);
    for (const x of await r.json()) (out[x.talk_id] = out[x.talk_id] || []).push(String(x.emp_name || '').slice(0, 60));
  }
  return out;
}
// 24/12/2026: the event's picture is taken under compare-and-swap before the send (BOARD_LAST 'try:<ev>', a lease), so two
// runs together send one. {v} = ours | {} = another run is sending or sent it, or the state could not be written.
const boardMap = (cur) => { try { return JSON.parse(cur || '{}') || {}; } catch (e) { return {}; } };
async function boardClaim(url, h, ev, today, nowMs, force) {
  const k = 'try:' + ev, v = new Date(nowMs).toISOString() + '#' + newNonce();
  const w = await stateCas(url, h, BOARD_LAST, (cur) => {
    const m = boardMap(cur);
    if ((!force && m[ev] === today) || nowMs - Date.parse(String(m[k] || '').split('#')[0]) < STOP_OK_TRY_MS) return { write: false };
    m[k] = v; return { value: JSON.stringify(m) };
  }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  return w && w.written ? { v } : {};
}
// Once a day, after the morning update: one message per active event. say(env, text, ref) = _ctrok.js ctrSay.
export async function eventBoard(env, nowMs, say, opts) {
  // security review 11/12/2026: on Friday and Saturday a message to Michael is held for Sunday's list, where a line is cut
  // (with the link); the picture simply waits for Sunday's morning update
  const wd = new Date(nowMs).toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' });
  const force = opts && /^test-/.test(String(opts.ev || '')) ? opts.ev : null;   // ctr_probe: only a test event's picture, now
  if (env.WEEKEND_QUIET !== 'off' && (wd === 'Fri' || wd === 'Sat') && !force) return { sent: 0, skipped: 'weekend' };
  const url = sbFrom(env), h = sbH(env, { 'Content-Type': 'application/json' }), today = ilDay(nowMs);
  const rr = await globalThis.fetch(url + '/rest/v1/server_state?select=key,value&key=in.(' + CTR_STATE + ',' + BOARD_LAST + ')', { headers: h, signal: AbortSignal.timeout(FETCH_MS) });
  if (!rr.ok) return { error: 'state ' + rr.status };
  const rows = await rr.json();
  const val = (k) => { const x = (rows || []).find((y) => y.key === k); return x ? x.value : null; };
  const links = stateList(val(CTR_STATE));
  let last = {}; try { last = JSON.parse(val(BOARD_LAST) || '{}') || {}; } catch (e) { last = {}; }
  const out = { sent: 0 };
  for (const ev of (force ? [force] : boardDue(links, last, today))) {
    const list = boardRows(links, ev, {});
    const evn = (links.find((e) => e.ev === ev && e.evn) || {}).evn || '';
    const tok = await makeBoardToken(env, ev, nowMs);
    if (!tok) return { error: 'links not configured' };
    const c = await boardClaim(url, h, ev, today, nowMs, !!force);
    if (!c.v) continue;
    const s = await say(env, boardText(evn, list, today, boardUrl(tok)), 'ctr-board', null).catch(() => null);
    const sent = !!(s && s.ok && !s.held);
    // held = queued for Sunday's list: the lease stays, so a second run at the same moment does not queue it twice
    if (s && s.ok && s.held) continue;
    if (sent) out.sent++;
    await stateCas(url, h, BOARD_LAST, (cur) => { const m = boardMap(cur); if (sent) m[ev] = today; else if (m['try:' + ev] !== c.v) return { write: false }; delete m['try:' + ev]; return { value: JSON.stringify(m) }; }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  }
  return out;
}
const STATUS_B = { sent: '\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05de\u05d9\u05dc\u05d0', rejecting: '\u05d4\u05d5\u05d7\u05d6\u05e8 \u05dc\u05ea\u05d9\u05e7\u05d5\u05df', filled: '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05da', approved: '\u05de\u05d0\u05d5\u05e9\u05e8' };
async function boardPage(env, tok, nowMs) {
  const t = await readBoardToken(env, tok, nowMs);
  if (t.error) return errPage(t.error === 'expired' ? '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05d2\u05d9\u05e2 \u05d1\u05ea\u05de\u05d5\u05e0\u05ea \u05d4\u05de\u05e6\u05d1 \u05e9\u05dc \u05de\u05d7\u05e8.' : GONE, 403);
  const st = await readStates(env);
  const evRows = st.links.filter((e) => e.ev === t.id && e.status !== 'closed');
  const list = boardRows(st.links, t.id, await signedOf(SB, sbH(env), evRows.map((e) => e.talk)));
  const evn = (evRows.find((e) => e.evn) || {}).evn || t.id;
  const today = ilDay(nowMs);
  let h = CSS + '<p>' + esc(boardText(evn, list, today, '').split('\n').slice(0, 2).join(' ')) + '</p>';
  for (const r of list) {
    h += '<div class="rq"><b>' + esc(r.company) + (r.done ? ' - \u05e9\u05dc\u05dd' : '') + '</b><div class="st">'
      + (r.rname ? '\u05d4\u05d6\u05de\u05d9\u05df: ' + esc(r.rname) + ' | ' : '') + esc(dmy(r.ds)) + ' \u05e2\u05d3 ' + esc(dmy(r.de)) + ' | ' + esc(STATUS_B[r.status] || r.status) + '</div>'
      + (r.miss.length ? '<div class="st" style="color:#cc1f1f">\u05d7\u05e1\u05e8: ' + esc(r.miss.join('; ')) + '</div>' : '')
      + '<div class="st">\u05d7\u05ea\u05de\u05d5 (' + r.workers + '): ' + (r.names.length ? esc(r.names.join(', ')) : '\u05d0\u05e3 \u05e2\u05d5\u05d1\u05d3 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d7\u05ea\u05dd') + '</div>'
      + (r.first_e ? '<div class="st">\u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 ' + esc(dmy(r.first_e)) + ' (' + esc(r.first_doc || '') + ')' + (r.ins_e ? ', \u05d1\u05d9\u05d8\u05d5\u05d7 \u05e2\u05d3 ' + esc(dmy(r.ins_e)) : '') + '</div>' : '')
      + '</div>';
  }
  return page('\u05ea\u05de\u05d5\u05e0\u05ea \u05de\u05e6\u05d1 \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd: ' + evn, h || '<p>\u05d0\u05d9\u05df \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd.</p>', '', 200);
}

export async function onRequest(context) {
  SB = sbFrom(context.env);
  const { request, env } = context;
  const nowMs = Date.now();
  try {
    if (!sbKey(env)) return errPage('\u05d4\u05e9\u05e8\u05ea \u05dc\u05d0 \u05de\u05d5\u05d2\u05d3\u05e8.', 500);
    if (request.method === 'GET') {
      const sp = new URL(request.url).searchParams;
      if (sp.get('w')) return await ctrWaOpen(env, sp.get('w'), nowMs);
      if (sp.get('b')) return await boardPage(env, sp.get('b'), nowMs);
      return await showPage(env, sp.get('k') || '', nowMs);
    }
    if (request.method !== 'POST') return errPage('\u05e4\u05e2\u05d5\u05dc\u05d4 \u05dc\u05d0 \u05e0\u05ea\u05de\u05db\u05ea.', 405);
    return await add(env, request, nowMs);
  } catch (e) {
    return errPage('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea. \u05e0\u05e1\u05d5 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 503);
  }
}

// ---- WhatsApp delivery of the contractor message (20/12/2026, Michael: "check delivery") ----
// Meta's webhook sends a status per message (delivered / read / failed). The one whose id is a contractor's wa_id is kept on that
// contractor's entry: wa_deliv (when it reached the phone) or wa_fail (code, title). Never throws; returns what it did.
// the approval message read through the same fields, and written back to its own
const okSide = (e) => Object.assign({}, e, { __ok: { wa_id: e.wa_id, wa_deliv: e.wa_deliv, wa_fail: e.wa_fail }, wa_id: e.ok_wa_id, wa_deliv: e.ok_wa_deliv || null, wa_fail: e.ok_wa_fail || null });
const okBack = (e) => { const o = e.__ok, r = Object.assign({}, e, { ok_wa_deliv: e.wa_deliv || null, ok_wa_fail: e.wa_fail || null, wa_id: o.wa_id, wa_deliv: o.wa_deliv, wa_fail: o.wa_fail }); delete r.__ok; return r; };
export async function ctrWaStatus(env, body, nowMs) {
  const k = env && sbKey(env);
  if (!k) return null;
  const got = [];
  ((body && body.entry) || []).forEach((e) => ((e && e.changes) || []).forEach((c) => {
    ((c && c.value && Array.isArray(c.value.statuses) && c.value.statuses) || []).forEach((s) => {
      const id = String((s && s.id) || '');
      if (!/^wamid\.[A-Za-z0-9=_\-.]{8,200}$/.test(id)) return;
      if (s.status !== 'delivered' && s.status !== 'read' && s.status !== 'failed') return;
      const er = Array.isArray(s.errors) && s.errors[0] ? s.errors[0] : null;
      const ts = Number(s.timestamp) > 0 ? new Date(Number(s.timestamp) * 1000) : null;
      got.push({ id, ok: s.status !== 'failed', at: ts && !isNaN(ts) ? ts.toISOString() : new Date(nowMs || Date.now()).toISOString(),
        code: er && Number.isFinite(Number(er.code)) ? Number(er.code) : null, title: er ? String(er.title || er.message || '').replace(/[<>\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').slice(0, 120) : '' });
    });
  }));
  if (!got.length) return null;
  const url = env.SUPABASE_URL || SB_LIVE, h = { ...sbHdr(k), 'Content-Type': 'application/json' };
  let marked = 0;
  const r = await stateCas(url, h, CTR_STATE, (cur) => {
    marked = 0;
    const list = stateList(cur), out = list.map((e0) => {
      // 20/12/2026: the approval message of a shutdown contractor (ok_wa_id) is kept the same way, on ok_wa_deliv / ok_wa_fail
      const e = e0 && e0.ok_wa_id && got.some((x) => x.id === e0.ok_wa_id) ? okSide(e0) : e0;
      const g = e && e.wa_id ? got.filter((x) => x.id === e.wa_id) : [];
      if (!g.length) return e;
      // a delivery stands over a failure; a later "failed" never undoes a "delivered"
      const ok = g.find((x) => x.ok), bad = g.find((x) => !x.ok);
      if (ok) { if (e.wa_deliv) return e; marked++; return Object.assign({}, e, { wa_deliv: ok.at, wa_fail: null }); }
      if (e.wa_deliv || e.wa_fail) return e;
      marked++; return Object.assign({}, e, { wa_fail: { at: bad.at, code: bad.code, title: bad.title } });
    }).map((e) => (e && e.__ok ? okBack(e) : e));
    return marked ? { value: JSON.stringify(out) } : { write: false };
  }, () => AbortSignal.timeout(FETCH_MS)).catch(() => null);
  return { statuses: got.length, marked: r && r.written ? marked : 0 };
}
