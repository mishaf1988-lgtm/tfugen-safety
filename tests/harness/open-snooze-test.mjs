// "Not yet, until DD/MM" and the load line (14/12/2026, Michael in the questionnaire via the main chat: "do it: 'not yet'
// with a date and a load measure"): a snoozed open item stays on its list but does not come back every morning (no stale,
// not in the today tab) until that day; never a safety item. open_load gives the numbers for the Thursday summary.
import { openAdd, openSet, openLists, openLoad, OPEN_SNOOZE_MAX_DAYS, OPEN_SAFETY_RE, safetyText } from './_build/_open.mjs';
import { todayBuild } from './_build/_today.mjs';
import { onRequest } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOW = '2026-12-14T08:00:00.000Z', NOWMS = Date.parse(NOW), D = (n) => new Date(NOWMS - n * 86400000).toISOString();
const A = 'routine-wa-assistant';
const a = openAdd('[]', { agent: A, state: 'other', who: 'ספק הריהוט', what: 'הצעת מחיר על כיסאות למשרד', src: 'מייל' }, D(10));
const id = a.id, raw = JSON.stringify(a.list);
check('before: quiet 10 days = stale', openLists(raw, NOWMS, '2026-12-14').other[0].stale === true);
const s1 = openSet(raw, { agent: A, id, snooze: '2026-12-20' }, NOW);
check('snooze: kept on the item, history unchanged in state', s1.item.snooze === '2026-12-20' && s1.item.state === 'other' && s1.changed === true, s1);
const l1 = openLists(JSON.stringify(s1.list), NOWMS, '2026-12-14');
check('snoozed: still on the list, marked, not stale (does not come back every morning)', l1.other.length === 1 && l1.other[0].snooze === '2026-12-20' && !l1.other[0].stale && l1.counts.snoozed === 1 && l1.counts.stale === 0, l1);
check('after the day: stale again', openLists(JSON.stringify(s1.list), Date.parse('2026-12-21T08:00:00Z'), '2026-12-21').other[0].stale === true);
check('snooze "": back now', !openSet(JSON.stringify(s1.list), { agent: A, id, snooze: '' }, NOW).item.snooze);
check('snooze: today or the past is refused', !!openSet(raw, { agent: A, id, snooze: '2026-12-13' }, NOW).error);
check('snooze: more than ' + OPEN_SNOOZE_MAX_DAYS + ' days is refused', !!openSet(raw, { agent: A, id, snooze: '2027-03-01' }, NOW).error);
check('snooze: a bad date is refused', !!openSet(raw, { agent: A, id, snooze: '20/12/2026' }, NOW).error);
const sf = openAdd('[]', { agent: A, what: 'לסגור את המפגע בחדר הדודים', src: 'סיור בטיחות 13/12' }, NOW);
check('snooze: a hazard / safety item is refused (comes back every day)', /safety/.test(openSet(JSON.stringify(sf.list), { agent: A, id: sf.id, snooze: '2026-12-20' }, NOW).error || ''));
const ac = openAdd('[]', { agent: A, what: 'לשלוח דוח תאונה לביטוח', src: 'מייל' }, NOW);
check('snooze: an accident item is refused', !!openSet(JSON.stringify(ac.list), { agent: A, id: ac.id, snooze: '2026-12-20' }, NOW).error);

const SAFE = ['עובד נפצע ביד', 'פגיעה בעובד', 'ריח גז במחסן', 'שפך כימיקלים', 'נפילה מגובה', 'עבודה בגובה בלי רתמה', 'חומ״ס במחסן', 'חומר מסוכן', 'דליקה קטנה', 'פיצוץ בצנרת', 'התחשמלות', 'מטף פג תוקף', 'גהות תעסוקתית', 'סקר סיכונים', 'פינוי לבית חולים', 'מד"א הגיע', 'ב"ל 250', 'בְּטִיחוּת המפעל', 'ב\u200dטיחות', 'gas leak', 'near miss report', 'safety audit'];
const blocked = SAFE.filter((w) => { const o = openAdd('[]', { agent: A, what: 'לטפל: ' + w, src: 'מייל' }, NOW); return !!openSet(JSON.stringify(o.list), { agent: A, id: o.id, snooze: '2026-12-20' }, NOW).error; });
check('snooze: every realistic safety phrasing from the security review is refused (' + SAFE.length + ')', blocked.length === SAFE.length, SAFE.filter((w) => blocked.indexOf(w) < 0));
const ord = openAdd('[]', { agent: A, what: 'לשלוח לאילנה חשבונית של ספק המשרד', src: 'מייל' }, NOW);
check('snooze: an ordinary item still snoozes', !openSet(JSON.stringify(ord.list), { agent: A, id: ord.id, snooze: '2026-12-20' }, NOW).error);
check('snooze: tomorrow by the Israel day works at 23:30 Israel time', !openSet(raw, { agent: A, id, snooze: '2026-12-15' }, '2026-12-14T21:30:00.000Z').error && !!openSet(raw, { agent: A, id, snooze: '2026-12-15' }, '2026-12-14T22:30:00.000Z').error);
// today tab
const me = openAdd('[]', { agent: A, what: 'לחתום על היתר העבודה', src: 'מייל' }, NOW);
const sn = openSet(JSON.stringify(me.list), { agent: A, id: me.id, snooze: '2026-12-16' }, NOW);
check('today: a snoozed "waits for me" item is not in the tab', todayBuild('[]', '[]', [], NOWMS, JSON.stringify(sn.list)).wait.length === 0);
check('today: on its day it is back', todayBuild('[]', '[]', [], Date.parse('2026-12-16T06:00:00Z'), JSON.stringify(sn.list)).wait.length === 1);

