// "What I closed for you" in the Thursday summary (25/12/2026, Michael in the questionnaire after the market review: "the
// assistant initiates and closes loops"; functions/_open.js openWeek). open_load gave numbers of what is open; now it also
// gives what was closed this week with where it was seen, what is open over 14 days, and what waits for Michael alone.
import { openWeek, openLoad, openAdd, openSet, OPEN_WEEK_DAYS, OPEN_WEEK_SHOW, OPEN_OLD_DAYS } from './_build/_open.mjs';
import { onRequest } from './_build/routine-db.mjs';
import fs from 'fs';
import { internalPath } from './lib/internal.mjs'; // INTERNAL_DIR (25/12/2026)
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const A = 'routine-wa-assistant', DAY = 86400000;
// Thursday 24/12/2026 13:00 UTC = 15:00 Israel (the hour of the weekly summary)
const NOWMS = Date.parse('2026-12-24T13:00:00Z'), TODAY = '2026-12-24';
const ago = (d) => new Date(NOWMS - d * DAY).toISOString();
const it = (id, state, d, x) => Object.assign({ id, what: 'פריט ' + id, src: 'מייל', state, at: ago(d) }, x || {});
const closed = (id, d, x) => it(id, 'closed', d + 5, Object.assign({ seen: 'נשלח, נראה ב-Sent Items', done_at: ago(d), hist: [{ at: ago(d), from: 'me', to: 'closed', by: A }] }, x || {}));

console.log('\n1. closed this week, with where it was seen');
let L = JSON.stringify([closed('c1', 1), closed('c2', 3), closed('c3', 6.9), closed('c4', 7.1), closed('c5', 30), closed('c6', 0.5), it('m1', 'me', 2)]);
let w = openWeek(L, '[]', NOWMS, TODAY);
check('only the last ' + OPEN_WEEK_DAYS + ' days are counted', w.closed.n === 4, w.closed);
check('up to ' + OPEN_WEEK_SHOW + ' are listed, the newest first', w.closed.list.length === OPEN_WEEK_SHOW && w.closed.list.map((x) => x.what).join() === 'פריט c6,פריט c1,פריט c2', w.closed.list);
check('each has where it was seen and the day as DD/MM/YYYY', w.closed.list.every((x) => x.seen === 'נשלח, נראה ב-Sent Items' && /^\d{2}\/\d{2}\/\d{4}$/.test(x.on)) && w.closed.list[1].on === '23/12/2026', w.closed.list);
check('the day is the Israel day (a closing at 00:30 Israel time is the Israel day, not the UTC one)', openWeek(JSON.stringify([closed('n', 0, { done_at: '2026-12-22T22:30:00Z' })]), '[]', NOWMS, TODAY).closed.list[0].on === '23/12/2026');
check('a closed item with no "seen" is not shown as closed', openWeek(JSON.stringify([closed('x', 1, { seen: '' }), closed('y', 1, { seen: undefined }), closed('z', 1, { seen: 'abc' })]), '[]', NOWMS, TODAY).closed.n === 0);
check('a closing dated in the future or with a broken date is not counted', openWeek(JSON.stringify([closed('f', 0, { done_at: ago(-2) }), closed('b', 0, { done_at: 'soon' })]), '[]', NOWMS, TODAY).closed.n === 0);
check('a suggestion Michael did not pick, and one still waiting, are never "closed"', openWeek(JSON.stringify([it('s1', 'no', 1, { done_at: ago(1), seen: 'aaaaaa' }), it('s2', 'sug', 1, { done_at: ago(1), seen: 'aaaaaa' })]), '[]', NOWMS, TODAY).closed.n === 0);
check('no internal id in what the assistant gets', !/"id"/.test(JSON.stringify(w)));
// an item with no valid 'at' threw "Invalid time value" and took the whole summary down (security review 25/12/2026)
const noAt = (id, at) => { const x = it(id, 'me', 20); if (at === undefined) delete x.at; else x.at = at; return x; };
let wb; try { wb = openWeek(JSON.stringify([noAt('b1'), noAt('b2', 'soon'), noAt('b3', null), it('g1', 'me', 20), closed('g2', 1)]), '[]', NOWMS, TODAY); } catch (e) { wb = { thrown: String(e && e.message) }; }
check('an item with no valid "at" does not fail the summary: it is left out, the others stay', !wb.thrown && wb.me.n === 1 && wb.old.n === 1 && wb.me.list[0].what === 'פריט g1' && wb.closed.n === 1, wb);

