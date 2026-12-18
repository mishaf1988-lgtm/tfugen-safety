// Draft flow late alert (14/12/2026, Michael in the questionnaire via the main chat: "do it: build it with tests"; DECISIONS
// 14/12/2026 "outside guard as a backup": "a flow that did not report in time, not built yet"). Every draft request the server
// writes (mail_draft, drafts_made) should get a report file from flow 3 in OD_DRAFT_DONE within minutes. A request with no report
// after DRAFT_LATE_MIN minutes = ONE WhatsApp to Michael ("the drafts flow did not report"), and ONE more when the report arrives
// ("the drafts flow is back"). No false alarms: nothing at night or on the weekend (the next working tick decides, so a report
// that arrived meanwhile says nothing), a request that was taken back before the flow ran (drafts_trashed .made) is skipped, an
// unreadable report (Graph error) is unknown and never late, and a request older than DRAFT_LATE_DROP_MS leaves silently.
// Called from wa-morning's watch, part 3. Pure functions first; draftLateStep reads, decides and sends.
import { stateCas } from './_cas.js';
import { accessToken } from './_onedrive.js';
import { sbFrom } from './_shared.js';
import { keyboardText, waOneLine, nightIL, weekendIL } from './_wa.js';

// the same paths and report head as routine-db.js (OD_ROOT, OD_DRAFT_DONE, DRAFT_DONE_HEAD); a copy, because routine-db.js
// imports wa-morning.js (a cycle). draft-late-test.mjs checks that they are equal.
export const DL_ROOT = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/';
export const DL_DONE_DIR = '_\u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4/_\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e9\u05e0\u05d5\u05e6\u05e8\u05d5';
export const DL_DONE_HEAD = /^\{\s*"id"\s*:\s*"([A-Za-z0-9_=+\/-]{40,400})"\s*,/;
export const DRAFT_LATE_KEY = 'draft_late_alert', DRAFT_LATE_MIN = 15, DRAFT_LATE_DROP_MS = 24 * 3600e3, DRAFT_LATE_READS = 8;
const FILE_RE = /^\d{8}-[0-9a-f]{16}\.txt$/;
const parse = (raw) => { let v = null; try { v = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw; } catch (e) { v = null; } return Array.isArray(v) ? v : []; };
export const dlQuiet = (nowMs, env) => (weekendIL(nowMs) && !(env && env.WEEKEND_QUIET === 'off')) || (nightIL(nowMs) && !(env && (env.NIGHT_QUIET === 'off' || env.WEEKEND_QUIET === 'off')));
// Pure: true when the report file's text carries a draft id (flow 3 writes {"id":"<graph id>", ...}).
export function dlReported(text) {
  const m = DL_DONE_HEAD.exec(String(text || '').replace(/^\ufeff/, '').trim());
  return !!m;
}
// Pure. made = drafts_made, trashed = drafts_trashed, alerts = draft_late_alert ([{file, subject, at, alerted}]).
// Returns what to read now: new candidates (DRAFT_LATE_MIN old, younger than a day, not taken back, not alerted yet) and the
// alerted ones still waiting for their report; plus the alerts that are a day old (dropped, no message).
export function draftLatePlan(made, trashed, alerts, nowMs) {
  const gone = new Set(parse(trashed).map((x) => x && x.made).filter(Boolean));
  const all = parse(alerts).filter((x) => x && FILE_RE.test(String(x.file || '')));
  // ok entries = reports already seen (not read again); the rest = alerted, waiting for their report
  const seen = new Set(all.map((x) => x.file)), al = all.filter((x) => !x.ok);
  const age = (m) => nowMs - Date.parse(m.at || '');
  // the same request file twice in drafts_made (a request sent again, security review 14/12/2026) = one row, the first
  const once = new Set();
  const fresh = parse(made).filter((m) => m && FILE_RE.test(String(m.file || '')) && Date.parse(m.at || '') && !gone.has(m.file) && !once.has(m.file) && once.add(m.file));
  const cand = fresh.filter((m) => !seen.has(m.file) && age(m) >= DRAFT_LATE_MIN * 60000 && age(m) < DRAFT_LATE_DROP_MS)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const wait = al.filter((x) => nowMs - Date.parse(x.at || '') < DRAFT_LATE_DROP_MS && !gone.has(x.file));
  const stale = all.filter((x) => !(nowMs - Date.parse(x.at || '') < DRAFT_LATE_DROP_MS) || (!x.ok && gone.has(x.file))).map((x) => x.file);
  // the alerted first (their "back" matters), then the oldest candidates, DRAFT_LATE_READS reads a tick
  const read = wait.map((x) => ({ file: x.file, subject: x.subject, at: x.at, alerted: true }))
    .concat(cand.map((m) => ({ file: m.file, subject: String(m.subject || ''), at: m.at, alerted: false }))).slice(0, DRAFT_LATE_READS);
  return { read, stale };
}
// Pure. got = {file: 'yes' | 'no' | 'unknown'} for the rows read. late = new rows with no report; back = alerted rows reported;
// ok = new rows already reported (remembered, so they are not read again every tick).
export function draftLateDecide(read, got) {
  const g = got || {};
  return { late: read.filter((r) => !r.alerted && g[r.file] === 'no'), back: read.filter((r) => r.alerted && g[r.file] === 'yes'), ok: read.filter((r) => !r.alerted && g[r.file] === 'yes') };
}
const IL_HM = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false });
// direction marks and hidden characters out first (a subject an outsider wrote, security review 14/12/2026)
const subj = (s) => waOneLine(keyboardText(String(s || '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/^(RE|FW|Fwd):\s*/i, '')), 70);
// Pure: the texts. The subject only (no addresses), through keyboardText and one line.
export function draftLateText(late) {
  if (!Array.isArray(late) || !late.length) return null;
  const lines = late.slice(0, 4).map((r) => '- "' + subj(r.subject) + '" (' + IL_HM.format(new Date(r.at)) + ')');
  if (late.length > 4) lines.push('- \u05d5\u05e2\u05d5\u05d3 ' + (late.length - 4));
  return '\u05d6\u05e8\u05d9\u05de\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05dc\u05d0 \u05d3\u05d9\u05d5\u05d5\u05d7\u05d4: ' + (late.length === 1 ? '\u05d1\u05e7\u05e9\u05ea \u05d8\u05d9\u05d5\u05d8\u05d4 \u05d0\u05d7\u05ea \u05de\u05d7\u05db\u05d4' : late.length + ' \u05d1\u05e7\u05e9\u05d5\u05ea \u05d8\u05d9\u05d5\u05d8\u05d4 \u05de\u05d7\u05db\u05d5\u05ea') + ' \u05d9\u05d5\u05ea\u05e8 \u05de-' + DRAFT_LATE_MIN + ' \u05d3\u05e7\u05d5\u05ea:\n' + lines.join('\n') +
    '\n\u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d0\u05ea \u05d6\u05e8\u05d9\u05de\u05d4 3 (\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05de\u05d4\u05e2\u05d5\u05d6\u05e8) \u05d1-Power Automate. \u05d0\u05db\u05ea\u05d5\u05d1 \u05e9\u05d5\u05d1 \u05db\u05e9\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05ea\u05d9\u05d5\u05d5\u05e6\u05e8.';
}
export function draftBackText(back) {
  if (!Array.isArray(back) || !back.length) return null;
  const lines = back.slice(0, 4).map((r) => '- "' + subj(r.subject) + '"');
  if (back.length > 4) lines.push('- \u05d5\u05e2\u05d5\u05d3 ' + (back.length - 4));
  return '\u05d6\u05e8\u05d9\u05de\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05d7\u05d6\u05e8\u05d4: ' + (back.length === 1 ? '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05e0\u05d5\u05e6\u05e8\u05d4' : back.length + ' \u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e0\u05d5\u05e6\u05e8\u05d5') + ' \u05d5\u05d4\u05df \u05d1-Drafts:\n' + lines.join('\n');
}
// Pure: the alert list after this tick. sentLate/sentBack = the sends went out (or were kept); otherwise the next tick tries again.
export function draftLateNext(alerts, plan, dec, sentLate, sentBack, nowIso) {
  // a "back" that went out becomes an ok entry (security review 14/12/2026: deleted, it was read again and a passing 404 alerted twice)
  const backed = new Set(sentBack ? dec.back.map((r) => r.file) : []);
  const drop = new Set(plan.stale);
  const keep = parse(alerts).filter((x) => x && x.file && !drop.has(x.file)).map((x) => (backed.has(x.file) ? { file: x.file, at: x.at, ok: true } : x));
  const has = (f) => keep.some((x) => x.file === f);
  const add = (sentLate ? dec.late.filter((r) => !has(r.file)).map((r) => ({ file: r.file, subject: String(r.subject).slice(0, 200), at: r.at, alerted: nowIso })) : [])
    .concat((dec.ok || []).filter((r) => !has(r.file)).map((r) => ({ file: r.file, at: r.at, ok: true })));
  return keep.concat(add).slice(-300);
}
const sbH = (env, extra) => { const k = env.SUPABASE_SERVICE_ROLE_KEY; return { apikey: k, Authorization: 'Bearer ' + k, ...(extra || {}) }; };
const seg = (p) => p.split('/').filter(Boolean).map(encodeURIComponent).join('/');
// One tick. deps: {alert} (talk.js equipAlert, given by the caller), {accessToken, fetch} in tests.
export async function draftLateStep(env, nowMs, deps) {
  const now = nowMs || Date.now();
  const d = Object.assign({ accessToken, fetch: (u, i) => fetch(u, i) }, deps || {});
  if (typeof d.alert !== 'function') return { error: 'no alert' };
  if (dlQuiet(now, env)) return null;
  const SB = sbFrom(env);
  const r = await d.fetch(SB + '/rest/v1/server_state?select=key,value&key=in.(drafts_made,drafts_trashed,' + DRAFT_LATE_KEY + ')', { headers: sbH(env), signal: AbortSignal.timeout(15000) });
  if (!r || !r.ok) return { error: 'read ' + (r && r.status) };
  const rows = await r.json();
  const v = (k) => ((rows || []).find((x) => x && x.key === k) || {}).value;
  const plan = draftLatePlan(v('drafts_made'), v('drafts_trashed'), v(DRAFT_LATE_KEY), now);
  if (!plan.read.length && !plan.stale.length) return null;
  const got = {};
  if (plan.read.length) {
    const od = await d.accessToken(env);
    const G = { Authorization: 'Bearer ' + od.token };
    for (const x of plan.read) {
      const f = await d.fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + seg(DL_ROOT + DL_DONE_DIR + '/' + x.file) + ':/content', { headers: G, signal: AbortSignal.timeout(15000) }).catch(() => null);
      got[x.file] = f && f.ok ? (dlReported(await f.text().catch(() => '')) ? 'yes' : 'unknown') : f && f.status === 404 ? 'no' : 'unknown';
    }
  }
  const dec = draftLateDecide(plan.read, got);
  let sl = null, sb2 = null;
  if (dec.late.length) sl = await d.alert(env, draftLateText(dec.late), 'draft-late ' + dec.late.map((x) => x.file).join(' ').slice(0, 120), now, { key: 'draft_late_sent', ms: 30 * 60000 });
  if (dec.back.length) sb2 = await d.alert(env, draftBackText(dec.back), 'draft-back ' + dec.back.map((x) => x.file).join(' ').slice(0, 120), now, { key: 'draft_back_sent', ms: 5 * 60000 });
  const okL = !!(sl && sl.ok), okB = !!(sb2 && sb2.ok);
  let writeErr = null;
  if (okL || okB || plan.stale.length || dec.ok.length) {
    // a write that fails after a send is told in the result (the watch log), not swallowed: the window keys still cap the repeats
    const w = await stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), DRAFT_LATE_KEY, (cur) => ({ value: JSON.stringify(draftLateNext(cur, plan, dec, okL, okB, new Date(now).toISOString())) })).catch((e) => ({ written: false, error: String((e && e.message) || e).slice(0, 80) }));
    if (!w || !w.written) writeErr = (w && w.error) || 'write failed';
  }
  return { read: plan.read.length, ok: dec.ok.length, late: dec.late.length, back: dec.back.length, alerted: okL, backSent: okB, stale: plan.stale.length, ...(writeErr ? { writeError: writeErr } : {}) };
}

