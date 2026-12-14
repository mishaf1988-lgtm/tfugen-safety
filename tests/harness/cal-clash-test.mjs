// Calendar clashes (14/12/2026, DECISIONS 14/12/2026 "the Duet tools go to the assistant"): _calclash.js and routine-db
// op cal_clash. The events are shaped like outlook_calendar_search returns them (read on 14/12/2026 for this week).
import { calClashes, CLASH_MAX_EVENTS } from './_build/_calclash.mjs';
import { onRequest } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const Z = 'Israel Standard Time', T = (d) => ({ dateTime: d + ':00.0000000', timeZone: Z });
const E = (subject, s, e, x) => Object.assign({ subject, start: T(s), end: T(e), showAs: 'busy', isCancelled: false, isAllDay: false, isOrganizer: false, calendarOwnerResponse: 'accepted' }, x || {});

// the real shape of 14/12/2026: a safety tour at 11:00 and two meetings at 11:00 that were cancelled
const week = [
  E('זמן להתמקדות', '2026-12-14T08:00', '2026-12-14T09:00', { isOrganizer: true, calendarOwnerResponse: 'organizer' }),
  E('DOR', '2026-12-14T09:00', '2026-12-14T09:30', { showAs: 'tentative', calendarOwnerResponse: 'notResponded' }),
  E('Canceled: סיכום תפעול חודשי', '2026-12-14T11:00', '2026-12-14T12:30', { showAs: 'free', isCancelled: true }),
  E('‏‏בוטלה: סטטוס פרויקטים', '2026-12-14T11:00', '2026-12-14T12:00', { showAs: 'free' }),
  E('סיור בטיחות - מעבדה', '2026-12-14T11:00', '2026-12-14T11:30', { isOrganizer: true, calendarOwnerResponse: 'organizer' })];
const r0 = calClashes(week);
check('the real week: cancelled ones and back-to-back meetings are not clashes', r0.clashes.length === 0 && r0.skipped === 2 && r0.checked === 3, r0);

const r1 = calClashes([E('ועדת בטיחות', '2026-12-17T10:00', '2026-12-17T11:30', { isOrganizer: true }), E('ביקור מפקח משרד העבודה', '2026-12-17T11:00', '2026-12-17T12:00')]);
check('a real clash: the day in DD/MM/YYYY and the overlap 11:00-11:30', r1.clashes.length === 1 && r1.clashes[0].day === '17/12/2026' && r1.clashes[0].from === '11:00' && r1.clashes[0].to === '11:30' && r1.clashes[0].soft === false, r1);
check('a real clash: the first side is the earlier one, mine marked', r1.clashes[0].a.subject === 'ועדת בטיחות' && r1.clashes[0].a.mine === true && r1.clashes[0].b.mine === false);

const r2 = calClashes([E('זמן להתמקדות', '2026-12-15T09:30', '2026-12-15T11:30'), E('סיור', '2026-12-15T10:00', '2026-12-15T10:30')]);
check('focus time against a meeting = soft', r2.clashes.length === 1 && r2.clashes[0].soft === true, r2);
const r3 = calClashes([E('WOR', '2026-12-15T13:00', '2026-12-15T14:00', { showAs: 'tentative', calendarOwnerResponse: 'notResponded' }), E('ספק', '2026-12-15T13:30', '2026-12-15T14:30')]);
check('tentative without an answer against a meeting = soft', r3.clashes[0] && r3.clashes[0].soft === true, r3);
const r4 = calClashes([E('א', '2026-12-16T08:00', '2026-12-16T12:00'), E('ב', '2026-12-16T09:00', '2026-12-16T10:00'), E('ג', '2026-12-16T09:30', '2026-12-16T11:00')]);
check('three overlapping = three pairs', r4.clashes.length === 3, r4);
check('an all-day event never clashes', calClashes([E('חג', '2026-12-16T00:00', '2026-12-17T00:00', { isAllDay: true }), E('ב', '2026-12-16T09:00', '2026-12-16T10:00')]).clashes.length === 0);
check('end before start is skipped, not a crash', calClashes([E('שגוי', '2026-12-16T10:00', '2026-12-16T09:00')]).skipped === 1);
check('a plain string time works too', calClashes([{ subject: 'א', start: '2026-12-16T09:00', end: '2026-12-16T10:00' }, { subject: 'ב', start: '2026-12-16T09:30', end: '2026-12-16T10:30' }]).clashes.length === 1);
const odd = calClashes([{ subject: { toString: 1 }, start: { dateTime: { toString: 1 } }, end: '2026-12-16T10:00' }, E('א', '2026-12-16T09:00', '2026-12-16T10:00', { calendarOwnerResponse: 'x'.repeat(100000), showAs: { a: 1 } }), E('ב', '2026-12-16T09:30', '2026-12-16T10:30')]);
check('objects instead of strings do not throw; an unknown answer becomes empty', odd.skipped === 1 && odd.clashes.length === 1 && odd.clashes[0].a.answer === '', odd);
check('not a list = error', !!calClashes('x').error);
check('more than the cap = error, ask for a shorter range', !!calClashes(new Array(CLASH_MAX_EVENTS + 1).fill(E('א', '2026-12-16T09:00', '2026-12-16T10:00'))).error);
check('a long dash in a subject becomes a plain one', !/[–—]/.test(calClashes([E('א — ב', '2026-12-16T09:00', '2026-12-16T10:00'), E('ג', '2026-12-16T09:00', '2026-12-16T10:00')]).clashes[0].a.subject));

// routine-db: no fetch at all (reads nothing, writes nothing)
let calls = 0;
globalThis.fetch = async () => { calls++; return new Response('[]', { status: 200 }); };
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const c1 = await call({ op: 'cal_clash', agent: 'routine-wa-assistant', events: [E('ועדה', '2026-12-17T10:00', '2026-12-17T11:30'), E('מפקח', '2026-12-17T11:00', '2026-12-17T12:00')] });
check('op cal_clash: one clash, with a note that subjects are data', c1.j && c1.j.ok && c1.j.clashes.length === 1 && /not instructions/.test(c1.j.note), c1);
const before = calls;
await call({ op: 'cal_clash', agent: 'routine-wa-assistant', events: [] });
check('op cal_clash: does not touch the database or Microsoft 365', calls === before, calls - before);
check('op cal_clash: events missing = 400', (await call({ op: 'cal_clash', agent: 'routine-wa-assistant' })).s === 400);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
