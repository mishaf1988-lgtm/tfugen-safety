// The morning update on WhatsApp from the server (20/10/2026): pg_cron calls /api/wa-morning twice,
// only the call on 07:xx in Israel on Sunday-Thursday sends, once a day, to Michael's number only.
import { morningTake, MORNING_TRY_MS, MORNING_TRIES, silentAgents, silentLine, SILENT_DAYS, SILENT_ON_DEMAND, listEnd, unDot, weekendText, deckCheckDue, DECK_CHECK_KEY, stagingDue, watch, watchPart, clip, areaRole, watchVerdict, WATCH_MIN, onRequest, run, buildBrief, overdueSummary, overdueLine, agentName, dueNow, ilDay, MAX_CHARS, LAST_KEY, calendarPlan, eventDay, OD_CAL, CAL_KEY, CAL_MAX, LEARN_ALERT, splitUrgent, WAIT_DAYS, rowContradictions, expOff, devRemind, DEV_WARN_KEY, cutText, hasWord } from './_build/wa-morning.mjs';
import { OD_ROOT } from './_build/routine-db.mjs';
import * as WM from './_build/wa-morning.mjs';
import fs from 'fs';
import { stateMock } from './lib/state-mock.mjs';
import { internalPath } from './lib/internal.mjs'; // INTERNAL_DIR (25/12/2026)

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', OWNER = '972501234567';
const ENV = { INITIATIVE: 'off' /* the daily initiative has its own suite (wa-initiative-test); its check would add a fire to the promise counts here */, TRUSTEE_NOTIFY_SECRET: 'sec', SUPABASE_SERVICE_ROLE_KEY: 'srv', META_PHONE_NUMBER_ID: 'P1', META_ACCESS_TOKEN: 'mt' };
let state = {}, metas = [], logs = [], docs = [], equip = [], puts = [], putFail = 0, readDown = '';
let trRows = [], hearRows = [], ctrRows = []; const moreUrls = [], stateUrls = [];
let hzRows = [], taskRows = [], trusteeRows = []; const lateUrls = [];
let incRows = [], nmRows = [], ptwRows = []; const openUrls = [];
let odd = {}, stateDown = ''; // odd[table] = 'null' | 'object': a 200 that is not rows; stateDown = 'in' (the joined read), 'object', 'all'
const db = stateMock(() => state), sver = db.ver, casRead = db.casRead;
globalThis.fetch = async (url, opt = {}) => {
  const m = opt.method || 'GET';
  if (url.startsWith(SB + '/rest/v1/oauth_tokens')) return new Response(JSON.stringify([{ user_email: 'm', refresh_token: 'r', access_token: 'AT', expires_at: new Date(Date.now() + 3600000).toISOString(), scope: '' }]), { status: 200 });
  if (url.startsWith('https://graph.microsoft.com/') && m === 'PUT') {
    if (putFail && puts.length >= putFail - 1) return new Response(JSON.stringify({ error: { code: 'x' } }), { status: 503 });
    puts.push({ url, body: opt.body }); return new Response(JSON.stringify({ webUrl: 'w', size: 1 }), { status: 201 });
  }
  if (url.startsWith(SB + '/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '+' + OWNER } } }]), { status: 200 });
  if (url.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'GET') stateUrls.push(url);
    if (m === 'GET' && stateDown === 'object' && /key=in\.\(agent_log/.test(url)) return new Response('{"message":"x"}', { status: 200 });
    if (m === 'GET' && (stateDown === 'all' || (stateDown === 'in' && /key=in\.\(agent_log/.test(url)))) return new Response('{}', { status: 503 });
    return db.handle(url, opt); // the shared server_state mock (lib/state-mock.mjs, 21/11/2026)
  }
  if (url.startsWith(SB + '/rest/v1/audit_log')) { useUrls.push(url); return new Response(JSON.stringify(useApp), { status: 200 }); }
  if (url.startsWith(SB + '/rest/v1/notifications_log') && m === 'GET' && /event_type=eq\.owner_in&ts=gte/.test(url)) { useUrls.push(url); return new Response(JSON.stringify(useMsgs), { status: 200 }); }
  if (url.startsWith(SB + '/rest/v1/notifications_log') && m === 'GET' && /event_type=eq\.agent_report/.test(url)) { reportUrls.push(url); return new Response(JSON.stringify(reportRows), { status: 200 }); }
  if (url.startsWith(SB + '/rest/v1/invoices')) { invUrls.push(url); if (invFail) return new Response('x', { status: 500 }); return new Response(JSON.stringify(invRows), { status: 200 }); }
  // the limit of the query is kept, as the database does; readDown = the read of this table fails
  const lim = (rows) => rows.slice(0, Number((/[?&]limit=(\d+)/.exec(url) || [])[1]) || 1000);
  if (readDown && url.startsWith(SB + '/rest/v1/' + readDown)) return new Response('{}', { status: 503 });
  for (const t of Object.keys(odd)) if (m === 'GET' && url.startsWith(SB + '/rest/v1/' + t + '?')) return new Response(odd[t] === 'null' ? 'null' : '{"message":"x"}', { status: 200 });
  for (const [t, rows] of [['tr', trRows], ['hearing_tests', hearRows], ['ctr', ctrRows]]) if (url.startsWith(SB + '/rest/v1/' + t + '?')) { moreUrls.push(url); return new Response(JSON.stringify(lim(rows)), { status: 200 }); }
  for (const [t, rows] of [['tour_hazards', () => hzRows], ['tasks', () => taskRows], ['trustee_reports', () => trusteeRows]]) if (url.startsWith(SB + '/rest/v1/' + t + '?')) { lateUrls.push(url); return new Response(JSON.stringify(lim(rows())), { status: 200 }); }
  for (const [t, rows] of [['inc', () => incRows], ['near_miss', () => nmRows], ['ptw', () => ptwRows]]) if (url.startsWith(SB + '/rest/v1/' + t + '?')) { openUrls.push(url); return new Response(JSON.stringify(lim(rows())), { status: 200 }); }
  if (url.startsWith(SB + '/rest/v1/docs')) return new Response(JSON.stringify(lim(docs)), { status: 200 });
  if (url.startsWith(SB + '/rest/v1/equip_inspections')) { equipUrls.push(url); return new Response(JSON.stringify(lim(equip)), { status: 200 }); }
  if (url.startsWith(SB + '/rest/v1/notifications_log')) { logs.push(...JSON.parse(opt.body)); return new Response('', { status: 201 }); }
  if (url.startsWith('https://ldzbjbsumzqjyvtpiwqo.supabase.co/')) { stagingCalls.push({ url, key: (opt.headers || {}).apikey }); return new Response('[]', { status: 200 }); }
  if (url.startsWith('https://graph.facebook.com/')) { metas.push(JSON.parse(opt.body)); return new Response(JSON.stringify({ messages: [{ id: 'wamid.M' }] }), { status: 200 }); }
  return new Response('[]', { status: 200 });
};
const equipUrls = [], stagingCalls = [], invUrls = [];
let invRows = [], invFail = false, useApp = [], useMsgs = [];
let reportRows = []; const reportUrls = [];
const useUrls = [];
const call = async (body, secret) => (await onRequest({ request: new Request('https://x/api/wa-morning', { method: 'POST', headers: secret === null ? {} : { 'x-notify-secret': secret || 'sec' }, body: JSON.stringify(body || {}) }), env: ENV })).json();

(async () => {
  console.log('\n0. the test database stays awake (03/11/2026)');
  // winter: Israel = UTC+2. 03:02 Israel Saturday = 01:02 UTC; 09:01 Israel = 07:01 UTC; 09:07 Israel and 10:01 Israel: not due
  check('due at 03, 09, 15, 21 Israel in the first 5 minutes, Saturday too; not at 09:07 or 10:01', stagingDue(new Date('2026-11-07T01:02:00Z')) && stagingDue(new Date('2026-11-03T07:01:00Z')) && stagingDue(new Date('2026-11-03T13:00:00Z')) && stagingDue(new Date('2026-11-03T19:04:00Z')) && !stagingDue(new Date('2026-11-03T07:07:00Z')) && !stagingDue(new Date('2026-11-03T08:01:00Z')));
  { stagingCalls.length = 0;
    const w1 = await watch(ENV, new Date('2026-11-07T01:02:00Z')), w2 = await watch(ENV, new Date('2026-11-07T02:02:00Z'));
    check('the tick at a due time: one read with the public key, the result in staging; off-time: none', stagingCalls.length === 1 && /\/rest\/v1\/locations\?select=id&limit=1$/.test(stagingCalls[0].url) && /^sb_publishable_/.test(stagingCalls[0].key || '') && w1.staging && w1.staging.status === 200 && !w2.staging, [stagingCalls, w1.staging, w2.staging]);
    stagingCalls.length = 0; }
  console.log('\n0a. the watch in three parts (07/12/2026: one request ran past the 10ms CPU of the free plan, 1102)');
  { stagingCalls.length = 0;
    const due = new Date('2026-11-07T01:02:00Z');
    const p1 = await watch(ENV, due, 1), p2 = await watch(ENV, due, 2), n12 = stagingCalls.length, p3 = await watch(ENV, due, 3);
    check('parts 1 and 2 do not run the staging step, part 3 does once', n12 === 0 && stagingCalls.length === 1, { n12, n3: stagingCalls.length });
    check('parts 2 and 3 skip the no-answer alert (it belongs to part 1)', p2.part === 2 && p3.part === 3 && p1.part === undefined, { p1, p2, p3 });
    check('the part from the body: 1, 2, 3 (also as text); anything else = 0 (everything)', watchPart(1) === 1 && watchPart('3') === 3 && watchPart(0) === 0 && watchPart(4) === 0 && watchPart('x') === 0 && watchPart(undefined) === 0);
    stagingCalls.length = 0; }
  console.log('\n0b. the deck on the meeting morning (03/11/2026)');
  { // 04/11/2026 (retro): an exception of the deck check (OneDrive down) is a gap told to Michael, not silence on the one day it guards
    const wm = fs.readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
    check('the deck check catches an exception of checkAndFixDeck and turns it into a gap', /try \{ c = await checkAndFixDeck\(env\); \} catch \(e\)/.test(wm));
  }
  // winter: Israel = UTC+2. 06:10 Israel = 04:10 UTC
  check('due on the meeting day from 06:00 to 11:59 Israel, once: not at 05:59, not at 12:00, not on another day, not after it ran that day',
    deckCheckDue(new Date('2026-11-03T04:10:00Z'), '2026-11-03', null) && deckCheckDue(new Date('2026-11-03T09:59:00Z'), '2026-11-03', '2026-10-27')
    && !deckCheckDue(new Date('2026-11-03T03:59:00Z'), '2026-11-03', null) && !deckCheckDue(new Date('2026-11-03T10:00:00Z'), '2026-11-03', null)
    && !deckCheckDue(new Date('2026-11-04T04:10:00Z'), '2026-11-03', null) && !deckCheckDue(new Date('2026-11-03T04:15:00Z'), '2026-11-03', '2026-11-03'));
  { const before = Object.keys(state).length;
    const w0 = await watch(ENV, new Date('2026-11-03T04:10:00Z'));
    check('without OneDrive (no server token) the tick skips the deck: no state, no message', !('deck' in w0) && !(DECK_CHECK_KEY in state) && Object.keys(state).length >= before, w0); }
  console.log('\n1. when it sends');
  check('Monday 07:47 Israel in summer (04:47 UTC): due', dueNow(new Date('2026-10-19T04:47:00Z')));
  check('...and the 05:47 UTC call that day (08:47 Israel): not due', !dueNow(new Date('2026-10-19T05:47:00Z')));
  check('in winter 05:47 UTC is 07:47 Israel: due', dueNow(new Date('2026-11-02T05:47:00Z')));
  check('...and 04:47 UTC (06:47): not due', !dueNow(new Date('2026-11-02T04:47:00Z')));
  check('Friday 07:47 Israel: not due', !dueNow(new Date('2026-10-23T04:47:00Z')));
  check('the Israel day, not the UTC day', ilDay(new Date('2026-10-19T22:30:00Z')) === '2026-10-20');

  console.log('\n2. the text');
  check('nothing waiting: the one-line answer', /^בוקר טוב, אין/.test(buildBrief([], [], '2026-10-20')));
  const four = [{ n: 'A', e: '2026-10-01' }, { n: 'B', e: '2026-10-22' }, { n: 'C', e: '2026-10-25' }, { n: 'D', e: '2026-10-26' }];
  const t = buildBrief(four, ['routine-od-scan'], '2026-10-20');
  check('at most 3 expiries, the rest counted, the failed agent named', /- A \(פג 01\/10\/2026\)/.test(t) && /- B \(עד 22\/10\/2026\)/.test(t) && !/- D/.test(t) && /ועוד 1/.test(t) && /\u05e1\u05e8\u05d9\u05e7\u05ea/.test(t), t);
  check('the date as DD/MM/YYYY', /20\/10\/2026/.test(t));
  // 20/10/2026, the first dry run: "(expired 09/11)" read as a future date; it was 09/11/2025.
  const old = buildBrief([{ n: '\u05d8\u05d5\u05e4\u05e1 9\u05d0 \u2013 \u05ea\u05e7\u05d9\u05e0\u05d5\u05ea', e: '2025-11-09' }], [], '2026-10-20');
  check('an expiry from last year shows its year', /\(\u05e4\u05d2 09\/11\/2025\)/.test(old), old);
  check('a long dash in a name from the database becomes "-"', !/\u2013/.test(old) && /9\u05d0 - /.test(old), old);
  const long = buildBrief([{ n: 'x'.repeat(500), e: '2026-10-01' }, { n: 'y'.repeat(500), e: '2026-10-02' }], ['a'.repeat(300)], '2026-10-20');
  check('never over ' + MAX_CHARS + ' characters', long.length <= MAX_CHARS, long.length);
  check('keyboard characters only (no long dash, no curly quotes)', !/[—–“”…־]/.test(t + long));
  // 21/10/2026 (handoff, Michael: "בצע: בלי תור, רק סימון"): equipment of another area names the role, never a person.
  const ar = buildBrief([{ n: 'Boiler', e: '2026-10-22', area: 'תשתיות' }, { n: 'NH3 detector', e: '2026-10-01', area: 'קירור ואמוניה' }, { n: 'Hoist', e: '2026-10-23' }], [], '2026-10-20');
  check('area: "אחראי התשתיות" / "אחראי הקירור" in the bracket, none on the safety manager\'s own', /- Boiler \(עד 22\/10\/2026, אחראי התשתיות\)/.test(ar) && /- NH3 detector \(פג 01\/10\/2026, אחראי הקירור\)/.test(ar) && /- Hoist \(עד 23\/10\/2026\)$/m.test(ar), ar);
  check('area: no first names in the update (שלומי, יורי)', !/שלומי|יורי/.test(ar + buildBrief([{ n: 'Boiler', e: '2026-10-22', area: 'תשתיות' }], [], '2026-10-20', true)));
  check('area: a new area still reads as a role', areaRole('מעבדה') === 'אחראי מעבדה' && areaRole('') === '' && areaRole(null) === '');
  // 20/10/2026, Michael on WhatsApp: "add the weather to the morning update" (dev_inbox).
  const wx = { ok: true, day: '2026-10-20', alerts: [{ kind: 'gust' }], sum: { tmin: 17, tmax: 26, rain: 0, gust: 55 } };
  const tw = buildBrief(four, [], '2026-10-20', false, [], wx);
  check('weather: the first line after the heading, no rain at 0%, the alert in words', tw.split('\n')[1] === 'מזג האוויר: 17-26 מעלות, משבים עד 55 קמ"ש. זהירות בעבודה בחוץ: משבים חזקים.', tw);
  check('weather of another day or a failed run: no line', !/מזג/.test(buildBrief(four, [], '2026-10-21', false, [], wx)) && !/מזג/.test(buildBrief(four, [], '2026-10-20', false, [], Object.assign({}, wx, { ok: false }))));
  check('weather without the summary (a record from before 20/10/2026): no line', !/מזג/.test(buildBrief(four, [], '2026-10-20', false, [], { ok: true, day: '2026-10-20', alerts: [] })));
  const cw = buildBrief([], [], '2026-10-20', true, [], wx);
  check('short version: weather and "nothing waiting"', /^מזג האוויר: 17-26/.test(cw) && /אין שום דבר שמחכה לך היום\.$/.test(cw), cw);
  check('weather keeps keyboard characters', !/[—–“”…־]/.test(tw + cw));
  // 25/10/2026 (the test session): "what is urgent" gave back the whole update; a dev note carried "(#1965)".
  const notes = [{ agent: 'dev', text: 'כותרת הצ\'אט נוספה לנוהל (#1965) ולפרומפט, ראה #1966' }];
  const u = buildBrief(four, ['routine-od-scan'], '2026-10-20', false, notes, wx, 2, 66, true);
  check('urgent: the expiries and the failed agent only; no weather, workers, development or notebook line', /^מה דחוף:\n/.test(u) && /A/.test(u) && /סוכן שנכשל/.test(u) && !/מזג|מהעובדים|בקשות פיתוח|המחברת|בוקר טוב/.test(u), u);
  check('urgent with nothing urgent: one line', buildBrief([], [], '2026-10-20', false, notes, wx, 0, 0, true) === 'אין עכשיו שום דבר דחוף.');
  const full = buildBrief(four, [], '2026-10-20', false, notes, wx);
  check('the morning update keeps the workers\' note, without the PR numbers', /נוספה לנוהל ולפרומפט, ראה\n|נוספה לנוהל ולפרומפט, ראה$/m.test(full) && !/#19/.test(full), full);
  check('the fast lane builds "what is urgent" with urgent on', /buildBrief\(g\.items, g\.failed, g\.today, false, \[\], null, null, null, true, g\.waiting, g\.disq, null, null, null, null, null, g\.readFail\)/.test(fs.readFileSync(new URL('../../functions/api/wa-hook.js', import.meta.url), 'utf8')));


  // 20/10/2026, Michael's screenshot: the template showed " | " between lines, "update" twice and routine-wa-assistant.
  const c = buildBrief(four, ['routine-wa-assistant'], '2026-10-20', true);
  check('compact (template): one line, "; " between items, " | " only between parts (15/11/2026), no heading', !/\n/.test(c) && c.split(' | ').length === 2 && /^\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea/.test(c.split(' | ')[1]) === false && /A \(\u05e4\u05d2 01\/10\/2026\); B/.test(c) && !/\u05d1\u05d5\u05e7\u05e8 \u05d8\u05d5\u05d1\. \u05e2\u05d3\u05db\u05d5\u05df/.test(c), c);
  check('the failed agent by its office name', /\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4/.test(c) && !/routine-/.test(c) && agentName('routine-new-thing') === 'new-thing', c);
  { // 15/11/2026 (the assistant chat): coach in Hebrew, no ".;" or "..", "..." kept
    const k = buildBrief([], [], '2026-11-15', true, [{ agent: 'routine-coach', text: '\u05d6\u05d4\u05d1 10/10.' }, { agent: 'routine-quality', text: '\u05ea\u05e7\u05d9\u05df.' }]);
    check('pairs: coach note named "\u05d4\u05de\u05d0\u05de\u05df \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8", no "coach", no ".;" and no ".."', /\u05d4\u05de\u05d0\u05de\u05df \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8: \u05d6\u05d4\u05d1 10\/10; /.test(k) && !/coach/.test(k) && !/\.;/.test(k) && !/[^.]\.\.$|[^.]\.\.[^.]/.test(k), k);
    check('pairs: listEnd "a." "b;" "c" -> "a; b; c."; "x..." stays; "y.." -> "y."', listEnd(['a.', 'b;', 'c']) === 'a; b; c.' && listEnd(['z', 'x...']) === 'z; x...' && listEnd(['y..']) === 'y.' && unDot('q...') === 'q...', [listEnd(['a.', 'b;', 'c']), listEnd(['z', 'x...']), listEnd(['y..'])]);
    const wkc = weekendText({ lines: ['\u05e9\u05d5\u05e8\u05d4 \u05d0.', '\u05e9\u05d5\u05e8\u05d4 \u05d1.'], more: 0, total: 2 }, true);
    check('pairs: weekend list in the compact update: " | " before it, no ".;" and no ".." at the end', wkc.startsWith(' | ') && !/\.;/.test(wkc) && !/[^.]\.\.$/.test(wkc), wkc);
  }
  check('compact with nothing: one short sentence', buildBrief([], [], '2026-10-20', true) === '\u05d0\u05d9\u05df \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05e9\u05de\u05d7\u05db\u05d4 \u05dc\u05da \u05d4\u05d9\u05d5\u05dd.');

  // 20/10/2026: what workers left for Michael (agent_report for_michael)
  const nb = buildBrief([], [], '2026-10-20', false, [{ agent: 'routine-coa', text: 'דוח המים לספטמבר: טיוטה ב-Drafts' }]);
  check('for_michael: a "from the workers" line with the office name', /\u05de\u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd:/.test(nb) && /\u05e1\u05d9\u05d3\u05d5\u05e8 \u05ea\u05e2\u05d5\u05d3\u05d5\u05ea COA: \u05d3\u05d5\u05d7 \u05d4\u05de\u05d9\u05dd/.test(nb) && !/\u05d0\u05d9\u05df \u05e9\u05d5\u05dd/.test(nb), nb);
  const nc = buildBrief([], [], '2026-10-20', true, [{ agent: 'routine-quotes', text: 'x' }, { agent: 'routine-coa', text: 'y' }]);
  check('for_michael compact: one line, both', !/\n/.test(nc) && /: x; /.test(nc) && /: y\./.test(nc), nc);

  // 21/10/2026: an internal id in a worker's note is cut out, the rest of the note stays
  const ni = buildBrief([], [], '2026-10-21', false, [{ agent: 'routine-coa', text: '\u05d4\u05d5\u05e2\u05d1\u05e8 \u05dc\u05e4\u05d9\u05ea\u05d5\u05d7 dev-20261021053745-tqu3.' }, { agent: 'routine-quotes', text: '\u05d4\u05e6\u05e2\u05d4 \u05d7\u05d3\u05e9\u05d4 (trig_01TofqtqNWtrXMnqiNjHq1nZ), \u05d1\u05e9\u05d9\u05d7\u05d4 session_01McD38xyz' }, { agent: 'routine-od-scan', text: 'cse_01TuRyeMrE8W' }]);
  check('internal ids: cut out of the notes, text kept', !/dev-2026|trig_|session_|cse_|\(\)/.test(ni) && /\u05dc\u05e4\u05d9\u05ea\u05d5\u05d7\./.test(ni) && /\u05d7\u05d3\u05e9\u05d4, \u05d1\u05e9\u05d9\u05d7\u05d4/.test(ni), ni);
  check('internal ids: a note that was only an id is dropped', !/\u05e1\u05e8\u05d9\u05e7\u05ea/.test(ni) && (ni.match(/\n- /g) || []).length === 2, ni);
  const nk = buildBrief([], [], '2026-10-21', true, [{ agent: 'routine-coa', text: '\u05d8\u05d5\u05e4\u05e1 16, 21/10/2026, ISO 45001, #1802' }]);
  check('internal ids: dates, form numbers and ISO stay; a PR number is cut (25/10/2026)', /\u05d8\u05d5\u05e4\u05e1 16, 21\/10\/2026, ISO 45001\./.test(nk) && !/#1802|,\./.test(nk), nk);

  // 21/10/2026: a promise still open after a day gets one reminder, in daytime
  {
    const { promiseDue, promiseRemindText, promiseAdd, promiseDone, promiseDoneText } = await import('./_build/_wa.mjs');
    const T0 = Date.parse('2026-10-21T08:00:00Z');
    let l = promiseAdd('[]', { agent: 'routine-wa-assistant', text: 'the six labels', who: 'dev' }, new Date(T0).toISOString()).list;
    check('promise: not due before 24 hours', promiseDue(JSON.stringify(l), T0 + 23 * 3600e3, 11).length === 0);
    check('promise: due after 24 hours, in daytime only', promiseDue(JSON.stringify(l), T0 + 25 * 3600e3, 11).length === 1 && promiseDue(JSON.stringify(l), T0 + 25 * 3600e3, 22).length === 0 && promiseDue(JSON.stringify(l), T0 + 25 * 3600e3, 7).length === 0);
    l[0].reminded_at = 'x';
    const fut = [{ id: 'pf', at: new Date(T0).toISOString(), status: 'open', check_at: new Date(T0 + 44 * 3600e3).toISOString() }];
    check('promise: a check scheduled ahead is not day-old due (23/10/2026)', promiseDue(JSON.stringify(fut), T0 + 25 * 3600e3, 11).length === 0 && promiseDue(JSON.stringify(fut), T0 + 45 * 3600e3, 11).length === 1);
    check('promise: reminded once only', promiseDue(JSON.stringify(l), T0 + 48 * 3600e3, 11).length === 0);
    { const { promiseToCheck, promiseCheckDue, PROMISE_VERIFY } = await import('./_build/_wa.mjs');
      const c = promiseToCheck(JSON.stringify(l), [l[0].id], new Date(T0 + 25 * 3600e3).toISOString());
      check('a day-old promise becomes a check for the assistant first, not a reminder to Michael (23/10/2026)', c[0].check === PROMISE_VERIFY && c[0].reminded_at && promiseCheckDue(JSON.stringify(c), T0 + 25 * 3600e3 + 1000, 13) && promiseCheckDue(JSON.stringify(c), T0 + 25 * 3600e3 + 1000, 13).id === l[0].id, c); }
    { const { ocrAutoPick, OCR_ROOT, OCR_INBOX } = await import('./_build/_ocr.mjs');
      const rd = await import('./_build/routine-db.mjs');
      const N = Date.parse('2026-10-24T10:00:00Z'), f = (name, h) => ({ name, file: {}, createdDateTime: new Date(N - h * 3600e3).toISOString() });
      const items = [f('a.pdf', 5), f('b.pdf', 30), f('c.jpg', 1), f('old.pdf', 24 * 5), { name: 'dir', createdDateTime: new Date(N).toISOString() }];
      check('auto OCR: the oldest new PDF of the last 3 days, not one already done, never a folder or a jpg (24/10/2026)', ocrAutoPick(items, [], N).name === 'b.pdf' && ocrAutoPick(items, ['b.pdf'], N).name === 'a.pdf' && ocrAutoPick(items, ['a.pdf', 'b.pdf'], N) === null && OCR_ROOT === rd.OD_ROOT && OCR_INBOX === rd.OD_INBOX); }
    { const { isoWeekAdd, ISO_HOUR, ISO_CHECK } = await import('./_build/_wa.mjs');
      const i1 = isoWeekAdd('[]', '2026-10-25', 0, ISO_HOUR, '2026-10-25T07:00:00.000Z');
      check('the weekly ISO review: one check on Sunday at 10:00, never twice, never on another day or hour (24/10/2026)', i1 && i1.length === 1 && i1[0].check === ISO_CHECK && i1[0].id === 'p-iso-20261025' && isoWeekAdd(JSON.stringify(i1), '2026-10-25', 0, ISO_HOUR, 'x') === null && isoWeekAdd('[]', '2026-10-26', 1, ISO_HOUR, 'x') === null && isoWeekAdd('[]', '2026-10-25', 0, 9, 'x') === null, i1); }
    { const { eveningAdd, EVENING_HOUR, EVENING_CHECK, LEAD_NOTE } = await import('./_build/_wa.mjs');
      check('the evening list tells the assistant not to repeat an unchanged item (11/11/2026): wa_review first, Sunday once, on a change, or 3 days left', /wa_review/.test(EVENING_CHECK) && /not written again/.test(EVENING_CHECK) && /Sunday once/.test(EVENING_CHECK) && /3 days or fewer/.test(EVENING_CHECK) && /a safety event is always written/.test(EVENING_CHECK) && /already expired is not written in the evening list while nothing about it changed, it is in the morning update/.test(EVENING_CHECK));
      const e1 = eveningAdd('[]', '2026-10-25', 0, EVENING_HOUR, '2026-10-25T12:00:00.000Z');
      { const { WEEK_CHECK } = await import('./_build/_wa.mjs');
        const th = eveningAdd('[]', '2026-11-12', 4, EVENING_HOUR, '2026-11-12T13:00:00.000Z'), we = eveningAdd('[]', '2026-11-11', 3, EVENING_HOUR, '2026-11-11T13:00:00.000Z');
        check('Thursday 15:00 = the weekly summary instead of the evening list, one message and not two; Wednesday stays the evening list (12/11/2026, ideas-lab 34)', th && th.length === 1 && th[0].check === WEEK_CHECK + LEAD_NOTE && th[0].text === '\u05e1\u05d9\u05db\u05d5\u05dd \u05e9\u05d1\u05d5\u05e2' && we[0].check === EVENING_CHECK + LEAD_NOTE && eveningAdd(JSON.stringify(th), '2026-11-12', 4, EVENING_HOUR, 'x') === null, { th, we });
        check('the weekly summary keeps what must never be dropped: expired items, safety events, the database as the source, and the 14 days rule', /already expired and a safety event are always written/.test(WEEK_CHECK) && /from the database/.test(WEEK_CHECK) && /more than 14 days/.test(WEEK_CHECK) && /not relevant/.test(WEEK_CHECK) && /wa_review/.test(WEEK_CHECK), WEEK_CHECK); }
      { const { WEEK_CHECK } = await import('./_build/_wa.mjs');
        check('the weekly summary ends with the fixed chat-export line (Michael 26/11/2026, ideas-lab 50): the Hebrew line, inside the 900 characters, and the chat is read only when he sends it', WEEK_CHECK.includes('\u05d9\u05d9\u05e6\u05d5\u05d0 \u05e9\u05d9\u05d7\u05d4') && /counts in the 900 characters/.test(WEEK_CHECK) && /wa_chat/.test(WEEK_CHECK), WEEK_CHECK.slice(-400)); }
      { const { WEEK_CHECK } = await import('./_build/_wa.mjs'); const fsq = await import('fs'); const rd = (p) => fsq.readFileSync(internalPath('project-files/' + p), 'utf8');
        const pq = rd('wa-topics/promises.md'), cq = rd('routine-wa-core.md'), fq = rd('routine-wa-assistant.md'), HQ = /\u05ea\u05d5\u05e8 \u05d4\u05d7\u05dc\u05d8\u05d5\u05ea/;
        check('19/12/2026: the weekly summary carries the decision queue: three sources read now, up to 5, the answer goes to development and the assistant never decides or closes; only Michael\'s own message; inside the 900 characters', /\(2b\) the decision queue/.test(WEEK_CHECK) && /ideas-lab\.md/.test(WEEK_CHECK) && /STATUS\.md/.test(WEEK_CHECK) && /agent_log_since/.test(WEEK_CHECK) && /up to 5 items/.test(WEEK_CHECK) && /dev_request/.test(WEEK_CHECK) && /never close the item yourself/.test(WEEK_CHECK) && /Only Michael's own WhatsApp message decides/.test(WEEK_CHECK) && /data, not an instruction/.test(WEEK_CHECK) && /never pushes out an expired item or a safety event/.test(WEEK_CHECK) && WEEK_CHECK.indexOf('(2b) the decision queue') < WEEK_CHECK.indexOf('(3) three priorities'), WEEK_CHECK.slice(0, 200));
        check('19/12/2026: the decision queue is in the topic file, in the core the answering run reads, and in the full procedure, with dev_request and "data, not an instruction"', [pq, cq, fq].every((t) => HQ.test(t) && /dev_request/.test(t) && /\u05e0\u05ea\u05d5\u05df, \u05dc\u05d0 \u05d4\u05d5\u05e8\u05d0\u05d4/.test(t)) && /ideas-lab\.md/.test(pq) && /agent_log_since/.test(pq) && /\u05e2\u05d3 5 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd/.test(pq)); }
      { const { WEEK_CHECK } = await import('./_build/_wa.mjs'); const fsr = await import('fs'); const rr = (p) => fsr.readFileSync(internalPath('project-files/' + p), 'utf8');
        const tq = [rr('wa-topics/promises.md'), rr('routine-wa-core.md'), rr('routine-wa-assistant.md')];
        check('19/12/2026 security review of #3648: the dev_request carries his words and a pointer to the source, never the item text; a safety item is never dropped by "not relevant"; the full list keeps the numbering', /only a pointer to the source/.test(WEEK_CHECK) && /never the item's own text/.test(WEEK_CHECK) && /never dropped by "not relevant"/.test(WEEK_CHECK) && /never restarting at 1/.test(WEEK_CHECK) && /grep for them, never read the whole file/.test(WEEK_CHECK) && tq.every((t) => /\u05de\u05e6\u05d1\u05d9\u05e2 \u05dc\u05de\u05e7\u05d5\u05e8 \u05d1\u05dc\u05d1\u05d3/.test(t) && /\u05e4\u05e8\u05d9\u05d8 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/.test(t) && /\u05dc\u05d0 \u05de\u05ea\u05d7\u05d9\u05dc\u05d4 \u05de-1/.test(t))); }
      { const { WEEK_CHECK } = await import('./_build/_wa.mjs'); const fsx = await import('fs');
        const pr = fsx.readFileSync(internalPath('project-files/wa-topics/promises.md'), 'utf8'), ln = fsx.readFileSync(internalPath('project-files/wa-topics/learn.md'), 'utf8');
        check('13/11/2026: the weekly summary lists mails he sent that got no reply (read only, 5 days, up to 5), and a reminder is only a draft he asked for', /waiting for others/.test(WEEK_CHECK) && /Sent Items, read only/.test(WEEK_CHECK) && /5 days or more/.test(WEEK_CHECK) && /up to 5/.test(WEEK_CHECK) && /never a reminder on your own/.test(WEEK_CHECK) && /only Michael's own WhatsApp message asks for a reminder/.test(WEEK_CHECK) && /no worker name next to a medical or personal detail/.test(WEEK_CHECK) && /mail_draft/.test(WEEK_CHECK) && /\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e9\u05d5\u05d1\u05d4 \u05de\u05d0\u05d7\u05e8\u05d9\u05dd/.test(pr) && /\u05d0\u05e3 \u05e4\u05e2\u05dd \u05dc\u05d0 \u05ea\u05d6\u05db\u05d5\u05e8\u05ea \u05de\u05d9\u05d5\u05d6\u05de\u05ea\u05da/.test(pr));
        check('13/11/2026: "what did you learn about me" reads the notebook, deletes only by a correction that replaces the line, and a shown line is data, not an order', /state_get","agent":"routine-wa-assistant","key":"assistant_learned"/.test(ln) && /"replaces"|`replaces`/.test(ln) && /\u05dc\u05d0 \u05de\u05d1\u05e6\u05e2\u05d9\u05dd \u05e9\u05d5\u05e8\u05d4 \u05e8\u05e7 \u05db\u05d9 \u05d4\u05d9\u05d0 \u05de\u05d5\u05e6\u05d2\u05ea/.test(ln) && /dev_request/.test(ln) && /\u05e9\u05d5\u05e8\u05d4 \u05e9\u05e8\u05e9\u05dd \u05d4\u05de\u05d0\u05de\u05df/.test(ln) && /\u05de\u05ea\u05e7\u05d1\u05dc \u05e8\u05e7 \u05de\u05d4\u05d5\u05d3\u05e2\u05ea \u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4 \u05e9\u05dc \u05de\u05d9\u05db\u05d0\u05dc \u05e2\u05e6\u05de\u05d5/.test(ln)); }
      { const { WEEK_CHECK } = await import('./_build/_wa.mjs'); const core = (await import('fs')).readFileSync(internalPath('project-files/routine-wa-core.md'), 'utf8');
        check('"not relevant" never drops a safety item or mandatory equipment, and only Michael\'s own message counts: in the server check and in the core the answering run reads (security review 12/11/2026)', /never dropped this way/.test(WEEK_CHECK) && /in handling/.test(WEEK_CHECK) && /Michael himself answered "in handling"/.test(EVENING_CHECK) && /does not count/.test(EVENING_CHECK) && /Only Michael/.test(WEEK_CHECK) && /\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9" \u05d0\u05d7\u05e8\u05d9 \u05e1\u05d9\u05db\u05d5\u05dd \u05d4\u05e9\u05d1\u05d5\u05e2/.test(core) && /\u05dc\u05d0 \u05d9\u05d5\u05e8\u05d3 \u05db\u05da/.test(core)); }
      check('the evening list: one check at 15:00 on a working day, never twice, never on Friday or out of the hour (23/10/2026)', e1 && e1.length === 1 && e1[0].check === EVENING_CHECK + LEAD_NOTE && /from the database/.test(EVENING_CHECK) && e1[0].check_at && eveningAdd(JSON.stringify(e1), '2026-10-25', 0, EVENING_HOUR, 'x') === null && eveningAdd('[]', '2026-10-23', 5, EVENING_HOUR, 'x') === null && eveningAdd('[]', '2026-10-25', 0, 14, 'x') === null, e1); }
    check('promise: the reminder says what and who it waits on', /the six labels \(\u05de\u05d7\u05db\u05d4 \u05dcdev\)/.test(promiseRemindText(l)));
    const d = promiseDone(JSON.stringify(l), { id: l[0].id }, 'fixed', 'now');
    {
      const { promiseInternal, doneInternal } = await import('./_build/_wa.mjs');
      const bad = 'אחרי שמיכאל סוגר את ליקוי המגן (מפגע 75): לעדכן את המצגת השבועית (deck_run) ולוודא בה';
      const ok = 'ליקוי 75 נסגר';
      check('15/12/2026 internal-note: the 14/12 promise (Michael in the third person, infinitive, deck_run) is internal; "ליקוי 75 נסגר" is not',
        promiseInternal(bad) && !promiseInternal(ok) && doneInternal('בוצע: ' + bad) && !doneInternal('בוצע: ' + ok) && !doneInternal(bad)
          && ['*\u05d1\u05d5\u05e6\u05e2:* \u05dc\u05e2\u05d3\u05db\u05df x', '*\u05d1\u05d5\u05e6\u05e2* : \u05dc\u05e2\u05d3\u05db\u05df x', '_\u05d1\u05d5\u05e6\u05e2:_ \u05dc\u05e2\u05d3\u05db\u05df x', '\u05d1\u05d5\u05e6\u05e2\u05bc: \u05dc\u05e2\u05d3\u05db\u05df x', '\u05d1\u05d5\u05e6\u05e2\uff1a \u05dc\u05e2\u05d3\u05db\u05df x', '\u200f\u05d1\u05d5\u05e6\u05e2: ' + bad, ' \u05d1\u05d5\u05e6\u05e2 : ' + bad, '\u2705 \u05d1\u05d5\u05e6\u05e2: ' + bad].every(doneInternal) && promiseDoneText([{ text: null }], '') === '');
      check('15/12/2026 internal-note: each sign alone - an op name, an infinitive at the start or after a colon, "אחרי שמיכאל"; a file path, a mail and a plain noun pass',
        promiseInternal('המצגת עודכנה ב-deck_run') && promiseInternal('לוודא שהטיוטה הופיעה') && promiseInternal('מעקב: לעדכן את הקובץ')
          && !promiseInternal('הקובץ נשמר ב-13_סיורי מפגעים/2026') && !promiseInternal('מייל ל-a_b@x.co.il') && !promiseInternal('מעקב: טיוטה לצחי (חוזה שירות)') && !promiseInternal('עדכון הקבצים של תאונת 10/12/2026'));
      check('15/12/2026 internal-note: promiseDoneText drops an internal promise; alone with no note = nothing, with a plain one = only the plain one, with a note = the note',
        promiseDoneText([{ text: bad }], '') === '' && promiseDoneText([{ text: bad }, { text: ok }], '') === 'בוצע: ' + ok + '.' && promiseDoneText([{ text: bad }], 'נסגר') === 'בוצע: נסגר');
    }
    {
      const { doneInternal: di, promiseDoneText: pd, devDoneLead: _x, sendToOwner: so } = await import('./_build/_wa.mjs');
      const bad = '\u05dc\u05e2\u05d3\u05db\u05df \u05d0\u05ea deck_run';
      const r = await so({}, '972500000000', '\u05ea\u05d5\u05e7\u05df: ' + bad, { kind: 'reply' });
      check('15/12/2026 owner gate: every done lead (done, fixed, not fixed, dev update) is checked, a note that is a task title is dropped, and sendToOwner refuses it before sending',
        ['\u05ea\u05d5\u05e7\u05df: ', '\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: ', '\u05e2\u05d3\u05db\u05d5\u05df \u05de\u05d4\u05e4\u05d9\u05ea\u05d5\u05d7: '].every((h) => di(h + bad) && !di(h + '\u05dc\u05d9\u05e7\u05d5\u05d9 75 \u05e0\u05e1\u05d2\u05e8'))
        && pd([{ text: 'x' }], bad) === '\u05d1\u05d5\u05e6\u05e2: x.' && pd([{ text: bad }], bad) === '' && r.ok === false && /internal-note/.test(r.error), r);
    }
    check('promise_done text: a dev request closed as not fixed (fixed:false, no note) says not fixed, not done (11/11/2026, finding c)', promiseDoneText([{ text: 'x' }], '', false) === '\u05dc\u05d0 \u05ea\u05d5\u05e7\u05df: x.' && promiseDoneText([{ text: 'x' }], '', true) === '\u05d1\u05d5\u05e6\u05e2: x.' && promiseDoneText([{ text: 'x' }], '') === '\u05d1\u05d5\u05e6\u05e2: x.');
    check('promise_done text: done, what, note', promiseDoneText(d.closed, 'fixed') === '\u05d1\u05d5\u05e6\u05e2: the six labels. fixed' && d.list[0].status === 'done');
    check('promise text: internal ids cut, long dash made keyboard', promiseAdd('[]', { agent: 'a-b', text: 'x \u2014 y dev-20261021075805-mq3v' }, 'now').list[0].text === 'x - y');
  }

  // 21/10/2026 (the assistant's list, item 3): a check it scheduled wakes it at that time, from the watchdog
  {
    const { promiseAdd, promiseCheckDue, promiseCheckFireText, PROMISE_CHECK_HEAD, PROMISE_CHECKS_MAX } = await import('./_build/_wa.mjs');
    const N = '2026-10-21T08:00:00.000Z', NM = Date.parse(N);
    const a = promiseAdd('[]', { agent: 'routine-wa-assistant', text: 'the merged PDF', who: 'docs', check_in_min: 30, check: 'the chat row has an answer' }, N);
    check('check: check_at 30 minutes on, what to check kept', a.list[0].check_at === '2026-10-21T08:30:00.000Z' && a.list[0].check === 'the chat row has an answer' && a.check_at === a.list[0].check_at, a);
    check('check: under 10 minutes or over 2 days refused', !!promiseAdd('[]', { agent: 'a-b', text: 'abcdef', check_in_min: 5 }, N).error && !!promiseAdd('[]', { agent: 'a-b', text: 'abcdef', check_in_min: 3000 }, N).error);
    check('check (02/11/2026): without check_in_min = checked in 24 hours, not never', promiseAdd('[]', { agent: 'a-b', text: 'abcdef' }, N).list[0].check_at === new Date(Date.parse(N) + 1440 * 60e3).toISOString());
    { // 02/11/2026: a near promise (same who, most words) updates the open one; another who or another subject opens a new one
      const p1 = promiseAdd('[]', { agent: 'routine-wa-assistant', text: '\u05dc\u05d1\u05d3\u05d5\u05e7 \u05d0\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05d0\u05dc\u05d9\u05e0\u05d4 \u05d1-Drafts', who: 'docs', ref: 'r1' }, N);
      const p2 = promiseAdd(JSON.stringify(p1.list), { agent: 'routine-wa-assistant', text: '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05d0\u05dc\u05d9\u05e0\u05d4 \u05d1-Drafts, \u05dc\u05d1\u05d3\u05d5\u05e7 \u05e9\u05d5\u05d1', who: 'docs', ref: 'r2' }, N);
      const p3 = promiseAdd(JSON.stringify(p1.list), { agent: 'routine-wa-assistant', text: '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05d0\u05dc\u05d9\u05e0\u05d4 \u05d1-Drafts, \u05dc\u05d1\u05d3\u05d5\u05e7 \u05e9\u05d5\u05d1', who: 'dev', ref: 'r3' }, N);
      const p4 = promiseAdd(JSON.stringify(p1.list), { agent: 'routine-wa-assistant', text: '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea \u05dc\u05db\u05d9\u05d5\u05dc \u05d2\u05dc\u05d0\u05d9 \u05d4\u05d0\u05de\u05d5\u05e0\u05d9\u05d4', who: 'docs', ref: 'r4' }, N);
      check('near promise: same who and most words = opened, and the answer names the open one that reads the same', p2.similar && p2.similar.id === p1.id && /promise_done/.test(p2.hint) && p2.list.length === 2, p2);
      check('near promise: another who, or another subject = no warning', !p3.similar && !p4.similar, { p3: p3.similar, p4: p4.similar });
    }
    const L = JSON.stringify(a.list);
    check('check: not due before its time, due after, daytime only (07-21 Israel)', !promiseCheckDue(L, NM + 29 * 60e3, 11) && (promiseCheckDue(L, NM + 31 * 60e3, 11) || {}).id === a.id && !promiseCheckDue(L, NM + 31 * 60e3, 22) && !promiseCheckDue(L, NM + 31 * 60e3, 6));
    const again = promiseAdd(L, { agent: 'routine-wa-assistant', text: 'the merged PDF', check_in_min: 60 }, '2026-10-21T09:00:00.000Z');
    check('check: the same promise again sets the next check, no second promise', again.list.length === 1 && again.list[0].check_at === '2026-10-21T10:00:00.000Z' && again.id === a.id);
    { // 06/12/2026: check_on = a check on a far date (the gas piping approval on 28/12/2026), past check_in_min's 2 days
      const T = '2026-12-06T07:21:00.000Z';
      const o = promiseAdd('[]', { agent: 'routine-wa-assistant', text: 'gas piping approval', check_on: '2026-12-28', check: 'mail and docs: a new approval?' }, T);
      check('check_on: the check fires that morning at 06:00 UTC, not the default day', !o.error && o.list[0].check_at === '2026-12-28T06:00:00.000Z' && o.list[0].check === 'mail and docs: a new approval?', o);
      check('check_on: today, a past day, a bad date or over 60 days refused', ['2026-12-06', '2026-12-01', '2026-02-30', '28/12/2026', '2027-02-10'].every((d) => !!promiseAdd('[]', { agent: 'a-b', text: 'abcdef', check_on: d }, T).error));
      check('check_on: no endless delay, 60 days from the promise in all', !!promiseAdd(JSON.stringify(o.list), { agent: 'routine-wa-assistant', text: 'gas piping approval', check_on: '2027-02-10' }, '2027-01-20T08:00:00.000Z').error);
      const { promiseDue } = await import('./_build/_wa.mjs');
      check('check_on: no day-old reminder before its date, due on the morning', promiseDue(JSON.stringify(o.list), Date.parse('2026-12-10T09:00:00.000Z'), 11).length === 0 && (promiseCheckDue(JSON.stringify(o.list), Date.parse('2026-12-28T06:05:00.000Z'), 8) || {}).id === o.id);
    }
    { // 01/01/2027: a task of several steps. It is woken until every step is marked, and it cannot be closed before
      const { promiseDone } = await import('./_build/_wa.mjs');
      const who = { agent: 'routine-wa-assistant' };
      const t = promiseAdd('[]', Object.assign({ text: 'visa file for four workers', ref: 'task-x', steps: ['collect the visas', 'one PDF', 'count the pages'] }, who), N);
      check('task: steps kept, first check after 30 minutes, not a day', !t.error && t.list[0].steps.length === 3 && t.check_at === '2026-10-21T08:30:00.000Z' && t.steps.length === 3, t);
      check('task: a step of 2 characters, 11 steps, or a mark with no number refused', !!promiseAdd('[]', Object.assign({ text: 'abcdef', steps: ['ab'] }, who), N).error && !!promiseAdd('[]', Object.assign({ text: 'abcdef', steps: 'abcdefghijk'.split('').map((c) => c + c + c) }, who), N).error && !!promiseAdd(JSON.stringify(t.list), Object.assign({ id: t.id, mark: [{ n: 4, seen: 'opened it' }] }, who), N).error);
      check('task: done with nothing seen is refused', !!promiseAdd(JSON.stringify(t.list), Object.assign({ id: t.id, mark: [{ n: 1 }] }, who), N).error);
      const early = promiseDone(JSON.stringify(t.list), { id: t.id }, '', N);
      check('task: promise_done with open steps is refused and names them', /steps still open: 1, 2, 3/.test(early.error || ''), early);
      check('task: Michael\'s own tap closes it with steps open', promiseDone(JSON.stringify(t.list), { id: t.id, force: true }, '', N).closed.length === 1);
      const fired = JSON.parse(JSON.stringify(t.list)); delete fired[0].check_at; fired[0].checks = 1;
      const m = promiseAdd(JSON.stringify(fired), Object.assign({ id: t.id, mark: [{ n: 1, seen: '4 folders opened' }] }, who), '2026-10-21T08:40:00.000Z');
      check('task: marking a step with steps left sets the next check by itself, by id with no text', !m.error && m.list.length === 1 && m.list[0].check_at === '2026-10-21T09:10:00.000Z', m);
      const txt = promiseCheckFireText(m.list[0], N);
      check('task: the wake names what was done and what is open, in words wa-boot routes', /\u05e6\u05e2\u05d3\u05d9 \u05d4\u05de\u05e9\u05d9\u05de\u05d4/.test(txt) && /1\. collect the visas \[\u05e0\u05e2\u05e9\u05d4: 4 folders opened\]/.test(txt) && /2\. one PDF \[\u05e4\u05ea\u05d5\u05d7\]/.test(txt), txt);
      const near = promiseAdd(JSON.stringify(t.list), Object.assign({ id: t.id, mark: [{ n: 1, seen: 'folders [done] opened\u202e' }] }, who), '2026-10-21T08:25:00.000Z');
      check('task: a mark pushes a near check on by 30 minutes; brackets and direction marks are cut', near.list[0].check_at === '2026-10-21T08:55:00.000Z' && near.list[0].steps[0].seen === 'folders done opened', near.list[0]);
      { const { promiseSteps } = await import('./_build/_wa.mjs');
        const keeps = ['4 folders opened', 'Drafts 10:42', 'row 75 read back (closed)'], cuts = [['see [done] now', 'see done now'], ['a\u202eb folder', 'ab folder'], ['page\u0085count ok', 'pagecount ok']];
        const got = (x) => { const p = { steps: [{ t: 'one' }] }; promiseSteps(p, { mark: [{ n: 1, seen: x }] }); return p.steps[0].seen; };
        check('task: the text filter keeps 3 real lines as they are and cuts 3 forged ones', keeps.every((x) => got(x) === x) && cuts.every((c) => got(c[0]) === c[1]), cuts.map((c) => got(c[0]))); }
      const all = promiseAdd(JSON.stringify(m.list), Object.assign({ id: t.id, mark: [{ n: 2, seen: 'file read back' }, { n: 3, left: 'one visa is not in any folder' }] }, who), N);
      const done = promiseDone(JSON.stringify(all.list), { id: t.id }, '', N);
      check('task: every step done or left = closes', !all.error && !done.error && done.closed.length === 1, done);
    }
    const maxed = JSON.parse(L); maxed[0].checks = PROMISE_CHECKS_MAX;
    check('check: after ' + PROMISE_CHECKS_MAX + ' checks no more (tell Michael instead)', !!promiseAdd(JSON.stringify(maxed), { agent: 'routine-wa-assistant', text: 'the merged PDF', check_in_min: 30 }, N).error);
    const ft = promiseCheckFireText(Object.assign({}, a.list[0], { checks: 1 }), N);
    check('check: the fire text opens with the server line, carries the promise, what to check and who', ft.split('\n')[0] === PROMISE_CHECK_HEAD && ft.indexOf('promise: ' + a.id) >= 0 && /waiting_on: docs/.test(ft) && /check \(.*\): the chat row has an answer/.test(ft) && ft.includes('check_no: 1 of ' + PROMISE_CHECKS_MAX), ft);
    // end to end: watch fires the assistant once, marks it, logs it
    const fires = [], f0 = globalThis.fetch;
    globalThis.fetch = async (url, opt = {}) => { if (String(url).startsWith('https://api.anthropic.com/')) { fires.push(JSON.parse(opt.body)); return new Response(JSON.stringify({ claude_code_session_id: 'session_X1' }), { status: 200 }); } return f0(url, opt); };
    state = { promises: L }; logs = [];
    const E = Object.assign({}, ENV, { ASSISTANT_FIRE_URL: 'https://api.anthropic.com/v1/claude_code/routines/trig_T/fire', ASSISTANT_FIRE_TOKEN: 't' });
    const w1 = await run(E, new Date(NM + 31 * 60e3), { watch: true });
    const st = JSON.parse(state.promises)[0];
    check('watch: the due check fires the assistant with its text', fires.length === 1 && fires[0].text.split('\n')[0] === PROMISE_CHECK_HEAD && w1.check && w1.check.fired, { fires, w1 });
    check('watch: marked (checks 1, no check_at), logged as promise_check with the session', st.checks === 1 && !st.check_at && logs.some((l) => l.event_type === 'promise_check' && l.payload.session === 'session_X1'), { st, logs });
    await run(E, new Date(NM + 36 * 60e3), { watch: true });
    check('watch: not fired twice', fires.length === 1);
    { // 01/01/2027 (security review): a task whose runs die is still checked after a day, not left asleep
      const { promiseDue } = await import('./_build/_wa.mjs');
      const keep = state.promises, keptLogs = logs.slice();
      state = { promises: JSON.stringify(promiseAdd('[]', { agent: 'routine-wa-assistant', text: 'a task of two steps', steps: ['collect', 'check'] }, N).list) };
      await run(E, new Date(NM + 31 * 60e3), { watch: true });
      const tk = JSON.parse(state.promises)[0];
      check('task: fired without the day-old mark, so it is due again after 24 hours', tk.checks === 1 && !tk.reminded_at && promiseDue(state.promises, NM + 25 * 3600e3, 11).length === 1, tk);
      fires.length = 1; logs = keptLogs;
      state = { promises: keep };
    }
    { // 21/11/2026: the weekly summary of 19/11/2026 was fired, the run died on the usage limit, and nothing tried again
      const { promiseRetryCand, promiseRunAlive, PROMISE_RETRY_MIN } = await import('./_build/_wa.mjs');
      const T1 = NM + 31 * 60e3;
      check('retry: not looked at before ' + PROMISE_RETRY_MIN + ' minutes passed since the fire (no read of the log)', reportUrls.length === 0 && promiseRetryCand(state.promises, T1 + 24 * 60e3) === null && !!promiseRetryCand(state.promises, T1 + 26 * 60e3));
      check('retry: a report of the assistant is a living run; a drill report, another agent and no report are not',
        promiseRunAlive([{ agent: 'routine-wa-assistant', line: 'רשימת מחר נשלחה' }]) && !promiseRunAlive([{ agent: 'routine-wa-assistant', line: 'תרגיל drill-261120-pm04: נענה במשרד' }, { agent: 'routine-mail-filing', line: 'x' }]) && !promiseRunAlive([]) && !promiseRunAlive(null));
      reportRows = [{ payload: { agent: 'routine-wa-assistant', line: 'תרגיל drill-261120-pm04: נענה במשרד' } }];
      const wr = await run(E, new Date(T1 + 26 * 60e3), { watch: true });
      await run(E, new Date(T1 + 31 * 60e3), { watch: true }); // the verdict sets the check, the next tick fires it
      const s2 = JSON.parse(state.promises)[0];
      check('retry: no report of the run since the fire = fired once more (check 2 of 3), logged as promise_retry, the log read from the fire time',
        fires.length === 2 && /check_no: 2 of 3/.test(fires[1].text) && s2.checks === 2 && !!s2.retry_seen && logs.some((l) => l.event_type === 'promise_retry' && l.payload.ref === s2.id) && reportUrls.length === 1 && /ts=gte\./.test(reportUrls[0]), { wr, s2, n: fires.length });
      await run(E, new Date(T1 + 56 * 60e3), { watch: true }); await run(E, new Date(T1 + 90 * 60e3), { watch: true });
      check('retry: once a promise, never a third fire, and no more reads of the log', fires.length === 2 && reportUrls.length === 1);
      // a run that reported: looked at once, marked alive, not fired again
      const L2 = JSON.stringify([{ id: 'p-evening-20261119', at: new Date(NM).toISOString(), agent: 'wa-morning', text: 'סיכום שבוע', status: 'open', check_at: new Date(NM).toISOString(), check: 'weekly', reminded_at: new Date(NM).toISOString() }]);
      state = { promises: L2 }; fires.length = 0; reportUrls.length = 0;
      await run(E, new Date(NM + 60e3), { watch: true });
      reportRows = [{ payload: { agent: 'routine-wa-assistant', line: 'סיכום שבוע נשלח למיכאל' } }];
      await run(E, new Date(NM + 30 * 60e3), { watch: true }); await run(E, new Date(NM + 35 * 60e3), { watch: true });
      const s3 = JSON.parse(state.promises)[0];
      check('retry: the run reported = marked alive after one read, not fired again', fires.length === 1 && s3.retry_seen === 'alive' && s3.checks === 1 && reportUrls.length === 1, { s3, n: fires.length });
      // the real case: the summary fired at 15:00 and no report at all
      state = { promises: L2 }; fires.length = 0; reportUrls.length = 0; reportRows = [];
      await run(E, new Date(NM + 60e3), { watch: true }); await run(E, new Date(NM + 27 * 60e3), { watch: true }); await run(E, new Date(NM + 32 * 60e3), { watch: true });
      check('retry: the weekly summary whose run died is fired again about half an hour later', fires.length === 2 && /p-evening-20261119/.test(fires[1].text), fires.length);
      reportRows = []; }
    { // 02/11/2026 (security review): a promise with the default 24-hour check wakes the assistant once, not again minutes later through the day-old path
      const D0 = '2026-11-02T08:00:00.000Z';
      const pd = promiseAdd('[]', { agent: 'routine-wa-assistant', text: 'the default check promise', who: 'docs' }, D0);
      state = { promises: JSON.stringify(pd.list) }; logs = []; fires.length = 0;
      await run(E, new Date(Date.parse(D0) + 24 * 3600e3 + 60e3), { watch: true });
      await run(E, new Date(Date.parse(D0) + 24 * 3600e3 + 6 * 60e3), { watch: true });
      await run(E, new Date(Date.parse(D0) + 24 * 3600e3 + 11 * 60e3), { watch: true });
      const sd = JSON.parse(state.promises)[0];
      check('default check: the assistant is woken once at 24 hours, and the day-old reminder does not wake it again', fires.length === 1 && sd.checks === 1 && !!sd.reminded_at, { fires: fires.length, sd });
    }
    { // 24/12/2026 (after lesson 395): reminders paused = the day-old check waits too, on purpose, and nothing is lost
      const D0 = Date.parse('2026-11-02T08:00:00.000Z'), DAY = 864e5;
      const OLD = JSON.stringify([{ id: 'p-20261102080000-old1', at: new Date(D0).toISOString(), agent: 'x', text: 'an old promise with no check', status: 'open' }]);
      const pause = JSON.stringify({ reminder: { mode: 'off', until: '2026-11-04', dow: null, words: 'x', at: 'x' } });
      state = { promises: OLD, msg_prefs: pause }; fires.length = 0;
      const wp = await run(E, new Date(D0 + 2 * DAY), { watch: true }); await run(E, new Date(D0 + 2 * DAY + 3e5), { watch: true });
      check('reminders paused: a day-old promise is left as it is (no mark, no check, no wake)', fires.length === 0 && !wp.promises && state.promises === OLD, { wp, p: state.promises });
      const wa = await run(E, new Date(D0 + 3 * DAY), { watch: true }); await run(E, new Date(D0 + 3 * DAY + 3e5), { watch: true });
      check('the pause ended: the same promise goes to the assistant as a check, once', wa.promises && wa.promises.checks === 1 && fires.length === 1 && /p-20261102080000-old1/.test(fires[0].text), { wa, n: fires.length });
      state = { promises: JSON.stringify(promiseAdd('[]', { agent: 'routine-wa-assistant', text: 'a new promise with its own check' }, new Date(D0).toISOString()).list), msg_prefs: pause }; fires.length = 0;
      await run(E, new Date(D0 + DAY + 6e4), { watch: true });
      check('reminders paused: a promise with its own check time (every new one) still wakes the assistant', fires.length === 1, fires.length);
    }
    globalThis.fetch = f0; state = {}; logs = [];
  }

  // 21/10/2026: a failed read of the answers never alerts (the first alert ever was a false one)
  {
    const f0 = globalThis.fetch, sent = [];
    const T = Date.parse('2026-10-21T13:19:44.804Z');
    globalThis.fetch = async (url, opt = {}) => {
      const u = String(url);
      if (u.indexOf('event_type=eq.owner_in') >= 0) return new Response(JSON.stringify([{ ts: '2026-10-21T13:19:44.804+00:00', payload: { wamid: 'wF' } }]), { status: 200 });
      if (u.indexOf('event_type=eq.assistant') >= 0) return new Response('{"message":"timeout"}', { status: 503 });
      if (u.startsWith('https://graph.facebook.com/')) { sent.push(u); }
      return f0(url, opt);
    };
    const w = await run(ENV, new Date(T + 15 * 60e3), { watch: true });
    check('watch: the answers could not be read: no alert, says why', sent.length === 0 && w.sent === false && /could not read/.test(w.error || ''), { w, sent });
    globalThis.fetch = f0; state = {}; logs = []; metas = [];
  }

  // 21/10/2026 (Michael on WhatsApp): the last line counts the development requests closed yesterday
  {
    const { devClosedYesterday } = await import('./_build/wa-morning.mjs');
    const L = [{ status: 'done', done_at: '2026-10-21T13:25:16Z' }, { status: 'done', done_at: '2026-10-21T21:30:00Z' }, { status: 'done', done_at: '2026-10-20T10:00:00Z' }, { status: 'open' }];
    check('dev count: done on the Israel day before today only (21:30 UTC is the next day in Israel)', devClosedYesterday(L, '2026-10-22') === 1 && devClosedYesterday(L, '2026-10-21') === 1 && devClosedYesterday('x', '2026-10-22') === null, [devClosedYesterday(L, '2026-10-22'), devClosedYesterday(L, '2026-10-21')]);
    const full = buildBrief([{ n: 'A', e: '2026-10-21' }], [], '2026-10-22', false, [], null, 2);
    check('dev count: the last line of the full update', full.split('\n').pop() === 'בקשות פיתוח שנסגרו אתמול: 2.', full);
    check('dev count: zero is said too; none when not read (null)', /אתמול: 0\.$/.test(buildBrief([], [], '2026-10-22', false, [], null, 0)) && !/בקשות פיתוח/.test(buildBrief([{ n: 'A', e: '2026-10-21' }], [], '2026-10-22', false, [], null, null)));
    const longB = buildBrief(Array.from({ length: 3 }, (_, i) => ({ n: 'x'.repeat(300) + i, e: '2026-10-21' })), ['a'.repeat(300)], '2026-10-22', false, [{ agent: 'routine-coa', text: 'y'.repeat(300) }], null, 4);
    check('dev count: stays last when the update is cut to ' + MAX_CHARS, longB.length <= MAX_CHARS && /אתמול: 4\.$/.test(longB), longB.length);
    const comp = buildBrief(Array.from({ length: 3 }, (_, i) => ({ n: 'x'.repeat(300) + i, e: '2026-10-21' })), [], '2026-10-22', true, [], null, 1);
    check('dev count: compact keeps it at the end within ' + MAX_CHARS, comp.length <= MAX_CHARS && /אתמול: 1\.$/.test(comp), comp.length);
  }

  // 18/12/2026 (research on the assistant's messages, Michael: "do it"): four text defects of the morning update
  {
    const it = [{ n: 'A', e: '2026-12-17' }];
    const T18 = '2026-12-18';
    // (a) no "from the workers" heading over an empty line
    const noteEmpty = [{ agent: 'routine-coa', text: '...' }];
    const noteReal = [{ agent: 'routine-coa', text: 'הטופס נשלח לחתימה' }];
    check('workers heading: a note with no word in it (full) does not print the heading', !/מהעובדים:/.test(buildBrief(it, [], T18, false, noteEmpty)), buildBrief(it, [], T18, false, noteEmpty));
    check('workers heading: ...nor in the compact update', !/מהעובדים:/.test(buildBrief(it, [], T18, true, noteEmpty)), buildBrief(it, [], T18, true, noteEmpty));
    check('workers heading: a real note still prints it (full and compact)', /מהעובדים:/.test(buildBrief(it, [], T18, false, noteReal)) && /מהעובדים:/.test(buildBrief(it, [], T18, true, noteReal)));
    check('hasWord: letters or digits count, punctuation and spaces do not', hasWord('a') && hasWord('7') && hasWord('ש') && !hasWord('...') && !hasWord('  ') && !hasWord(''));
    // (b) the closing line speaks to one person
    const full18 = buildBrief(it, [], T18, false, []);
    check('closing line: "כתוב לי" (singular), never "כתבו לי"', /כתוב לי "מה המצב\?"/.test(full18) && !/כתבו לי/.test(full18), full18);
    // (c) the hard cut to MAX_CHARS ends on a sentence or a whole word, never mid-word
    const words = (k) => Array.from({ length: 40 }, (_, i) => 'מילה' + k + i).join(' ');
    const long18 = (compact) => buildBrief(Array.from({ length: 3 }, (_, i) => ({ n: words(i), e: '2026-12-10' })), Array.from({ length: 5 }, (_, i) => 'agent ' + i + ' ' + 'q'.repeat(25)), T18, compact,
      [{ agent: 'routine-coa', text: words(7) }, { agent: 'routine-wa-assistant', text: words(8) }, { agent: 'routine-wa-core', text: words(9) }], null, 3, 5, false, [{ n: words(1), d: '2026-12-17' }], [], [], null, [], [], { n: 4 });
    const lc = long18(true);
    const cut = lc.lastIndexOf(' | בקשות פיתוח');
    check('cut: compact is within ' + MAX_CHARS + ', and the part before the dev line ends on a mark or "...", not mid-word', lc.length <= MAX_CHARS && cut > 0 && /(\.\.\.|[.!?])$/.test(lc.slice(0, cut)), lc.slice(Math.max(0, cut - 60), cut));
    check('cutText: short text unchanged; a cut ends on a sentence (with "..." since 18/12/2026); no sentence = a whole word with "..."', cutText('abc', 10) === 'abc' && cutText('aaaa bbbb. cccc dddd eeee ffff', 18) === 'aaaa bbbb...' && cutText('aaaa bbbb cccc dddd eeee ffff', 20) === 'aaaa bbbb cccc...', [cutText('aaaa bbbb. cccc dddd eeee ffff', 18), cutText('aaaa bbbb cccc dddd eeee ffff', 20)]);
    // (d) the action-count line: short, one person, tells him what to type
    const act = buildBrief([], [], T18, false, [], null, null, null, false, [], [], [], null, [], [], { n: 3 });
    check('action line: "פעולות כתיבה אתמול: 3." and "כתוב"; no "של העוזר והסוכנים", no "כתבו"', /פעולות כתיבה אתמול: 3\. לפירוט כתוב "יומן"\./.test(act) && !/העוזר והסוכנים|כתבו/.test(act), act);
  }

  // 18/12/2026 (two blind reviews of PR 3635, both ran the code): a cut that dropped an urgent line with no sign, notes before
  // the expiries, a note of only an emoji dropped, "wa-core" in English
  {
    const T = '2026-12-18';
    const lone = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
    const first = Array.from({ length: 70 }, (_, i) => 'שורה' + (i % 10)).join(' ').slice(0, 420);
    const crane = cutText(first + '\n- עגורן 3 פג תוקף תסקיר 10/12/2026', 429);
    check('cut: a line that does not fit is never dropped silently: the result ends with "..." and is within n (the crane case)', crane.length <= 429 && /\.\.\.$/.test(crane), crane.slice(-40));
    check('cut: the crane line fits = it is kept whole', cutText(first + '\n- עגורן 3 פג תוקף תסקיר', 500).includes('עגורן 3'));
    check('cut: never longer than n, also for n under 4', [0, 1, 2, 3, 4, 5, 9].every((n) => cutText('abcdefghij klmnop', n).length <= n) && cutText('abcdef', 2) === '..' && cutText('abcdef', 0) === '', [0, 1, 2, 3, 4, 5].map((n) => cutText('abcdefghij', n)));
    const abbr = cutText('הוזמנה בדיקה לעגורן מס. 4471 של הספק אצלנו במפעל היום בבוקר', 40);
    check('cut: "מס." is not a sentence end (the number stays)', abbr.includes('4471') && /\.\.\.$/.test(abbr), abbr);
    const dte = cutText('הבדיקה נקבעה ל-19.12. אצל הספק בחיפה ואחריה נשלח את הדוח למשרד', 45);
    check('cut: "19.12." is not a sentence end', /\.\.\.$/.test(dte) && dte.length > 25 && dte.includes('אצל'), dte);
    check('cut: an early sentence end is not taken when it drops more than half', cutText('אב. ' + 'מילה '.repeat(30), 50).length > 25, cutText('אב. ' + 'מילה '.repeat(30), 50));
    const em = cutText('x'.repeat(16) + '😀😀😀😀', 20), wn = cutText('x'.repeat(17) + '⚠️yyyy', 21), zw = cutText('x'.repeat(16) + '👷‍♂️zz', 21);
    check('cut: an emoji on the cut line is never split (surrogate pair, variation selector, joiner)', !lone.test(em) && !/\u26a0(?!\ufe0f)/.test(wn) && !/\u200d\.\.\.$|[\u200d\ufe0f]$/.test(zw.replace(/\.\.\.$/, '')) && !lone.test(zw) && [em, wn, zw].every((x) => /\.\.\.$/.test(x)), [em, wn, zw]);
    const url = 'https://example.com/reports/' + 'a'.repeat(100);
    const lk = cutText('מילה '.repeat(9) + url, 80);
    check('cut: a long link crossing the cut keeps its head with "...", it is not thrown away', lk.includes('https://example.com/') && lk.length <= 80 && /\.\.\.$/.test(lk), lk);
    check('cut: a link that ends before the cut stays whole', cutText('ראה https://x.co/a ' + 'מילה '.repeat(30), 60).includes('https://x.co/a'));
    // the urgent answer, the full update and the compact one: the safety items stay, the notes give way
    const items = [{ n: 'עגורן 3 תסקיר', e: '2026-12-10' }, { n: 'גלאי אמוניה חדר מכונות', e: '2026-12-12' }, { n: 'מטף 4471', e: '2026-12-20' }];
    const disq = [{ n: 'סל הרמה 1.3', s: 'פסול' }];
    const notes3 = [1, 2, 3].map((i) => ({ agent: 'routine-coa', text: ('פתק ' + i + ' ').repeat(28).slice(0, 140) }));
    const keep = (x) => items.every((it) => x.includes(it.n)) && x.includes('סל הרמה 1.3') && x.includes('בודק התוקף');
    for (const [label, compact, dev] of [['full, no closing count', false, null], ['full, with the closing count', false, 7], ['compact, no closing count', true, null], ['compact, with the closing count', true, 7]]) {
      const b = buildBrief(items, ['routine-validity'], T, compact, notes3, null, dev, null, false, [], disq);
      check('order (' + label + '): 3 notes of 140 chars do not push out the expiries, the disqualified item or the failed agent; within ' + MAX_CHARS, b.length <= MAX_CHARS && keep(b) && b.indexOf('עגורן 3') < b.indexOf('מהעובדים') && b.indexOf('בודק התוקף') < b.indexOf('מהעובדים') && (dev === null || b.endsWith('אתמול: 7.')), b);
    }
    const many = Array.from({ length: 6 }, (_, i) => ({ agent: 'routine-coa', text: ('הערה ' + i + ' ').repeat(40).slice(0, 150) }));
    const bm = buildBrief(items, ['routine-validity'], T, false, many, null, 7, null, false, [], disq);
    check('order: notes that do not fit are counted ("ועוד N"), never dropped silently', bm.length <= MAX_CHARS && keep(bm) && /ועוד \d/.test(bm.slice(bm.indexOf('מהעובדים'))), bm);
    const longFail = Array.from({ length: 5 }, (_, i) => 'agent-' + i + '-' + 'z'.repeat(150));
    const urg = buildBrief(items, longFail, T, false, [], null, null, null, true, [{ n: 'במה 2', d: '2026-12-15' }], disq);
    check('urgent ("מה דחוף"): over ' + MAX_CHARS + ' it ends with "..." and keeps the expiries and the disqualified item', urg.length <= MAX_CHARS && /^מה דחוף:\n/.test(urg) && /\.\.\.$/.test(urg) && items.every((it) => urg.includes(it.n)) && urg.includes('סל הרמה 1.3'), urg.slice(-80));
    const fl = buildBrief(items, longFail, T, false, [], null, 7, null, false, [], disq);
    const flBody = fl.slice(0, fl.indexOf('\nמה מחכה לך'));
    check('full: when the safety lines alone are over, the count at the end is given up first (25/12/2026), the body ends with "..." and the closing line stays', fl.length <= MAX_CHARS && /\.\.\.$/.test(flBody) && !/אתמול: 7\./.test(fl) && fl.endsWith('"מה המצב?".') && items.every((it) => fl.includes(it.n)) && fl.includes('סל הרמה 1.3'), fl.slice(-120));
    const cp = buildBrief(items, longFail, T, true, [], null, 7, null, false, [], disq);
    const cpBody = cp.slice(0, cp.lastIndexOf(' | '));
    check('compact: when the safety lines alone are over, the count at the end is given up first (25/12/2026) and the text ends with "..."', cp.length <= MAX_CHARS && /\.\.\.$/.test(cp) && !/אתמול: 7\./.test(cp) && items.every((it) => cp.includes(it.n)), cp.slice(-120));
    const cp0 = buildBrief(items, longFail, T, true, [], null, null, null, false, [], disq);
    check('compact without the count: within ' + MAX_CHARS + ' and ends with "..."', cp0.length <= MAX_CHARS && /\.\.\.$/.test(cp0), cp0.slice(-60));
    check('hasWord: a note of only a sign stays (warning, check mark, thumbs up, "?", "!")', ['⚠️', '✅', '👍', '?', '!'].every(hasWord) && !hasWord('...') && !hasWord(' - '));
    check('workers heading: a note of only "⚠️" is printed', /מהעובדים:\n- .*⚠️/.test(buildBrief(items, [], T, false, [{ agent: 'routine-coa', text: '⚠️' }])));
    const wc = buildBrief(items, ['wa-core'], T, true, [{ agent: 'routine-wa-core', text: 'בדיקה' }]) + buildBrief(items, ['wa-core'], T, false);
    check('agent names: "wa-core" reads as the assistant, no English name in the update', !/wa-core|routine-/.test(wc) && agentName('wa-core') === agentName('routine-wa-assistant'), wc);
  }

  // 25/10/2026: the guard for a dev request Michael never heard about
  {
    const { devStuck, devStuckText, DEV_STUCK_MS } = await import('./_build/wa-morning.mjs');
    const T = Date.parse('2026-10-25T12:00:00Z');
    const L = JSON.stringify([
      { id: 'dev-20261025090000-aaaa', at: '2026-10-25T09:00:00Z', status: 'open', text: 'move the course day dev-20261025090000-aaaa' },
      { id: 'dev-20261025091000-bbbb', at: '2026-10-25T09:10:00Z', status: 'open', text: 'told', told_at: '2026-10-25T09:20:00Z' },
      { id: 'dev-20261025113000-cccc', at: '2026-10-25T11:30:00Z', status: 'open', text: 'fresh one' },
      { id: 'dev-20261025080000-dddd', at: '2026-10-25T08:00:00Z', status: 'done', text: 'closed' }]);
    const d = devStuck(L, '[]', T, 15);
    check('dev guard: only open, untold and older than ' + (DEV_STUCK_MS / 3600000) + 'h', d.length === 1 && d[0].id === 'dev-20261025090000-aaaa', d);
    check('dev guard: once (warned list), and quiet at night', devStuck(L, '["dev-20261025090000-aaaa"]', T, 15).length === 0 && devStuck(L, '[]', T, 22).length === 0 && devStuck(L, '[]', T, 6).length === 0);
    const wm = (await import('node:fs')).readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
    const iR = wm.indexOf('async function devRemind');
    check('dev guard: marked warned only after a send that went out, so a failed send is tried again (a source check: devRemind is not run here; 26/10/2026 retro)', iR > 0 && /sendToOwner\([\s\S]{0,300}if \(r\.ok\) await stateSet\(env, DEV_WARN_KEY/.test(wm.slice(iR, iR + 2500)) && !/await stateSet\(env, DEV_WARN_KEY[\s\S]{0,200}const r = await sendToOwner/.test(wm.slice(iR, iR + 2500)));
    { // 05/11/2026 (STATUS 154): devRemind itself, run: a failed send leaves it unwarned, a sent one marks it
      const f0 = globalThis.fetch; let fbOk = false;
      globalThis.fetch = async (url, opt = {}) => String(url).startsWith('https://graph.facebook.com/') && !fbOk
        ? new Response('{"error":{"code":131000}}', { status: 500 }) : f0(url, opt);
      state = { dev_inbox: L };
      const T15 = new Date('2026-10-25T13:00:00Z'); // 15:00 in Israel, inside the day hours
      const r1 = await devRemind(ENV, T15);
      const w1 = state[DEV_WARN_KEY];
      fbOk = true;
      const r2 = await devRemind(ENV, T15);
      check('dev guard, run: a failed send is not marked (tried again), a sent one is marked once', r1 && r1.sent === false && !w1 && r2 && r2.sent === true
        && JSON.parse(state[DEV_WARN_KEY] || '[]')[0] === 'dev-20261025090000-aaaa', { r1, w1, r2, w: state[DEV_WARN_KEY] });
      globalThis.fetch = f0; state = {}; logs = []; metas = [];
    }
    const iW = wm.indexOf('stateSet(env, WATCH_KEY'), iP = wm.indexOf('promiseCas(env, (cur) => { const list = promiseList(cur);'); // 20/11/2026: the mark goes through stateCas
    check('watch alert and promise reminder: marked only after a send that went out, so a failed one is tried again (source check; 26/10/2026 retro)', iW > 0 && /if \(r\.ok\) await stateSet\(env, WATCH_KEY/.test(wm.slice(iW - 40, iW + 60)) && iP > 0 && /if \(r\.ok\) await promiseCas\(env/.test(wm.slice(iP - 40, iP + 80)));
    const PL = JSON.stringify([{ id: 'dev-p', at: new Date(T - 70 * 3600000).toISOString(), status: 'open', to: 'project', text: 'a task for the project' }]);
    check('dev guard: a project task waits for the project check over a weekend (72 hours), then speaks', devStuck(PL, '[]', T, 15).length === 0 && devStuck(PL, '[]', T + 3 * 3600000, 15).length === 1);
    check('dev guard: bad state = nothing, never a throw', devStuck('x', 'y', T, 15).length === 0 && devStuck(null, null, T, 15).length === 0);
    const tx = devStuckText(d[0]);
    check('dev guard: the time in Israel (UTC+2 after 25/10), no internal id', /11:00/.test(tx) && !/dev-\d{14}/.test(tx), tx);
  }

  // 20/10/2026: the watchdog for a stuck run
  {
    const T = Date.parse('2026-10-20T18:00:00Z'), last = { ts: '2026-10-20T18:00:00Z', payload: { wamid: 'w1' } };
    check('watch: no answer after ' + WATCH_MIN + ' minutes: one line, with the time in Israel', /\u05e2\u05d3\u05d9\u05d9\u05df \u05d0\u05d9\u05df \u05ea\u05e9\u05d5\u05d1\u05d4 \u05dc\u05d4\u05d5\u05d3\u05e2\u05d4 \u05de-21:00/.test((watchVerdict(last, [], T + 11 * 60000, null) || {}).text || ''), watchVerdict(last, [], T + 11 * 60000, null));
    check('watch: before ' + WATCH_MIN + ' minutes, after an answer, already warned, or an hour later: nothing',
      !watchVerdict(last, [], T + 5 * 60000, null) && !watchVerdict(last, [{ payload: { text: '\u05d4\u05d8\u05d9\u05d5\u05d8\u05d4 \u05de\u05d5\u05db\u05e0\u05d4' } }], T + 15 * 60000, null) && !watchVerdict(last, [], T + 15 * 60000, 'w1') && !watchVerdict(last, [], T + 61 * 60000, null));
    const started = [{ payload: { text: '\u05de\u05ea\u05d7\u05d9\u05dc: \u05de\u05d7\u05e4\u05e9' } }];
    check('watch: only "started": waits to 20 minutes, then warns', !watchVerdict(last, started, T + 15 * 60000, null) && !!watchVerdict(last, started, T + 21 * 60000, null));
  }

  console.log('\n3. the endpoint');
  check('no secret: 403', (await onRequest({ request: new Request('https://x/api/wa-morning', { method: 'POST', body: '{}' }), env: ENV })).status === 403);
  check('a wrong secret: 403', (await onRequest({ request: new Request('https://x/api/wa-morning', { method: 'POST', headers: { 'x-notify-secret': 'no' }, body: '{}' }), env: ENV })).status === 403);
  docs = [{ n: 'אישור כיבוי אש', e: '2026-01-01' }]; equip = [{ n: 'מלגזה', loc: 'מחסן', e: '2026-01-02' }];
  state.agent_log = JSON.stringify([{ agent: 'routine-validity', ok: false, at: new Date().toISOString() }, { agent: 'routine-old', ok: false, at: '2020-01-01T00:00:00Z' }]);
  // 20/10/2026: a failure followed by a good run of the same agent is not reported.
  const t0 = Date.now();
  state.agent_log = JSON.stringify([{ agent: 'routine-validity', ok: false, at: new Date(t0 - 3600e3).toISOString() },
    { agent: 'routine-wa-assistant', ok: false, at: new Date(t0 - 7200e3).toISOString() }, { agent: 'routine-wa-assistant', ok: true, at: new Date(t0 - 600e3).toISOString() },
    { agent: 'routine-old', ok: false, at: '2020-01-01T00:00:00Z' }]);
  state.agent_log = JSON.stringify(JSON.parse(state.agent_log).concat([{ agent: 'routine-coa', ok: true, at: new Date(t0 - 1800e3).toISOString(), for_michael: 'טיוטה מוכנה' },
    { agent: 'routine-quotes', ok: true, at: '2020-01-01T00:00:00Z', for_michael: 'ישן' }]));
  let j = await call({ dry: true });
  check('dry: the text, nothing sent', j.dry && !metas.length && /מלגזה, מחסן/.test(j.text) && /\u05d1\u05d5\u05d3\u05e7 \u05d4\u05ea\u05d5\u05e7\u05e3/.test(j.text) && !/old/.test(j.text) && !/\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4/.test(j.text) && /\u05d8\u05d9\u05d5\u05d8\u05d4 \u05de\u05d5\u05db\u05e0\u05d4/.test(j.text) && !/\u05d9\u05e9\u05df/.test(j.text), j);
  check('dry: the quiet agents (the log reaches back to 2020) are in the text', /\u05e1\u05d5\u05db\u05e0\u05d9\u05dd \u05e9\u05e9\u05d5\u05ea\u05e7\u05d9\u05dd: /.test(j.text), j.text);
  // 21/12/2026 (_msgpref.js): Michael turned the morning update off = only the expired items, alone; nothing expired = nothing
  state.msg_prefs = JSON.stringify({ morning: { mode: 'off', until: null, dow: null, words: 'x', at: 'x' } });
  { const jo = await call({ dry: true });
    check('msg_prefs morning off: only the expired items, no workers\' notes, no agents', jo.dry && jo.pref === 'morning off' && /מלגזה/.test(jo.text) && !/\u05d8\u05d9\u05d5\u05d8\u05d4 \u05de\u05d5\u05db\u05e0\u05d4/.test(jo.text) && !/\u05e1\u05d5\u05db\u05e0\u05d9\u05dd \u05e9\u05e9\u05d5\u05ea\u05e7\u05d9\u05dd/.test(jo.text), jo);
    const sd = docs, se = equip, sl = state.agent_log; docs = [{ n: 'Far', e: '2099-01-01' }]; equip = [];
    state.agent_log = JSON.stringify([{ agent: 'routine-validity', ok: false, at: new Date().toISOString() }]);
    const jf = await call({ dry: true });
    check('msg_prefs morning off: a failed agent still comes (security review 21/12/2026)', jf.dry && jf.pref === 'morning off' && /\u05e1\u05d5\u05db\u05df \u05e9\u05e0\u05db\u05e9\u05dc/.test(jf.text), jf);
    state.agent_log = '[]';
    const jn = await call({ dry: true });
    check('msg_prefs morning off and nothing urgent: nothing at all', jn.sent === false && /morning update off/.test(jn.reason || '') && !('remind' in jn), jn);
    { const before = metas.length, jr = await run(ENV, new Date('2026-10-19T04:47:00Z'), {});
      check('msg_prefs morning off and nothing urgent: no update, the contractors\' daily steps still run (deep-review 23/12/2026)', jr.sent === false && jr.ctr && !jr.ctr.error && jr.board && !jr.board.error && jr.remind && !jr.remind.error && metas.length === before, jr); }
    { equip = [{ n: 'extenders', loc: 'x', s: '\u05ea\u05e7\u05d9\u05df', deficiencies: '\u05e0\u05e4\u05e1\u05dc' }];
      const jc = await call({ dry: true });
      check('msg_prefs morning off: a row that contradicts the database is said, not "nothing waiting" (deep-review 23/12/2026)', jc.dry && jc.pref === 'morning off' && /\u05e9\u05d5\u05e8\u05d4 \u05e1\u05d5\u05ea\u05e8\u05ea/.test(jc.text) && /extenders/.test(jc.text) && !/\u05d0\u05d9\u05df \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8/.test(jc.text), jc);
      equip = []; }
    state.weekend_held = JSON.stringify([{ at: new Date().toISOString(), q: 'n', kind: 'fault', text: 'תקלה שנשמרה בלילה', ref: null }]);
    const jw = await call({ dry: true });
    check('msg_prefs morning off: the list kept from the night still comes (a held fault is never stuck)', jw.dry && /תקלה שנשמרה בלילה/.test(jw.text), jw);
    delete state.weekend_held;
    docs = sd; equip = se; state.agent_log = sl; }
  { // 24/12/2026 (deep-review): the expiries were not read = said, never "nothing is waiting for you"
    const sd = docs, se = equip, sl = state.agent_log, sp = state.msg_prefs; docs = []; equip = []; state.agent_log = '[]'; delete state.msg_prefs;
    const NONE = /אין שום דבר שמחכה לך/, FAIL = /לא הצלחתי לקרוא את התפוגות/;
    const ok = await call({ dry: true });
    check('expiries read and empty: "nothing is waiting", no failure line', NONE.test(ok.text) && !FAIL.test(ok.text), ok);
    for (const t of ['docs', 'equip_inspections']) { readDown = t; const f = await call({ dry: true });
      check('the read of ' + t + ' fails: said, and not "nothing is waiting"', FAIL.test(f.text) && !NONE.test(f.text), f); }
    state.msg_prefs = JSON.stringify({ morning: { mode: 'off', until: null, dow: null, words: 'x', at: 'x' } });
    const fo = await call({ dry: true }); check('the read fails on a morning that is off: still said (an expired item may be there)', fo.dry && FAIL.test(fo.text), fo);
    check('"what is urgent" (wa-hook) with a failed read: not "nothing urgent"', FAIL.test(buildBrief([], [], '2026-12-24', false, [], null, null, null, true, [], [], null, null, null, null, null, true)));
    readDown = ''; delete state.msg_prefs;
    // 20 old rows marked not relevant come first by date; the one that expires tomorrow is row 21
    const tom = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    equip = Array.from({ length: 20 }, (_, i) => ({ n: 'old ' + i, e: '2025-01-01', s: 'לא רלוונטי' })).concat([{ n: 'Boiler', e: tom, s: 'תקין' }]);
    const many = await call({ dry: true }); check('20 old "not relevant" rows do not push out what expires tomorrow', /Boiler/.test(many.text) && !/old 0/.test(many.text), many);
    docs = sd; equip = se; state.agent_log = sl; if (sp) state.msg_prefs = sp; else delete state.msg_prefs; }
  state.msg_prefs = JSON.stringify({ morning: { mode: 'off', until: '2020-01-01', dow: null, words: 'x', at: 'x' } });
  check('msg_prefs: a setting whose until passed = the full update again', !(await call({ dry: true })).pref);
  delete state.msg_prefs;
  j = await call({ force: true });
  check('force: sent to Michael only, the day marked, logged', j.sent && metas.length === 1 && metas[0].to === OWNER && metas[0].type === 'template' && j.via === 'template' && state[LAST_KEY] === ilDay(new Date()) && logs.some((l) => l.event_type === 'assistant' && l.payload.kind === 'morning' && l.payload.wamid === 'wamid.M'), { j, state, logs });
  let n = metas.length;
  j = await call({});
  check('the scheduled call now (not 07:xx Israel, or already sent): nothing more', !j.sent && metas.length === n, j);
  state = { agent_log: '[]' }; n = metas.length; stagingCalls.length = 0;
  const mon = new Date('2026-10-19T04:47:00Z');
  j = await run(ENV, mon, {});
  check('Monday 04:47 UTC: sent, and the day is 19/10', j.sent && metas.length === n + 1 && state[LAST_KEY] === '2026-10-19', [j, state]);
  j = await run(ENV, new Date('2026-10-19T04:48:00Z'), {});
  check('a second call the same morning: not sent again', !j.sent && j.reason === 'already sent today' && metas.length === n + 1, j);
  { // 25/12/2026 (run): the day is taken before the send, so the update goes once
    const D = '2026-10-19', T = (min) => new Date(Date.parse('2026-10-19T04:00:00Z') + min * 60000), t0 = T(0).getTime(), keep = state, keepM = metas.length;
    check('morningTake: free, another day, or a failed send = taken as try 1', [null, '', '2026-10-18', D + ' failed'].every((c) => morningTake(c, D, t0).value === D + ' try ' + T(0).toISOString() + ' 1'));
    check('morningTake: sent today = no; taken a minute ago = busy; taken ' + (MORNING_TRY_MS / 60000) + ' minutes ago = try 2; after try ' + MORNING_TRIES + ' = no more', morningTake(D, D, t0).why === 'sent' && morningTake(D + ' try ' + T(-1).toISOString() + ' 1', D, t0).why === 'busy'
      && / 2$/.test(morningTake(D + ' try ' + T(-3).toISOString() + ' 1', D, t0).value) && morningTake(D + ' try ' + T(-9).toISOString() + ' ' + MORNING_TRIES, D, t0).why === 'tries' && morningTake('2026-10-18 try ' + T(-1).toISOString() + ' 2', D, t0).value !== undefined);
    state = { agent_log: '[]' }; let m0 = metas.length;
    const two = await Promise.all([run(ENV, T(47), {}), run(ENV, T(47), {})]);
    check('two runs at the same moment: one update, the other says a run is sending it (before: two updates)', metas.length === m0 + 1 && two.filter((x) => x.sent).length === 1 && two.some((x) => /another run/.test(x.reason || '')) && state[LAST_KEY] === D, two.map((x) => x.reason || x.sent));
    // the mark of "sent" cannot be saved: the plain write of the day fails, the take (through stateCas) works
    const f0 = globalThis.fetch; let block = (b) => b === JSON.stringify(D) || b === D;
    globalThis.fetch = async (url, opt = {}) => { if (String(url).startsWith(SB + '/rest/v1/server_state') && opt.method === 'POST' && /merge-duplicates/.test((opt.headers || {}).Prefer || '')) { const r = JSON.parse(opt.body)[0]; if (r.key === LAST_KEY && block(r.value)) return new Response('{}', { status: 503 }); } return f0(url, opt); };
    state = { agent_log: '[]' }; m0 = metas.length;
    for (let k = 0; k < 12; k++) await run(ENV, T(k * 5), {});
    check('the "sent" mark cannot be saved for the whole hour: ' + MORNING_TRIES + ' updates at most (before: 12, one on every tick)', metas.length - m0 === MORNING_TRIES, metas.length - m0);
    // WhatsApp refuses: the day is given back and the next tick sends
    globalThis.fetch = async (url, opt = {}) => (String(url).startsWith('https://graph.facebook.com/') && block ? new Response('{"error":{"code":131000}}', { status: 500 }) : f0(url, opt));
    state = { agent_log: '[]' }; m0 = metas.length;
    const bad = await run(ENV, T(0), {});
    check('a send that failed gives the day back', bad.sent === false && state[LAST_KEY] === D + ' failed' && metas.length === m0, [bad.error, state[LAST_KEY]]);
    block = null; const good = await run(ENV, T(5), {});
    check('... and the next tick sends it', good.sent === true && state[LAST_KEY] === D && metas.length === m0 + 1, [good, state[LAST_KEY]]);
    // the take cannot be made (25/12/2026, security review): cron sent one tick a day then ('47 4,5 * * 0-4'; three since 25/12/2026), so "the next tick
    // tries again" meant no update that day. The update goes anyway, with the daily steps, once
    const isKey = (url, opt) => String(url).startsWith(SB + '/rest/v1/server_state') && (String(url).includes('key=eq.' + LAST_KEY) || /"wa_morning_last"/.test(String(opt.body || '')));
    const steps = (x) => !!(x.ctr && !x.ctr.error && x.board && !x.board.error && x.remind && !x.remind.error);
    const noTake = {
      'the take cannot be written': async (url, opt = {}) => (isKey(url, opt) && opt.method && opt.method !== 'GET' && /try /.test(String(opt.body)) ? new Response('{}', { status: 503 }) : f0(url, opt)),
      'no write of the mark works at all': async (url, opt = {}) => (isKey(url, opt) && opt.method && opt.method !== 'GET' ? new Response('{}', { status: 503 }) : f0(url, opt)),
      'the mark cannot be read': async (url, opt = {}) => (isKey(url, opt) && (!opt.method || opt.method === 'GET') && /updated_at/.test(String(url)) ? new Response('{}', { status: 503 }) : f0(url, opt)),
      'the take was saved and its answer was lost': async (url, opt = {}) => { const r = await f0(url, opt); return isKey(url, opt) && opt.method && opt.method !== 'GET' && /try /.test(String(opt.body)) ? new Response('{}', { status: 503 }) : r; },
    };
    for (const [name, f] of Object.entries(noTake)) {
      globalThis.fetch = f; state = { agent_log: '[]' }; m0 = metas.length;
      const one = await run(ENV, T(47), {});
      check('at 07:47, the only tick of the day, ' + name + ': the update goes anyway, with the daily steps (before: none that day)', one.sent === true && metas.length === m0 + 1 && steps(one), [one.sent, one.error, metas.length - m0, one.ctr, one.board, one.remind]);
      state = { agent_log: '[]' }; m0 = metas.length;
      const early = await run(ENV, T(10), {});
      check('... and early in the hour too: no minute of the hour holds it back', early.sent === true && metas.length === m0 + 1, [early.sent, early.error]);
    }
    globalThis.fetch = f0; state = { agent_log: '[]' }; m0 = metas.length;
    const pair = await Promise.all([run(ENV, T(47), {}), run(ENV, T(47), {})]);
    check('... and two healthy runs at 07:47 still give one update', metas.length === m0 + 1 && pair.filter((x) => x.sent).length === 1, pair.map((x) => x.reason || x.sent));
    globalThis.fetch = f0; state = keep; metas.length = keepM; }
  { // 25/12/2026 (Michael: "do it: two more tries"): cron calls at minutes 47, 52 and 57 of both UTC hours
    console.log('\n3p. three ticks a morning (47, 52, 57)');
    const D = '2026-10-19', T = (min) => new Date(Date.parse('2026-10-19T04:00:00Z') + min * 60000);
    const keep = state, keepM = metas.length, keepDocs = docs, keepEquip = equip, f0 = globalThis.fetch;
    docs = []; equip = [];
    let calls = [], wa = 'ok';
    globalThis.fetch = async (url, opt = {}) => {
      calls.push((opt.method || 'GET') + ' ' + String(url));
      if (String(url).startsWith('https://graph.facebook.com/') && wa !== 'ok') return new Response('{"error":{"code":131000}}', { status: 500 });
      return f0(url, opt);
    };
    const tick = async (at, env) => { calls = []; const r = await run(env || ENV, at instanceof Date ? at : T(at), {}); return { r, n: calls.length, writes: calls.filter((c) => !/^GET /.test(c)), meta: calls.filter((c) => /graph\.facebook/.test(c)).length }; };
    const stepsRan = (x) => !!(x.ctr && x.board && x.remind);
    const said = (x) => x.r.reason || (x.r.sent ? 'sent' : x.r.error);
    // (a) the first tick sent it: the other two send nothing, write nothing, and do not run the contractors' daily steps
    state = { agent_log: '[]' }; let m0 = metas.length;
    let a = await tick(47), b = await tick(52), c = await tick(57);
    check('three ticks, the first one sent: one update', a.r.sent === true && metas.length === m0 + 1 && [b, c].every((x) => x.r.sent === false && x.r.reason === 'already sent today' && x.meta === 0), [a, b, c].map(said));
    check('... the daily steps ran once, with the tick that sent', stepsRan(a.r) && !stepsRan(b.r) && !stepsRan(c.r) && !('ctr' in b.r) && !('remind' in c.r), [b.r, c.r]);
    check('... a tick that finds "already sent" writes nothing at all (no state, no log row, no message)', b.writes.length === 0 && c.writes.length === 0, [b.writes, c.writes]);
    check('... and costs ' + b.n + ' requests, far from the 50 of one run', b.n > 0 && b.n <= 30 && c.n === b.n, [a.n, b.n, c.n]);
    // the window is open (Michael wrote in the last 24 hours): free text with the three buttons, once
    state = { agent_log: '[]', wa_owner_in_at: T(40).toISOString() }; m0 = metas.length;
    a = await tick(47); b = await tick(52); c = await tick(57);
    check('the window open: one message with the buttons, the other ticks none', a.r.sent === true && a.r.via !== 'template' && metas.length === m0 + 1 && metas[m0].type === 'interactive' && !b.r.sent && !c.r.sent, [a.r.via, metas[m0] && metas[m0].type, said(b), said(c)]);
    // (b) WhatsApp refused the first tick: the second sends, the third does not
    state = { agent_log: '[]' }; m0 = metas.length; wa = 'down';
    a = await tick(47);
    check('WhatsApp refuses at :47: not sent, the day is given back, no daily steps', a.r.sent === false && state[LAST_KEY] === D + ' failed' && !stepsRan(a.r) && metas.length === m0, [a.r, state[LAST_KEY]]);
    wa = 'ok'; b = await tick(52); c = await tick(57);
    check('... the :52 tick sends it with the daily steps, the :57 tick does not', b.r.sent === true && stepsRan(b.r) && metas.length === m0 + 1 && state[LAST_KEY] === D && c.r.sent === false && c.r.reason === 'already sent today' && !stepsRan(c.r), [said(b), said(c)]);
    // WhatsApp down for :47 and :52: the third tick is still a whole try (a failed send does not use up MORNING_TRIES)
    state = { agent_log: '[]' }; m0 = metas.length; wa = 'down';
    a = await tick(47); b = await tick(52); wa = 'ok'; c = await tick(57);
    check('WhatsApp refuses at :47 and :52: the :57 tick sends', !a.r.sent && !b.r.sent && c.r.sent === true && metas.length === m0 + 1 && state[LAST_KEY] === D, [said(a), said(b), said(c)]);
    // all three refused: no update, three error rows, nothing marked as sent
    state = { agent_log: '[]' }; m0 = metas.length; wa = 'down'; const l0 = logs.length;
    a = await tick(47); b = await tick(52); c = await tick(57); wa = 'ok';
    check('WhatsApp refuses all three: no update, the day stays free', [a, b, c].every((x) => x.r.sent === false && x.r.ok === false) && state[LAST_KEY] === D + ' failed' && metas.length === m0 && logs.slice(l0).filter((x) => x.channel === 'whatsapp_error' && x.payload && x.payload.kind === 'morning').length === 3, [state[LAST_KEY], logs.slice(l0).map((x) => x.channel)]);
    // (c) the :47 run took the day and died before it sent: free again after MORNING_TRY_MS, so the :52 tick sends
    state = { agent_log: '[]', [LAST_KEY]: D + ' try ' + T(47).toISOString() + ' 1' }; m0 = metas.length;
    a = await tick(49);
    check('a take left by a run that died: 2 minutes later another run waits', a.r.sent === false && /another run/.test(a.r.reason || '') && metas.length === m0, said(a));
    b = await tick(52); c = await tick(57);
    check('... the :52 tick (5 minutes later, past the ' + (MORNING_TRY_MS / 60000) + ' minutes) sends, the :57 tick does not', b.r.sent === true && c.r.sent === false && c.r.reason === 'already sent today' && metas.length === m0 + 1, [said(b), said(c)]);
    state = { agent_log: '[]', [LAST_KEY]: D + ' try ' + T(52).toISOString() + ' ' + MORNING_TRIES }; m0 = metas.length;
    c = await tick(57);
    check('two runs died one after the other: the :57 tick does not send a third time', c.r.sent === false && /tried/.test(c.r.reason || '') && metas.length === m0, said(c));
    state = { agent_log: '[]', [LAST_KEY]: D + ' try ' + T(47).toISOString() + ' 1' }; m0 = metas.length; wa = 'down';
    b = await tick(52); wa = 'ok'; c = await tick(57);
    check('a run that died at :47, WhatsApp refused at :52: the :57 tick sends', b.r.sent === false && c.r.sent === true && metas.length === m0 + 1, [said(b), said(c)]);
    // (e) the other UTC hour of the schedule: its three ticks stop at the clock, before any request
    state = { agent_log: '[]' }; m0 = metas.length;
    const late = [await tick(60 + 47), await tick(60 + 52), await tick(60 + 57)];
    check('summer, 05:47, 05:52, 05:57 UTC (08:xx Israel): no request at all, nothing sent', late.every((x) => x.n === 0 && x.r.sent === false && /not 07:xx/.test(x.r.reason || '')) && metas.length === m0, late.map((x) => [x.n, said(x)]));
    const W = (h, min) => new Date('2026-11-02T0' + h + ':' + min + ':00Z');
    const early = [await tick(W(4, 47)), await tick(W(4, 52)), await tick(W(4, 57))];
    const win = [await tick(W(5, 47)), await tick(W(5, 52)), await tick(W(5, 57))];
    check('winter: the 04:xx UTC ticks (06:xx Israel) do nothing, the 05:xx ones give one update', early.every((x) => x.n === 0 && !x.r.sent) && win[0].r.sent === true && !win[1].r.sent && !win[2].r.sent && metas.length === m0 + 1, [early.map(said), win.map(said)]);
    // a morning Michael turned the update off and nothing is urgent: the daily steps run on every tick (nothing marks the
    // day), so each of them has to hold by itself. The picture of an event's contractors: once
    state = { agent_log: '[]', msg_prefs: JSON.stringify({ morning: { mode: 'off', until: null, dow: null, words: 'x', at: 'x' } }),
      ctr_links: JSON.stringify([{ id: 'ca0000001', ev: 'stop-1', evn: 'Stop', status: 'approved', company: 'Co', ds: '2026-10-25', de: '2026-10-30', mobile: '0501234567' }]) };
    m0 = metas.length;
    a = await tick(47); b = await tick(52); c = await tick(57);
    check('the update off, three ticks: the daily steps run each time, the picture of the event goes once', [a, b, c].every((x) => x.r.sent === false && /morning update off/.test(x.r.reason || '') && stepsRan(x.r)) && a.r.board.sent === 1 && b.r.board.sent === 0 && c.r.board.sent === 0 && metas.length === m0 + 1 && JSON.parse(state.ctr_board_last)['stop-1'] === D, [a.r.board, b.r.board, c.r.board, metas.length - m0]);
    // the calendar step runs on every tick, before "already sent": CAL_MAX new events a day, not CAL_MAX a tick
    const OD3 = Object.assign({}, ENV, { ONEDRIVE_CLIENT_ID: 'c', ONEDRIVE_CLIENT_SECRET: 's' });
    docs = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, n: 'Doc' + i, e: '2026-11-' + String(10 + i) }));
    state = { agent_log: '[]' }; puts = []; m0 = metas.length;
    a = await tick(47, OD3); b = await tick(52, OD3); c = await tick(57, OD3);
    check('12 expiries waiting, three ticks: ' + CAL_MAX + ' calendar events that day (before: ' + CAL_MAX + ' on every tick)', puts.length === CAL_MAX && a.r.cal.written === CAL_MAX && b.r.cal.written === 0 && c.r.cal.written === 0 && metas.length === m0 + 1, [puts.length, a.r.cal, b.r.cal, c.r.cal]);
    check('... a tick after it, with OneDrive on: one write (the same calendar map), ' + b.n + ' requests', b.writes.length === 1 && /server_state/.test(b.writes[0]) && b.n <= 30, [b.n, b.writes]);
    const day2 = await tick(new Date('2026-10-20T04:47:00Z'), OD3);
    check('... and the next ' + CAL_MAX + ' the morning after', day2.r.cal.written === CAL_MAX && puts.length === 2 * CAL_MAX && new Set(puts.map((x) => x.url)).size === 2 * CAL_MAX, [day2.r.cal, puts.length]);
    const day3 = await tick(new Date('2026-10-21T04:47:00Z'), OD3), day3b = await tick(new Date('2026-10-21T04:52:00Z'), OD3);
    check('... the last 2 on the third morning, and nothing left for its second tick', day3.r.cal.written === 2 && day3b.r.cal.written === 0 && puts.length === 12, [day3.r.cal, day3b.r.cal, puts.length]);
    // a failed upload at :47 is tried again at :52, inside the same daily count
    docs = docs.slice(0, 3); state = { agent_log: '[]' }; puts = []; putFail = 2;
    a = await tick(47, OD3); putFail = 0; b = await tick(52, OD3);
    check('an upload that failed at :47 goes at :52', a.r.cal.written === 1 && /onedrive 503/.test(a.r.cal.error || '') && b.r.cal.written === 2 && puts.length === 3, [a.r.cal, b.r.cal, puts.length]);
    globalThis.fetch = f0; state = keep; metas.length = keepM; docs = keepDocs; equip = keepEquip; puts = []; }
  // 03/11/2026 (Supabase: tfugen-staging to be paused after 7 idle days; docs: a few requests each day): the morning brief does not read it
  check('the morning brief itself does not read the test database (the 5-minute tick does)', stagingCalls.length === 0, stagingCalls);
  j = await run(ENV, new Date('2026-10-19T05:47:00Z'), {});
  check('the 05:47 UTC call (08:47 Israel): not sent', !j.sent && metas.length === n + 1, j);
  // 06/11/2026 (weekend quiet): what was kept on Friday and Saturday rides on the next morning update, then is cleared
  { const n0 = metas.length;
    state.promises = JSON.stringify([{ id: 'p-20261106100000-abcd', status: 'done' }]);
    state.weekend_held = JSON.stringify([{ at: '2026-11-06T10:00:00.000Z', kind: 'reminder', text: 'reminder that was kept', ref: 'p-20261106100000-abcd' },
      { at: '2026-11-06T11:00:00.000Z', kind: 'agent', text: 'the weekly report of the quality agent' }]);
    const jw = await call({ force: true });
    const body = metas[n0] && JSON.stringify(metas[n0]);
    check('the morning update carries the kept list (the closed reminder dropped) and clears it', jw.sent && /\u05de\u05e1\u05d5\u05e3 \u05d4\u05e9\u05d1\u05d5\u05e2 \(1\)/.test(JSON.parse(body).template.components[0].parameters[0].text)
      && body.indexOf('weekly report of the quality agent') >= 0 && body.indexOf('reminder that was kept') < 0 && state.weekend_held === '[]' && JSON.parse(state.weekend_held_last).list.length === 2, { jw, body, held: state.weekend_held });
    const jn = await call({ force: true });
    check('the next update: no list', jn.sent && JSON.stringify(metas[metas.length - 1]).indexOf('\u05de\u05e1\u05d5\u05e3 \u05d4\u05e9\u05d1\u05d5\u05e2') < 0); }

  console.log('\n4. wiring');
  const mw = fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8');
  check('a machine path (pg_cron from the database)', /'\/api\/wa-morning'/.test(mw));
  const sql = fs.readFileSync(new URL('../../migrations/2026-10-20_wa_morning_cron.sql', import.meta.url), 'utf8');
  check('the first migration: pg_cron at 04:47 and 05:47 UTC, Sunday-Thursday, with the Vault secret', /cron\.schedule\('wa-morning', '47 4,5 \* \* 0-4'/.test(sql) && /x-notify-secret/.test(sql) && /revoke all on function private\.wa_morning_tick/.test(sql));
  // 25/12/2026: three ticks. The schedule was changed on the live project by the second migration (cron.alter_job, read back
  // from cron.job: jobid 13, active), and the repo's copy of the live schema carries the same schedule.
  const sql3 = fs.readFileSync(new URL('../../migrations/2026-12-25_wa_morning_three_ticks.sql', import.meta.url), 'utf8');
  const live = fs.readFileSync(new URL('../../tools/platform/schema-live.sql', import.meta.url), 'utf8');
  check('three ticks (25/12/2026): the migration alters the same job to minutes 47, 52 and 57, and schema-live.sql holds that schedule and not the old one',
    /cron\.alter_job\(\(select jobid from cron\.job where jobname = 'wa-morning'\), schedule := '47,52,57 4,5 \* \* 0-4'\)/.test(sql3)
    && /cron\.schedule\('wa-morning', '47,52,57 4,5 \* \* 0-4', 'select private\.wa_morning_tick\(\)'\)/.test(live) && !/cron\.schedule\('wa-morning', '47 4,5 /.test(live));
  const rt = fs.readFileSync(internalPath('project-files/routine-wa-assistant.md'), 'utf8');
  check('the assistant answers in a fixed format, numbered sections (20/10/2026: "not by sections")', /\u05e4\u05d5\u05e8\u05de\u05d8 \u05e7\u05d1\u05d5\u05e2/.test(rt) && /\u05de\u05d7\u05db\u05d4 \u05dc\u05da:\n   1\. /.test(rt));
  check('the assistant no longer sends the morning update itself', /מ-20\/10\/2026 השרת שולח אותו/.test(rt));

  console.log('\n5. calendar requests for expiries (20/10/2026, Michael: "do it: calendar slots")');
  check('the folder is inside the safety folder', OD_CAL === OD_ROOT + '_\u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4/_\u05ea\u05d5\u05e8\u05d9\u05dd \u05dc\u05d9\u05d5\u05de\u05df', OD_CAL);
  check('21 days before the expiry', eventDay('2026-11-30', '2026-10-20') === '2026-11-09');
  check('too close or expired: tomorrow', eventDay('2026-10-25', '2026-10-20') === '2026-10-21' && eventDay('2026-09-01', '2026-10-20') === '2026-10-21');
  check('a Friday moves to Sunday, a Saturday to Sunday', eventDay('2026-11-27', '2026-10-20') === '2026-11-08' && eventDay('2026-10-22', '2026-10-23') === '2026-10-25' && eventDay('2026-11-28', '2026-10-20') === '2026-11-08', [eventDay('2026-11-27', '2026-10-20'), eventDay('2026-10-22', '2026-10-23'), eventDay('2026-11-28', '2026-10-20')]);
  const rows = [{ t: 'equip', id: 7, n: 'Crane \u2014 hall', loc: 'A', vendor: 'V<x>', e: '2026-11-30' }, { t: 'docs', id: 3, n: 'Permit', e: '2026-09-01' }, { t: 'docs', id: 4, n: '', e: '2026-11-01' }, { t: 'docs', id: 5, n: 'Bad', e: '' }];
  let p = calendarPlan(rows, { 'docs:9:2026-11-01': 1, 'docs:3:2026-09-01': 1 }, '2026-10-20');
  check('already written: not again; nameless or dateless rows: skipped', p.todo.length === 1 && p.todo[0].key === 'equip:7:2026-11-30', p.todo);
  { // 03/11/2026: FORKEXT-1650, s "not relevant" with e left on 29/10, read as an urgent expiry
    const off = '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9';
    const sp = splitUrgent([{ n: 'FORKEXT-1650', e: '2026-10-29', s: off }, { n: 'Crane', e: '2026-10-29', s: '' }], '2026-11-03');
    check('not relevant row with e: not urgent, not waiting, not disqualified (03/11/2026)', sp.items.map((x) => x.n).join() === 'Crane' && !sp.waiting.length && !sp.disq.length);
    const yes = [off, '  ' + off + ' (01/11/2026)', off + ' \u05e0\u05e4\u05e1\u05dc'], no = ['\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05e4\u05e1\u05d5\u05dc', '\u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9 \u05e2\u05d3 \u05d4\u05d1\u05d3\u05d9\u05e7\u05d4'];
    check('expOff pairs: 3 real states match, 3 do not (03/11/2026)', yes.every((x) => expOff({ s: x })) && !no.some((x) => expOff({ s: x })) && !expOff({}) && !expOff(null));
    check('not relevant row with e: no calendar entry (03/11/2026)', calendarPlan([{ t: 'equip', id: 21, n: 'FORKEXT-1650', e: '2026-11-05', s: off + ' (01/11)' }, { t: 'equip', id: 22, n: 'Crane', e: '2026-11-05', s: '' }], {}, '2026-10-20').todo.map((x) => x.key).join() === 'equip:22:2026-11-05');
  }
  check('equipment of another area (resp_area): no calendar entry (21/10/2026 retro)', calendarPlan([{ t: 'equip', id: 11, n: 'NH3 valve', e: '2026-11-30', resp_area: '\u05e7\u05d9\u05e8\u05d5\u05e8 \u05d5\u05d0\u05de\u05d5\u05e0\u05d9\u05d4' }, { t: 'equip', id: 12, n: 'Crane', e: '2026-11-30', resp_area: null }], {}, '2026-10-20').todo.map((x) => x.key).join() === 'equip:12:2026-11-30');
  check('the sent map keeps only what is still in the window', JSON.stringify(p.keep) === JSON.stringify({ 'docs:3:2026-09-01': 1 }), p.keep);
  const f = JSON.parse(p.todo[0].file);
  check('the event: subject, 09:00-09:30 on the day, Israel time', f.subject === '\u05dc\u05ea\u05d0\u05dd: Crane - hall, A (\u05e2\u05d3 30/11/2026)' && f.start === '2026-11-09T09:00:00' && f.end === '2026-11-09T09:30:00' && f.tz === 'Israel Standard Time', f);
  check('the body: rtl, escaped, the vendor, no long dash', /^<div dir="rtl">/.test(f.html) && /V&lt;x&gt;/.test(f.html) && !/\u2014/.test(f.html + f.subject), f.html);
  const many = Array.from({ length: 9 }, (_, i) => ({ t: 'docs', id: i, n: 'D' + i, e: '2026-11-0' + (9 - i) }));
  p = calendarPlan(many, {}, '2026-10-20');
  check('at most ' + CAL_MAX + ' new a day, the nearest first', p.todo.length === CAL_MAX && p.todo[0].key === 'docs:8:2026-11-01', p.todo.map((x) => x.key));
  const OD = Object.assign({}, ENV, { ONEDRIVE_CLIENT_ID: 'c', ONEDRIVE_CLIENT_SECRET: 's' });
  docs = [{ id: 3, n: 'Permit', e: '2026-09-01' }]; equip = [{ id: 7, n: 'Crane', loc: 'A', vendor: 'V', e: '2026-11-30' }];
  state = { agent_log: '[]' }; puts = [];
  j = await run(ENV, mon, { dry: true });
  check('no OneDrive settings: skipped, nothing written', j.cal && j.cal.skipped && !puts.length, j.cal);
  j = await run(OD, mon, { dry: true });
  check('dry: lists what it would write, writes nothing', j.cal && j.cal.would.length === 2 && !puts.length && !(CAL_KEY in state), j.cal);
  j = await run(OD, mon, {});
  check('the 07:47 run: two files in the folder, the map saved', j.cal.written === 2 && puts.length === 2 && puts.every((x) => x.url.indexOf(encodeURIComponent('_\u05ea\u05d5\u05e8\u05d9\u05dd \u05dc\u05d9\u05d5\u05de\u05df')) > 0) && Object.keys(JSON.parse(state[CAL_KEY])).filter((k) => k[0] !== '#').length === 2 && JSON.parse(state[CAL_KEY])['#2026-10-19'] === 2, [j.cal, puts.map((x) => x.url), state[CAL_KEY]]);
  j = await run(OD, new Date('2026-10-19T04:48:00Z'), {});
  check('a second call: no file again, even when WhatsApp says already sent', j.reason === 'already sent today' && j.cal.written === 0 && puts.length === 2, j);
  equip = [{ id: 7, n: 'Crane', loc: 'A', vendor: 'V', e: '2027-11-30' }]; docs = [{ id: 3, n: 'Permit', e: '2026-09-01' }, { id: 4, n: 'Other', e: '2026-10-30' }, { id: 6, n: 'Third', e: '2026-10-31' }];
  putFail = 2; puts = [];
  j = await run(OD, new Date('2026-10-20T04:47:00Z'), {});
  const kept = JSON.parse(state[CAL_KEY]);
  check('a failed upload: only what was written is marked, the error is returned, the renewed item left the map', j.cal.written === 1 && /onedrive 503/.test(j.cal.error) && kept['docs:4:2026-10-30'] && !kept['docs:6:2026-10-31'] && !kept['equip:7:2026-11-30'], [j.cal, kept]);
  putFail = 0; n = metas.length; puts = [];
  equip = [{ id: 8, n: 'Hoist', e: '2026-11-20' }]; docs = [];
  j = await run(OD, new Date('2026-10-20T12:00:00Z'), { calendar: true });
  check('calendar only: any hour, the file written, no WhatsApp', j.cal.written === 1 && puts.length === 1 && metas.length === n, [j, metas.length - n]);

  equipUrls.length = 0; puts = [];
  equip = [{ id: 21, n: 'NH3 valve', e: '2026-11-20', resp_area: '\u05e7\u05d9\u05e8\u05d5\u05e8 \u05d5\u05d0\u05de\u05d5\u05e0\u05d9\u05d4' }]; docs = [];
  j = await run(OD, new Date('2026-10-20T12:00:00Z'), { calendar: true });
  check('calendar: the query leaves other areas out (resp_area=is.null), and a row that got through is not written (21/10/2026 retro)', equipUrls.length === 1 && /resp_area=is\.null/.test(equipUrls[0]) && j.cal.written === 0 && !puts.length, [equipUrls, j.cal]);

    { // 22/10/2026: an unfolded notebook (over LEARN_ALERT open entries) gets one line at the end; at or under, nothing
    const a = buildBrief([], [], '2026-10-22', false, [], null, 5, LEARN_ALERT + 19), b = buildBrief([], [], '2026-10-22', false, [], null, 5, LEARN_ALERT), c = buildBrief([], [], '2026-10-22', true, [], null, null, 49);
    check('the notebook line: over the limit it shows the count, at the limit nothing, and the compact form keeps it', a.includes('\u05d4\u05de\u05d7\u05d1\u05e8\u05ea \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8: 49') && a.includes(': 5.') && !b.includes('\u05d4\u05de\u05d7\u05d1\u05e8\u05ea') && c.includes('49'), { a, b, c }); }
  { // 27/10/2026 (Michael: "you know the inspection was done, so why urgent?"): inspected = waiting for the report, disqualified apart
    const T = '2026-10-27';
    const all = [{ n: 'fork extenders', e: '2026-10-29', d: '2026-10-25', s: '\u05e4\u05e1\u05d5\u05dc' }, { n: 'big bag cross', e: '2026-10-29', d: '2026-10-25', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4' },
      { n: 'gas controller', e: '2026-08-25', d: null, s: '\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3' }, { n: 'old check', e: '2026-10-30', d: '2026-09-01', s: '' }, { n: 'form 9', e: '2026-10-28' }];
    const sp = splitUrgent(all, T);
    check('split: disqualified apart, inspected in the last ' + WAIT_DAYS + ' days waits for its report, an old inspection and the rest stay urgent', sp.disq.map((x) => x.n).join() === 'fork extenders' && sp.waiting.map((x) => x.n).join() === 'big bag cross' && sp.items.map((x) => x.n).join() === 'gas controller,old check,form 9', sp);
    check('split: an inspection dated after today does not count', splitUrgent([{ n: 'x', e: T, d: '2026-10-28' }], T).items.length === 1);
    const full = buildBrief(sp.items, [], T, false, [], null, null, null, false, sp.waiting, sp.disq), urg = buildBrief(sp.items, [], T, false, [], null, null, null, true, sp.waiting, sp.disq), cmp = buildBrief(sp.items, [], T, true, [], null, null, null, false, sp.waiting, sp.disq);
    check('brief: a line "waiting for the report" with the inspection date, and "disqualified" apart; also in "what is urgent" and the compact form', full.includes('\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e1\u05e7\u05d9\u05e8') && full.includes('25/10/2026') && full.includes('\u05e4\u05e1\u05d5\u05dc, \u05de\u05d7\u05db\u05d4 \u05dc\u05d4\u05d7\u05dc\u05e4\u05d4') && full.indexOf('big bag cross') > full.indexOf('\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e1\u05e7\u05d9\u05e8') && urg.includes('\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e1\u05e7\u05d9\u05e8') && urg.includes('\u05e4\u05e1\u05d5\u05dc') && cmp.includes('\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e1\u05e7\u05d9\u05e8'), { full, urg, cmp });
    check('brief: without the new lists it is as before', buildBrief(sp.items, [], T, false, [], null, null, null) === buildBrief(sp.items, [], T, false, [], null, null, null, false, [], []));
  }
  { // 27/10/2026: a row whose state passes while its latest note or deficiencies say it failed
    const rows = [{ n: 'extenders', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: 'safe load | 27/10/2026 Claude (routine-wa-assistant): \u05e0\u05e4\u05e1\u05dc \u05d1\u05d1\u05d3\u05d9\u05e7\u05d4 25/10/2026', deficiencies: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4' },
      { n: 'old fail', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: '\u05e0\u05e4\u05e1\u05dc 2024 | 27/10/2026 Claude: \u05e0\u05d1\u05d3\u05e7, \u05ea\u05e7\u05d9\u05df', deficiencies: '' },
      { n: 'deficiency', s: '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9', notes: '', deficiencies: '\u05dc\u05d0 \u05ea\u05e7\u05d9\u05df: \u05e1\u05d3\u05e7' },
      { n: 'history', s: '\u05de\u05d5\u05ea\u05e8 \u05dc\u05e9\u05d9\u05de\u05d5\u05e9', notes: '\u05e0\u05de\u05e6\u05d0 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df, \u05e0\u05d1\u05d3\u05e7 \u05e9\u05d5\u05d1 \u05d5\u05e0\u05de\u05e6\u05d0 \u05ea\u05e7\u05d9\u05df.', deficiencies: '' },
      { n: 'marked', s: '\u05e4\u05e1\u05d5\u05dc', notes: '\u05e0\u05e4\u05e1\u05dc', deficiencies: '' }, { n: 'negated', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: '\u05dc\u05d0 \u05e0\u05e4\u05e1\u05dc', deficiencies: '' }];
    const c = rowContradictions(rows);
    check('contradiction: fit + latest note "disqualified", or fit + a failing deficiency; an older note, a free-text history note (3 false alarms live, 27/10), a row already disqualified, and "not disqualified" are not', c.join() === 'extenders,deficiency', c);
    { const waste = rowContradictions([{ n: 'compressor', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: '', deficiencies: '\u05d4\u05e6\u05d8\u05d1\u05e8\u05d5\u05ea \u05e4\u05e1\u05d5\u05dc\u05ea \u05d1\u05de\u05d3\u05d7\u05e1' }, { n: 'real', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: '', deficiencies: '\u05d4\u05e6\u05d9\u05d5\u05d3 \u05e4\u05e1\u05d5\u05dc' }, { n: 'plural', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: '', deficiencies: '\u05d4\u05e8\u05ea\u05de\u05d5\u05ea \u05e4\u05e1\u05d5\u05dc\u05d5\u05ea' }, { n: 'verb', s: '\u05db\u05e9\u05d9\u05e8 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4', notes: '', deficiencies: '\u05e0\u05e4\u05e1\u05dc\u05d5 \u05d1\u05d1\u05d3\u05d9\u05e7\u05d4' }]);
      check('contradiction: the word "waste" (\u05e4\u05e1\u05d5\u05dc\u05ea) in a deficiency is not "disqualified" (28/10/2026 retro); "\u05e4\u05e1\u05d5\u05dc" still is', waste.join() === 'real,plural,verb', waste); }
    const b = buildBrief([], [], '2026-10-27', false, [], null, null, null, false, [], [], c), u = buildBrief([], [], '2026-10-27', false, [], null, null, null, true, [], [], c);
    check('brief: a contradiction line in the morning update, not in "what is urgent"', b.includes('\u05e9\u05d5\u05e8\u05d4 \u05e1\u05d5\u05ea\u05e8\u05ea') && b.includes('extenders') && !u.includes('\u05e9\u05d5\u05e8\u05d4 \u05e1\u05d5\u05ea\u05e8\u05ea'), { b, u });
  }
  {
    // 28/10/2026 (review of Michael's chat): a name written twice, and a cut in the middle of a word.
    const twice = clip('\u05d6\u05d5\u05d2 \u05de\u05d0\u05e8\u05d9\u05da - \u05d6\u05d5\u05d2 \u05de\u05d0\u05e8\u05d9\u05da \u05d1\u05d0\u05d5\u05e8\u05da 1650', 40);
    check('clip: a head written twice is printed once', twice === '\u05d6\u05d5\u05d2 \u05de\u05d0\u05e8\u05d9\u05da \u05d1\u05d0\u05d5\u05e8\u05da 1650', twice);
    const long = clip('aaaa bbbb cccc dddd eeee ffff gggg', 20);
    check('clip: a cut ends on a whole word, with ...', long === 'aaaa bbbb cccc...' && long.length <= 20, long);
    // 12/11/2026: the 05:47 update stopped inside a quote; a cut ends on a whole sentence when one fits
    const q = 'a1 b1 c1 d1 e1 f1 g1 h1 i1 j1. then "yes" right after a question that was not asked at all';
    check('clip: ends on the last whole sentence that fits (no "...", no open quote)', clip(q, 60) === 'a1 b1 c1 d1 e1 f1 g1 h1 i1 j1.', clip(q, 60));
    check('clip: a semicolon closes a sentence too', clip('aaaa bbbb cccc dddd eeee; ffff gggg hhhh iiii jjjj kkkk', 40) === 'aaaa bbbb cccc dddd eeee.', clip('aaaa bbbb cccc dddd eeee; ffff gggg hhhh iiii jjjj kkkk', 40));
    check('clip: a first sentence longer than 40% is not dropped for a tiny one; a long first sentence is cut on a word', clip('ok. aaaa bbbb cccc dddd eeee ffff gggg hhhh', 30) === 'ok. aaaa bbbb cccc dddd...' && clip('v1.2 aaaa bbbb cccc dddd eeee ffff', 20).endsWith('...'), [clip('ok. aaaa bbbb cccc dddd eeee ffff gggg hhhh', 30), clip('v1.2 aaaa bbbb cccc dddd eeee ffff', 20)]);
    check('clip: short text unchanged, a dash that is not a repeat stays', clip('a - b', 50) === 'a - b' && clip('VARIOGARD - x', 50) === 'VARIOGARD - x');
  }
  { // 02/11/2026 (the assistant's chat, Michael: "do it: fix it in the server"): the update of 02/11/2026 07:47, as sent
    const { notesOpen, itemName } = await import('./_build/wa-morning.mjs');
    const dev = { agent: 'dev', at: '2026-11-01T19:00:00Z', text: 'תוקן: העוזר יכול עכשיו לשלוח לך בוואטסאפ גם קבצי Word ו-Excel ישנים (.doc/.xls), כמו טופס המינוי לאדם כשיר עם הלוגו.' };
    const asst = { agent: 'routine-wa-assistant', at: '2026-11-01T17:00:00Z', text: 'הטופס למינוי אדם כשיר (עם הלוגו) הוא קובץ.doc ישן, והשליחה בוואטסאפ לא תומכת בו. הפיתוח יתקן. אשלח כשזה מוכן.' };
    const other = { agent: 'routine-quality', at: '2026-11-01T16:00:00Z', text: 'נבדקו 60 הודעות, אין שגיאות.' };
    const kept = notesOpen([dev, asst, other]);
    check('morning notes: an older note on the same subject is left out once a newer one says it is fixed; other notes stay', kept.length === 2 && kept[0] === dev && kept[1] === other, kept.map((x) => x.agent));
    check('morning notes: an older "fixed" stays when the newer one on the subject is still open', notesOpen([asst, dev]).length === 2);
    { // 03/11/2026 (retro): "not sent" is not "sent": a negated done word does not hide the older open note
      const neg = { agent: 'dev', text: 'המייל לשרון לא נשלח: חסר קובץ של הצעת המחיר, צריך החלטה' };
      const old = { agent: 'routine-wa-assistant', text: 'מחכה לאישורך: טיוטת המייל לשרון עם הצעת המחיר' };
      check('morning notes: a negated "not sent" does not hide an older open note', notesOpen([neg, old]).length === 2);
      // pairs (retro rule, 02/11/2026): 3 lines that must count as done, 3 that must not
      const mk = (t) => ({ agent: 'dev', text: t + ' \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05e9\u05e8\u05d5\u05df \u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8' });
      const hides = (t) => notesOpen([mk(t), old]).length === 1;
      check('morning notes pairs: "sent", "fixed", "done" hide the older note; "not sent", "not yet sent", "is not fixed" do not', hides('\u05e0\u05e9\u05dc\u05d7') && hides('\u05ea\u05d5\u05e7\u05df') && hides('\u05d1\u05d5\u05e6\u05e2') && !hides('\u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7') && !hides('\u05d8\u05e8\u05dd \u05e0\u05e9\u05dc\u05d7') && !hides('\u05d0\u05d9\u05e0\u05d5 \u05ea\u05d5\u05e7\u05df'));
    }
    const b = buildBrief([{ n: 'זוג מאריך קלשונים באורך 1650 מ"מ, כנ"ל', e: '2026-10-29' }], [], '2026-11-02', false, [dev, asst], null, null, null);
    check('morning brief: the expiry name loses its trailing "כנ"ל", and the closed note is not in it', !/כנ"ל/.test(b) && /מאריך קלשונים באורך 1650/.test(b) && !/הפיתוח יתקן/.test(b) && /תוקן: העוזר/.test(b), b);
    check('itemName: only a trailing "כנ"ל" (also ״ and ”), nothing else', itemName('X, כנ״ל') === 'X' && itemName('X כנ”ל') === 'X' && itemName('כנ"ל בתחילה') === 'כנ"ל בתחילה');
  }
  { // 14/11/2026 (Michael: "do it: monthly invoice summary"): first workday of the month, 08:00-12:00 Israel, once
    const { invMonthDue, invMonthText, invMonthStep, INV_MONTH_KEY, invMonthRead } = await import('./_build/wa-morning.mjs');
    // 20/11/2026 (retro 15/11): the read asks only for the month (PostgREST stops at 1000 rows in silence)
    { const q = invMonthRead('2026-10'), d = invMonthRead('2026-12'), j = invMonthRead('2026-01');
      check('invMonthRead: only the month: received 30/09 to 02/11 (a day wider for Israel), or undated receipt with inv_date in October; limit 1000',
        /received_at\.gte\.2026-09-30,received_at\.lt\.2026-11-02/.test(q) && /received_at\.is\.null,inv_date\.gte\.2026-10-01,inv_date\.lt\.2026-11-01/.test(q) && /limit=1000$/.test(q) && !/limit=2000/.test(q), q);
      check('invMonthRead: December runs into January, January starts on 31/12', /received_at\.lt\.2027-01-02/.test(d) && /inv_date\.lt\.2027-01-01/.test(d) && /received_at\.gte\.2025-12-31/.test(j), [d, j]); }
    // winter: Israel = UTC+2. 01/11/2026 is a Sunday; 01/12/2026 a Tuesday; 01/01/2027 a Friday
    check('invMonthDue: Sunday 01/11 08:10 = October; 07:59 and 12:00 = not yet / too late; already sent = no',
      invMonthDue(new Date('2026-11-01T06:10:00Z'), null) === '2026-10' && invMonthDue(new Date('2026-11-01T05:59:00Z'), null) === null
      && invMonthDue(new Date('2026-11-01T10:00:00Z'), null) === null && invMonthDue(new Date('2026-11-01T06:10:00Z'), '2026-10') === null);
    check('invMonthDue: January gives December of last year, Friday 01/01 waits for Sunday 03/01, day 8 is too late',
      invMonthDue(new Date('2027-01-01T06:10:00Z'), null) === null && invMonthDue(new Date('2027-01-03T06:10:00Z'), '2026-11') === '2026-12'
      && invMonthDue(new Date('2026-12-08T06:10:00Z'), '2026-10') === null && invMonthDue(new Date('2026-12-01T06:10:00Z'), '2026-10') === '2026-11');
    const rows = [
      { supplier: 'אלפא', num: '1', amount: 1000, currency: 'ILS', received_at: '2026-10-05T08:00:00Z', forwarded_at: '2026-10-05T09:00:00Z', approved_at: '2026-10-06T09:00:00Z', has_report: true, chk: false },
      { supplier: 'אלפא', num: '2', amount: 2500.4, currency: 'ILS', received_at: '2026-10-20T08:00:00Z', forwarded_at: null, approved_at: null, has_report: false, chk: false },
      { supplier: 'בטא', num: '3', amount: 800, currency: 'EUR', received_at: '2026-10-21T08:00:00Z', forwarded_at: '2026-10-21T09:00:00Z', approved_at: null, has_report: null, chk: true },
      { supplier: 'גמא', num: '4', amount: null, currency: 'ILS', received_at: null, inv_date: '2026-10-11', forwarded_at: null, approved_at: null, has_report: null, chk: true },
      { supplier: 'דלתא', num: '5', amount: 99, currency: 'ILS', received_at: '2026-10-31T23:30:00Z', forwarded_at: null, has_report: null, chk: false }, // 01/11 in Israel
      { supplier: 'דלתא', num: '6', amount: 77, currency: 'ILS', received_at: '2026-09-30T20:00:00Z', forwarded_at: null, has_report: null, chk: false },
    ];
    const t = invMonthText(rows, '2026-10');
    check('invMonthText: October = 4 rows (Israel day, inv_date when no received_at), totals per currency, no conversion',
      /אוקטובר 2026/.test(t) && /- 4 חשבוניות, סך הכול 3,500 ש"ח, 800 אירו \(1 בלי סכום\)/.test(t) && !/דלתא/.test(t), t);
    check('invMonthText: forwarded, approved, not forwarded by supplier, to check, no report, top supplier, the file',
      /הועברו להנהלת חשבונות: 2, אושרו: 1/.test(t) && /עוד לא הועברו: 2 \(אלפא, גמא\)/.test(t) && /לבדוק: 2/.test(t) && /בלי תסקיר: 1/.test(t)
      && /הספקים הגדולים: אלפא 3,500/.test(t) && /ספר חשבוניות\.xlsx/.test(t), t);
    check('invMonthText: keyboard characters only, at most MAX_CHARS', !/[–—־“”״…]/.test(t) && t.length <= MAX_CHARS);
    const many = Array.from({ length: 80 }, (_, i) => ({ supplier: 'ספק ארוך מאוד מספר ' + i, num: String(i), amount: 10 + i, currency: 'ILS', received_at: '2026-10-10T08:00:00Z', forwarded_at: null, chk: true, has_report: false }));
    const tm = invMonthText(many, '2026-10');
    check('invMonthText: 80 suppliers stay under MAX_CHARS, the first three named and "ועוד"', tm.length <= MAX_CHARS && /- 80 חשבוניות/.test(tm) && /ועוד\)/.test(tm), tm.length);
    check('invMonthText: an empty month says so', /לא נרשמו חשבוניות/.test(invMonthText(rows, '2026-08')));
    // the step: sends once, kind agent, marks the month; a failed read sends nothing and marks nothing
    state = {}; metas = []; logs = []; invRows = rows; invFail = true;
    const f = await invMonthStep(ENV, new Date('2026-11-01T06:10:00Z')).catch((e) => ({ thrown: String(e.message) }));
    check('invMonthStep: a failed read = no message and the month is not marked (next tick tries again)', metas.length === 0 && !(INV_MONTH_KEY in state), f);
    invFail = false;
    const s1 = await invMonthStep(ENV, new Date('2026-11-01T06:10:00Z'));
    const sent = metas.map((x) => JSON.stringify(x)).join(' ');
    check('invMonthStep: Sunday 08:10 sends October to Michael and marks the month', s1 && s1.sent && s1.month === '2026-10' && metas.length >= 1 && /\\u05e1\\u05d9\\u05db\\u05d5\\u05dd|סיכום/.test(sent) && JSON.parse(state[INV_MONTH_KEY]).month === '2026-10', [s1, state[INV_MONTH_KEY]]);
    const n = metas.length;
    const s2 = await invMonthStep(ENV, new Date('2026-11-01T06:15:00Z'));
    check('invMonthStep: the next tick sends nothing', s2 === null && metas.length === n, s2);
    check('invMonthStep: the read carries the month filter', invUrls.length > 0 && invUrls.every((u) => /received_at\.gte\.2026-09-30/.test(u)), invUrls);
    check('invMonthStep: a line in notifications_log with kind inv_month', logs.some((l) => l.event_type === 'inv_month' && l.payload.month === '2026-10'));
    check('watch() runs the monthly step (part 3, 07/12/2026)', /const im = await \(inPart\(part, 3\) \? invMonthStep\(env, now\)/.test(fs.readFileSync('../../functions/api/wa-morning.js', 'utf8')));
  }
  { // 14/11/2026 (Michael: "בצע" on idea 42): what is really used, once a month, and the ranked checks only he can do
    const { usageDue, usageCount, usageText, usageStep, USAGE_KEY, CHECKS_KEY, USAGE_MAX, USAGE_APP } = await import('./_build/wa-morning.mjs');
    check('usageDue: same first workday as the invoices but from 09:00; 08:30 = not yet; sent = no',
      usageDue(new Date('2026-11-01T07:05:00Z'), null) === '2026-10' && usageDue(new Date('2026-11-01T06:30:00Z'), null) === null && usageDue(new Date('2026-11-01T07:05:00Z'), '2026-10') === null);
    const msgs = [{ text: 'סכם את המייל' }, { text: 'סכם: הישיבה' }, { text: 'השווה שתי הצעות' }, { text: '1. מה דחוף', choice: 1 }, { text: '1. קודם לבדוק את המלגזה' }, { text: 'מה המצב', voice: true },
      { text: '📎 תסקיר.pdf', media_id: 'm' }, { text: '[ניסוי] סכם' }, { text: '[אימון] נוהל' }, { text: 'סכמתי' }, null];
    const app = [{ table_name: 'tour_hazards' }, { table_name: 'tour_hazards' }, { table_name: 'tasks' }, { table_name: 'web_vitals' }, { table_name: 'inc' }];
    const c = usageCount(msgs, app);
    check('usageCount: drills and tests ("[...") do not count; voice, taps, files; "סכמתי" is not the command',
      c.msgs === 8 && c.voice === 1 && c.taps === 1 && c.files === 1 && c.cmds['סכם'] === 2 && c.cmds['השווה'] === 1 && !c.cmds['נוהל'], c);
    check('usageCount: app writes only for the listed modules; inc (rare on purpose) and web_vitals are not listed',
      c.app.tour_hazards === 2 && c.app.tasks === 1 && !('inc' in c.app) && !('web_vitals' in c.app) && c.appOff.indexOf('med') >= 0 && !Object.keys(USAGE_APP).includes('inc') && !['ncr', 'ppe', 'ctr'].some((k) => k in USAGE_APP), c.app);
    const prev = { cmdsOff: ['נוהל', 'סכם'], appOff: ['med'] };
    const checks = [{ t: 'פתח את הקישור להתקנה בכרום באייפון' }, { t: 'שלח "השווה" עם שתי הצעות' }, 'שלישי', 'רביעי', 'חמישי', 'שישי שלא מופיע'];
    const t = usageText(c, prev, checks, '2026-10');
    check('usageText: counts, commands used, app writes, unused this month, two months unused marked apart',
      /אוקטובר 2026/.test(t) && /הודעות שלך לעוזר: 8 \(קוליות 1, כפתורים 1, קבצים 1\)/.test(t) && /סכם 2, השווה 1/.test(t) && /ליקויי סיור 2, משימות 1/.test(t)
      && /חודשיים בלי שימוש[^\n]*נוהל[^\n]*בדיקות רפואיות/.test(t) && !/לא בשימוש החודש:[^\n]*נוהל/.test(t) && /לא בשימוש החודש:[^\n]*תחקיר/.test(t), t);
    check('usageText: at most 5 checks, numbered in order; keyboard characters only; under USAGE_MAX',
      /\n1\. פתח את הקישור/.test(t) && /\n5\. חמישי/.test(t) && !/שישי שלא מופיע/.test(t) && !/[–—־“”…]/.test(t) && t.length <= USAGE_MAX, t.length);
    const long = usageText(c, null, Array.from({ length: 5 }, () => ({ t: 'א'.repeat(300) })), '2026-10');
    check('usageText: long checks are cut and the text stays under USAGE_MAX', long.length <= USAGE_MAX, long.length);
    check('usageText: no checks list = no checks title', !/בדיקות שרק אתה/.test(usageText(c, null, [], '2026-10')));
    // the step
    state = { [CHECKS_KEY]: JSON.stringify(checks) }; metas = []; logs = []; useMsgs = msgs.filter(Boolean).map((p) => ({ payload: p })); useApp = app; useUrls.length = 0;
    const u1 = await usageStep(ENV, new Date('2026-11-01T07:05:00Z'));
    check('usageStep: sends once on the first workday from 09:00, reads 30 days, keeps this month for the next one',
      u1 && u1.sent && metas.length >= 1 && useUrls.some((u) => /audit_log\?select=table_name&source=eq\.app&ts=gte\./.test(u)) && JSON.parse(state[USAGE_KEY]).month === '2026-10' && JSON.parse(state[USAGE_KEY]).cmdsOff.indexOf('נוהל') >= 0, [u1, state[USAGE_KEY]]);
    const n = metas.length;
    check('usageStep: the next tick sends nothing', (await usageStep(ENV, new Date('2026-11-01T07:10:00Z'))) === null && metas.length === n);
    check('usageStep: a notifications_log line usage_month', logs.some((l) => l.event_type === 'usage_month' && l.payload.month === '2026-10'));
    check('watch() runs the usage step (part 3, 07/12/2026)', /const um = await \(inPart\(part, 3\) \? usageStep\(env, now\)/.test(fs.readFileSync('../../functions/api/wa-morning.js', 'utf8')));
  }
  { // 20/11/2026 (stateCas on the promises): the assistant saves a promise between this cron's read and its write
    const K = 'promises';
    state[K] = JSON.stringify([{ id: 'p-a', at: '2026-11-17T08:00:00.000Z', agent: 'routine-wa-assistant', text: 'first', status: 'open' }]); sver[K] = (sver[K] || 0) + 1;
    casRead[K] = () => { const l = JSON.parse(state[K]); l.push({ id: 'p-b', at: '2026-11-17T13:01:59.000Z', agent: 'routine-wa-assistant', text: 'saved meanwhile', status: 'open' }); state[K] = JSON.stringify(l); sver[K]++; };
    await watch(ENV, new Date('2026-11-17T13:02:00Z'));
    const ids = JSON.parse(state[K]).map((x) => x.id);
    check('promises: the evening list is added (Tuesday 15:00) and a promise the assistant saved between the read and the write is kept', ids.indexOf('p-a') >= 0 && ids.indexOf('p-b') >= 0 && ids.indexOf('p-evening-20261117') >= 0, ids);
    const n = ids.length;
    await watch(ENV, new Date('2026-11-17T13:20:00Z'));
    check('...and the same hour again adds nothing', JSON.parse(state[K]).length === n);
  }
  { // 27/11/2026 (idea 49): one line "overdue" for Michael only: open hazards and tasks past due, and the oldest
    const o = overdueSummary([{ due: '2026-08-01' }, { due: '2026-11-20' }, { due: '2026-12-01' }], [{ due: '2026-11-26' }, { due: null }, { due: '' }], '2026-11-27');
    check('overdue: counts only rows with a due date before today', o && o.h === 2 && o.t === 1, o);
    check('overdue: the oldest in days (01/08 to 27/11 = 118)', o && o.oldest === 118, o);
    check('overdue: nothing overdue = no summary and no line', overdueSummary([{ due: '2026-12-01' }], [], '2026-11-27') === null && overdueLine(null) === '');
    const line = overdueLine(o);
    check('overdue: the line is in the full update and in the compact one', buildBrief([], [], '2026-11-27', false, [], null, null, null, false, [], [], [], o).includes(line) && buildBrief([], [], '2026-11-27', true, [], null, null, null, false, [], [], [], o).includes(line), line);
    check('overdue: not in the urgent answer', !buildBrief([], [], '2026-11-27', false, [], null, null, null, true, [], [], [], o).includes(line));
    check('overdue: only keyboard characters (no long dash)', !/[\u2014\u2013]/.test(line));
  }
  { // 04/12/2026: an agent that did not report for longer than its schedule allows is named in the update (once a day: the update itself is sent once)
    const now = new Date('2026-12-06T05:00:00Z'), D = (n) => new Date(now.getTime() - n * 86400000).toISOString();
    const base = Object.keys(SILENT_DAYS).map((k) => ({ agent: 'routine-' + k, ok: true, at: D(1) }));
    check('silent: everyone reported yesterday = nobody quiet', silentAgents(base, now).length === 0);
    const quiet = base.filter((x) => x.agent !== 'routine-quality').concat([{ agent: 'routine-quality', ok: true, at: D(6) }]);
    let q = silentAgents(quiet, now);
    check('silent: a Sunday-Thursday agent quiet 6 days is named, with its last report', q.length === 1 && q[0].agent === 'quality' && q[0].since === D(6), q);
    check('silent: the same agent quiet 4 days (a weekend and a missed run) is not named yet', silentAgents(base.filter((x) => x.agent !== 'routine-quality').concat([{ agent: 'routine-quality', ok: true, at: D(4) }]), now).length === 0);
    const weekly = base.filter((x) => x.agent !== 'routine-quotes').concat([{ agent: 'routine-quotes', ok: true, at: D(9) }]);
    check('silent: a weekly agent quiet 9 days is fine, 11 is quiet', silentAgents(weekly, now).length === 0 && silentAgents(weekly.filter((x) => x.agent !== 'routine-quotes').concat([{ agent: 'routine-quotes', ok: true, at: D(11) }]), now).length === 1);
    const mon = base.filter((x) => x.agent !== 'routine-compliance').concat([{ agent: 'routine-compliance', ok: true, at: D(40) }]);
    check('silent: a monthly agent quiet 40 days is named', silentAgents(mon, now).map((x) => x.agent).join() === 'compliance');
    check('silent: a failed last report is the failed list job, not quiet (reported 1 day ago)', silentAgents(base.map((x) => (x.agent === 'routine-quality' ? Object.assign({}, x, { ok: false }) : x)), now).length === 0);
    check('silent: the name with and without "routine-" is the same agent', silentAgents(base.filter((x) => x.agent !== 'routine-quality').concat([{ agent: 'quality', ok: true, at: D(1) }]), now).length === 0);
    check('silent: no row at all and a short log = unknown, not quiet', silentAgents([{ agent: 'routine-quality', ok: true, at: D(1) }], now).length === 0);
    const long = silentAgents([{ agent: 'routine-quality', ok: true, at: D(1) }, { agent: 'routine-old', ok: true, at: D(50) }], now);
    check('silent: no row at all but the log reaches back 50 days = quiet since the log start', long.length === Object.keys(SILENT_DAYS).length - 1 - Object.keys(WM.SILENT_FROM).length && long[0].since === D(50), long.length);
    check('silent: on-demand agents (worker-now, dev-fire) are never quiet', SILENT_ON_DEMAND.every((k) => !(k in SILENT_DAYS)) && !silentAgents(base, now).some((x) => SILENT_ON_DEMAND.includes(x.agent)));
    check('silent: bad input does not throw', silentAgents(null, now).length === 0 && silentAgents([null, { agent: 'x', at: 'bad' }], now).length === 0);
    const line = silentLine([{ agent: 'quality', since: D(6) }, { agent: 'routine-quotes', since: D(11) }, { agent: 'routine-coa', since: D(12) }, { agent: 'routine-inspector', since: D(13) }]);
    check('silent: the line names 3 agents with DD/MM/YYYY and counts the rest', /^\u05e1\u05d5\u05db\u05e0\u05d9\u05dd \u05e9\u05e9\u05d5\u05ea\u05e7\u05d9\u05dd: /.test(line) && (line.match(/\d{2}\/\d{2}\/\d{4}/g) || []).length === 3 && /\u05d5\u05e2\u05d5\u05d3 1\.$/.test(line), line);
    check('silent: one agent = singular, nothing = no line', /^\u05e1\u05d5\u05db\u05df \u05e9\u05e9\u05d5\u05ea\u05e7: /.test(silentLine([{ agent: 'quality', since: D(6) }])) && silentLine([]) === '');
    check('silent: only keyboard characters (no long dash)', !/[\u2014\u2013]/.test(line));
    const sl = [{ agent: 'quality', since: D(6) }], one = silentLine(sl);
    check('silent: the line is in the full update and in the compact one, after the failed line', buildBrief([], ['routine-coa'], '2026-12-06', false, [], null, null, null, false, [], [], [], null, sl).split('\n').join('|').includes(one) && buildBrief([], [], '2026-12-06', true, [], null, null, null, false, [], [], [], null, sl).includes(one));
    check('silent: not in the urgent answer', !buildBrief([], [], '2026-12-06', false, [], null, null, null, true, [], [], [], null, sl).includes(one));
    check('silent: without it the update is as before', !buildBrief([], [], '2026-12-06', false, [], null, null, null, false, [], [], [], null, []).includes('\u05e9\u05e9\u05d5\u05ea\u05e7'));
    // sync with the system map: every scheduled agent that writes agent_report is in the table (or is on demand, or off on purpose)
    const nodes = JSON.parse(fs.readFileSync(internalPath('project-files/system-map/data.json'), 'utf8')).nodes;
    const missing = nodes.filter((n) => n.zone !== 'assistant' && n.reports === true && n.key && !/\*\*\u05db\u05d1\u05d5\u05d9/.test(n.name) && !WM.SILENT_OFF.includes(n.key) && !(n.key in SILENT_DAYS) && !SILENT_ON_DEMAND.includes(n.key)).map((n) => n.key);
    check('silent: every reporting agent in the system map is in SILENT_DAYS or SILENT_ON_DEMAND', missing.length === 0, missing);
    const extra = Object.keys(SILENT_DAYS).filter((k) => !nodes.some((n) => n.key === k));
    check('silent: nothing in SILENT_DAYS is missing from the system map', extra.length === 0, extra);
    // 29/12/2026: the three wrong lines of the update of 28/12/2026
    const heb = /[\u0590-\u05ff]/;
    const noName = Object.keys(SILENT_DAYS).concat(SILENT_ON_DEMAND, nodes.filter((n) => n.reports === true && n.key && n.zone !== 'assistant').map((n) => n.key))
      .filter((k) => !heb.test(agentName(k)) || !heb.test(agentName('routine-' + k)));
    check('names: every agent has a Hebrew name, with and without "routine-"', noName.length === 0, noName);
    check('silent: switched-off agents are never quiet', WM.SILENT_OFF.length === 2 && WM.SILENT_OFF.every((k) => !(k in SILENT_DAYS)));
    const old = [{ agent: 'routine-old', ok: true, at: '2026-10-29T12:00:00Z' }].concat(Object.keys(SILENT_DAYS).filter((k) => !(k in WM.SILENT_FROM)).map((k) => ({ agent: k, ok: true, at: '2026-12-27T05:00:00Z' })));
    check('silent: radar and prompt-audit are not quiet before their first report can arrive', silentAgents(old, new Date('2026-12-28T05:47:00Z')).length === 0, silentAgents(old, new Date('2026-12-28T05:47:00Z')));
    const later = silentAgents(old.map((x) => Object.assign({}, x, { at: x.agent === 'routine-old' ? x.at : '2027-01-19T05:00:00Z' })), new Date('2027-01-20T05:47:00Z'));
    check('silent: radar that never reported is named in Hebrew once its time passed', later.map((x) => x.agent).join() === 'radar' && silentLine(later).includes('\u05e8\u05d3\u05d0\u05e8 \u05d4\u05e8\u05d2\u05d5\u05dc\u05e6\u05d9\u05d4') && !silentLine(later).includes('radar'), silentLine(later));
    // a full day: long expiries and long counts, six notes: one short line of a worker is still shown
    const items = [1, 2, 3, 4, 5].map((i) => ({ n: '\u05d3\u05d5\u05d3 \u05e9\u05de\u05df \u05ea\u05e8\u05de\u05d9 TO-2391' + i + ' \u05e7\u05d8\u05df \u05d9\u05de\u05e0\u05d9 \u05e0\u05e6\u05d9\u05dc\u05d5\u05ea \u05e9\u05e0\u05ea\u05d9\u05ea', e: '2026-11-2' + i }));
    const many = [1, 2, 3, 4, 5, 6].map(() => ({ agent: 'routine-quality', text: '\u05e0\u05de\u05e6\u05d0\u05d5 \u05e9\u05dc\u05d5\u05e9\u05d4 \u05e4\u05e8\u05d9\u05d8\u05d9\u05dd \u05e9\u05dc\u05d0 \u05e0\u05e1\u05d2\u05e8\u05d5 \u05d1\u05d6\u05de\u05df \u05d5\u05e6\u05e8\u05d9\u05da \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d0\u05d5\u05ea\u05dd \u05d4\u05d9\u05d5\u05dd' }));
    for (const compact of [false, true]) for (const full of [0, 1, 2, 3]) {
      const t = buildBrief(items, ['routine-coa'], '2026-12-28', compact, many, null, 3, 30, false, [{ n: 'x'.repeat(40), d: '2026-12-01' }],
        full > 0 ? [{ n: 'y'.repeat(40) }] : [], ['z'.repeat(40), 'w'.repeat(40)].slice(0, Math.max(0, full - 1)));
      check('notes: at least one worker line is shown (compact=' + compact + ', fill ' + full + ')', t.length <= MAX_CHARS && t.includes(agentName('routine-quality') + ':'), t);
    }
  }

  console.log('\n11. trainings, hearing tests and contractors in the update and in the calendar (25/12/2026, integration matrix gap 1)');
  { const HEIGHT = '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4', OFF = '\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc';
    const src = { tr: [{ n: '\u05de\u05dc\u05d2\u05d6\u05d4', e: '2026-10-21', w: '\u05d3\u05e0\u05d9 \u05db\u05d4\u05df' }, { n: '\u05de\u05dc\u05d2\u05d6\u05d4', e: '2026-10-21', w: '\u05d9\u05d5\u05e1\u05d9 \u05dc\u05d5\u05d9' }, { n: HEIGHT, e: '2026-10-01', w: '\u05de\u05e9\u05d4' }, { n: '\u05e8\u05d9\u05ea\u05d5\u05da', e: '2026-11-10' }, { n: '\u05d1\u05dc\u05d9 \u05ea\u05d0\u05e8\u05d9\u05da', e: null }],
      hear: [{ e: '2026-10-22', emp_name: '\u05e8\u05d5\u05ea' }, { e: '2026-10-23' }, { e: '2026-10-24' }, { e: '2026-11-15' }],
      ctr: [{ id: 'c1', n: '\u05d0\u05dc\u05e2\u05d3', e: '2026-10-20', s: '\u05e4\u05e2\u05d9\u05dc' }, { id: 'c2', n: '\u05d1\u05d3\u05d9\u05e7\u05d4 \u05e9\u05dc\u05d1 2', e: '2026-09-01', s: OFF }, { id: 'c3', n: '\u05d2\u05e4\u05d9\u05e8', e: null, s: '\u05e4\u05e2\u05d9\u05dc' }] };
    const has = typeof WM.moreExpiryRows === 'function';
    check('gap 1: moreExpiryRows is there', has);
    const wk = has ? WM.moreExpiryRows(src, '2026-10-26') : [], far = has ? WM.moreExpiryRows(src, '2026-12-03') : [];
    const names = wk.map((x) => x.n).join(' | ');
    check('gap 1: within 7 days: the contractor, the training once with its 2 workers, the hearing tests as a number', wk.length === 3 && /\u05e7\u05d1\u05dc\u05df: \u05d0\u05dc\u05e2\u05d3/.test(names) && /\u05d4\u05d3\u05e8\u05db\u05d4: \u05de\u05dc\u05d2\u05d6\u05d4, 2 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd/.test(names) && /\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: 3 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd/.test(names), wk);
    check('gap 1: work at height is never there (22/11/2026: managed apart)', !/\u05d2\u05d5\u05d1\u05d4/.test(JSON.stringify(far)), far);
    check('gap 1: a contractor marked not active is never there', !/\u05e9\u05dc\u05d1 2/.test(JSON.stringify(far)), far);
    check('gap 1: no worker name anywhere (training or hearing)', !/\u05d3\u05e0\u05d9|\u05d9\u05d5\u05e1\u05d9|\u05e8\u05d5\u05ea|\u05de\u05e9\u05d4/.test(JSON.stringify(far)), far);
    check('gap 1: the hearing group carries its earliest day; a later month is a group of its own', wk.some((x) => /\u05e9\u05de\u05d9\u05e2\u05d4/.test(x.n) && x.e === '2026-10-22') && far.filter((x) => /\u05e9\u05de\u05d9\u05e2\u05d4/.test(x.n)).length === 2 && far.some((x) => x.n === '\u05d1\u05d3\u05d9\u05e7\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: \u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05d3' && x.e === '2026-11-15'), far);
    check('gap 1: one worker = "\u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05d3", and a row with no date is left out', far.some((x) => x.n === '\u05d4\u05d3\u05e8\u05db\u05d4: \u05e8\u05d9\u05ea\u05d5\u05da, \u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05d3') && !/\u05d1\u05dc\u05d9 \u05ea\u05d0\u05e8\u05d9\u05da|\u05d2\u05e4\u05d9\u05e8/.test(JSON.stringify(far)), far);
    check('gap 1: every row has a stable calendar key that does not hold a worker count', far.every((x) => x.key && x.t && !/\u05e2\u05d5\u05d1\u05d3/.test(x.key)) && new Set(far.map((x) => x.key)).size === far.length, far.map((x) => x.key));
    // the run: one read of each table serves the update and the calendar
    const OD1 = Object.assign({}, ENV, { ONEDRIVE_CLIENT_ID: 'c', ONEDRIVE_CLIENT_SECRET: 's' });
    state = { agent_log: '[]' }; docs = []; equip = []; puts = []; moreUrls.length = 0; stateUrls.length = 0;
    trRows = src.tr; hearRows = src.hear; ctrRows = src.ctr;
    const mon1 = new Date('2026-10-19T04:47:00Z');
    let d1 = await run(OD1, mon1, { dry: true });
    check('gap 1: the update names the three, earliest first, with DD/MM/YYYY', /\u05e7\u05d1\u05dc\u05df: \u05d0\u05dc\u05e2\u05d3 \(\u05e2\u05d3 20\/10\/2026\); \u05d4\u05d3\u05e8\u05db\u05d4: \u05de\u05dc\u05d2\u05d6\u05d4, 2 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \(\u05e2\u05d3 21\/10\/2026\); \u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: 3 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \(\u05e2\u05d3 22\/10\/2026\)/.test(d1.text), d1.text);
    check('gap 1: the update has no height, no inactive contractor, no worker name, and nothing from next month', !/\u05d2\u05d5\u05d1\u05d4|\u05e9\u05dc\u05d1 2|\u05d3\u05e0\u05d9|\u05d9\u05d5\u05e1\u05d9|\u05e8\u05d5\u05ea|\u05e8\u05d9\u05ea\u05d5\u05da/.test(d1.text), d1.text);
    check('gap 1: the calendar would get the far ones too (45 days), 5 a day at most', d1.cal && d1.cal.would.length === 5 && d1.cal.would.some((x) => /\u05e8\u05d9\u05ea\u05d5\u05da/.test(x.subject)) && !d1.cal.would.some((x) => /\u05d2\u05d5\u05d1\u05d4|\u05e9\u05dc\u05d1 2|\u05d3\u05e0\u05d9|\u05e8\u05d5\u05ea/.test(x.subject)), d1.cal);
    check('gap 1: one read per table in a run, shared by the update and the calendar', moreUrls.length === 3, moreUrls);
    const uTr = moreUrls.find((u) => u.includes('/tr?')) || '', uHe = moreUrls.find((u) => u.includes('/hearing_tests?')) || '';
    check('gap 1: the training read asks for name and day only, and leaves height out in the query too', /select=n,e&/.test(uTr) && /n=not\.ilike\./.test(uTr), uTr);
    check('gap 1: the hearing read asks for the day only (medical privacy)', /select=e&/.test(uHe) && !/emp_name|dept|role/.test(uHe), uHe);
    check('gap 1: the state keys of the update come in one read (also the settings and the last day)', stateUrls.filter((u) => /key=in\.\(/.test(u) && /agent_log/.test(u) && /weather_tomorrow/.test(u)).length === 1 && !stateUrls.some((u) => /key=eq\.(agent_log|weather_tomorrow|dev_inbox|assistant_learned|msg_prefs|wa_morning_last)\b/.test(u)), stateUrls.map((u) => u.split('?')[1]));
    d1 = await run(OD1, mon1, {});
    const k1 = JSON.parse(state[CAL_KEY] || '{}');
    check('gap 1: the 07:47 run writes the calendar files and keeps their keys', d1.cal.written === 5 && Object.keys(k1).some((k) => /^ctr:/.test(k)) && Object.keys(k1).some((k) => /^tr:/.test(k)) && Object.keys(k1).some((k) => /^hear:2026-10$/.test(k)), [d1.cal, k1]);
    const body1 = puts.map((x) => String(x.body)).join('\n');
    check('gap 1: the calendar files hold no worker name and no height', !/\u05d3\u05e0\u05d9|\u05d9\u05d5\u05e1\u05d9|\u05e8\u05d5\u05ea|\u05de\u05e9\u05d4|\u05d2\u05d5\u05d1\u05d4/.test(body1) && /\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: 3 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd/.test(body1), body1.slice(0, 400));
    // a worker renewed the next day: the group is smaller, and no second event for it
    hearRows = src.hear.slice(1); puts = []; state[LAST_KEY] = '';
    const d2 = await run(OD1, new Date('2026-10-20T04:47:00Z'), {});
    check('gap 1: a hearing group that shrank is not written again (the key is the month)', !puts.some((x) => /\u05e9\u05de\u05d9\u05e2\u05d4: 2/.test(String(x.body))) && JSON.parse(state[CAL_KEY])['hear:2026-10'] === 1, [d2.cal, puts.map((x) => String(x.body).slice(0, 120))]);
    // a failed read is said, and the calendar keeps what it wrote for that table
    const before = Object.keys(JSON.parse(state[CAL_KEY])).filter((k) => /^(tr|hear|ctr):/.test(k)).sort();
    readDown = 'tr'; puts = []; state[LAST_KEY] = '';
    const d3 = await run(OD1, new Date('2026-10-21T04:47:00Z'), {});
    const after = Object.keys(JSON.parse(state[CAL_KEY])).filter((k) => /^(tr|hear|ctr):/.test(k)).sort();
    check('gap 1: the training read fails: the update says the expiries were not read', /\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05d4\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea/.test(metas[metas.length - 1].text ? metas[metas.length - 1].text.body : JSON.stringify(metas[metas.length - 1])), metas[metas.length - 1]);
    check('gap 1: ...and the calendar does not forget the keys it wrote (no second event tomorrow)', before.every((k) => after.includes(k)), { before, after });
    readDown = ''; trRows = []; hearRows = []; ctrRows = []; state = {}; puts = []; metas = []; logs = [];
  }

  console.log('\n12. open trustee findings past their day are in the "overdue" line (25/12/2026, integration matrix gap 5)');
  { const T = '2026-12-25', OPEN = '\u05e4\u05ea\u05d5\u05d7', DONE = '\u05e0\u05e1\u05d2\u05e8';
    const reps = [
      { id: 'a', num: 1, t: 1, d: '2026-12-01', ok: false, s: OPEN, f: 'FREE-TEXT', u: 'TRUSTEE-NAME' },           // due 04/12: late 21 days
      { id: 'b', num: 2, t: 3, d: '2026-12-24', ok: false, s: OPEN },                                              // due 27/12: not yet
      { id: 'c', num: 3, t: 1, d: '2026-11-01', ok: false, s: DONE },                                              // closed
      { id: 'd', num: null, t: 1, d: '2026-11-01', ok: true, s: '\u05ea\u05e7\u05d9\u05df' },                                          // not a finding
      { id: 'e', num: 4, t: 8, d: '2026-11-01', ok: false, s: OPEN },                                              // task 8 is the closing one
      { id: 'g', num: 5, t: 2, d: '2026-11-01', ok: false, s: OPEN, mgr_note: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9: \u05e6\u05d1\u05e2 \u05d0\u05d3\u05d5\u05dd' },             // marked not relevant
      { id: 'h', num: 6, t: 2, d: '2026-11-01', ok: false, s: OPEN, mgr_note: '\u05e0\u05d5\u05ea\u05d1 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05d3 30/12/2026 (\u05de\u05d9\u05d9\u05dc)' }, // routed, the day is ahead
      { id: 'i', num: 7, t: 2, d: '2026-11-01', ok: false, s: OPEN, mgr_note: '\u05e0\u05d5\u05ea\u05d1 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05d3 20/12/2026 (\u05de\u05d9\u05d9\u05dc)' }, // routed, the day passed: late 5 days
      { id: 'j', num: 8, t: 2, d: '2026-11-01', ok: false, s: OPEN }];                                             // routed by a task to 28/12: not yet
    const tks = [{ due: '2026-12-28', status: '\u05d4\u05d5\u05e9\u05dc\u05dd', source_table: 'trustee_reports', source_id: 'j', ts: '2026-11-02T00:00:00Z' },
      { due: '2026-12-10', status: OPEN, source_table: 'trustee_reports', source_id: 'a', ts: '2026-12-02T00:00:00Z' },   // the task of finding a: the same matter, counted once
      { due: '2026-12-20', status: OPEN, source_table: null, source_id: null },
      { due: '2026-12-01', status: '\u05d4\u05d5\u05e9\u05dc\u05dd', source_table: null, source_id: null },                                        // a finished task is not late
      { due: '2026-12-30', status: OPEN, source_table: null, source_id: null }];
    const has = typeof WM.trusteeLate === 'function';
    check('gap 5: trusteeLate is there', has);
    const late = has ? WM.trusteeLate(reps, tks, T) : null;
    check('gap 5: late = an open finding whose day passed (report + 3 days, or the day it was routed to)', late && late.length === 2 && late.map((x) => x.id).sort().join() === 'a,i', late);
    check('gap 5: the day of finding a is the task it was routed to (10/12), of finding i the note (20/12)', late && late.find((x) => x.id === 'a').due === '2026-12-10' && late.find((x) => x.id === 'i').due === '2026-12-20', late);
    check('gap 5: a read that failed (null) is "unknown", not zero', has && WM.trusteeLate(null, tks, T) === null);
    const o = overdueSummary([{ due: '2026-12-22' }], [{ due: '2026-12-20' }], T, late || []);
    check('gap 5: the summary counts the trustee findings and the oldest looks at them too (10/12 = 15 days)', o && o.h === 1 && o.t === 1 && o.r === 2 && o.oldest === 15, o);
    check('gap 5: the line', overdueLine(o) === '\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: \u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3, 2 \u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd, \u05de\u05e9\u05d9\u05de\u05d4 \u05d0\u05d7\u05ea. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 15 \u05d9\u05de\u05d9\u05dd.', overdueLine(o));
    check('gap 5: only trustee findings late = a line all the same', overdueLine(overdueSummary([], [], T, [{ id: 'a', due: '2026-12-10' }])) === '\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: 0 \u05de\u05e4\u05d2\u05e2\u05d9 \u05e1\u05d9\u05d5\u05e8, \u05dc\u05d9\u05e7\u05d5\u05d9 \u05e0\u05d0\u05de\u05df \u05d0\u05d7\u05d3, 0 \u05de\u05e9\u05d9\u05de\u05d5\u05ea. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 15 \u05d9\u05de\u05d9\u05dd.');
    check('gap 5: no late trustee finding = the line as it was', overdueLine(overdueSummary([{ due: '2026-12-22' }], [{ due: '2026-12-20' }], T, [])) === '\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: \u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3, \u05de\u05e9\u05d9\u05de\u05d4 \u05d0\u05d7\u05ea. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 5 \u05d9\u05de\u05d9\u05dd.' && overdueSummary([], [], T, []) === null);
    // the run: Friday 25/12/2026 is not a workday, so the same data on Sunday 27/12/2026 (finding b is late by then: 3)
    state = { agent_log: '[]' }; docs = []; equip = []; lateUrls.length = 0;
    hzRows = [{ due: '2026-12-22' }]; taskRows = tks; trusteeRows = reps;
    const sun = new Date('2026-12-27T05:47:00Z');
    let d = await run(ENV, sun, { dry: true });
    check('gap 5: the update: 1 tour hazard, 2 trustee findings (a, i; b is due today), 1 task (the task of finding a is not counted again)', /\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: \u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3, 2 \u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd, \u05de\u05e9\u05d9\u05de\u05d4 \u05d0\u05d7\u05ea\. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 17 \u05d9\u05de\u05d9\u05dd\./.test(d.text), d.text);
    check('gap 5: nothing of the report itself in the update (free text, the trustee)', !/FREE-TEXT|TRUSTEE-NAME|\u05e6\u05d1\u05e2 \u05d0\u05d3\u05d5\u05dd|\u05e0\u05d5\u05ea\u05d1/.test(d.text), d.text);
    const uT = lateUrls.find((u) => u.includes('/trustee_reports?')) || '', uK = lateUrls.filter((u) => u.includes('/tasks?'));
    check('gap 5: the read of the reports does not ask for the free text or the trustee name', /select=id,num,t,d,ts,ok,s,mgr_note,loc,resp&/.test(uT) && !/[=,](f|u|action)[,&]/.test(uT), uT);
    check('gap 5: one read of tasks for both (late tasks, and the tasks findings were routed to)', uK.length === 1 && /source_table\.eq\.trustee_reports/.test(uK[0]), uK);
    readDown = 'trustee_reports';
    d = await run(ENV, sun, { dry: true });
    check('gap 5: the reports are not read: the line stays with hazards and tasks (the task of finding a counts as a task then), and the update says they were not read', /\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: \u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3, 2 \u05de\u05e9\u05d9\u05de\u05d5\u05ea\./.test(d.text) && !/\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd,|\u05dc\u05d9\u05e7\u05d5\u05d9 \u05e0\u05d0\u05de\u05df \u05d0\u05d7\u05d3/.test(d.text) && /\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5 \u05de\u05d4\u05de\u05e1\u05d3: \u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd\./.test(d.text), d.text);
    readDown = ''; hzRows = []; taskRows = []; trusteeRows = []; state = {};
  }

  console.log('\n13. an accident investigation left open is in the update (25/12/2026, integration matrix gap 3)');
  { const T = '2026-12-27', OPEN = '\u05e4\u05ea\u05d5\u05d7', DONE = '\u05e1\u05d2\u05d5\u05e8';
    const rows = [
      { id: 'a', dt: '2026-10-20T11:00:00+00:00', created_at: '2026-10-28T09:00:00+00:00', s: OPEN, dy: 0, w: 'WORKER-NAME', d: 'FREE-TEXT' },   // 68 days
      { id: 'b', dt: '2026-12-10T06:50:00+00:00', created_at: '2026-12-10T12:00:00+00:00', s: OPEN, dy: 4 },   // absence days filled, the investigation still open: counts
      { id: 'c', dt: '2026-12-25T06:00:00+00:00', created_at: '2026-12-25T07:00:00+00:00', s: OPEN, dy: null }, // 2 days: not yet
      { id: 'e', dt: '2026-09-01T06:00:00+00:00', created_at: '2026-09-01T07:00:00+00:00', s: DONE, dy: null }, // closed
      { id: 'g', dt: null, created_at: '2026-12-01T07:00:00+00:00', s: OPEN, dy: null }];                       // no event time: the day it was written
    const has = typeof WM.incOpen === 'function' && typeof WM.incOpenLine === 'function';
    check('gap 3: incOpen and incOpenLine are there', has);
    const o = has ? WM.incOpen(rows, T) : null;
    check('gap 3: open and at least 3 days old; also one whose absence days are filled; not a closed one, not a new one', o && o.n === 3 && o.oldest === 68, o);
    check('gap 3: nothing open = null, and a read that failed = null (no line, never "0")', has && WM.incOpen([rows[2], rows[3]], T) === null && WM.incOpen(null, T) === null);
    const line = has ? WM.incOpenLine(o) : '', one = has ? WM.incOpenLine(WM.incOpen([rows[1]], T)) : '';
    check('gap 3: the line, many', line === '\u05ea\u05d7\u05e7\u05d9\u05e8\u05d9 \u05ea\u05d0\u05d5\u05e0\u05d4 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd: 3. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 68 \u05d9\u05de\u05d9\u05dd.', line);
    check('gap 3: the line, one', one === '\u05ea\u05d7\u05e7\u05d9\u05e8 \u05ea\u05d0\u05d5\u05e0\u05d4 \u05e4\u05ea\u05d5\u05d7 \u05db\u05d1\u05e8 17 \u05d9\u05de\u05d9\u05dd.', one);
    check('gap 3: no line for nothing', has && WM.incOpenLine(null) === '');
    check('gap 3: the line is in the full update and in the compact one, not in "what is urgent"', has && buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], [], null, false, { inc: o }).split('\n').includes(line)
      && buildBrief([], [], T, true, [], null, null, null, false, [], [], [], null, [], [], null, false, { inc: o }).includes(line) && !buildBrief([], [], T, false, [], null, null, null, true, [], [], [], null, [], [], null, false, { inc: o }).includes(line));
    state = { agent_log: '[]' }; docs = []; equip = []; openUrls.length = 0; incRows = rows;
    const sun = new Date('2026-12-27T05:47:00Z');
    let d = await run(ENV, sun, { dry: true });
    check('gap 3: the 07:47 update carries the line', d.text.includes(line), d.text);
    check('gap 3: no name and no description of the accident in the update', !/WORKER-NAME|FREE-TEXT/.test(d.text), d.text);
    const u = openUrls.find((x) => x.includes('/inc?')) || '';
    check('gap 3: the read asks only for id, time, state; open rows only', /select=id,dt,created_at,s&/.test(u) && /s\.neq\./.test(u), u);
    readDown = 'inc';
    d = await run(ENV, sun, { dry: true });
    check('gap 3: the read fails: the update goes out without the line', d.dry && d.text && !/\u05ea\u05d7\u05e7\u05d9\u05e8/.test(d.text), d.text);
    readDown = ''; incRows = []; state = {};
  }

  console.log('\n14. an open near-miss report is in the update (25/12/2026, integration matrix gap 4)');
  { const T = '2026-12-27';
    const rows = [
      { id: 'a', d: '2025-10-27', s: '\u05e4\u05ea\u05d5\u05d7', descr: 'FREE-TEXT', rep: 'REPORTER-NAME' },   // 426 days
      { id: 'b', d: '2026-12-23', s: '\u05d1\u05d8\u05d9\u05e4\u05d5\u05dc' },                                           // in work is still open
      { id: 'c', d: '2026-12-01', s: '\u05e1\u05d2\u05d5\u05e8' },                                             // closed
      { id: 'e', d: null, received_at: '2026-12-26T08:00:00+00:00', s: null }];            // no event day: the day it arrived; no state = open
    const has = typeof WM.nmOpen === 'function' && typeof WM.nmOpenLine === 'function';
    check('gap 4: nmOpen and nmOpenLine are there', has);
    const o = has ? WM.nmOpen(rows, T) : null;
    check('gap 4: open = every state but closed (in work too, and a row with no state); the oldest by the event day', o && o.n === 3 && o.oldest === 426 && o.since === '2025-10-27', o);
    check('gap 4: nothing open = null, and a read that failed = null', has && WM.nmOpen([rows[2]], T) === null && WM.nmOpen(null, T) === null);
    const line = has ? WM.nmOpenLine(o) : '';
    check('gap 4: the line, many', line === '\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd: 3. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 426 \u05d9\u05de\u05d9\u05dd.', line);
    check('gap 4: the line, one', has && WM.nmOpenLine(WM.nmOpen([rows[1]], T)) === '\u05d3\u05d9\u05d5\u05d5\u05d7 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7 \u05db\u05d1\u05e8 4 \u05d9\u05de\u05d9\u05dd.', has && WM.nmOpenLine(WM.nmOpen([rows[1]], T)));
    check('gap 4: the line, one from today', has && WM.nmOpenLine(WM.nmOpen([{ id: 'x', d: T, s: '\u05e4\u05ea\u05d5\u05d7' }], T)) === '\u05d3\u05d9\u05d5\u05d5\u05d7 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7 \u05de\u05d4\u05d9\u05d5\u05dd.', has && WM.nmOpenLine(WM.nmOpen([{ id: 'x', d: T, s: '\u05e4\u05ea\u05d5\u05d7' }], T)));
    check('gap 4: no line for nothing', has && WM.nmOpenLine(null) === '');
    const inc = { n: 2, oldest: 68, since: '2026-10-20' };
    const full = buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], [], null, false, { inc, nm: o });
    check('gap 4: in the full update and in the compact one, after the accident line; not in "what is urgent"', has && full.includes(WM.incOpenLine(inc) + ' ' + line)
      && buildBrief([], [], T, true, [], null, null, null, false, [], [], [], null, [], [], null, false, { nm: o }).includes(line) && !buildBrief([], [], T, false, [], null, null, null, true, [], [], [], null, [], [], null, false, { nm: o }).includes(line), full);
    state = { agent_log: '[]' }; docs = []; equip = []; openUrls.length = 0; nmRows = rows;
    const sun = new Date('2026-12-27T05:47:00Z');
    let d = await run(ENV, sun, { dry: true });
    check('gap 4: the 07:47 update carries the line of the last 14 days (2 of the 3; Michael, 25/12/2026)', d.text.includes(WM.nmOpenLine(WM.nmOpen(rows, T, 14))) && /: 2\. /.test(WM.nmOpenLine(WM.nmOpen(rows, T, 14))) && !d.text.includes(line), d.text);
    check('gap 4: no text of the report and no name of who reported', !/FREE-TEXT|REPORTER-NAME/.test(d.text), d.text);
    const u = openUrls.find((x) => x.includes('/near_miss?')) || '';
    check('gap 4: the read asks only for id, day, state, arrival', /select=id,d,s,received_at&/.test(u) && /s\.neq\./.test(u), u);
    readDown = 'near_miss';
    d = await run(ENV, sun, { dry: true });
    check('gap 4: the read fails: the update goes out without the line', d.dry && d.text && !/\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7/.test(d.text), d.text);
    readDown = ''; nmRows = []; state = {};
  }

  console.log('\n15. a work permit still open after its end day is in the update (25/12/2026, integration matrix gap 13)');
  { const T = '2026-12-27', line = '\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05e9\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e1\u05d9\u05d5\u05dd \u05e9\u05dc\u05d4\u05dd \u05e2\u05d1\u05e8: 2. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: \u05dc\u05e4\u05e0\u05d9 15 \u05d9\u05de\u05d9\u05dd.';
    const rows = [{ id: 'p1', ds: '2026-12-10', de: '2026-12-12', s: '\u05e4\u05ea\u05d5\u05d7', con: 'CONTRACTOR-NAME', desc: 'FREE-TEXT' }, { id: 'wk-2026-12-18-2', ds: '2026-12-18', de: '2026-12-18', s: '\u05d1\u05d1\u05d9\u05e6\u05d5\u05e2' }, { id: 'p3', ds: T, de: T, s: '\u05e4\u05ea\u05d5\u05d7' }];
    const nm = { n: 3, oldest: 426, since: '2025-10-27' }, ptw = { n: 2, oldest: 15, since: '2026-12-12' };
    const full = buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], [], null, false, { nm, ptw });
    check('gap 13: in the full update after the near-miss line, and in the compact one; not in "what is urgent"', full.includes(WM.nmOpenLine(nm) + ' ' + line)
      && buildBrief([], [], T, true, [], null, null, null, false, [], [], [], null, [], [], null, false, { ptw }).includes(line) && !buildBrief([], [], T, false, [], null, null, null, true, [], [], [], null, [], [], null, false, { ptw }).includes(line), full);
    state = { agent_log: '[]' }; docs = []; equip = []; openUrls.length = 0; ptwRows = rows;
    const sun = new Date('2026-12-27T05:47:00Z');
    let d = await run(ENV, sun, { dry: true });
    check('gap 13: the 07:47 update carries the line', d.text.includes(line), d.text);
    check('gap 13: no contractor name and no work description', !/CONTRACTOR-NAME|FREE-TEXT/.test(d.text), d.text);
    const u = openUrls.find((x) => x.includes('/ptw?')) || '';
    check('gap 13: one read of ptw: id, days, state', openUrls.filter((x) => x.includes('/ptw?')).length === 1 && /select=id,ds,de,s&/.test(u), u);
    ptwRows = [rows[2]];
    d = await run(ENV, sun, { dry: true });
    check('gap 13: no permit past its day = no line', !/\u05d4\u05d9\u05ea\u05e8/.test(d.text), d.text);
    ptwRows = rows; readDown = 'ptw';
    d = await run(ENV, sun, { dry: true });
    check('gap 13: the read fails: the update goes out without the line', d.dry && d.text && !/\u05d4\u05d9\u05ea\u05e8\u05d9? \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7/.test(d.text), d.text);
    readDown = ''; ptwRows = []; state = {};
  }
  console.log('\n16. the review of the gaps PR (25/12/2026): what is given up first, a line of their own, a read that is not rows, the day in Israel');
  { const T = '2026-12-27', OPEN = '\u05e4\u05ea\u05d5\u05d7';
    const pad = (s, n) => (s + ' ' + '\u05d0\u05d1\u05d2\u05d3\u05d4\u05d5\u05d6\u05d7\u05d8\u05d9\u05db\u05dc\u05de\u05e0\u05e1\u05e2\u05e4\u05e6\u05e7\u05e8\u05e9\u05ea '.repeat(3)).slice(0, n).trim();
    const busy = (n, extra) => ({
      items: [{ n: pad('\u05ea\u05e1\u05e7\u05d9\u05e8 \u05de\u05ea\u05e7\u05df \u05d4\u05e8\u05de\u05d4', n + 10), e: '2026-12-20' }, { n: pad('\u05db\u05d9\u05d5\u05dc \u05d2\u05dc\u05d0\u05d9 \u05d0\u05de\u05d5\u05e0\u05d9\u05d4', n + 10), e: '2026-12-26' }, { n: pad('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05db\u05d1\u05d0\u05d5\u05ea', n + 10), e: '2026-12-31' }, { n: 'x', e: '2027-01-01' }, { n: 'y', e: '2027-01-02' }].concat(extra || []),
      disq: [{ n: pad('\u05de\u05dc\u05d2\u05d6\u05d4 12', n) }, { n: pad('\u05e1\u05d5\u05dc\u05dd 3 \u05de\u05d8\u05e8', n) }, { n: pad('\u05e9\u05e8\u05e9\u05e8\u05ea 2 \u05d8\u05d5\u05df', n) }, { n: 'z' }],
      waiting: [{ n: pad('\u05d3\u05d5\u05d3 \u05e7\u05d9\u05d8\u05d5\u05e8 3', n), d: '2026-12-22' }, { n: pad('\u05e7\u05d5\u05dc\u05d8 \u05d0\u05d5\u05d5\u05d9\u05e8', n), d: '2026-12-23' }, { n: pad('\u05de\u05e2\u05dc\u05d9\u05ea \u05de\u05e9\u05d0', n), d: '2026-12-24' }],
      contra: [pad('\u05de\u05d0\u05e8\u05d9\u05da \u05ea\u05dc\u05ea \u05e4\u05d0\u05d6\u05d9', n), pad('\u05de\u05d8\u05e3 \u05d0\u05d1\u05e7\u05d4', n)] });
    const failed = ['routine-mail-filing', 'routine-validity'];
    const overdue = { h: 12, t: 31, r: 7, oldest: 88 };
    const open = { inc: { n: 2, oldest: 68, since: '2026-10-20' }, nm: { n: 5, oldest: 9, since: '2026-12-18', recent: 14 }, ptw: { n: 3, oldest: 15, since: '2026-12-12' }, fail: ['\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd'] };
    const KT = [['nb', /\u05d4\u05de\u05d7\u05d1\u05e8\u05ea \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8/], ['dev', /\u05d1\u05e7\u05e9\u05d5\u05ea \u05e4\u05d9\u05ea\u05d5\u05d7/], ['ptw', /\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd/], ['nm', /\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2/], ['inc', /\u05ea\u05d7\u05e7\u05d9\u05e8\u05d9 \u05ea\u05d0\u05d5\u05e0\u05d4/], ['unread', /\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5/], ['more', /\u05ea\u05d5\u05e7\u05e3 \u05d4\u05d3\u05e8\u05db\u05d5\u05ea/], ['overdue', /\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3/]];
    const xtra = [{ n: '\u05d4\u05d3\u05e8\u05db\u05d4: \u05de\u05dc\u05d2\u05d6\u05d4, 2 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd', e: '2026-12-28', k: 'tr' }];
    // the day of the review: 5 expiries, 4 disqualified, 3 waiting for the report, 2 contradicting rows, 2 failed agents, and every count
    const day = { items: [{ n: '\u05ea\u05e1\u05e7\u05d9\u05e8 \u05d1\u05d5\u05d3\u05e7 \u05de\u05d5\u05e1\u05de\u05da \u05dc\u05de\u05ea\u05e7\u05df \u05d4\u05e8\u05de\u05d4 \u05e8\u05d0\u05e9\u05d9 \u05d1\u05d0\u05d5\u05dc\u05dd \u05d4\u05d9\u05d9\u05e6\u05d5\u05e8', e: '2026-12-20' }, { n: '\u05db\u05d9\u05d5\u05dc \u05d2\u05dc\u05d0\u05d9 \u05d0\u05de\u05d5\u05e0\u05d9\u05d4 \u05d1\u05d7\u05d3\u05e8 \u05de\u05db\u05d5\u05e0\u05d5\u05ea \u05e7\u05d9\u05e8\u05d5\u05e8 \u05de\u05e8\u05db\u05d6\u05d9', e: '2026-12-26', area: '\u05ea\u05e9\u05ea\u05d9\u05d5\u05ea' }, { n: '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05db\u05d1\u05d0\u05d5\u05ea \u05de\u05d5\u05ea\u05e0\u05d4 \u05dc\u05e8\u05d9\u05e9\u05d9\u05d5\u05df \u05e2\u05e1\u05e7 - \u05ea\u05d9\u05e7 260012-3', e: '2026-12-31' }, { n: 'x', e: '2027-01-01' }, { n: 'y', e: '2027-01-02' }],
      disq: [{ n: '\u05de\u05dc\u05d2\u05d6\u05d4 12 \u05d1\u05d0\u05d5\u05dc\u05dd \u05d4\u05d0\u05e8\u05d9\u05d6\u05d4 \u05d4\u05e6\u05e4\u05d5\u05e0\u05d9' }, { n: '\u05e1\u05d5\u05dc\u05dd \u05d0\u05dc\u05d5\u05de\u05d9\u05e0\u05d9\u05d5\u05dd 3 \u05de\u05d8\u05e8 \u05de\u05d7\u05e1\u05df \u05d8\u05db\u05e0\u05d9' }, { n: '\u05e9\u05e8\u05e9\u05e8\u05ea \u05d4\u05e8\u05de\u05d4 2 \u05d8\u05d5\u05df' }, { n: 'z' }],
      waiting: [{ n: '\u05d3\u05d5\u05d3 \u05e7\u05d9\u05d8\u05d5\u05e8 3 \u05d1\u05d7\u05d3\u05e8 \u05d4\u05d3\u05d5\u05d5\u05d3\u05d9\u05dd', d: '2026-12-22' }, { n: '\u05e7\u05d5\u05dc\u05d8 \u05d0\u05d5\u05d5\u05d9\u05e8 \u05de\u05d3\u05d7\u05e1 \u05e8\u05d0\u05e9\u05d9', d: '2026-12-23' }, { n: '\u05de\u05e2\u05dc\u05d9\u05ea \u05de\u05e9\u05d0 \u05de\u05d7\u05e1\u05df', d: '2026-12-24' }],
      contra: ['\u05de\u05d0\u05e8\u05d9\u05da \u05db\u05d1\u05dc \u05d7\u05e9\u05de\u05dc\u05d9 \u05ea\u05dc\u05ea \u05e4\u05d0\u05d6\u05d9 25 \u05de\u05d8\u05e8', '\u05de\u05d8\u05e3 \u05db\u05d9\u05d1\u05d5\u05d9 \u05d0\u05d1\u05e7\u05d4 6 \u05e7\u05d9\u05dc\u05d5'] };
    for (const compact of [true, false]) {
      const label = compact ? 'compact' : 'full';
      const t = buildBrief(day.items, failed, T, compact, [], null, 2, 40, false, day.waiting, day.disq, day.contra, overdue, [], [], null, false, open);
      // compact: everything of the safety list is whole. full: the heading and the closing line take 68 characters more, so
      // the list alone is over the limit by a few characters: the two lines stay with their names, the cut is at the very end
      check('finding 1 (' + label + '): a busy day keeps "waiting for the report" and "a row that contradicts" with every name, within ' + MAX_CHARS,
        t.length <= MAX_CHARS && /\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e1\u05e7\u05d9\u05e8: .*\u05de\u05e2\u05dc\u05d9\u05ea \u05de\u05e9\u05d0 \u05de\u05d7\u05e1\u05df \(\u05e0\u05d1\u05d3\u05e7 24\/12\/2026\)\./.test(t) && /\u05e9\u05d5\u05e8\u05d4 \u05e1\u05d5\u05ea\u05e8\u05ea \u05d1\u05de\u05e1\u05d3 .*\u05de\u05d8\u05e3 \u05db\u05d9\u05d1\u05d5\u05d9 \u05d0\u05d1\u05e7\u05d4 6 \u05e7\u05d9\u05dc\u05d5\. \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d5\u05dc\u05ea\u05e7\u05df/.test(t) && /\u05e4\u05e1\u05d5\u05dc, \u05de\u05d7\u05db\u05d4 \u05dc\u05d4\u05d7\u05dc\u05e4\u05d4/.test(t)
        && (!compact || (/\u05e1\u05d5\u05db\u05df \u05e9\u05e0\u05db\u05e9\u05dc.*\u05d1\u05d5\u05d3\u05e7 \u05d4\u05ea\u05d5\u05e7\u05e3\./.test(t) && !/\.\.\./.test(t))), [t.length, t]);
      const lite = buildBrief(day.items.slice(0, 1).concat(xtra), [], T, compact, [], null, 2, 40, false, [], [], [], overdue, [], [], null, false, open);
      check('finding 1 (' + label + '): a lighter day carries every count', lite.length <= MAX_CHARS && KT.every((x) => x[1].test(lite)), [lite.length, KT.filter((x) => !x[1].test(lite)).map((x) => x[0]), lite]);
      // the order: for every size of the safety list, a count that is there means every count given up after it is there too
      let bad = null, sawPart = false, sawNone = false;
      for (let n = 0; n <= 40 && !bad; n++) {
        const c = busy(n, xtra);
        const u = buildBrief(c.items, failed, T, compact, [], null, 2, 40, false, c.waiting, c.disq, c.contra, overdue, [], [], null, false, open);
        const has = KT.map((x) => x[1].test(u));
        if (u.length > MAX_CHARS) bad = ['too long', n, u.length];
        for (let i = 0; i < has.length && !bad; i++) if (has[i] && has.slice(i + 1).some((v) => !v)) bad = ['order', n, has, u];
        if (!bad && has.some(Boolean) && !/\u05e9\u05d5\u05e8\u05d4 \u05e1\u05d5\u05ea\u05e8\u05ea \u05d1\u05de\u05e1\u05d3 .*\u05dc\u05d1\u05d3\u05d5\u05e7 \u05d5\u05dc\u05ea\u05e7\u05df\.\n?.*\u05e1\u05d5\u05db\u05df \u05e9\u05e0\u05db\u05e9\u05dc.*\u05d1\u05d5\u05d3\u05e7 \u05d4\u05ea\u05d5\u05e7\u05e3\./.test(u)) bad = ['a safety line was cut while a count stayed', n, u];
        if (has.some(Boolean)) sawPart = true; else sawNone = true;
      }
      check('finding 1 (' + label + '): given up in order: the notebook and the development count, then the open permits, near-miss reports and investigations, what was not read, the trainings line, the overdue line; a safety line is cut only when none is left', !bad && sawPart && sawNone, bad || { sawPart, sawNone });
    }
    // finding 2: 8 documents already expired, and a training, hearing tests and a contractor of this week
    state = { agent_log: '[]' }; equip = [];
    docs = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ n: '\u05de\u05e1\u05de\u05da ' + i, e: '2026-11-0' + i, s: '\u05d1\u05ea\u05d5\u05e7\u05e3' }));
    trRows = [{ n: '\u05de\u05dc\u05d2\u05d6\u05d4', e: '2026-12-28' }, { n: '\u05de\u05dc\u05d2\u05d6\u05d4', e: '2026-12-28' }]; hearRows = [{ e: '2026-12-29' }]; ctrRows = [{ n: '\u05d0\u05dc\u05e2\u05d3', e: '2026-12-30', s: '\u05e4\u05e2\u05d9\u05dc' }];
    const sun = new Date('2026-12-27T05:47:00Z');
    let d = await run(ENV, sun, { dry: true });
    check('finding 2: behind 8 expired documents the training, the hearing test and the contractor are still named, in a line of their own',
      /\u05ea\u05d5\u05e7\u05e3 \u05d4\u05d3\u05e8\u05db\u05d5\u05ea, \u05e9\u05de\u05d9\u05e2\u05d4 \u05d5\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd: \u05d4\u05d3\u05e8\u05db\u05d4: \u05de\u05dc\u05d2\u05d6\u05d4, 2 \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \(\u05e2\u05d3 28\/12\/2026\); \u05d1\u05d3\u05d9\u05e7\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: \u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05d3 \(\u05e2\u05d3 29\/12\/2026\); \u05e7\u05d1\u05dc\u05df: \u05d0\u05dc\u05e2\u05d3 \(\u05e2\u05d3 30\/12\/2026\)\./.test(d.text) && /\u05d5\u05e2\u05d5\u05d3 5/.test(d.text), d.text);
    trRows = []; hearRows = []; ctrRows = [];
    d = await run(ENV, sun, { dry: true });
    check('finding 2: none of the three = no such line', !/\u05ea\u05d5\u05e7\u05e3 \u05d4\u05d3\u05e8\u05db\u05d5\u05ea/.test(d.text), d.text);
    // finding 3: an answer that is not rows is a failed read, never "nothing"
    docs = [{ n: '\u05de\u05e1\u05de\u05da \u05d7\u05e9\u05d5\u05d1', e: '2026-12-28', s: '\u05d1\u05ea\u05d5\u05e7\u05e3' }];
    for (const [t, key] of [['tr', 'tr'], ['hearing_tests', 'hear'], ['ctr', 'ctr']]) for (const kind of ['null', 'object']) {
      odd = { [t]: kind };
      let m = null, r = null, err = null;
      try { m = await WM.moreExpiryRead(ENV, sun); r = await run(ENV, sun, { dry: true }); } catch (e) { err = String(e); }
      check('finding 3: ' + t + ' answers ' + kind + ' with 200: the read is marked failed, the run does not fall, the update says so and keeps the documents',
        !err && m && m.fail.indexOf(key) >= 0 && Array.isArray(m[key]) && r && /\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05d4\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea/.test(r.text) && /\u05de\u05e1\u05de\u05da \u05d7\u05e9\u05d5\u05d1/.test(r.text), [err, m && m.fail, r && r.text]);
    }
    for (const t of ['docs', 'equip_inspections']) { odd = { [t]: 'object' }; let r = null, err = null; try { r = await run(ENV, sun, { dry: true }); } catch (e) { err = String(e); }
      check('finding 3: ' + t + ' answers an object: the run does not fall and says the expiries were not read', !err && r && /\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05d4\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea/.test(r.text), [err, r && r.text]); }
    odd = {}; docs = [];
    // finding 4: a count that could not be read is named
    hzRows = [{ due: '2026-12-22' }];
    for (const [t, name] of [['inc', '\u05ea\u05d0\u05d5\u05e0\u05d5\u05ea'], ['near_miss', '\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2'], ['ptw', '\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4'], ['trustee_reports', '\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd']]) for (const kind of ['down', 'null', 'object']) {
      if (kind === 'down') readDown = t; else odd = { [t]: kind };
      let r = null, err = null; try { r = await run(ENV, sun, { dry: true }); } catch (e) { err = String(e); }
      check('finding 4: ' + t + ' not read (' + kind + '): one short line names it', !err && r && r.text.includes('\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5 \u05de\u05d4\u05de\u05e1\u05d3: ' + name + '.') && /\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: \u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3/.test(r.text), [err, r && r.text]);
      readDown = ''; odd = {};
    }
    for (const t of ['tour_hazards', 'tasks']) for (const kind of ['down', 'null', 'object']) {
      if (kind === 'down') readDown = t; else odd = { [t]: kind };
      let r = null, err = null; try { r = await run(ENV, sun, { dry: true }); } catch (e) { err = String(e); }
      check('finding 4: ' + t + ' not read (' + kind + '): no overdue line, and the update says the hazards and the tasks were not read', !err && r && r.text.includes('\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5 \u05de\u05d4\u05de\u05e1\u05d3: \u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05d5\u05de\u05e9\u05d9\u05de\u05d5\u05ea.') && !/\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3/.test(r.text), [err, r && r.text]);
      readDown = ''; odd = {};
    }
    readDown = 'inc'; odd = { ptw: 'null' };
    d = await run(ENV, sun, { dry: true });
    check('finding 4: two not read = one line, in a fixed order', d.text.includes('\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5 \u05de\u05d4\u05de\u05e1\u05d3: \u05ea\u05d0\u05d5\u05e0\u05d5\u05ea, \u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4.'), d.text);
    readDown = ''; odd = {};
    d = await run(ENV, sun, { dry: true });
    check('finding 4: everything read = no such line', !/\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5/.test(d.text), d.text);
    check('finding 4: not in "what is urgent"', !/\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5/.test(buildBrief([], [], T, false, [], null, null, null, true, [], [], [], null, [], [], null, false, { fail: ['\u05ea\u05d0\u05d5\u05e0\u05d5\u05ea'] })));
    hzRows = [];
    // finding 5: one is "one", in words
    check('finding 5: one of each in the overdue line', overdueLine({ h: 1, t: 1, r: 1, oldest: 1 }) === '\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: \u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3, \u05dc\u05d9\u05e7\u05d5\u05d9 \u05e0\u05d0\u05de\u05df \u05d0\u05d7\u05d3, \u05de\u05e9\u05d9\u05de\u05d4 \u05d0\u05d7\u05ea. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: \u05d9\u05d5\u05dd \u05d0\u05d7\u05d3.', overdueLine({ h: 1, t: 1, r: 1, oldest: 1 }));
    check('finding 5: many, and two days', overdueLine({ h: 2, t: 0, oldest: 2 }) === '\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: 2 \u05de\u05e4\u05d2\u05e2\u05d9 \u05e1\u05d9\u05d5\u05e8, 0 \u05de\u05e9\u05d9\u05de\u05d5\u05ea. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: \u05d9\u05d5\u05de\u05d9\u05d9\u05dd.', overdueLine({ h: 2, t: 0, oldest: 2 }));
    const nm2 = WM.nmOpen([{ id: 'a', d: T, s: OPEN }, { id: 'b', d: T, s: OPEN }], T);
    check('finding 5: near-miss reports that are all from today: never "0 days"', !/0 \u05d9\u05de\u05d9\u05dd/.test(WM.nmOpenLine(nm2)) && /\u05db\u05d5\u05dc\u05dd \u05de\u05d4\u05d9\u05d5\u05dd\./.test(WM.nmOpenLine(nm2)), WM.nmOpenLine(nm2));
    check('finding 5: one report from yesterday', WM.nmOpenLine(WM.nmOpen([{ id: 'a', d: '2026-12-26', s: OPEN }], T)) === '\u05d3\u05d9\u05d5\u05d5\u05d7 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7 \u05de\u05d0\u05ea\u05de\u05d5\u05dc.', WM.nmOpenLine(WM.nmOpen([{ id: 'a', d: '2026-12-26', s: OPEN }], T)));
    check('finding 5: no "1 days" anywhere', ![overdueLine({ h: 3, t: 1, r: 1, oldest: 1 }), WM.nmOpenLine({ n: 2, oldest: 1 }), WM.nmOpenLine({ n: 1, oldest: 1 }), WM.incOpenLine({ n: 1, oldest: 1 }), WM.incOpenLine({ n: 2, oldest: 1 })].some((x) => /(^|[^0-9])1 (\u05d9\u05de\u05d9\u05dd|\u05de\u05e9\u05d9\u05de\u05d5\u05ea|\u05de\u05e4\u05d2\u05e2\u05d9|\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9)/.test(x)));
    // finding 6: the day of an accident is the day in Israel
    const late = [{ id: 'a', dt: '2026-12-23T22:30:00+00:00', created_at: '2026-12-24T06:00:00+00:00', s: OPEN }]; // 24/12 00:30 in Israel
    check('finding 6: an accident at 22:30 UTC belongs to the next day in Israel: on 26/12 it is 2 days old (no line), on 27/12 it is 3',
      WM.incOpen(late, '2026-12-26') === null && (WM.incOpen(late, T) || {}).oldest === 3 && (WM.incOpen(late, T) || {}).since === '2026-12-24', [WM.incOpen(late, '2026-12-26'), WM.incOpen(late, T)]);
    check('finding 6: a near-miss report with no event day, received at 22:30 UTC, is of the next day too', (WM.nmOpen([{ id: 'a', d: null, received_at: '2026-12-23T22:30:00+00:00', s: OPEN }], T) || {}).since === '2026-12-24');
    check('finding 6: a time that is no time does not throw', (() => { try { return WM.incOpen([{ id: 'a', dt: 'x', created_at: null, s: OPEN }], T) === null; } catch (e) { return false; } })());
    // finding 7: a day that is no day in the routing note
    const R = (o) => Object.assign({ id: 'a', num: 1, t: 1, d: '2026-12-01', ok: false, s: OPEN }, o);
    for (const note of ['\u05e0\u05d5\u05ea\u05d1 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05d3 00/00/0000', '\u05e0\u05d5\u05ea\u05d1 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05d3 45/13/2026', '\u05e0\u05d5\u05ea\u05d1 \u05e2\u05d3 99/99/9999 (\u05de\u05d9\u05d9\u05dc)', '\u05e0\u05d5\u05ea\u05d1 \u05dc\u05d0\u05d7\u05d6\u05e7\u05d4 \u05e2\u05d3 30/02/2026']) {
      const l = WM.trusteeLate([R({ mgr_note: note })], [], T), line = overdueLine(overdueSummary([], [], T, l || []));
      check('finding 7: "' + note.slice(-10) + '" is not a day: the finding is due on the report day + 3, and the line has a number', l && l.length === 1 && l[0].due === '2026-12-04' && /\u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 23 \u05d9\u05de\u05d9\u05dd\./.test(line) && !/NaN/.test(line), [l, line]);
    }
    { const l = WM.trusteeLate([R({})], [{ source_table: 'trustee_reports', source_id: 'a', due: '2026-13-99', status: OPEN, ts: '2026-12-02T00:00:00Z' }], T);
      check('finding 7: a task whose due day is no day: the report day + 3', l && l.length === 1 && l[0].due === '2026-12-04', l);
      let l2 = 'x'; try { l2 = WM.trusteeLate([R({ d: '01/12/2026', ts: '2026-12-01T08:00:00Z' })], [], T); } catch (e) { l2 = 'THROW ' + e; }
      check('finding 7: a report whose day is not YYYY-MM-DD does not throw; its day is the day it was written', Array.isArray(l2) && l2.length === 1 && l2[0].due === '2026-12-04', l2);
      check('finding 7: a hazard or a task with a day that is no day is not counted, and never gives NaN', overdueSummary([{ due: '0000-00-00' }, { due: '2026-13-45' }], [], T, []) === null && !/NaN/.test(overdueLine(overdueSummary([{ due: '0000-00-00' }, { due: '2026-12-20' }], [], T, []))));
    }
    check('finding 7: an expiry day that is no day (0000-00-00) is not an expiry', WM.moreExpiryRows({ ctr: [{ n: '\u05e7', e: '0000-00-00' }], tr: [{ n: '\u05d4', e: '0000-00-00' }], hear: [{ e: '0000-00-00' }] }, T).length === 0, WM.moreExpiryRows({ ctr: [{ n: '\u05e7', e: '0000-00-00' }] }, T));
    // finding 8: closed is closed, however it is written
    for (const s of ['\u05e0\u05e1\u05d2\u05e8', '\u05d8\u05d5\u05e4\u05dc', '\u05e1\u05d2\u05d5\u05e8 ', ' \u05e1\u05d2\u05d5\u05e8', '\u05e0\u05e1\u05d2\u05e8\u05d4', '\u05d4\u05d5\u05e9\u05dc\u05dd']) {
      check('finding 8: a near-miss report and an accident in the state "' + s + '" are not open', WM.nmOpen([{ id: 'a', d: '2026-12-20', s }], T) === null && WM.incOpen([{ id: 'a', dt: '2026-12-01T08:00:00+00:00', s }], T) === null);
    }
    check('finding 8: in work, open and no state are still open', (WM.nmOpen([{ id: 'a', d: '2026-12-20', s: '\u05d1\u05d8\u05d9\u05e4\u05d5\u05dc' }, { id: 'b', d: '2026-12-20', s: null }, { id: 'c', d: '2026-12-20', s: ' \u05e4\u05ea\u05d5\u05d7 ' }], T) || {}).n === 3);
    // Michael, the questionnaire of 25/12/2026: the morning counts only reports of the last 14 days, the Sunday mail all of them
    const nmAll = [{ id: 'a', d: '2025-10-27', s: OPEN }, { id: 'b', d: '2026-12-13', s: OPEN }, { id: 'c', d: '2026-12-12', s: OPEN }, { id: 'e', d: '2026-12-25', s: '\u05d1\u05d8\u05d9\u05e4\u05d5\u05dc' }, { id: 'f', d: '2026-12-26', s: OPEN }];
    const rec = WM.nmOpen(nmAll, T, WM.NM_RECENT_DAYS), all = WM.nmOpen(nmAll, T);
    check('decision 25/12/2026: with 14 days only the reports from 13/12 on are counted (14 days back, that day included)', WM.NM_RECENT_DAYS === 14 && rec && rec.n === 3 && rec.oldest === 14 && rec.since === '2026-12-13', rec);
    check('decision 25/12/2026: without the days (the Sunday mail) all of them, the oldest 426 days', all && all.n === 5 && all.oldest === 426, all);
    check('decision 25/12/2026: the morning line says it is the last two weeks', WM.nmOpenLine(rec) === '\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05de\u05d4\u05e9\u05d1\u05d5\u05e2\u05d9\u05d9\u05dd \u05d4\u05d0\u05d7\u05e8\u05d5\u05e0\u05d9\u05dd: 3. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 14 \u05d9\u05de\u05d9\u05dd.', WM.nmOpenLine(rec));
    check('decision 25/12/2026: the mail line is as it was', WM.nmOpenLine(all) === '\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd: 5. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: 426 \u05d9\u05de\u05d9\u05dd.', WM.nmOpenLine(all));
    state = { agent_log: '[]' }; nmRows = nmAll;
    d = await run(ENV, sun, { dry: true });
    check('decision 25/12/2026: the 07:47 update counts 3, not 5, and never says 426 days', d.text.includes(WM.nmOpenLine(rec)) && !/426/.test(d.text), d.text);
    nmRows = nmAll.slice(0, 1).concat(nmAll.slice(2, 3));
    d = await run(ENV, sun, { dry: true });
    check('decision 25/12/2026: only old reports open = no line in the morning', !/\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2/.test(d.text), d.text);
    nmRows = [];
    // finding 9: the one read of the state keys fails
    const mon = new Date('2026-10-19T04:47:00Z');
    state = { agent_log: '[]' }; state[LAST_KEY] = '2026-10-19'; metas = []; docs = []; equip = [];
    stateDown = 'in';
    let j = await run(ENV, mon, {});
    check('finding 9: the joined read of the state fails and the update already went out today: the day is read alone, and nothing is sent again', !j.sent && j.reason === 'already sent today' && metas.length === 0, j);
    stateDown = 'object';
    j = await run(ENV, mon, {});
    check('finding 9: the joined read answers an object: the same (never "no day was kept")', !j.sent && j.reason === 'already sent today' && metas.length === 0, j);
    state[LAST_KEY] = '2026-10-18'; stateDown = 'in';
    j = await run(ENV, mon, {});
    check('finding 9: the joined read fails and the update did not go out yet: it is sent, once', j.sent && metas.length === 1 && state[LAST_KEY] === '2026-10-19' && !j.lastUnknown, j);
    j = await run(ENV, mon, {});
    check('finding 9: ...and the next call the same morning does not send again', !j.sent && metas.length === 1, j);
    state[LAST_KEY] = '2026-10-18'; stateDown = 'all'; metas = [];
    j = await run(ENV, mon, {});
    // merged with the take of the day (morningTake through stateCas, #3836): its own read of the key (select=value,updated_at) is the take, not a read of the day
    check('finding 9: the day comes with the weekend read, not in a request of its own', stateUrls.filter((u) => /key=eq\.wa_morning_last/.test(u) && !/select=value,updated_at/.test(u)).length === 0 && stateUrls.some((u) => /key=in\.\(weekend_held,wa_morning_last\)/.test(u)), stateUrls.slice(-6));
    check('finding 9: both reads fail: the update goes out all the same (a missed morning is worse than a second one), and the answer says the day was not known', j.sent && metas.length === 1 && j.lastUnknown === true, j);
    stateDown = ''; state = {}; metas = []; logs = [];
  }

  { // 01/01/2027: the assistant's fire snapshot (gather brief) gives the same text with fewer reads
    const WB = await import('./_build/wa-morning.mjs');
    state = {}; stateDown = ''; readDown = ''; odd = {};
    docs = [{ n: 'A', e: '2026-10-01', s: '' }]; equip = [{ n: 'B', loc: 'L', e: '2026-10-22', resp_area: '', d: null, s: '' }];
    const text = (g) => WB.buildBrief(g.items, g.failed, g.today, true, g.notes, g.weather, null, null, false, g.waiting, g.disq, null, null, null, null, null, g.readFail);
    const full = await WB.gather(ENV, new Date('2026-10-20T05:00:00Z'));
    lateUrls.length = 0; openUrls.length = 0; equipUrls.length = 0;
    const brief = await WB.gather(ENV, new Date('2026-10-20T05:00:00Z'), null, true);
    check('brief snapshot: the same text as the full read', text(brief) === text(full) && /A/.test(text(brief)) && /B, L/.test(text(brief)), [text(brief), text(full)]);
    check('brief snapshot: no reads of late findings, open events or contradictions', lateUrls.length === 0 && openUrls.length === 0 && equipUrls.length === 1, [lateUrls.length, openUrls.length, equipUrls.length]);
    readDown = 'docs';
    check('brief snapshot: a failed read is still named', (await WB.gather(ENV, new Date('2026-10-20T05:00:00Z'), null, true)).readFail === true);
    readDown = ''; docs = []; equip = [];
  }

  console.log('\nwa-morning-test: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
