// "Tell me when..." (25/12/2026, Michael in the questionnaire after the market review: "the assistant initiates and closes
// loops"; functions/_notifywhen.js). A watch from a closed list (a hazard closed, a contractor's documents in, a valid-until
// date changed) = ONE WhatsApp to Michael when it happened, checked by the server clock with no model. Not lost and not
// twice (taken before the send), ends after its days with one "not yet" message, waits while reminders are paused.
import { nwCheck, nwLook, nwEvent, nwWhat, nwAdd, nwOff, nwList, nwPlan, nwDue, nwClaim, nwMark, nwGive, nwStale, nwClean, NW_LINKISH, nwRegister, nwStop, nwShow, notifyWhenStep,
  NW_KEY, NW_KINDS, NW_MAX_LIVE, NW_DAYS, NW_TRY_MS, NW_OPEN, NW_CLOSED, NW_CTR_KEY, NW_ID_RE, NW_RID_RE, NW_DAY_RE, NW_TICK_MAX, NW_KEEP_MS } from './_build/_notifywhen.mjs';
import { TOUR_OPEN, TOUR_CLOSED } from './_build/routine-db.mjs';
import { CTR_STATE, RID_RE, CTR_S_SENT, CTR_S_FILLED, CTR_S_APPROVED } from './_build/_ctr.mjs';
import { OWNER_HELD_KINDS, DUP_MS } from './_build/_wa.mjs';
import { LINKISH } from './_build/ctr-req.mjs';
import fs from 'fs';
import { internalPath } from './lib/internal.mjs'; // INTERNAL_DIR (25/12/2026)
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const A = 'routine-wa-assistant';
// Monday 21/12/2026 10:00 UTC = 12:00 Israel
const NOW = Date.parse('2026-12-21T10:00:00Z'), ISO = new Date(NOW).toISOString(), DAY = 86400000;
const hz = (n, s, x) => Object.assign({ id: 'th' + n, n, s, loc: 'מחסן קירור', closed_d: s === NW_CLOSED ? '2026-12-21' : null }, x || {});
const ctr = (id, status, x) => Object.assign({ id, status, company: 'אלקטרה שירותים', files: status === 'filled' ? ['a.pdf'] : null }, x || {});

console.log('\n1. the same words as the rest of the server (copies, because of the import cycle)');
check('open and closed equal TOUR_OPEN and TOUR_CLOSED', NW_OPEN === TOUR_OPEN && NW_CLOSED === TOUR_CLOSED, [NW_OPEN, NW_CLOSED]);
check('the contractor key and states equal _ctr.js', NW_CTR_KEY === CTR_STATE && CTR_S_SENT === 'sent' && CTR_S_FILLED === 'filled' && CTR_S_APPROVED === 'approved' && String(NW_RID_RE) === String(RID_RE));
check('the message kind is held on Friday, Saturday and at night (a reminder)', OWNER_HELD_KINDS.indexOf('reminder') >= 0);
check('a dead lease is not older than the duplicate window needs', NW_TRY_MS >= DUP_MS);

