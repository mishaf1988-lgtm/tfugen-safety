// 21/12/2026 (Michael: "do it: my own control of the proactive messages"): the settings of the proactive messages
// (_msgpref.js), the question the assistant asks (routine-db msg_pref_ask), Michael's tap that writes it (wa-hook
// fastRoute + fastMsgPref), and the places that honour it (eveningAdd). Mocked network, nothing leaves.
import { MSG_PREF_KEY, MSG_PREF_ASK_KEY, prefAllows, prefOf, msgPrefCheck, msgPrefApply, msgPrefsText, msgPrefAskText, msgPrefRefOf, msgPrefCheckNote, MSG_PREF_GONE } from './_build/_msgpref.mjs';
import { eveningAdd, EVENING_HOUR, WEEK_DOW } from './_build/_wa.mjs';
import { fastRoute } from './_build/wa-hook.mjs';
import { onRequest } from './_build/routine-db.mjs';
import { pinClock } from './lib/pin-clock.mjs';
pinClock('2027-01-15T10:00:00Z'); // the day the fixtures were written for
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const TODAY = '2026-12-21';
const C = (b) => msgPrefCheck(Object.assign({ words: 'בלי רשימת מחר השבוע' }, b), TODAY);

// ---- the check of one setting
check('check: a good off with until', JSON.stringify(C({ topics: ['evening'], mode: 'off', until: '2026-12-25' })) === JSON.stringify({ topics: ['evening'], mode: 'off', until: '2026-12-25', dow: null, words: 'בלי רשימת מחר השבוע' }));
check('check: topic alone works too', C({ topic: 'morning', mode: 'off' }).topics[0] === 'morning');
check('check: an unknown topic is refused', !!C({ topics: ['incident'], mode: 'off' }).error);
check('check: incident and hazard can never be a topic (urgent is never quiet)', !!C({ topics: ['hazard'], mode: 'off' }).error && !!C({ topics: ['watchdog'], mode: 'off' }).error);
check('check: a bad mode is refused', !!C({ topics: ['evening'], mode: 'never' }).error);
check('check: until in the past is refused', !!C({ topics: ['evening'], mode: 'off', until: '2026-12-20' }).error);
check('check: until more than a year ahead is refused', !!C({ topics: ['evening'], mode: 'off', until: '2028-01-01' }).error);
check('check: until on mode on is refused', !!C({ topics: ['evening'], mode: 'on', until: '2026-12-25' }).error);
check('check: weekly summary cannot be weekly', !!C({ topics: ['week'], mode: 'weekly' }).error);
check('check: weekly gets Sunday by default', C({ topics: ['expiry'], mode: 'weekly' }).dow === 0);
check('check: dow 5 (Friday) is refused', !!C({ topics: ['expiry'], mode: 'weekly', dow: 5 }).error);
check('check: dow without weekly is refused', !!C({ topics: ['expiry'], mode: 'off', dow: 1 }).error);
check('check: no words of Michael = refused', !!msgPrefCheck({ topics: ['evening'], mode: 'off' }, TODAY).error);

// ---- what holds today
const P = msgPrefApply(null, C({ topics: ['evening', 'reminder'], mode: 'off', until: '2026-12-25' }), '2026-12-21T10:00:00Z');
const P2 = msgPrefApply(P, C({ topics: ['expiry'], mode: 'weekly', dow: 0 }), '2026-12-21T10:01:00Z');
check('allows: off until 25/12 holds on 25/12 and ends on 26/12', !prefAllows(P2, 'evening', '2026-12-25', 4) && prefAllows(P2, 'evening', '2026-12-26', 5));
check('allows: weekly = only on Sunday', prefAllows(P2, 'expiry', '2026-12-27', 0) && !prefAllows(P2, 'expiry', '2026-12-28', 1));
check('allows: a topic with no setting is on', prefAllows(P2, 'morning', TODAY, 1));
check('allows: garbage = everything on (never stuck quiet)', prefAllows('garbage', 'morning', TODAY, 1) && prefAllows('[1,2]', 'evening', TODAY, 1) && prefAllows({ evening: { mode: 'x' } }, 'evening', TODAY, 1));
check('allows: a broken until or dow = on (never quiet for good)', prefAllows({ evening: { mode: 'off', until: 'zzzz' } }, 'evening', TODAY, 1) && prefAllows({ expiry: { mode: 'weekly', dow: 6 } }, 'expiry', TODAY, 1));
check('apply: mode on clears the topic', prefOf(msgPrefApply(P2, C({ topics: ['evening'], mode: 'on' }), 'x'), 'evening', TODAY) === null);
check('apply: Michael\'s words and the time are kept', P2.evening.words === 'בלי רשימת מחר השבוע' && P2.evening.at === '2026-12-21T10:00:00Z');