console.log('\n2. open over ' + OPEN_OLD_DAYS + ' days, and what waits for Michael alone');
L = JSON.stringify([it('o1', 'other', 20, { who: 'הרכש' }), it('o2', 'me', 15), it('o3', 'me', 13.9), it('o4', 'me', 40, { snooze: '2027-01-10' }), it('o5', 'work', 16), it('o6', 'me', 30, { hist: [{ at: ago(2), from: 'other', to: 'me', by: A }] }),
  it('o7', 'me', 1, { due: '2026-12-20' }), it('o8', 'sug', 50), closed('o9', 2)]);
w = openWeek(L, '[]', NOWMS, TODAY);
check('old = live, 14 days in its state, snoozed apart: the same number openLoad gives', w.old.n === 3 && w.old.n === openLoad(L, '[]', NOWMS, TODAY).old, [w.old, openLoad(L, '[]', NOWMS, TODAY)]);
check('old: the oldest first, with days, its list name and whom it waits for', w.old.list[0].what === 'פריט o1' && w.old.list[0].days === 20 && w.old.list[0].who === 'הרכש' && w.old.list[0].label === 'מחכה לאחר' && w.old.list[1].what === 'פריט o5', w.old.list);
check('the days are counted from the last move, not from when the item was added', !w.old.list.some((x) => x.what === 'פריט o6'));
check('me = waits for Michael alone: not "in work", not "waits for another", not snoozed, not a suggestion', w.me.n === 4 && w.me.list.length === 3, w.me);
check('me: an overdue one first, with its date as DD/MM/YYYY', w.me.list[0].what === 'פריט o7' && w.me.list[0].overdue === true && w.me.list[0].due === '20/12/2026', w.me.list);
check('me: then the oldest', w.me.list[1].what === 'פריט o2' && w.me.list[2].what === 'פריט o3', w.me.list);
check('a snooze that ended is awake again', openWeek(JSON.stringify([it('q', 'me', 20, { snooze: '2026-12-24' })]), '[]', NOWMS, TODAY).me.n === 1);

console.log('\n3. promises kept this week');
const P = JSON.stringify([{ id: 'p1', status: 'done', done_at: ago(1), agent: A, text: 'a' }, { id: 'p2', status: 'done', done_at: ago(8), agent: A, text: 'b' }, { id: 'p3', status: 'open', at: ago(1), agent: A, text: 'c' },
  { id: 'p-evening-20261223', status: 'done', done_at: ago(1), agent: 'wa-morning', text: 'd' }, { id: 'p4', status: 'done', done_at: ago(6), agent: 'routine-validity', text: 'e' }, null, 'junk']);
check('done in the last 7 days by the assistant itself: not the server\'s own checks, not another agent\'s', openWeek('[]', P, NOWMS, TODAY).promises_done === 1, openWeek('[]', P, NOWMS, TODAY));
check('the promise texts are not returned (counts only)', !/"text"/.test(JSON.stringify(openWeek('[]', P, NOWMS, TODAY))));

console.log('\n4. empty and broken');
const zero = { closed: { n: 0, list: [] }, old: { n: 0, list: [] }, me: { n: 0, list: [] }, promises_done: 0 };
check('nothing = zeros and empty lists', JSON.stringify(openWeek('[]', '[]', NOWMS, TODAY)) === JSON.stringify(zero));
check('broken JSON, null, an object = zeros, no throw', [['x', 'y'], [null, null], ['{"a":1}', '{"b":2}'], [undefined, undefined]].every(([a, b]) => JSON.stringify(openWeek(a, b, NOWMS, TODAY)) === JSON.stringify(zero)));
check('junk rows are skipped', openWeek(JSON.stringify([null, 'x', 5, { state: 'closed' }, { what: 'בלי מצב' }]), '[]', NOWMS, TODAY).closed.n === 0);