console.log('\n2. the request: a closed list, no free text');
check('three kinds only', NW_KINDS.join() === 'hazard,ctr,expiry');
check('hazard by number', nwCheck({ agent: A, kind: 'hazard', n: 71 }).key === 'hazard:71' && nwCheck({ agent: A, kind: 'hazard', n: 71 }).days === NW_DAYS);
check('contractor by request id', nwCheck({ agent: A, kind: 'ctr', id: 'cab12cd34' }).key === 'ctr:cab12cd34');
check('expiry by table and row id', nwCheck({ agent: A, kind: 'expiry', table: 'equip_inspections', id: 'eq-17' }).key === 'expiry:equip_inspections:eq-17');
for (const [l, b] of [['another agent', { agent: 'routine-mail-triage', kind: 'hazard', n: 1 }], ['no agent', { kind: 'hazard', n: 1 }], ['an unknown kind', { agent: A, kind: 'mail', n: 1 }],
  ['a number as text', { agent: A, kind: 'hazard', n: '71' }], ['a number with a filter', { agent: A, kind: 'hazard', n: '71&s=eq.x' }], ['a fraction', { agent: A, kind: 'hazard', n: 1.5 }], ['zero', { agent: A, kind: 'hazard', n: 0 }],
  ['a table off the list', { agent: A, kind: 'expiry', table: 'med', id: 'a' }], ['server_state as a table', { agent: A, kind: 'expiry', table: 'server_state', id: 'a' }],
  ['a row id with a filter', { agent: A, kind: 'expiry', table: 'docs', id: 'a)&or=(e.is.null' }], ['a row id with a comma', { agent: A, kind: 'expiry', table: 'docs', id: 'a,b' }],
  ['a request id that is not one', { agent: A, kind: 'ctr', id: 'x123456789' }], ['61 days', { agent: A, kind: 'hazard', n: 1, days: 61 }], ['0 days', { agent: A, kind: 'hazard', n: 1, days: 0 }], ['days as text', { agent: A, kind: 'hazard', n: 1, days: '7' }]]) {
  check('refused: ' + l, !!nwCheck(b).error, nwCheck(b));
}
// pairs: three that must match and three that must not, for each pattern
check('row id: 3 real ids pass, 3 hostile ones do not', ['eq-17', 'd1730000000000', 'a.b_c'].every((s) => NW_ID_RE.test(s)) && ['a,b', 'a)', 'a b'].every((s) => !NW_ID_RE.test(s)) && !NW_ID_RE.test(''));
check('request id: 3 real ids pass, 3 others do not', ['cab12cd34', 'c0123456', 'cmj5k2x9q1ab'].every((s) => NW_RID_RE.test(s)) && ['ab12cd34', 'cAB12cd34', 'c12'].every((s) => !NW_RID_RE.test(s)));
check('day: 3 dates pass, 3 others do not', ['2026-12-21', '2027-01-05', '2026-12-21T10:00:00Z'].every((s) => NW_DAY_RE.test(s)) && ['21/12/2026', '', '2026-1-5'].every((s) => !NW_DAY_RE.test(s)));

console.log('\n3. what the target is now');
const cH = nwCheck({ agent: A, kind: 'hazard', n: 71 });
check('an open hazard is worth watching, with the place in its name', nwLook(cH, { hazards: [hz(71, NW_OPEN)] }).state === 'wait' && nwLook(cH, { hazards: [hz(71, NW_OPEN)] }).label === 'ליקוי 71 (מחסן קירור)');
check('a closed hazard already happened', nwLook(cH, { hazards: [hz(71, NW_CLOSED)] }).state === 'hit');
check('no such hazard number = gone', nwLook(cH, { hazards: [] }).state === 'gone' && nwLook(cH, { hazards: [hz(70, NW_OPEN)] }).state === 'gone');
check('two rows with the number = gone, and it says so', nwLook(cH, { hazards: [hz(71, NW_OPEN), hz(71, NW_OPEN, { id: 'x' })] }).many === true);
check('a read that failed = unknown, never "gone" and never "closed"', nwLook(cH, {}) === null && nwLook(cH, { hazards: undefined }) === null && nwLook(cH, null) === null);
const cC = nwCheck({ agent: A, kind: 'ctr', id: 'cab12cd34' });
check('a contractor who got the link and did not fill it: wait', nwLook(cC, { ctr: [ctr('cab12cd34', 'sent')] }).state === 'wait' && nwLook(cC, { ctr: [ctr('cab12cd34', 'rejecting')] }).state === 'wait');
check('filled with its files = it happened; filled but still filing (files null) = wait', nwLook(cC, { ctr: [ctr('cab12cd34', 'filled')] }).state === 'hit' && nwLook(cC, { ctr: [ctr('cab12cd34', 'filled', { files: null })] }).state === 'wait');
check('approved = it happened; closed or missing = gone; unread = unknown', nwLook(cC, { ctr: [ctr('cab12cd34', 'approved')] }).approved === true && nwLook(cC, { ctr: [ctr('cab12cd34', 'closed')] }).state === 'gone' && nwLook(cC, { ctr: [] }).state === 'gone' && nwLook(cC, {}) === null);
const cE = nwCheck({ agent: A, kind: 'expiry', table: 'equip_inspections', id: 'eq-17' });
const eRow = (e) => ({ id: 'eq-17', n: 'מלגזה 4', loc: 'רמפה', e });
check('at registration the date is the base line', nwLook(cE, { rows: { equip_inspections: [eRow('2026-12-31')] } }).base === '2026-12-31' && nwLook(cE, { rows: { equip_inspections: [eRow('2026-12-31')] } }).label === 'מלגזה 4, רמפה');
const xE = Object.assign({}, cE, { base: '2026-12-31' });
check('the same date = wait; a new date = it happened, with both dates', nwLook(xE, { rows: { equip_inspections: [eRow('2026-12-31')] } }).state === 'wait' && nwLook(xE, { rows: { equip_inspections: [eRow('2027-06-30')] } }).e === '2027-06-30');
check('a date that was emptied is not "updated"; the row gone = gone; the other table unread = unknown', nwLook(xE, { rows: { equip_inspections: [eRow(null)] } }).state === 'wait' && nwLook(xE, { rows: { equip_inspections: [] } }).state === 'gone' && nwLook(xE, { rows: { docs: [] } }) === null);

