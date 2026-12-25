// A draft that was made and not sent (25/12/2026, Michael in the questionnaire on the assistants market review: "the
// assistant initiates and closes loops"; assistant-market-2026-12.md, capability 4). Two working days after the server
// made a mail draft that is still in the Drafts folder, the morning update carries ONE line about it, once per draft.
// Who knows that it is still a draft: the server does not. It may not read the mailbox (no Mail.Read; the read of
// _draftlate.js draftTrashCheckStep answers 403, and Mail.ReadBasic needs an administrator: DECISIONS 23/12/2026). The
// daily mail-triage agent reads the mailbox as Michael, through the Microsoft 365 connector (read only), and already
// looks every server-made draft up in Drafts, Sent Items and Deleted Items (routine-mail-triage.md, step 4a). It writes
// the request files of the drafts it found in Drafts into its own state key: mail_triage.drafts_left = {at, files}.
// What the server takes from the agent: file names only, and only ones that are in its own drafts_made. The subject, the
// date and the two-working-days rule are the server's. So a wrong or planted value can at most show a line about a real
// draft the server made, never a text of its own. No new permission, no schema change.
// The check is from the agent's last run (usually the morning before), so the line says the day it was checked.
// Working days = Sunday to Thursday in Israel; holidays are not known here.
import { stateCas } from './_cas.js';
import { sbFrom } from './_shared.js';
import { keyboardText, waOneLine } from './_wa.js';

