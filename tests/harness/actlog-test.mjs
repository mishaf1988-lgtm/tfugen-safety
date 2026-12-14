// The daily action log (14/12/2026, Michael through the main chat: "a daily action log"): yesterday's writes counted in the
// morning update, and op actlog gives the numbered list for the word "log". Read only; the queue is the Claude Log queue.
import { logDay, logBriefLine, logList, LOG_Q_MAX, CLAUDE_LOG_Q, LOG_OPS, LOG_FIX, LOG_FIX_OP } from './_build/_claudelog.mjs';
import { buildBrief } from './_build/wa-morning.mjs';
import { onRequest } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const line = (id, when, op) => ({ id, row: [when, 'routine-wa-assistant: test', op, 'path: a/b.pdf', 'בוצע'] });
const q = [line('2026-12-12T22:30:00.000Z', '13/12/2026 00:30', 'x1'), line('2026-12-13T08:00:00.000Z', '13/12/2026 10:00', 'x2'),
  line('2026-12-13T21:59:00.000Z', '13/12/2026 23:59', 'x3'), line('2026-12-12T21:00:00.000Z', '12/12/2026 23:00', 'x0'), line('2026-12-14T06:00:00.000Z', '14/12/2026 08:00', 'x4')];
const raw = JSON.stringify(q);
const d = logDay(raw, '2026-12-13');
check('the Israel day, not the UTC day: 00:30 on 13/12 counts, 23:00 on 12/12 does not', d.n === 3 && d.rows[0][2] === 'x1' && d.rows[2][2] === 'x3' && !d.partial, d);
check('a day with nothing = 0, no line', logDay(raw, '2026-12-01').n === 0 && logBriefLine(logDay(raw, '2026-12-01')) === '');
check('broken queue = 0, no throw', logDay('{bad', '2026-12-13').n === 0 && logDay(null, 'x').n === 0);
check('the line: count and the word', /אתמול: 3\./.test(logBriefLine(d)) && logBriefLine(d).includes('"יומן"'), logBriefLine(d));
// a full queue whose oldest line is from that day may have dropped lines of it: "at least"
const full = [];
for (let i = 0; i < LOG_Q_MAX; i++) full.push(line('2026-12-13T' + String(5 + Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0') + ':00.000Z', '13/12/2026 10:00', 'f' + i));
const df = logDay(JSON.stringify(full), '2026-12-13');
check('full queue starting that day = partial, "at least"', df.partial && logBriefLine(df).includes('לפחות 200'), logBriefLine(df));
full[0] = line('2026-12-12T05:00:00.000Z', '12/12/2026 07:00', 'old');
check('full queue that starts the day before = complete', logDay(JSON.stringify(full), '2026-12-13').partial === false);
const l = logList(d.rows);
check('the list: numbered, time, what', l.length === 3 && l[0].i === 1 && l[0].at === '00:30' && l[2].what === 'x3' && l[0].outcome === 'בוצע', l);
// the morning update
const T = '2026-12-14';
const fullB = buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], [], d);
check('morning update (full): the line is there', fullB.includes(logBriefLine(d)), fullB);
check('morning update (compact): the line is there', buildBrief([], [], T, true, [], null, null, null, false, [], [], [], null, [], [], d).includes(logBriefLine(d)));
check('urgent ("what is urgent"): no log line', !buildBrief([], [], T, false, [], null, null, null, true, [], [], [], null, [], [], d).includes('"יומן"'));
check('without a log the update is as before', buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], []) === buildBrief([], [], T, false, [], null, null, null, false, [], [], [], null, [], [], null));
// op actlog
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
let writes = 0, readFails = false;
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (m !== 'GET') writes++;
  if (url.includes('/rest/v1/server_state') && url.includes('key=eq.' + CLAUDE_LOG_Q)) return readFails ? json({}, 500) : json([{ value: raw }]);
  return json([], 200);
};
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const c1 = await call({ op: 'actlog', agent: 'routine-wa-assistant', day: '2026-12-13' });
check('op actlog: the day, numbered', c1.j && c1.j.ok && c1.j.n === 3 && c1.j.list.length === 3 && c1.j.list[1].i === 2 && c1.j.day === '2026-12-13', c1);
const c2 = await call({ op: 'actlog', agent: 'routine-wa-assistant' });
check('op actlog without a day = yesterday in Israel', c2.j && c2.j.ok && /^\d{4}-\d{2}-\d{2}$/.test(c2.j.day) && c2.j.day < new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10), c2);
const c3 = await call({ op: 'actlog', agent: 'routine-wa-assistant', day: "2026-12-13' or 1=1" });
check('a bad day is ignored (yesterday), never put in a query', c3.j && c3.j.ok && c3.j.day !== "2026-12-13' or 1=1", c3);
check('read only: no write at all', writes === 0, writes);
const c5 = await call({ op: 'actlog', agent: 'routine-mail-triage', day: '2026-12-13' });
check('another agent = 403 (security review)', c5.s === 403 && c5.j && c5.j.ok === false, c5);
check('every write op has a "fix by hand" line', Object.keys(LOG_OPS).every((o) => LOG_FIX[LOG_FIX_OP[o]]), Object.keys(LOG_OPS).filter((o) => !LOG_FIX[LOG_FIX_OP[o]]));
const lf = logList([['13/12/2026 10:00', 'a', LOG_OPS.mail_draft, 'x', 'y'], ['13/12/2026 10:01', 'a', LOG_OPS.works_mail_now, 'x', 'y'], ['13/12/2026 10:02', 'a', 'unknown', 'x', 'y']]);
check('the list carries the fix: draft, sent mail, unknown = empty', lf[0].fix === LOG_FIX.draft && lf[1].fix === LOG_FIX.mail && lf[2].fix === '', lf);
readFails = true;
const c4 = await call({ op: 'actlog', agent: 'routine-wa-assistant', day: '2026-12-13' });
check('a failed read = ok:false, not "nothing written"', c4.j && c4.j.ok === false, c4);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