console.log('\n4. the one message');
const live = (kind, x) => Object.assign({ id: 'nw-1', kind, key: kind + ':1', label: kind === 'hazard' ? 'ליקוי 71 (מחסן קירור)' : kind === 'ctr' ? 'הקבלן אלקטרה שירותים' : 'מלגזה 4, רמפה', at: ISO, exp: new Date(NOW + 14 * DAY).toISOString(), st: 'live' }, x || {});
let t = nwEvent(live('hazard'), nwLook(cH, { hazards: [hz(71, NW_CLOSED)] }), NOW);
check('hazard closed: the number, the place, the date as DD/MM/YYYY', t.st === 'sent' && t.text === 'ביקשת שאודיע: ליקוי 71 (מחסן קירור) נסגר ב-21/12/2026.', t);
t = nwEvent(live('ctr'), nwLook(cC, { ctr: [ctr('cab12cd34', 'filled')] }), NOW);
check('contractor: the company, "waiting for your check"', t.st === 'sent' && /הקבלן אלקטרה שירותים העלה את המסמכים/.test(t.text) && /מחכים לבדיקה שלך/.test(t.text), t);
check('contractor approved: says approved', /התקבלו ואושרו/.test(nwEvent(live('ctr'), nwLook(cC, { ctr: [ctr('cab12cd34', 'approved')] }), NOW).text));
t = nwEvent(live('expiry'), nwLook(xE, { rows: { equip_inspections: [eRow('2027-06-30')] } }), NOW);
check('expiry: the new date and the old one', t.text === 'ביקשת שאודיע: התוקף של מלגזה 4, רמפה התעדכן ל-30/06/2027 (היה 31/12/2026).', t);
check('gone: says it stopped watching', nwEvent(live('hazard'), { state: 'gone' }, NOW).st === 'gone' && /הפסקתי לעקוב/.test(nwEvent(live('hazard'), { state: 'gone' }, NOW).text));
// security review 25/12/2026: a request that was filled and then closed while Michael's reminders were paused said "closed with no documents"
const goneCtr = (files) => nwEvent(live('ctr'), nwLook(cC, { ctr: [ctr('cab12cd34', 'closed', { files })] }), NOW).text;
check('a request that closed after the contractor uploaded says so, never "with no documents"', [3, ['a.pdf']].every((f) => /העלה מסמכים, והבקשה נסגרה\. הפסקתי לעקוב\.$/.test(goneCtr(f)) && !/בלי מסמכים/.test(goneCtr(f))), [goneCtr(3), goneCtr(['a.pdf'])]);
check('...and one that closed with nothing uploaded still says "with no documents"', [null, 0, [], undefined].every((f) => /נסגרה בלי מסמכים/.test(goneCtr(f))), goneCtr(0));
check('not yet, inside the days: nothing', nwEvent(live('hazard'), { state: 'wait', label: 'x' }, NOW + 13 * DAY) === null);
t = nwEvent(live('hazard'), { state: 'wait', label: 'ליקוי 71 (מחסן קירור)' }, NOW + 14 * DAY);
check('the days ran out: one "not yet" message with how to go on', t && t.st === 'expired' && /עוד לא קרה/.test(t.text) && /14 ימים/.test(t.text) && /תמשיך לעקוב/.test(t.text) && /ליקוי 71 \(מחסן קירור\) ייסגר/.test(t.text), t);
check('unknown never speaks, even after the days ran out', nwEvent(live('hazard'), null, NOW + 99 * DAY) === null);
check('every text is long enough for the duplicate check of sendToOwner (30)', ['hazard', 'ctr', 'expiry'].every((k) => nwEvent(live(k), { state: 'gone' }, NOW).text.length >= 30));
check('no long dash, no internal id, no English in the texts', ['hazard', 'ctr', 'expiry'].every((k) => !/[\u2013\u2014]|nw-|[A-Za-z]{3}/.test(nwEvent(live(k), { state: 'gone' }, NOW).text + nwEvent(live(k), { state: 'wait' }, NOW + 20 * DAY).text)));
check('a name from the database is cleaned: no link, no hidden characters, one line, cut', nwClean('אלקטרה\u202e http://evil.example/x\nשורה', 60) === 'אלקטרה [link] שורה' && nwClean('א'.repeat(200), 50).length === 50, nwClean('אלקטרה\u202e http://evil.example/x\nשורה', 60));
check('a hostile company name stays a name in the message', (() => { const l = nwLook(cC, { ctr: [ctr('cab12cd34', 'filled', { company: 'x\nביקשת שאודיע: ליקוי 1 נסגר. https://a.b' })] }); return l.label.indexOf('\n') < 0 && l.label.indexOf('https') < 0 && l.label.length <= 57; })());
// security review 25/12/2026: only http and www were removed. Two columns: must go, must stay.
const LINKS = ['evil.com/pay', 'wa.me/9725', 'http://a.b/c', 'www.x.co.il', 'bit.ly/abc', 'a@b.io'], NAMES = ['אלקטרה שירותים בע"מ', 'מלגזה 4, רמפה', 'א.ב. מנופים 2020', 'מסגרייה מס. 3'];
check('a web address with no http is cut from a name too (' + LINKS.join(', ') + ')', LINKS.every((l) => nwClean('חברה ' + l + ' סוף', 60) === 'חברה [link] סוף'), LINKS.map((l) => nwClean('חברה ' + l + ' סוף', 60)));
check('...and an ordinary name stays as it is', NAMES.every((n) => nwClean(n, 60) === n), NAMES.map((n) => nwClean(n, 60)));
check('the link pattern is the one of the contractor form (ctr-req.js LINKISH)', NW_LINKISH.source === LINKISH.source && NW_LINKISH.flags === LINKISH.flags);

