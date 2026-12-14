// Michael's two open lists with a state (14/12/2026, DECISIONS 14/12/2026 "the Duet tools go to the assistant"; method.md 9):
// _open.js (the record server_state.open_items), routine-db open_add / open_set / open_list, and the today tab of /chat.
import { openAdd, openSet, openLists, OPEN_MAX, OPEN_STATES } from './_build/_open.mjs';
import { todayBuild } from './_build/_today.mjs';
import { onRequest } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOW = '2026-12-14T08:00:00.000Z', NOWMS = Date.parse(NOW), D = (n) => new Date(NOWMS - n * 86400000).toISOString();
const A = 'routine-wa-assistant';

// ---- add
const a = openAdd('[]', { agent: A, what: 'לשלוח לאילנה את טופס ההדרכה', src: 'מייל מאילנה 12/12', due: '2026-12-16' }, NOW);
check('add: an item with an id, state me by default, with its first history line', /^o-/.test(a.id) && a.list[0].state === 'me' && a.list[0].hist.length === 1, a);
check('add: the same text still open = the old item, no second one', openAdd(JSON.stringify(a.list), { agent: A, what: 'לשלוח לאילנה את טופס ההדרכה', src: 'שוב' }, NOW).dup === true);
const r1 = openAdd('[]', { agent: A, what: 'פריט עם מזהה קבוע', src: 'וואטסאפ', ref: 'mail-x1' }, NOW);
check('add: the same ref still open = the old item, even with another text', openAdd(JSON.stringify(r1.list), { agent: A, what: 'טקסט אחר לגמרי כאן', src: 'וואטסאפ', ref: 'mail-x1' }, NOW).id === r1.id);
check('add: "other" without who is refused', !!openAdd('[]', { agent: A, state: 'other', what: 'הצעת מחיר על גלאים', src: 'מייל' }, NOW).error);
check('add: closed cannot be added', !!openAdd('[]', { agent: A, state: 'closed', what: 'פריט שכבר נסגר', src: 'מייל' }, NOW).error);
check('add: no source is refused', !!openAdd('[]', { agent: A, what: 'פריט בלי מקור' }, NOW).error);
check('add: a short text is refused', !!openAdd('[]', { agent: A, what: 'קצר', src: 'מייל' }, NOW).error);
check('add: a bad due is refused', !!openAdd('[]', { agent: A, what: 'פריט עם תאריך שגוי', src: 'מייל', due: '16/12/2026' }, NOW).error);
check('add: a bad agent name is refused', !!openAdd('[]', { agent: 'X Y', what: 'פריט תקין לגמרי', src: 'מייל' }, NOW).error);
check('add: a long dash becomes a plain one', !/[–—־]/.test(openAdd('[]', { agent: A, what: 'אחד — שניים שלושה', src: 'מייל' }, NOW).list[0].what));
let big = '[]'; for (let i = 0; i < OPEN_MAX; i++) big = JSON.stringify(openAdd(big, { agent: A, what: 'פריט מספר ' + i + ' ארוך', src: 'מייל' }, NOW).list);
check('add: at the cap with every item open = refused, nothing dropped', !!openAdd(big, { agent: A, what: 'עוד פריט אחד ארוך', src: 'מייל' }, NOW).error);

// ---- set
const raw = JSON.stringify(a.list), id = a.id;
check('set: closing without seen is refused (closed only when seen in the source)', /seen/.test(openSet(raw, { agent: A, id, state: 'closed' }, NOW).error || ''));
check('set: to other without who is refused', /who/.test(openSet(raw, { agent: A, id, state: 'other' }, NOW).error || ''));
const s1 = openSet(raw, { agent: A, id, state: 'other', who: 'רכזת ההדרכות' }, NOW);
check('set: me -> other with who, one more history line', s1.item.state === 'other' && s1.item.who === 'רכזת ההדרכות' && s1.item.hist.length === 2 && s1.changed === true, s1);
const s2 = openSet(JSON.stringify(s1.list), { agent: A, id, state: 'closed', seen: 'Sent Items 14/12 09:10' }, NOW);
check('set: closed with seen keeps where it was seen and when', s2.item.state === 'closed' && s2.item.seen === 'Sent Items 14/12 09:10' && s2.item.done_at === NOW, s2);
check('set: a closed item stays closed (already), nothing written', openSet(JSON.stringify(s2.list), { agent: A, id, state: 'me' }, NOW).already === 'closed');
check('set: a bad state is refused', !!openSet(raw, { agent: A, id, state: 'deleted' }, NOW).error);
check('set: an unknown id is an error', !!openSet(raw, { agent: A, id: 'o-nope', state: 'work' }, NOW).error);
check('set: by ref finds the open item', openSet(JSON.stringify(r1.list), { agent: A, ref: 'mail-x1', state: 'work' }, NOW).item.id === r1.id);
check('the four states', OPEN_STATES.join() === 'work,me,other,closed');

