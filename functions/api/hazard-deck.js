// Cloudflare Pages Function: the committee deck in folder 13, updated in place
// from the meeting data (28/09; DECISIONS 2026-09-28; functions/_deckpatch.js).
//   \u05de\u05e6\u05d2\u05ea \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea.\u05d7\u05d5\u05d3\u05e9\u05d9\u05ea.pptx next to the hazard workbook.
// The meeting date: the one the manager set in the app (server_state
// deck_meeting_date) while it is current, else this week's Tuesday (Sunday to
// Wednesday) or next week's (Thursday on): the meeting is on Tuesday or
// Wednesday and its week is Sunday..Saturday before it either way.
// Once per meeting date, before the first write, the deck as it was is copied
// to \u05d0\u05e8\u05db\u05d9\u05d5\u05df/\u05de\u05e6\u05d2\u05d5\u05ea. Unchanged content = nothing written. Open in PowerPoint
// (423) = written by the next 15-minute run.
// Callers: the hazard-file chain (x-notify-secret) and the app: {op:'status'},
// {op:'setDate', date}, {force:true} (admin/manager session).
import { defaultAllowedOrigins, corsHeaders, jsonResp, requireRole, secretOk, sbKey } from '../_shared.js';
import { odConfigured, accessToken, stateGet, stateSet, runLeased } from '../_onedrive.js';
import { G, seg, graphPut, stampName, buildRegister, readAll, TASKS_Q, ilYear, folderFor, yearItem, odContent, FILE_MS, deptOf, DEPTS, MAINT } from './hazard-file.js';
import { meetingHazards, meetingAccidents, meetingMinor } from '../_meeting.js';
import { deckContent, patchDeck, buildS6 } from '../_deckpatch.js';