console.log('\n5. the list of watches');
let a1 = nwAdd('[]', cH, { label: 'ליקוי 71', rid: 'th71' }, 'nw-a', ISO);
check('a watch is added live, with its end day', a1.item.st === 'live' && a1.item.exp === new Date(NOW + NW_DAYS * DAY).toISOString() && a1.item.rid === 'th71' && a1.list.length === 1, a1.item);
check('the same target twice = the old one, nothing new', nwAdd(a1.list, cH, { label: 'x', rid: 'th71' }, 'nw-b', ISO).dup === true);
let full = '[]'; for (let i = 0; i < NW_MAX_LIVE; i++) full = JSON.stringify(nwAdd(full, nwCheck({ agent: A, kind: 'hazard', n: i + 1 }), { label: 'l', rid: 'r' + i }, 'nw-' + i, ISO).list);
check('more than ' + NW_MAX_LIVE + ' live watches is refused', !!nwAdd(full, nwCheck({ agent: A, kind: 'hazard', n: 99 }), { label: 'l', rid: 'r' }, 'nw-z', ISO).error);
check('a stopped watch frees its place', !nwAdd(JSON.stringify(nwOff(full, 'nw-0', ISO).list), nwCheck({ agent: A, kind: 'hazard', n: 99 }), { label: 'l', rid: 'r' }, 'nw-z', ISO).error);
check('stop: unknown id is an error, a second stop says already', !!nwOff(full, 'nw-none', ISO).error && nwOff(JSON.stringify(nwOff(full, 'nw-0', ISO).list), 'nw-0', ISO).already === 'off');
check('the list shows what, since when and the days left; no row id', (() => { const l = nwList(a1.list, NOW + DAY); return l.length === 1 && l[0].days_left === 13 && /ייסגר/.test(l[0].what) && !('rid' in l[0]); })());
check('a finished watch a month old leaves at the next add', nwAdd(JSON.stringify([{ id: 'nw-old', kind: 'hazard', key: 'hazard:5', label: 'l', at: new Date(NOW - 40 * DAY).toISOString(), exp: ISO, st: 'sent', done_at: new Date(NOW - NW_KEEP_MS - 1000).toISOString() }]), cH, { label: 'l', rid: 'r' }, 'nw-n', ISO).list.length === 1);
check('junk in the key is ignored', nwPlan('not json').on.length === 0 && nwPlan('{"a":1}').on.length === 0 && nwPlan(JSON.stringify([null, 'x', { id: 'nw-q', st: 'live' }])).on.length === 0);
const three = JSON.stringify([live('hazard', { id: 'nw-h', rid: 'th71', n: 71 }), live('ctr', { id: 'nw-c', rid: 'cab12cd34' }), live('expiry', { id: 'nw-e', rid: 'eq-17', table: 'equip_inspections', base: '2026-12-31' }), live('hazard', { id: 'nw-s', st: 'sent', rid: 'th1' }), live('hazard', { id: 'nw-bad', rid: 'a)&x' })]);
const pl = nwPlan(three);
check('the plan reads only what the live watches name, and never a bad id', pl.on.length === 4 && pl.hazards.join() === 'th71' && pl.ctr === true && pl.tables.equip_inspections.join() === 'eq-17' && !pl.tables.docs, pl);