export const DU_SAID_KEY = 'draft_unsent_said', DU_WORKDAYS = 2, DU_MAX_DAYS = 14, DU_FRESH_MS = 4 * 864e5, DU_FILES_MAX = 50, DU_SHOW = 2, DU_SUBJ = 45, DU_SAID_MAX = 200;
const TZ = 'Asia/Jerusalem', DAY_MS = 864e5;
export const DU_FILE_RE = /^\d{8}-[0-9a-f]{16}\.txt$/;
const parse = (raw, dflt) => { let v = null; try { v = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw; } catch (e) { v = null; } return v == null ? dflt : v; };
const ilDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const dm = (ms) => { const d = ilDay(ms); return d.slice(8, 10) + '/' + d.slice(5, 7); };
const subj = (s) => waOneLine(keyboardText(String(s || '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/"/g, "'")), DU_SUBJ);
const subjKey = (x) => String(x || '').replace(/^\s*((re|fw|fwd|\u05d4\u05e9|\u05d4\u05e2\u05d1\u05e8)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
// Pure: the working days (Sunday to Thursday, Israel) that began after the day of fromMs, up to and including the day of nowMs.
export function workdaysSince(fromMs, nowMs) {
  if (!Number.isFinite(fromMs) || !Number.isFinite(nowMs) || nowMs <= fromMs) return 0;
  const a = ilDay(fromMs), b = ilDay(nowMs);
  let n = 0;
  // noon UTC of each calendar day: the weekday of a date does not depend on the clock
  for (let t = Date.parse(a + 'T12:00:00Z') + DAY_MS, i = 0; i < 400 && new Date(t).toISOString().slice(0, 10) <= b; t += DAY_MS, i++) {
    const w = new Date(t).getUTCDay();
    if (w >= 0 && w <= 4) n++;
  }
  return n;
}
// Pure: what the agent wrote, checked. {at, files} or null (missing, broken, from the future, or older than DU_FRESH_MS).
export function duLeft(triage, nowMs) {
  const v = parse(triage, null), l = v && typeof v === 'object' && !Array.isArray(v) ? v.drafts_left : null;
  if (!l || typeof l !== 'object' || Array.isArray(l) || !Array.isArray(l.files)) return null;
  const at = Date.parse(typeof l.at === 'string' ? l.at : '');
  if (!Number.isFinite(at) || at > nowMs + 5 * 60000 || nowMs - at > DU_FRESH_MS) return null;
  const files = l.files.filter((f) => typeof f === 'string' && DU_FILE_RE.test(f));
  return { at, files: Array.from(new Set(files)).slice(0, DU_FILES_MAX) };
}
// Pure: the drafts to tell about now, the oldest first: {file, subject, at}. made = drafts_made, trashed = drafts_trashed,
// said = DU_SAID_KEY, left = duLeft().
export function duPick(made, trashed, said, left, nowMs) {
  if (!left || !left.files.length) return [];
  const m = parse(made, []), t = parse(trashed, []), s = parse(said, {});
  if (!Array.isArray(m)) return [];
  const gone = new Set((Array.isArray(t) ? t : []).map((x) => x && x.made).filter(Boolean));
  const told = s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  const key = (r) => String(r.to || '') + '|' + subjKey(r.subject);
  const rows = m.filter((r) => r && typeof r.file === 'string' && DU_FILE_RE.test(r.file) && Number.isFinite(Date.parse(r.at || '')));
  // a draft made again for the same people and subject: only the newest one is the draft Michael has
  const newest = {};
  rows.forEach((r) => { const k = key(r); if (!newest[k] || Date.parse(r.at) > Date.parse(newest[k].at)) newest[k] = r; });
  return rows.filter((r) => left.files.indexOf(r.file) >= 0 && newest[key(r)] === r && !gone.has(r.file) && !told[r.file]
      && Date.parse(r.at) < left.at && nowMs - Date.parse(r.at) <= DU_MAX_DAYS * DAY_MS && workdaysSince(Date.parse(r.at), nowMs) >= DU_WORKDAYS)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map((r) => ({ file: r.file, subject: String(r.subject || ''), at: r.at }));
}
// Pure: the one line, or '' when there is nothing to tell.
export function duLine(picks, leftAt) {
  if (!Array.isArray(picks) || !picks.length) return '';
  const one = (p) => '"' + (subj(p.subject) || '\u05d1\u05dc\u05d9 \u05e0\u05d5\u05e9\u05d0') + '" \u05de-' + dm(Date.parse(p.at));
  const chk = ' (\u05e0\u05d1\u05d3\u05e7 ' + dm(leftAt) + ')';
  if (picks.length === 1) return '\u05d8\u05d9\u05d5\u05d8\u05d4 \u05e9\u05d4\u05db\u05e0\u05ea\u05d9 \u05e2\u05d3\u05d9\u05d9\u05df \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7\u05d4: ' + one(picks[0]) + chk + '. \u05e0\u05e9\u05dc\u05d7\u05d4, \u05d0\u05d5 \u05dc\u05d0 \u05e6\u05e8\u05d9\u05da \u05d0\u05d5\u05ea\u05d4?';
  const more = picks.length - DU_SHOW;
  return picks.length + ' \u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e9\u05d4\u05db\u05e0\u05ea\u05d9 \u05e2\u05d3\u05d9\u05d9\u05df \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7\u05d5: ' + picks.slice(0, DU_SHOW).map(one).join(', ') + (more > 0 ? ' \u05d5\u05e2\u05d5\u05d3 ' + more : '') + chk + '. \u05e0\u05e9\u05dc\u05d7\u05d5, \u05d0\u05d5 \u05dc\u05d0 \u05e6\u05e8\u05d9\u05da \u05d0\u05d5\u05ea\u05df?';
}
// Pure: the said list after the line went out: every picked draft, also the ones counted in "and N more".
export function duSaidNext(said, picks, nowIso) {
  const s = parse(said, {}), cur = s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  const out = Object.assign({}, cur);
  (picks || []).forEach((p) => { if (p && DU_FILE_RE.test(String(p.file))) out[p.file] = nowIso; });
  const keys = Object.keys(out).sort((a, b) => String(out[b]).localeCompare(String(out[a]))).slice(0, DU_SAID_MAX);
  const kept = {}; keys.forEach((k) => { kept[k] = out[k]; });
  return kept;
}
const sbH = (env, extra) => { const k = env.SUPABASE_SERVICE_ROLE_KEY; return { apikey: k, Authorization: 'Bearer ' + k, ...(extra || {}) }; };
// For the morning update (wa-morning run): { line, picks } or null. Read only; never throws.
export async function draftUnsentRead(env, nowMs, deps) {
  try {
    const d = Object.assign({ fetch: (u, i) => fetch(u, i) }, deps || {});
    const r = await d.fetch(sbFrom(env) + '/rest/v1/server_state?select=key,value&key=in.(mail_triage,drafts_made,drafts_trashed,' + DU_SAID_KEY + ')', { headers: sbH(env), signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!r || !r.ok) return null;
    const rows = await r.json().catch(() => null);
    if (!Array.isArray(rows)) return null;
    const v = (k) => (rows.find((x) => x && x.key === k) || {}).value;
    const left = duLeft(v('mail_triage'), nowMs);
    const picks = duPick(v('drafts_made'), v('drafts_trashed'), v(DU_SAID_KEY), left, nowMs);
    const line = duLine(picks, left ? left.at : nowMs);
    return line ? { line, picks } : null;
  } catch (e) { return null; }
}
// After the update went out with the line: these drafts are not told again.
export async function draftUnsentMark(env, picks, nowMs) {
  const nowIso = new Date(nowMs).toISOString();
  return stateCas(sbFrom(env), sbH(env, { 'Content-Type': 'application/json' }), DU_SAID_KEY, (cur) => ({ value: JSON.stringify(duSaidNext(cur, picks, nowIso)) }), () => AbortSignal.timeout(15000)).catch(() => null);
}