export const DECK = { name: '\u05de\u05e6\u05d2\u05ea \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea.\u05d7\u05d5\u05d3\u05e9\u05d9\u05ea.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
// Bump when deckContent/patchDeck change what they write.
// 14 (13/10/2026): chart categories saved by PowerPoint with \r matched again; the bars were all 0.
// 15 (29/10/2026): slide 5, the committee's open actions (added once as a copy of slide 4).
export const DECK_VERSION = 27; // 27 (29/12/2026): the trustee slide ignores reports marked not a defect. 26 (29/12/2026): a slide of the safety trustees by department. 25 (29/12/2026): one medical filter for both accident slides. 24 (28/12/2026): the near miss on slide 2 in whole sentences, with its cause and the date the investigation was sent, in a wider box; same date on slide 4. 23 (15/12/2026): the red card writes its fourth high-severity line (an empty last paragraph in the live card blocked it), so the live deck is rebuilt once. 22 (13/12/2026): the high-severity lines are numbered 1, 2, 3. 21 (13/12/2026): slide 1 red card is a panel with every high-severity hazard and the total; slide 2 the last accident whole. 20 was: // 20 (23/11/2026): the near-miss line takes the description's first clause. 19: the meeting week's near misses on slide 2, under the accidents line. 18 (23/11/2026): a line for each high-severity hazard on slide 1, up to four. 17 (03/11/2026): the two-line accidents note without the box's clip; 16: the minor-injuries line at 13/11pt. A look change rewrites the deck only through this number
const DAY = 86400000;
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * DAY).toISOString().substring(0, 10);
const dow = (ymd) => new Date(Date.parse(ymd + 'T12:00:00Z')).getUTCDay();
export function defaultMeeting(today) {
  const d = dow(today); // 0 = Sunday
  return d <= 3 ? addDays(today, 2 - d) : addDays(today, 9 - d);
}
export function meetingDate(today, stored) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(stored || '') && stored >= addDays(today, -2) && stored <= addDays(today, 13)) return stored;
  return defaultMeeting(today);
}
async function sha(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A trustee's department -> its manager's name (server_state dept_managers, written from the "recipients" sheet by
// hazard-report.js; names are not kept in this public repo). "A and B" takes the first part that is a department.
export function managerOf(map, dep) {
  const d = deptOf(dep) || String(dep || '').split(/\s+\u05d5/).map((x) => deptOf(x)).find(Boolean);
  return (d && map[d]) || '';
}

// What the deck is built from, read once (runDeck writes it, checkDeck compares the file with it).
// 15/12/2026 (Michael: "22 hazards, 21 in the chart and 1 maintenance: it all has to sit under one category"): the deck's chart
// has five columns, and a trustee finding on two areas ("חומר גלם + שפכים") is maintenance's in the register (DECISIONS 30/09/2026,
// kept there and in the department report). For the deck only, such a row is counted under the first of its areas that is one of the
// five departments. A row of maintenance alone (yard, waste water, infrastructure) stays outside the chart, named on the card.
export function deckDeptRows(rows) {
  return (rows || []).map((r) => {
    const head = String(r[4] || '').split('\u00b7')[0];
    if (r[3] !== MAINT || !/\+/.test(head)) return r;
    const d = head.split(/\s*\+\s*/).map((x) => deptOf(x.trim())).find((x) => x && DEPTS.indexOf(x) >= 0);
    return d ? Object.assign(r.slice(), { 3: d }) : r;
  });
}
async function deckInputs(env, s3Now) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const st = await stateGet(env, ['deck_sig', 'deck_ctag', 'deck_week', 'deck_meeting_date', 'deck_s3_month', 'deck_ver', 'deck_err_kind', 'deck_err', 'deck_s5', 'deck_s6', 'dept_managers', 'minor_injuries']).catch(() => ({}));
  const val = (k) => (st[k] && st[k].value) || '';
  const date = meetingDate(today, val('deck_meeting_date'));
  const [hazards, reports, tasks, inc, nearMiss] = await Promise.all([
    readAll(env, 'tour_hazards?select=id,n,d,tour_no,dept,loc,descr,sev,resp,resp2,action,due,s,closed_d,notes,src&order=n.asc'),
    readAll(env, 'trustee_reports?select=id,num,u,t,d,loc,ok,f,s,ref,mgr_note,action,closed_d,resp,ts&order=ts.asc'),
    readAll(env, TASKS_Q),
    readAll(env, 'inc?select=id,dt,d,l,dept,reported,r,ty&order=dt.asc'),
    readAll(env, 'near_miss?select=id,d,area,descr,s,notes&order=d.asc'),
  ]);
  const rows = deckDeptRows(buildRegister(hazards, reports, tasks).rows);
  // Slide 6 (29/12/2026): the trustees by department. A failed read leaves that slide as it is.
  const [roster, kinds] = await Promise.all([readAll(env, 'trustees?select=n,dep,active&order=n.asc'), readAll(env, 'trustee_tasks?select=n,t,active&order=n.asc')]).catch(() => [[], []]);
  const managers = (() => { try { return JSON.parse(val('dept_managers') || '{}') || {}; } catch (e) { return {}; } })();
  const trustees = { trustees: roster, tasks: kinds, reports, managerOf: (dep) => managerOf(managers, dep) };
  let minorList = []; try { minorList = JSON.parse(val('minor_injuries') || '[]'); } catch (e) { minorList = []; }
  const m = { hazards: meetingHazards(rows, date), accidents: meetingAccidents(inc, date), minor: (() => { try { return meetingMinor(minorList, date); } catch (e) { return { week: [], year: 0 }; } })() };
  // Slide 5 (29/10/2026): the open actions that came from an investigation or the committee itself.
  const committee = hazards.filter((x) => x.src && x.s !== '\u05e1\u05d2\u05d5\u05e8').map((x) => ({ n: x.n, dept: x.dept, resp: x.resp, action: x.action, descr: x.descr, due: x.due, s: x.s }));
  // Slide 3 = the month that ended, written once when a new month begins
  // (Michael, 29/09), then left as it is until the next one.
  const prevMonth = addDays(today.substring(0, 7) + '-01', -1).substring(0, 7);
  // s3Now (a month, on request): that month so far, once (Michael, 29/09:
  // "update it so it is current" before the meeting). deck_s3_month is left
  // alone, so the month that ended is still written when the next one begins.
  // A new DECK_VERSION rewrites it too, so a change of look reaches it at once (06/10/2026).
  const s3Month = s3Now || (val('deck_s3_month') === prevMonth && val('deck_ver') === String(DECK_VERSION) ? null : prevMonth);
  // The code's version is in the signature too: a wording fix must reach the
  // deck without waiting for the data to change (28/09, PR #918).
  // Slide 4 (near misses) is the month that ended, like slide 3, but written on every run.
  const repMonth = s3Now || prevMonth;
  // 13/12/2026 (Michael: "a line from an investigation: show the action to do"): the hazards that came from an investigation or the committee
  const actionOnly = (hazards || []).filter((h) => h && h.src).map((h) => +h.n);
  return { st, val, today, date, m, rows, nearMiss, committee, s3Month, repMonth, actionOnly, trustees };
}

// 15/12/2026 (Michael: the assistant said "the deck is up to date" on "unchanged", and the slide had missed a closure): every answer of a run
// carries what slide 1 counts as closed this week and how many are open, so a caller compares it with what it expected instead of trusting
// "unchanged" (lesson 374). Same rows the slide is built from.
export function deckShows(m) {
  // Unknown is null, never an empty list (retro 16/12/2026: [] reads as "nothing closed" when the data is missing).
  if (!m || !m.hazards) return { closed_this_week: null, open_now: null };
  const h = m.hazards;
  // Only the five departments the slide counts (retro 16/12/2026: a closed finding of another area was listed here but not on the slide).
  return { closed_this_week: (h.closedThisWeek || []).filter((x) => DEPTS.includes(x.dept)).map((x) => ({ id: x.id, dept: x.dept })), open_now: h.total ? h.total.open : null };
}
export async function runDeck(env, force, s3Now, opt) {
  // The deck lives next to the year's file and moves with it (upgrade review 24).
  const FOLDER = folderFor(ilYear((opt && opt.now) || Date.now()));
  const { val, today, date, m, rows, nearMiss, committee, s3Month, repMonth, actionOnly, trustees } = await deckInputs(env, s3Now);
  const sig = await sha(JSON.stringify([date, today, m, rows, nearMiss, committee, DECK_VERSION, s3Month || val('deck_s3_month'), buildS6(trustees, date)]));
  const now = new Date().toISOString();
  try {
    const { token } = await accessToken(env);
    const year = ilYear((opt && opt.now) || Date.now());
    const { mr } = await yearItem(token, DECK.name, DECK.type, year, 'id,cTag,lastModifiedDateTime,webUrl');
    if (mr.status === 404) throw Object.assign(new Error('the deck is not in the folder: ' + FOLDER + '/' + DECK.name), { status: 404 });
    if (!mr.ok) throw Object.assign(new Error('onedrive ' + mr.status), { status: mr.status });
    const meta = await mr.json();
    // A run that failed (timeout, 423) leaves deck_err; the next run that finds nothing to do is a success and clears it.
    // A chart error (deck_err_kind 'chart') is a state of the deck itself and stays until a run writes the deck again (retro 20/10/2026).
    const clearRunErr = () => (val('deck_err_kind') === 'run' ? stateSet(env, { deck_err: '', deck_err_kind: '' }).catch(() => {}) : null);
    if (!force && val('deck_sig') === sig && val('deck_ctag') === meta.cTag) { await clearRunErr(); return { ok: true, pushed: false, reason: 'unchanged', date, shows: deckShows(m) }; }
    const dl = await odContent(token, folderFor(year), DECK.name);   // 14.5
    if (!dl.ok) throw new Error('download failed (' + dl.status + ')');
    const orig = new Uint8Array(await dl.arrayBuffer());
    const { bytes, report, changed } = await patchDeck(orig, deckContent(m, rows, date, { actionOnly, s3Month, s3Now, nearMiss, repMonth, committee, addSlide: val('deck_s5') !== '1', trustees, addTrustees: val('deck_s6') !== '1' }));
    // Nothing to change in the file (OneDrive bumped the cTag after our last
    // upload, or a person saved it without touching the numbers): remember the
    // cTag, write nothing, or this would rewrite the deck every 15 minutes.
    if (!changed.length && !force) {
      await stateSet(env, { deck_sig: sig, deck_ctag: meta.cTag || '', deck_week: date, deck_ver: String(DECK_VERSION), ...(s3Month && !s3Now ? { deck_s3_month: s3Month } : {}) });
      await clearRunErr();
      return { ok: true, pushed: false, reason: 'already up to date', date, report, shows: deckShows(m) };
    }
    let kept = null;
    // A new meeting date, or a new version of what the code writes (06/10/2026: the look
    // changed): the deck as it was goes to the archive first.
    if (val('deck_week') !== date || val('deck_ver') !== String(DECK_VERSION)) {
      kept = FOLDER + '/\u05d0\u05e8\u05db\u05d9\u05d5\u05df/\u05de\u05e6\u05d2\u05d5\u05ea';
      await graphPut(token, kept, stampName(DECK.name, (meta.lastModifiedDateTime || now)), orig, DECK.type);
    }
    // 13/10/2026: a chart category the data does not have was written 0 in silence for days
    // (the bars all "all closed"). The deck is still written, and the app shows the error.
    const unmatched = report.filter((x) => /^chart category not matched: /.test(x)).map((x) => x.replace(/^chart category not matched: [^/]*\//, ''));
    const chartErr = unmatched.length ? '\u05d1\u05ea\u05e8\u05e9\u05d9\u05dd \u05d1\u05de\u05e6\u05d2\u05ea \u05d9\u05e9 \u05de\u05d7\u05dc\u05e7\u05d4 \u05e9\u05dc\u05d0 \u05d6\u05d5\u05d4\u05ea\u05d4, \u05d5\u05d4\u05e2\u05de\u05d5\u05d3\u05d4 \u05e9\u05dc\u05d4 \u05e0\u05db\u05ea\u05d1\u05d4 0: ' + [...new Set(unmatched)].join(', ') : '';
    const put = await graphPut(token, FOLDER, DECK.name, bytes, DECK.type);
    await stateSet(env, { ...(report.indexOf('committee slide added') >= 0 ? { deck_s5: '1' } : {}), ...(report.indexOf('trustee slide added') >= 0 ? { deck_s6: '1' } : {}), deck_sig: sig, deck_ctag: put.cTag || '', deck_week: date, deck_ver: String(DECK_VERSION), deck_at: now, ...(s3Month && !s3Now ? { deck_s3_month: s3Month } : {}), deck_err: chartErr, deck_err_kind: chartErr ? 'chart' : '', ...(chartErr ? { deck_err_at: now } : {}), deck_report: report.join('; '), deck_url: put.webUrl || meta.webUrl || '' });
    return { ok: true, pushed: true, date, kept, report, webUrl: put.webUrl || null, shows: deckShows(m) };
  } catch (e) {
    const msg = e && e.code === 'not_connected' ? 'not connected'
      : e && e.status === 423 ? '\u05d4\u05de\u05e6\u05d2\u05ea \u05e4\u05ea\u05d5\u05d7\u05d4. \u05ea\u05e2\u05d5\u05d3\u05db\u05df \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05d0\u05d7\u05e8\u05d9 \u05e9\u05ea\u05d9\u05e1\u05d2\u05e8 (\u05d1\u05d3\u05d9\u05e7\u05d4 \u05db\u05dc 15 \u05d3\u05e7\u05d5\u05ea).'
        : String((e && e.message) || e).substring(0, 200);
    // 409 = a parallel run (trigger + cron) wrote the file a moment ago: not
    // an error, the next run compares again (29/09, left a false error behind).
    if (e && e.status === 409) return { ok: false, pushed: false, retry: true, error: 'conflict', date };
    await stateSet(env, { deck_err: msg, deck_err_kind: 'run', deck_err_at: now }).catch(() => {});
    return { ok: false, pushed: false, error: msg, locked: !!(e && e.status === 423), date };
  }
}

// ---- the morning of the meeting (03/11/2026, Michael in the questionnaire: "do it: cross-check on the meeting morning") ----
// The deck in OneDrive is compared with what the database says now: the same build as runDeck, run on the
// file without writing it. Anything it would still change (a run that failed, the file open in PowerPoint,
// a person who typed over a number), an old meeting date, an older version of the code or a part of the
// deck the code did not find is a gap. Pure: the gaps in Hebrew, for the WhatsApp line.
const SLIDE_NO = (name) => { const x = /slide(\d+)\.xml$/.exec(name); return x ? x[1] : null; };
const dmy = (ymd) => ymd.substring(8, 10) + '/' + ymd.substring(5, 7) + '/' + ymd.substring(0, 4);
export function deckGaps(c) {
  const out = [];
  if (c.err) out.push('\u05e9\u05d2\u05d9\u05d0\u05d4 \u05d1\u05e2\u05d3\u05db\u05d5\u05df \u05d4\u05d0\u05d7\u05e8\u05d5\u05df: ' + String(c.err).substring(0, 120));
  if (c.week !== c.date) out.push('\u05d4\u05de\u05e6\u05d2\u05ea \u05dc\u05d0 \u05e2\u05d5\u05d3\u05db\u05e0\u05d4 \u05dc\u05d9\u05e9\u05d9\u05d1\u05d4 \u05e9\u05dc ' + dmy(c.date));
  if (c.ver !== String(DECK_VERSION)) out.push('\u05d4\u05de\u05e6\u05d2\u05ea \u05d1\u05d2\u05e8\u05e1\u05d4 \u05d9\u05e9\u05e0\u05d4 \u05e9\u05dc \u05d4\u05e2\u05d3\u05db\u05d5\u05df \u05d4\u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9');
  const ch = c.changed || [];
  if (ch.length) {
    const sl = [...new Set(ch.map(SLIDE_NO).filter(Boolean))].sort();
    const charts = ch.filter((n) => /charts\//.test(n)).length;
    out.push('\u05d4\u05de\u05e6\u05d2\u05ea \u05dc\u05d0 \u05ea\u05d5\u05d0\u05de\u05ea \u05d0\u05ea \u05d4\u05de\u05e1\u05d3: ' + [sl.length ? '\u05e9\u05e7\u05e4\u05d9\u05dd ' + sl.join(', ') : '', charts ? '\u05d2\u05e8\u05e3' : ''].filter(Boolean).join(', '));
  }
  const miss = (c.report || []).filter((x) => /^(missing |chart category not matched|chart series not updated|no chart series|line chart has no series)/.test(x));
  if (miss.length) out.push('\u05d7\u05dc\u05e7\u05d9\u05dd \u05d1\u05de\u05e6\u05d2\u05ea \u05e9\u05d4\u05e2\u05d3\u05db\u05d5\u05df \u05dc\u05d0 \u05de\u05e6\u05d0: ' + miss.length);
  return out;
}
export function deckGapText(date, gaps, fixed) {
  return '\u05de\u05e6\u05d2\u05ea \u05d4\u05d9\u05e9\u05d9\u05d1\u05d4 \u05e9\u05dc ' + dmy(date) + ':\n' + gaps.map((g) => '- ' + g).join('\n') + (fixed ? '\n\u05e2\u05d3\u05db\u05e0\u05ea\u05d9 \u05d0\u05d5\u05ea\u05d4 \u05e2\u05db\u05e9\u05d9\u05d5 \u05de\u05d4\u05de\u05e1\u05d3, \u05d5\u05d1\u05d1\u05d3\u05d9\u05e7\u05d4 \u05d4\u05e9\u05e0\u05d9\u05d9\u05d4 \u05d4\u05d9\u05d0 \u05ea\u05d5\u05d0\u05de\u05ea.' : '\n\u05e0\u05d9\u05e1\u05d9\u05ea\u05d9 \u05dc\u05e2\u05d3\u05db\u05df \u05d5\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9. \u05d0\u05dd \u05d4\u05de\u05e6\u05d2\u05ea \u05e4\u05ea\u05d5\u05d7\u05d4 \u05d1-PowerPoint, \u05dc\u05e1\u05d2\u05d5\u05e8 \u05d0\u05d5\u05ea\u05d4, \u05d5\u05d4\u05d9\u05d0 \u05ea\u05ea\u05e2\u05d3\u05db\u05df \u05ea\u05d5\u05da 15 \u05d3\u05e7\u05d5\u05ea.');
}
// Reads the file and compares, no write. { ok, date, gaps, report }.
export async function checkDeck(env, opt) {
  const { val, date, m, rows, nearMiss, committee, s3Month, repMonth, actionOnly, trustees } = await deckInputs(env, null);
  const { token } = await accessToken(env);
  const year = ilYear((opt && opt.now) || Date.now());
  const { mr } = await yearItem(token, DECK.name, DECK.type, year, 'id,cTag');
  if (!mr.ok) return { ok: false, date, gaps: ['\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05e7\u05d5\u05d1\u05e5 \u05d4\u05de\u05e6\u05d2\u05ea: ' + mr.status], report: [] };
  const meta = await mr.json();
  const dl = await odContent(token, folderFor(year), DECK.name);
  if (!dl.ok) return { ok: false, date, gaps: ['\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05e7\u05d5\u05d1\u05e5 \u05d4\u05de\u05e6\u05d2\u05ea: ' + dl.status], report: [] };
  const orig = new Uint8Array(await dl.arrayBuffer());
  const { report, changed } = await patchDeck(orig, deckContent(m, rows, date, { actionOnly, s3Month, s3Now: null, nearMiss, repMonth, committee, addSlide: val('deck_s5') !== '1', trustees, addTrustees: val('deck_s6') !== '1' }));
  const gaps = deckGaps({ err: val('deck_err'), week: val('deck_week'), date, ver: val('deck_ver'), changed, report });
  return { ok: !gaps.length, date, gaps, changed, report };
}
// Check; on a gap, one ordinary run (it writes what is missing) and a second check. { ok, date, gaps, fixed }.
export async function checkAndFixDeck(env) {
  const a = await checkDeck(env);
  if (a.ok) return Object.assign(a, { fixed: false });
  const r = await runLeased(env, 'deck', 120000, () => runDeck(env, false, null)).catch((e) => ({ ok: false, error: String((e && e.message) || e).substring(0, 120) }));
  const b = await checkDeck(env).catch(() => a);
  return Object.assign(b, { fixed: b.ok, first: a.gaps, run: r && (r.error || r.reason || (r.pushed ? 'pushed' : null)) });
}

export async function onRequest(context) {
  const { request, env } = context;
  const cors = corsHeaders(request.headers.get('Origin') || '', defaultAllowedOrigins(env), 'POST,OPTIONS');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, cors);
  if (!sbKey(env)) return jsonResp({ error: 'server misconfigured' }, 500, cors);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const secret = env.TRUSTEE_NOTIFY_SECRET;
  if (!(secret && (await secretOk(request.headers.get('x-notify-secret'), secret)))) {
    const who = await requireRole(request, env, ['admin', 'manager']);
    if (!who.ok) return jsonResp({ error: who.error }, who.status, cors);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    if (body.op === 'status' || body.op === 'setDate') {
      if (body.op === 'setDate') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ''))) return jsonResp({ ok: false, error: 'bad date' }, 400, cors);
        try { await stateSet(env, { deck_meeting_date: body.date }); }
        catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e).substring(0, 200) }, 503, cors); }
      }
      const s = await stateGet(env, ['deck_at', 'deck_err', 'deck_err_at', 'deck_url', 'deck_report', 'deck_meeting_date']).catch(() => ({}));
      const v = (k) => (s[k] && s[k].value) || null;
      return jsonResp({ ok: true, name: DECK.name, folder: folderFor(ilYear()), date: meetingDate(today, v('deck_meeting_date')), last: v('deck_at'), error: v('deck_err'), errorAt: v('deck_err_at'), webUrl: v('deck_url'), report: v('deck_report') }, 200, cors);
    }
  }
  if (!odConfigured(env)) return jsonResp({ ok: false, error: 'server not configured' }, 200, cors);
  // One deck run at a time: an older one finishing last would put old numbers back (29/09).
  try {
    const s3Now = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(body.s3 || '')) ? body.s3 : null;
    const r = await runLeased(env, 'deck', 120000, () => runDeck(env, body.force === true || !!s3Now, s3Now));
    // Proof of life for the sync watchdog (_watchdog.js).
    if (r && r.ok && !r.busy) await stateSet(env, { deck_ok_at: new Date().toISOString() }).catch(() => {});
    return jsonResp(r && r.busy ? { ok: true, pushed: false, reason: 'busy' } : r, 200, cors);
  }
  catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e).substring(0, 200) }, 200, cors); }
}