console.log('\n6. taken before the send');
const L1 = ISO + '#aa', L2 = ISO + '#bb';
const c1 = nwClaim(three, 'nw-h', L1);
check('a free live watch is taken', !!c1 && c1.find((x) => x.id === 'nw-h').try === L1);
check('a taken watch is not taken again', nwClaim(JSON.stringify(c1), 'nw-h', L2) === null);
check('a finished watch is not taken', nwClaim(three, 'nw-s', L1) === null);
check('a dead lease is taken over only by naming it', nwClaim(JSON.stringify(c1), 'nw-h', L2, 'other') === null && !!nwClaim(JSON.stringify(c1), 'nw-h', L2, L1));
check('the mark needs our own lease', nwMark(JSON.stringify(c1), 'nw-h', L2, 'sent', 't', ISO) === null && nwMark(JSON.stringify(c1), 'nw-h', L1, 'sent', 't', ISO).find((x) => x.id === 'nw-h').st === 'sent');
check('give back: only our own lease, and the watch is live again', nwGive(JSON.stringify(c1), 'nw-h', L2) === null && !nwGive(JSON.stringify(c1), 'nw-h', L1).find((x) => x.id === 'nw-h').try);
check('stale: only after NW_TRY_MS', !nwStale({ try: L1 }, NOW + NW_TRY_MS - 1) && nwStale({ try: L1 }, NOW + NW_TRY_MS) && !nwStale({}, NOW));