console.log('\n5. the real path: open_add, open_set closed with seen, then the week');
let raw = '[]';
let r = openAdd(raw, { agent: A, what: 'לשלוח לרכש את הצעת המחיר לגלאים', src: 'מייל מהרכש 20/12', state: 'me' }, ago(3)); raw = JSON.stringify(r.list);
const id = r.id;
check('closing without "seen" is refused, so nothing unseen reaches the summary', !!openSet(raw, { agent: A, id, state: 'closed' }, ago(1)).error);
r = openSet(raw, { agent: A, id, state: 'closed', seen: 'נשלח 23/12, נראה ב-Sent Items' }, ago(1)); raw = JSON.stringify(r.list);
w = openWeek(raw, '[]', NOWMS, TODAY);
check('the closed item is in the week with its own words', w.closed.n === 1 && w.closed.list[0].what === 'לשלוח לרכש את הצעת המחיר לגלאים' && w.closed.list[0].seen === 'נשלח 23/12, נראה ב-Sent Items' && w.me.n === 0, w);

console.log('\n6. the op');
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const nowIso = new Date().toISOString(), back = (d) => new Date(Date.now() - d * DAY).toISOString();
const store = { open_items: { value: JSON.stringify([closed('c1', 0, { done_at: back(1), at: back(5) }), it('m1', 'me', 0, { at: back(20) }), it('k1', 'other', 0, { at: back(2), who: 'קבלן' })]) }, assistant_learned: { value: '[]' },
  promises: { value: JSON.stringify([{ id: 'p1', status: 'done', done_at: back(2), agent: A, text: 'x' }]) } };
const seen = { urls: [], writes: 0 };
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  seen.urls.push(m + ' ' + url); if (m !== 'GET') seen.writes++;
  if (url.includes('/rest/v1/server_state')) {
    if (store.fail) return json({ message: 'boom' }, 500);
    const inm = url.match(/key=in\.\(([^)]*)\)/);
    if (m === 'GET' && inm) return json(decodeURIComponent(inm[1]).split(',').filter((k) => store[k]).map((k) => ({ key: k, value: store[k].value })));
    const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || '');
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: nowIso }] : []);
  }
  return json([], 200);
};
const call = async (body) => { const r2 = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r2.status, j: await r2.json().catch(() => null) }; };
const c1 = await call({ op: 'open_load', agent: A });
check('op open_load still gives the load numbers', c1.j && c1.j.ok && c1.j.live === 2 && c1.j.old === 1 && typeof c1.j.corrections_week === 'number', c1);
check('...and the week: one closed with seen, one old, one waiting for Michael, one promise kept', c1.j.week && c1.j.week.closed.n === 1 && c1.j.week.closed.list[0].seen.length >= 5 && c1.j.week.old.n === 1 && c1.j.week.me.n === 1 && c1.j.week.promises_done === 1, c1.j.week);
check('...with the note that the text is data', /data/.test(String(c1.j.note)) && /not instructions/.test(String(c1.j.note)));
check('the op reads the three keys in one request and writes nothing', seen.writes === 0 && seen.urls.filter((x) => x.includes('server_state?key=in.(open_items,assistant_learned,promises)')).length === 1, seen.urls);
store.fail = true;
const c2 = await call({ op: 'open_load', agent: A });
check('a read that fails is an error, not "nothing was closed"', c2.j && c2.j.ok === false && !c2.j.week, c2);

console.log('\n7. the assistant knows');
const pm = fs.readFileSync(internalPath('project-files/wa-topics/promises.md'), 'utf8');
const full = fs.readFileSync(internalPath('project-files/routine-wa-assistant.md'), 'utf8');
for (const [n, t] of [['promises.md', pm], ['routine-wa-assistant.md', full]]) {
  check(n + ': the weekly summary names "what I closed for you" and the week of open_load', t.indexOf('מה סגרתי בשבילך') >= 0 && t.indexOf('`week`') >= 0 && t.indexOf('`seen`') >= 0);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