// load
const L = JSON.stringify([
  { id: 'o-1', at: D(20), state: 'me', what: 'ישן מאוד', hist: [{ at: D(20), to: 'me' }] },
  { id: 'o-2', at: D(3), state: 'other', who: 'x', what: 'חדש', hist: [{ at: D(3), to: 'other' }] },
  { id: 'o-3', at: D(30), state: 'other', who: 'x', what: 'ישן ונדחה', snooze: '2026-12-20', hist: [{ at: D(30), to: 'other' }] },
  { id: 'o-4', at: D(40), state: 'closed', what: 'סגור' },
  { id: 's-5', at: D(40), state: 'sug', what: 'הצעה' }]);
const LR = JSON.stringify([{ id: 'l-1', at: D(2), kind: 'correction', text: 'x' }, { id: 'l-2', at: D(9), kind: 'correction', text: 'y' }, { id: 'l-3', at: D(1), kind: 'preference', text: 'z' }]);
const ld = openLoad(L, LR, NOWMS, '2026-12-14');
check('load: live 3, old 1 (a snoozed one apart), snoozed 1, corrections this week 1', JSON.stringify(ld) === JSON.stringify({ live: 3, old: 1, snoozed: 1, corrections_week: 1 }), ld);
check('load: empty or broken = zeros', JSON.stringify(openLoad('x', null, NOWMS, '2026-12-14')) === JSON.stringify({ live: 0, old: 0, snoozed: 0, corrections_week: 0 }));

// routine-db
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const store = { open_items: { value: L }, assistant_learned: { value: LR } };
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('/rest/v1/server_state')) {
    const inm = url.match(/key=in\.\(([^)]*)\)/);
    if (m === 'GET' && inm) return json(decodeURIComponent(inm[1]).split(',').filter((k) => store[k]).map((k) => ({ key: k, value: store[k].value })));
    const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || '');
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: NOW }] : []);
    const b = JSON.parse(init.body || '{}'), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    store[key] = { value: row.value }; return json([{ key }], 200);
  }
  return json([], 200);
};
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const c1 = await call({ op: 'open_load', agent: A });
check('op open_load: the numbers', c1.j && c1.j.ok && c1.j.live === 3 && typeof c1.j.old === 'number', c1);
const c2 = await call({ op: 'open_set', agent: A, id: 'o-1', snooze: '2099-01-01' });
check('op open_set with a far snooze = 400', c2.s === 400, c2);

// pairs (lessons-gate, retro 15/12/2026): the English words and the Hebrew gas match whole words only
{
  const yes = ['gas leak in line 3', 'PPE issued to the new worker', 'a near miss at the dock', 'דליפת גז בצנרת', 'בדיקת הגז השנתית', 'fire drill on Sunday'];
  const no = ['what will happen next', 'Vegas trip', 'לקנות גזר לקפיטריה', 'fallback plan', 'firefox update', 'לדבר על ההדרכה'];
  check('OPEN_SAFETY_RE pairs: 6 safety lines match (gas, PPE, near miss, Hebrew gas with and without a prefix, fire)', yes.every((x) => OPEN_SAFETY_RE.test(safetyText(x))), yes.filter((x) => !OPEN_SAFETY_RE.test(safetyText(x))));
  check('OPEN_SAFETY_RE pairs: happen, Vegas, carrot (\u05d2\u05d6\u05e8), fallback, firefox and a plain line do not', no.every((x) => !OPEN_SAFETY_RE.test(safetyText(x))), no.filter((x) => OPEN_SAFETY_RE.test(safetyText(x))));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