console.log('\n7. the step, with fetch mocked');
const SB = 'https://sb.test';
const w = { st: new Map(), hazards: [], equip: [], docs: [], log: [], sent: [], sendOk: true, failRead: '', failWrite: 0, urls: [] };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  w.urls.push(m + ' ' + u);
  if (w.failRead && u.indexOf(w.failRead) >= 0 && m === 'GET') return json({ message: 'boom' }, 500);
  if (u.startsWith(SB + '/rest/v1/tour_hazards')) return json(w.hazards);
  if (u.startsWith(SB + '/rest/v1/equip_inspections')) return json(w.equip);
  if (u.startsWith(SB + '/rest/v1/docs')) return json(w.docs);
  if (u.startsWith(SB + '/rest/v1/notifications_log')) return json(w.log);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = w.st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    if (w.failWrite > 0) { w.failWrite--; return json({ message: 'no' }, 500); }
    const body = JSON.parse((init && init.body) || '[]'); const rec = Array.isArray(body) ? body[0] : body;
    if (m === 'POST') { if (w.st.has(rec.key)) return json([]); w.st.set(rec.key, { value: rec.value, at: rec.updated_at }); return json([rec], 201); }
    if (m === 'PATCH') { const cur = w.st.get(key); const at = decodeURIComponent((/updated_at=eq\.([^&]+)/.exec(u) || [])[1] || ''); if (!cur || (at && at !== cur.at)) return json([]); cur.value = rec.value; cur.at = rec.updated_at; return json([rec]); }
  }
  return json([]);
};
const ENV = { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'srv', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' };
const H = { apikey: 'srv', Authorization: 'Bearer srv', 'Content-Type': 'application/json' };
const deps = { ownerWa: async () => '972500000000', ownerWindowOpen: async () => true, sendToOwner: async (e, to, text, o) => { w.sent.push({ text, o }); if (w.onSend) await w.onSend(); return w.sendOk && !(w.failRef && w.failRef.indexOf(o.ref) >= 0) ? Object.assign({ ok: true }, w.held ? { held: true } : {}) : { ok: false, error: 'meta' }; } };
const stateOf = () => JSON.parse((w.st.get(NW_KEY) || { value: '[]' }).value);
const put = (k, v) => w.st.set(k, { value: JSON.stringify(v), at: new Date(NOW - 5000).toISOString() });

check('no key at all = nothing, and only one read', (await notifyWhenStep(ENV, NOW, { allow: true }, deps)) === null && w.urls.length === 1, w.urls);
// registration through the op's function
w.hazards = [hz(71, NW_OPEN)];
let r = await nwRegister(SB, H, { agent: A, kind: 'hazard', n: 71 }, NOW);
check('register: an open hazard is watched, the answer has what and until, no row id', r.body.ok && r.body.watching === true && /^nw-[0-9a-f]{10}$/.test(r.body.id) && r.body.until === '2027-01-04' && /ליקוי 71/.test(r.body.what), r.body);
check('register: the hazard was read by its number only', w.urls.some((u) => /tour_hazards\?select=id,n,s,loc,closed_d&n=eq\.71&limit=5$/.test(u)));
r = await nwRegister(SB, H, { agent: A, kind: 'hazard', n: 71 }, NOW);
check('register twice: the same watch, dup', r.body.ok && r.body.dup === true && stateOf().length === 1, r.body);
w.hazards = [hz(72, NW_CLOSED)];
r = await nwRegister(SB, H, { agent: A, kind: 'hazard', n: 72 }, NOW);
check('register on a closed hazard: nothing is watched, the answer says it already happened', r.body.ok && r.body.watching === false && r.body.now === true && /נסגר/.test(r.body.said) && stateOf().length === 1, r.body);
w.hazards = [];
r = await nwRegister(SB, H, { agent: A, kind: 'hazard', n: 73 }, NOW);
check('register on a number that does not exist: refused', r.body.ok === false && stateOf().length === 1, r.body);
w.failRead = 'tour_hazards';
r = await nwRegister(SB, H, { agent: A, kind: 'hazard', n: 74 }, NOW);
check('register when the read fails: refused, not "no such hazard"', r.body.ok === false && /could not be read/.test(r.body.error), r.body);
w.failRead = '';
r = await nwRegister(SB, H, { agent: 'routine-quality', kind: 'hazard', n: 71 }, NOW);
check('register by another agent: refused', r.status === 400 && r.body.ok === false);
check('list and stop: the assistant only', (await nwShow(SB, H, { agent: 'x' }, NOW)).status === 403 && (await nwStop(SB, H, { agent: 'x', id: 'nw-1' }, NOW)).status === 403);
r = await nwShow(SB, H, { agent: A }, NOW);
check('list: the one live watch', r.body.ok && r.body.list.length === 1 && r.body.list[0].days_left === 14, r.body);

// the tick
w.hazards = [hz(71, NW_OPEN)]; w.sent = []; w.urls = [];
r = await notifyWhenStep(ENV, NOW + 60000, { allow: true }, deps);
check('still open: nothing is sent, nothing is written', r.sent === 0 && w.sent.length === 0 && !w.urls.some((u) => /^(POST|PATCH)/.test(u)), r);
check('the tick reads the hazard by its row id', w.urls.some((u) => u.indexOf('tour_hazards?select=id,n,s,loc,closed_d&id=' + encodeURIComponent('in.("th71")')) >= 0), w.urls);
w.hazards = [hz(71, NW_CLOSED)];
w.failRead = 'tour_hazards';
r = await notifyWhenStep(ENV, NOW + 2 * 60000, { allow: true }, deps);
check('the read failed: nothing is sent, the watch stays live', w.sent.length === 0 && stateOf()[0].st === 'live', r);
w.failRead = '';
r = await notifyWhenStep(ENV, NOW + 3 * 60000, { allow: false }, deps);
check('reminders paused by Michael: nothing is sent, the watch stays live', r.paused === true && w.sent.length === 0 && stateOf()[0].st === 'live', r);
w.sendOk = false;
r = await notifyWhenStep(ENV, NOW + 4 * 60000, { allow: true }, deps);
check('the send failed: the watch is given back (live, no lease), not lost', w.sent.length === 1 && stateOf()[0].st === 'live' && !stateOf()[0].try && r.sent === 0, [r, stateOf()[0]]);
w.sendOk = true; w.sent = [];
let seenAtSend = null; w.onSend = async () => { seenAtSend = stateOf()[0]; };
r = await notifyWhenStep(ENV, NOW + 5 * 60000, { allow: true }, deps);
w.onSend = null;
check('closed: ONE message to Michael, kind reminder', r.sent === 1 && w.sent.length === 1 && w.sent[0].o.kind === 'reminder' && w.sent[0].text === 'ביקשת שאודיע: ליקוי 71 (מחסן קירור) נסגר ב-21/12/2026.', [r, w.sent]);
check('the watch was taken BEFORE the send (the lease is in the record when the send runs)', !!seenAtSend && typeof seenAtSend.try === 'string' && seenAtSend.st === 'live', seenAtSend);
check('after the send it is marked sent, with what was said', stateOf()[0].st === 'sent' && !stateOf()[0].try && /נסגר/.test(stateOf()[0].said));
r = await notifyWhenStep(ENV, NOW + 6 * 60000, { allow: true }, deps);
check('the next tick sends nothing more', r === null && w.sent.length === 1, r);

// two ticks at the same moment
put(NW_KEY, [live('hazard', { id: 'nw-two', key: 'hazard:71', rid: 'th71', n: 71 })]); w.sent = [];
const [p1, p2] = await Promise.all([notifyWhenStep(ENV, NOW, { allow: true }, deps), notifyWhenStep(ENV, NOW, { allow: true }, deps)]);
check('two ticks together send one message', w.sent.length === 1 && (p1.sent || 0) + (p2.sent || 0) === 1, [p1, p2, w.sent.length]);

// a lease left by a run that died
const dead = new Date(NOW - NW_TRY_MS - 60000).toISOString() + '#dead';
put(NW_KEY, [live('hazard', { id: 'nw-d', key: 'hazard:71', rid: 'th71', n: 71, try: new Date(NOW - 60000).toISOString() + '#fresh' })]); w.sent = [];
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('a fresh lease of another run: not sent again', w.sent.length === 0 && r.busy === 1 && stateOf()[0].st === 'live', r);
put(NW_KEY, [live('hazard', { id: 'nw-d', key: 'hazard:71', rid: 'th71', n: 71, try: dead })]);
w.log = [{ text: 'ביקשת שאודיע: ליקוי 71 (מחסן קירור) נסגר ב-21/12/2026.' }];
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('a dead lease whose text is in the log: marked sent, NO second message', w.sent.length === 0 && r.settled === 1 && stateOf()[0].st === 'sent', [r, stateOf()[0]]);
put(NW_KEY, [live('hazard', { id: 'nw-d', key: 'hazard:71', rid: 'th71', n: 71, try: dead })]); w.log = []; w.failRead = 'notifications_log';
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('a dead lease and the log cannot be read: wait, nothing sent, nothing marked', w.sent.length === 0 && r.unknown === 1 && stateOf()[0].st === 'live' && stateOf()[0].try === dead, r);
w.failRead = '';
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('a dead lease and the text is not in the log: the message goes out once (not lost)', w.sent.length === 1 && r.sent === 1 && stateOf()[0].st === 'sent', r);

// the mark fails after the send
put(NW_KEY, [live('hazard', { id: 'nw-m', key: 'hazard:71', rid: 'th71', n: 71 })]); w.sent = [];
w.onSend = async () => { w.failWrite = 2; };
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
w.onSend = null; w.failWrite = 0;
check('the mark failed twice after the send: the lease stays (no free watch to send again)', w.sent.length === 1 && r.markError === 1 && stateOf()[0].st === 'live' && !!stateOf()[0].try, [r, stateOf()[0]]);
r = await notifyWhenStep(ENV, NOW + 5 * 60000, { allow: true }, deps);
check('...the next tick does not send it again', w.sent.length === 1 && r.busy === 1, r);
w.log = [{ text: w.sent[0].text }];
r = await notifyWhenStep(ENV, NOW + NW_TRY_MS + 60000, { allow: true }, deps);
check('...and once the lease is dead it is settled from the log, still one message', w.sent.length === 1 && stateOf()[0].st === 'sent', r);
w.log = [];

// the days ran out, the weekend, three kinds together
put(NW_KEY, [live('hazard', { id: 'nw-x', key: 'hazard:71', rid: 'th71', n: 71, at: new Date(NOW - 15 * DAY).toISOString(), exp: new Date(NOW - DAY).toISOString() })]);
w.hazards = [hz(71, NW_OPEN)]; w.sent = []; w.held = true;
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
w.held = false;
check('the days ran out: one "not yet" message, and the watch ends', w.sent.length === 1 && /עוד לא קרה/.test(w.sent[0].text) && stateOf()[0].st === 'expired', [r, w.sent]);
check('a message held for the next list (weekend, night) counts as said', r.held === 1 && r.sent === 1);
r = await notifyWhenStep(ENV, NOW + DAY, { allow: true }, deps);
check('...and nothing more after it', r === null && w.sent.length === 1);
put(NW_KEY, [live('hazard', { id: 'nw-h', key: 'hazard:71', rid: 'th71', n: 71 }), live('ctr', { id: 'nw-c', key: 'ctr:cab12cd34', rid: 'cab12cd34' }), live('expiry', { id: 'nw-e', key: 'expiry:equip_inspections:eq-17', rid: 'eq-17', table: 'equip_inspections', base: '2026-12-31' })]);
put(NW_CTR_KEY, [ctr('cab12cd34', 'filled'), ctr('cother123', 'sent')]);
w.hazards = [hz(71, NW_CLOSED)]; w.equip = [eRow('2027-06-30')]; w.sent = []; w.urls = [];
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('three kinds at once: three messages, each its own, all marked', r.sent === 3 && w.sent.length === 3 && new Set(w.sent.map((x) => x.text)).size === 3 && stateOf().every((x) => x.st === 'sent'), [r, w.sent.map((x) => x.text)]);
check('nothing but server_state was written, and only the watch key', w.urls.filter((u) => /^(POST|PATCH|DELETE|PUT)/.test(u)).every((u) => u.indexOf('/rest/v1/server_state') >= 0 && u.indexOf(NW_CTR_KEY) < 0) && JSON.parse(w.st.get(NW_CTR_KEY).value).length === 2);
put(NW_KEY, Array.from({ length: 6 }, (_, i) => live('hazard', { id: 'nw-' + i, key: 'hazard:' + i, rid: 'th71', n: 71 }))); w.sent = [];
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('at most ' + NW_TICK_MAX + ' messages a tick', w.sent.length <= NW_TICK_MAX, w.sent.length);
check('no WhatsApp configured: an error, nothing marked', (await notifyWhenStep({ SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'srv' }, NOW, { allow: true }, deps)).error === 'whatsapp not configured');
// security review 25/12/2026: the list was cut to NW_TICK_MAX before the tries, so three sends that fail blocked the rest forever
put(NW_KEY, Array.from({ length: 5 }, (_, i) => live('hazard', { id: 'nw-f' + i, key: 'hazard:' + i, rid: 'th71', n: 71 }))); w.sent = [];
w.failRef = ['nw nw-f0', 'nw nw-f1', 'nw nw-f2'];
r = await notifyWhenStep(ENV, NOW, { allow: true }, deps);
check('three sends that fail: nothing marked, the leases given back', r.sent === 0 && w.sent.length === NW_TICK_MAX && stateOf().every((x) => x.st === 'live' && !x.try), [r, stateOf()]);
w.sent = [];
r = await notifyWhenStep(ENV, NOW + 5 * 60000, { allow: true }, deps);
check('...and the next tick sends the ones behind them (a failure does not block the rest)', r.sent === 2 && stateOf().filter((x) => x.st === 'sent').map((x) => x.id).join() === 'nw-f3,nw-f4', [r, stateOf().map((x) => x.id + ' ' + x.st)]);
check('...still at most ' + NW_TICK_MAX + ' tries a tick', w.sent.length <= NW_TICK_MAX, w.sent.length);
w.sent = []; w.failRef = null;
r = await notifyWhenStep(ENV, NOW + 10 * 60000, { allow: true }, deps);
check('...and the ones that failed go out once the send works again', r.sent === 3 && stateOf().every((x) => x.st === 'sent'), r);

console.log('\n8. wired in');
const rd = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
const wm = fs.readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
const src = fs.readFileSync(new URL('../../functions/_notifywhen.js', import.meta.url), 'utf8');
check('routine-db has the three ops', ['notify_when', 'notify_list', 'notify_off'].every((o) => rd.indexOf("body.op === '" + o + "'") >= 0));
check('watch part 2 runs the step with Michael\'s reminders setting', /inPart\(part, 2\) \? notifyWhenStep\(env, now\.getTime\(\), \{ allow: remindOn \}\)/.test(wm));
check('the watch key is not readable by agents through state_get', !new RegExp("'" + NW_KEY + "'").test((/export const STATE_READ = \[[^\]]*\]/.exec(rd) || [''])[0]));
check('the module writes no table: the only writes are stateCas on its own key', !/method: '(POST|PATCH|DELETE|PUT)'/.test(src) && (src.match(/stateCas\(SB, [hH], NW_KEY/g) || []).length === (src.match(/stateCas\(/g) || []).length);
check('the module sends only through sendToOwner', !/graph\.microsoft|sendMailTo|sendDocToOwner|facebook\.com/.test(src));
check('no raw Hebrew in the module', !/[\u0590-\u05ff]/.test(src));
const pm = fs.readFileSync(internalPath('project-files/wa-topics/promises.md'), 'utf8');
const core = fs.readFileSync(internalPath('project-files/routine-wa-core.md'), 'utf8');
check('the assistant\'s instructions name the three ops (promises.md) and the core points there', ['notify_when', 'notify_list', 'notify_off'].every((o) => pm.indexOf('`' + o + '`') >= 0 || pm.indexOf('"op":"' + o + '"') >= 0) && core.indexOf('תודיע לי כש') >= 0);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