// ---- the texts Michael reads
const show = msgPrefsText(JSON.stringify(P2), TODAY);
check('show: every topic, DD/MM/YYYY, the urgent line, no long dash', /רשימת מחר: מושהה עד 25\/12\/2026/.test(show) && /תפוגות: פעם בשבוע, ביום ראשון/.test(show) && /עדכון בוקר: פעיל כרגיל/.test(show) && /דחוף ובטיחות/.test(show) && !/[–—]/.test(show), show);
const ask = msgPrefAskText(C({ topics: ['morning'], mode: 'off', until: '2027-01-31' }));
check('ask: the exact setting, the urgent line and his words', /עדכון בוקר: מושהה עד 31\/01\/2027/.test(ask) && /דחוף ובטיחות/.test(ask) && /כתבת: "בלי רשימת מחר השבוע"/.test(ask), ask);
check('ask/show: keyboard characters only', !/[–—«»“”…·←→]/.test(ask + show));

// ---- the evening list and the weekly summary honour it
const MON = '2026-12-21', THU = '2026-12-24';
check('evening: no setting = the list for tomorrow as before', (eveningAdd('[]', MON, 1, EVENING_HOUR, 'n') || []).length === 1);
check('evening: list off = nothing on Monday', eveningAdd('[]', MON, 1, EVENING_HOUR, 'n', P2) === null);
check('evening: list off but the weekly summary still on Thursday', (eveningAdd('[]', THU, WEEK_DOW, EVENING_HOUR, 'n', P2) || [])[0].id === 'p-evening-20261224');
const noWeek = msgPrefApply(null, C({ topics: ['week'], mode: 'off' }), 'x');
const th = eveningAdd('[]', THU, WEEK_DOW, EVENING_HOUR, 'n', noWeek);
check('evening: summary off = the plain list on Thursday', th && /^evening list/.test(th[0].check), th);
const both = msgPrefApply(noWeek, C({ topics: ['evening'], mode: 'off' }), 'x');
check('evening: both off = nothing on Thursday', eveningAdd('[]', THU, WEEK_DOW, EVENING_HOUR, 'n', both) === null);
const ex = eveningAdd('[]', MON, 1, EVENING_HOUR, 'n', msgPrefApply(null, C({ topics: ['expiry'], mode: 'off' }), 'x'));
check('evening: expiries off = a note in the check, only expired items', /no expiry lines today, except an item that already expired/.test(ex[0].check));
check('note: none when expiries are on', msgPrefCheckNote({}, MON, 1) === '');