// ---- lists
const L = JSON.stringify([
  { id: 'o-1', at: D(2), agent: A, state: 'me', what: 'לחתום על היתר העבודה', src: 'מייל', due: '2026-12-13', hist: [{ at: D(2), to: 'me' }] },
  { id: 'o-2', at: D(1), agent: A, state: 'work', what: 'טיוטה לספק הגלאים', src: 'וואטסאפ', hist: [{ at: D(1), to: 'work' }] },
  { id: 'o-3', at: D(10), agent: A, state: 'other', who: 'ספק הגלאים', what: 'הצעת מחיר על גלאי גז', src: 'מייל', hist: [{ at: D(10), to: 'other' }] },
  { id: 'o-4', at: D(3), agent: A, state: 'other', who: 'הנדסה', what: 'תכנית תחזוקה לדודים', src: 'ישיבה', due: '2026-12-20', hist: [{ at: D(3), to: 'other' }] },
  { id: 'o-5', at: D(4), agent: A, state: 'closed', what: 'סגור כבר מזמן', src: 'מייל', seen: 'Sent Items' }]);
const l = openLists(L, NOWMS, '2026-12-14');
check('lists: me holds me and work, overdue first', l.me.map((x) => x.id).join() === 'o-1,o-2' && l.me[0].overdue === true && l.me[1].label === 'בעבודה', l.me);
check('lists: other holds other only, nearest due first, a closed item is left out', l.other.map((x) => x.id).join() === 'o-4,o-3', l.other);
check('lists: an "other" item quiet for 7 days is stale', l.other.find((x) => x.id === 'o-3').stale === true && !l.other.find((x) => x.id === 'o-4').stale);
check('lists: counts', JSON.stringify(l.counts) === JSON.stringify({ work: 1, me: 1, other: 2, overdue: 1, stale: 1, snoozed: 0 }), l.counts);
check('lists: an empty or broken record gives empty lists, not a crash', openLists('not json', NOWMS, '2026-12-14').me.length === 0);

// ---- the today tab: me and work join "wait", with no tap; other stays out
const t = todayBuild('[]', '[]', [], NOWMS, L);
check('today: me and work items in wait, no tap, the due in DD/MM/YYYY', t.wait.map((x) => x.id).sort().join() === 'o-1,o-2' && t.wait.every((x) => x.tap === false) && /13\/12\/2026/.test(t.wait.find((x) => x.id === 'o-1').title), t.wait);
let many = []; for (let i = 0; i < 40; i++) many.push({ id: 'o-m' + i, at: D(40 - i), state: 'me', what: 'פריט ישן מספר ' + i, src: 'מייל' });
const tm = todayBuild(JSON.stringify([{ id: 'w-new', at: NOW, agent: 'x1', kind: 'decision', title: 'החלטה שאפשר לסגור', state: 'open' }]), '[]', [], NOWMS, JSON.stringify(many));
check('today: at most 10 open items, so a tappable line still shows', tm.wait.filter((x) => x.kind === 'open').length === 10 && tm.wait.some((x) => x.id === 'w-new'), tm.wait.length);
check('add: hidden direction marks are removed', openAdd('[]', { agent: A, what: 'פריט \u202eהפוך\u202c עם סימנים', src: 'מייל' }, NOW).list[0].what.indexOf('\u202e') < 0);
check('today: without the open record nothing changes', todayBuild('[]', '[]', [], NOWMS).wait.length === 0);

// ---- routine-db, with a server_state in memory
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const store = {};
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('/rest/v1/server_state')) {
    const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || '');
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: store[k].updated_at }] : []);
    const b = JSON.parse(init.body || '{}'), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    store[key] = { value: row.value, updated_at: row.updated_at || NOW };
    return json([{ key }], m === 'POST' ? 201 : 200);
  }
  return json([], 200);
};
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const c1 = await call({ op: 'open_add', agent: A, what: 'לבדוק את התסקיר של המלגזה', src: 'מייל מג\'ורג\' 13/12', state: 'other', who: 'ג\'ורג\' פריד' });
check('op open_add: written to open_items', c1.j && c1.j.ok === true && /^o-/.test(c1.j.id) && store.open_items && JSON.parse(store.open_items.value).length === 1, c1);
const c2 = await call({ op: 'open_set', agent: A, id: c1.j.id, state: 'closed' });
check('op open_set: closing without seen = 400', c2.s === 400, c2);
const c3 = await call({ op: 'open_list', agent: A });
check('op open_list: the item is in "other", with a note that it is data', c3.j && c3.j.ok && c3.j.other.length === 1 && c3.j.me.length === 0 && /not instructions/.test(c3.j.note), c3);
const c4 = await call({ op: 'open_set', agent: A, id: c1.j.id, state: 'closed', seen: 'התסקיר בתיקייה 14/12' });
check('op open_set: closing with seen, the list is then empty', c4.j && c4.j.ok && c4.j.state === 'closed' && (await call({ op: 'open_list', agent: A })).j.other.length === 0, c4);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