// Draft trash confirmation (18/12/2026; two requests of 16/12/2026 were recorded in drafts_trashed as done, flow 8 skipped
// them in silence because a reply draft's subject in Outlook is not the stored one, and nobody was told). A draft_trash line with
// a request file and an id is "requested"; DRAFT_TRASH_CONFIRM_MIN later the watch asks the mailbox for that id: 404 or no
// longer a draft = checked 'gone' (done); still a draft = ONE WhatsApp to Michael and checked 'left' (routine-db draftTrashAgain
// then lets the assistant ask again). Another answer = unknown, read again next tick. Lines with no id (before 18/12/2026) are
// not read. Quiet at night and on the weekend, like draftLateStep.
export const DRAFT_TRASH_CONFIRM_MIN = 15, DRAFT_TRASH_CHECK_MS = 3 * 864e5, DRAFT_TRASH_READS = 5, DRAFT_TRASH_TRIES = 3;
const TRASH_FILE_RE = /^\d{8}T\d{6}-[a-z0-9]{1,8}\.txt$/, MSG_ID_RE = /^[A-Za-z0-9_=+\/-]{40,400}$/;
// Pure: the requested lines to ask the mailbox about now, the oldest first.
export function draftTrashCheckPlan(trashed, nowMs) {
  const age = (t) => nowMs - Date.parse(t.at || '');
  return parse(trashed).filter((t) => t && !t.checked && TRASH_FILE_RE.test(String(t.file || '')) && MSG_ID_RE.test(String(t.id || '')) && age(t) >= DRAFT_TRASH_CONFIRM_MIN * 60000 && age(t) < DRAFT_TRASH_CHECK_MS)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, DRAFT_TRASH_READS)
    .map((t) => ({ file: t.file, id: t.id, subject: String(t.subject || ''), at: t.at }));
}
// Pure. got = {file: {status, isDraft, folder}}, drafts = the Drafts folder id. gone = sent, deleted, or in another folder (a draft
// moved to Deleted Items is still isDraft, security review of PR 3642); left = a draft in Drafts; anything else is unknown
// (also when the Drafts folder id could not be read).
export function draftTrashCheckDecide(read, got, drafts) {
  const g = got || {};
  const st = (r) => g[r.file] || {};
  const d200 = (r) => st(r).status === 200 && st(r).isDraft === true && !!drafts && typeof st(r).folder === 'string';
  const gone = read.filter((r) => st(r).status === 404 || (st(r).status === 200 && st(r).isDraft === false) || (d200(r) && st(r).folder !== drafts));
  const left = read.filter((r) => d200(r) && st(r).folder === drafts);
  const nomail = read.filter((r) => st(r).noMail === true);
  return { gone, left, nomail, unknown: read.filter((r) => gone.indexOf(r) < 0 && left.indexOf(r) < 0 && nomail.indexOf(r) < 0) };
}
// Pure: drafts_trashed with the checked marks. A 'left' is marked only when its alert went out (or was kept), else read again.
// An unknown answer counts a try; after DRAFT_TRASH_TRIES it is checked 'unknown' and not read again (security review of PR 3642:
// a 403/500 read every 5 minutes for 3 days); routine-db draftTrashAgain still lets it be asked again.
export function draftTrashCheckNext(trashed, dec, sentLeft, nowIso) {
  const gone = new Set(dec.gone.map((r) => r.file)), left = new Set(sentLeft ? dec.left.map((r) => r.file) : []), unk = new Set((dec.unknown || []).map((r) => r.file)), nm = new Set((dec.nomail || []).map((r) => r.file));
  return parse(trashed).map((t) => {
    if (!t || t.checked) return t;
    if (gone.has(t.file)) return Object.assign({}, t, { checked: 'gone', checked_at: nowIso });
    if (left.has(t.file)) return Object.assign({}, t, { checked: 'left', checked_at: nowIso });
    if (nm.has(t.file)) return Object.assign({}, t, { checked: 'no-mail-read', checked_at: nowIso });
    if (unk.has(t.file)) { const n = (Number(t.tries) || 0) + 1; return Object.assign({}, t, { tries: n }, n >= DRAFT_TRASH_TRIES ? { checked: 'unknown', checked_at: nowIso } : {}); }
    return t;
  });
}
export function draftTrashLeftText(left) {
  if (!Array.isArray(left) || !left.length) return null;
  const lines = left.slice(0, 4).map((r) => '- "' + subj(r.subject) + '" (' + IL_HM.format(new Date(r.at)) + ')');
  if (left.length > 4) lines.push('- \u05d5\u05e2\u05d5\u05d3 ' + (left.length - 4));
  return (left.length === 1 ? '\u05d8\u05d9\u05d5\u05d8\u05d4 \u05e9\u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05e1\u05dc \u05e2\u05d3\u05d9\u05d9\u05df \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea:' : left.length + ' \u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e9\u05d1\u05d9\u05e7\u05e9\u05ea\u05d9 \u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05e1\u05dc \u05e2\u05d3\u05d9\u05d9\u05df \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea:') + '\n' + lines.join('\n') +
    '\n\u05d6\u05e8\u05d9\u05de\u05d4 8 (\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05dc\u05de\u05d7\u05d9\u05e7\u05d4) \u05dc\u05d0 \u05d4\u05e2\u05d1\u05d9\u05e8\u05d4 \u05d0\u05d5\u05ea\u05df. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05dc\u05e0\u05e1\u05d5\u05ea \u05e9\u05d5\u05d1, \u05d0\u05d5 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d0\u05ea \u05d4\u05d6\u05e8\u05d9\u05de\u05d4 \u05d1-Power Automate.';
}
// One tick. deps: {alert} (talk.js equipAlert, given by the caller), {accessToken, fetch} in tests.
export async function draftTrashCheckStep(env, nowMs, deps) {
  const now = nowMs || Date.now();
  const d = Object.assign({ accessToken, fetch: (u, i) => fetch(u, i) }, deps || {});
  if (typeof d.alert !== 'function') return { error: 'no alert' };
  if (dlQuiet(now, env)) return null;
  const SB = sbFrom(env);
  const r = await d.fetch(SB + '/rest/v1/server_state?select=key,value&key=eq.drafts_trashed', { headers: sbH(env), signal: AbortSignal.timeout(15000) });
  if (!r || !r.ok) return { error: 'read ' + (r && r.status) };
  const rows = await r.json();
  const read = draftTrashCheckPlan(((rows || [])[0] || {}).value, now);
  if (!read.length) return null;
  const od = await d.accessToken(env);
  const GH = { Authorization: 'Bearer ' + od.token };
  const fr = await d.fetch('https://graph.microsoft.com/v1.0/me/mailFolders/drafts?$select=id', { headers: GH, signal: AbortSignal.timeout(15000) }).catch(() => null);
  const fj = fr && fr.ok ? await fr.json().catch(() => null) : null;
  const drafts = fj && typeof fj.id === 'string' ? fj.id : '';
  const got = {};
  for (const x of read) {
    const m = await d.fetch('https://graph.microsoft.com/v1.0/me/messages/' + encodeURIComponent(x.id) + '?$select=isDraft,parentFolderId', { headers: GH, signal: AbortSignal.timeout(15000) }).catch(() => null);
    const j = m && m.ok ? await m.json().catch(() => null) : null;
    got[x.file] = { status: m ? (m.ok && !j ? 0 : m.status) : 0, isDraft: j ? j.isDraft : undefined, folder: j ? j.parentFolderId : undefined };
    // 18/12/2026 (live): the server may not read mail today (403); one read and the line is marked, not read 3 times for nothing
    if (got[x.file].status === 403) got[x.file].noMail = true;
  }
  const dec = draftTrashCheckDecide(read, got, drafts);
  let sl = null;
  if (dec.left.length) sl = await d.alert(env, draftTrashLeftText(dec.left), 'draft-trash-left ' + dec.left.map((x) => x.file).join(' ').slice(0, 120), now, { key: 'draft_trash_left_sent', ms: 30 * 60000 });
  const okL = !!(sl && sl.ok);
  let writeErr = null;
  if (dec.gone.length || okL || dec.unknown.length || dec.nomail.length) {
    const w = await stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), 'drafts_trashed', (cur) => ({ value: JSON.stringify(draftTrashCheckNext(cur, dec, okL, new Date(now).toISOString())) })).catch((e) => ({ written: false, error: String((e && e.message) || e).slice(0, 120) }));
    if (!w || !w.written) writeErr = (w && w.error) || 'write failed';
  }
  return { read: read.length, gone: dec.gone.length, left: dec.left.length, unknown: dec.unknown.length, noMailRead: dec.nomail.length, alerted: okL, ...(writeErr ? { writeError: writeErr } : {}) };
}