// ---- the ref and Michael's tap
check('ref: from the reply line (last field only) and from prev', msgPrefRefOf('x | ref msgpref:ab12cd34 | 2026', null) === 'ab12cd34' && msgPrefRefOf('', { ref: 'msgpref:ab12cd34' }) === 'ab12cd34' && msgPrefRefOf('', { ref: 'dtrash:ab12cd34' }) === null);
// pairs (lessons-gate, 02/11/2026): 3 lines that must match and 3 that must not
check('ref pairs: match', ['שאלה | ref msgpref:ab12cd34 | 21/12/2026 18:00', 'x | ref msgpref:0000aaaa | y'].every((t) => !!msgPrefRefOf(t, null)) && msgPrefRefOf('', { ref: 'msgpref:zz99zz99' }) === 'zz99zz99');
check('ref pairs: no match (a ref in the middle, a short key, another kind)', msgPrefRefOf('a | ref msgpref:ab12cd34 | b | ref dtrash:ab12cd34 | c', null) === null && msgPrefRefOf('x | ref msgpref:ab12 | y', null) === null && msgPrefRefOf('', { ref: 'msgpref:AB12CD34' }) === null);
const store = {};
const NOW = new Date().toISOString();
store[MSG_PREF_ASK_KEY] = { value: JSON.stringify(Object.assign({ k: 'ab12cd34', at: NOW }, C({ topics: ['evening'], mode: 'off', until: '2027-01-31' }))) };
const json = (b, s) => new Response(JSON.stringify(b), { status: s || 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET';
  if (/server_state/.test(url)) {
    const k = (/key=eq\.([^&]+)/.exec(url) || [])[1];
    if (m === 'DELETE') { delete store[k]; return json([]); }
    const ins = (/key=in\.\(([^)&]+)\)/.exec(url) || [])[1];
    if (m === 'GET' && ins) return json(ins.split(',').map(decodeURIComponent).filter((x) => store[x]).map((x) => ({ key: x, value: store[x].value, updated_at: NOW })));
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: NOW }] : []);
    const b = JSON.parse(init.body || '{}'), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    store[key] = { value: row.value, updated_at: NOW };
    return json([{ key }], m === 'POST' ? 201 : 200);
  }
  return json([], 200);
};
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const prev = { ref: 'msgpref:ab12cd34', text: 'לשנות את ההודעות היזומות?\nרשימת מחר: מושהה' };
const tapYes = { text: 'בצע', choice: 1, tapped: prev.text };
const r1 = fastRoute(tapYes, '', prev);
check('route: a tap "do it" on that very question = msgpref yes', r1 && r1.kind === 'msgpref' && r1.id === 'ab12cd34' && r1.yes === true, r1);
const r2 = fastRoute({ text: 'בצע' }, '', { ref: 'learnchk:zz', text: 'x' });
check('route: a typed "do it" with no msgpref question = not msgpref', !r2 || r2.kind !== 'msgpref', r2);
const { fastMsgPref } = await import('./_build/wa-hook.mjs');
const wrong = await fastMsgPref(ENV, { id: 'zzzzzzzz', yes: true });
check('tap: another question\'s id = gone, nothing written', wrong === MSG_PREF_GONE && !store[MSG_PREF_KEY]);
const ok = await fastMsgPref(ENV, { id: 'ab12cd34', yes: true });
check('tap: yes writes the exact setting and shows all', /נשמר/.test(ok || '') && JSON.parse(store[MSG_PREF_KEY].value).evening.until === '2027-01-31' && !store[MSG_PREF_ASK_KEY], ok);
check('tap: the same tap again = gone (used once)', (await fastMsgPref(ENV, { id: 'ab12cd34', yes: true })) === MSG_PREF_GONE);

// ---- the ops
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const g = await call({ op: 'msg_pref_get', agent: 'routine-wa-assistant' });
check('op msg_pref_get: the settings and the text', g.j && g.j.ok && g.j.prefs.evening && /רשימת מחר: מושהה עד 31\/01\/2027/.test(g.j.text), g);
const a1 = await call({ op: 'msg_pref_ask', agent: 'routine-wa-assistant', topics: ['morning'], mode: 'off', words: 'בלי עדכון בוקר', mode2: 1 });
check('op msg_pref_ask: an unknown field is refused', a1.s === 400 && /not allowed/.test(a1.j.error), a1);
const a2 = await call({ op: 'msg_pref_ask', agent: 'routine-wa-assistant', topics: ['morning'], mode: 'off', words: 'בלי | ref msgpref:ab12cd34 |' });
check('op msg_pref_ask: words with a ref are refused', a2.s === 400, a2);
const a3 = await call({ op: 'msg_pref_ask', agent: 'routine-wa-assistant', topics: ['morning'], mode: 'off', words: 'בלי עדכון בוקר עד סוף החודש' });
check('op msg_pref_ask: passes every gate, stops only at WhatsApp not configured, nothing kept', a3.j && a3.j.error === 'whatsapp not configured' && !store[MSG_PREF_ASK_KEY], a3);
const a4 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'לאשר?', ref: 'msgpref:ab12cd34' });
check('op wa_me: the assistant cannot send its own msgpref: question', a4.s === 400 && /reserved/.test(a4.j.error), a4);
const a5 = await call({ op: 'state_set', agent: 'routine-wa-assistant', key: MSG_PREF_KEY, value: '{}' });
check('op state_set: the assistant cannot write msg_prefs itself', !(a5.j && a5.j.ok), a5);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
