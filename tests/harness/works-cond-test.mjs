// Michael's conditions on a work, filled by the WhatsApp assistant (03/12/2026, DECISIONS "תנאי הממונה בהרשאה").
// The real case: wk-2026-12-04-1, welding a pipe on the roof, hot work + roof work, no measure ticked, no fire watch.
// (1) only what Michael said goes in (condSaid / itemSaid, refused otherwise); (2) a person is a worker (fwMatch), else he is
// shown the name; (3) only his tap approves (works_cond_ask writes nothing to ptw; worksCondApprove refuses a changed row);
// the conditions open the mail to maintenance, sit under the description in the PDF, and closing needs "done".
// Mocked network, nothing leaves.
import { condSaid, itemSaid, fwSaid, fwMatch, condBuild, condFp, condAskText, condBlock, worksCondApprove, parseSafety, buildSafety, rowToWork, closeCheck,
  decisionHtml, permitHtml, COND_MARK, COND_TITLE, S_PEND, S_OK, CATS, mailDeps } from './_build/works.mjs';
import { onRequest as routineDb, WORKS_COND_ASK_KEY, worksCondRefOf } from './_build/routine-db.mjs';
import { permitSpec, condLines } from './_build/_permit.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'sec-xyz', META_PHONE_NUMBER_ID: 'pid', META_ACCESS_TOKEN: 'mtok', OWNER_WA: '972500000000' };
const FRI = '2026-12-04';
const SAFETY = 'עבודות חמות: \nעבודה על גגות: \nביום העבודה: נציג המפעל באתר: נחום; הנייד של נציג המפעל: 0500000000\n[לבדיקה] עבודות חמות: לא סומן אף אמצעי בטיחות; עבודה על גגות: לא סומן אף אמצעי בטיחות\n[חסר לאישור] עבודות חמות: חסר צופה אש';
const ROW = () => ({ id: 'wk-2026-12-04-1', num: 'WK-0412-1', s: S_PEND, sup: 'נחום', ph: '', con: 'עובדי המפעל', wkr: '', area: 'גג', dep: 'ייצור טוגנים', ds: FRI, de: FRI, ts: '08:00', te: '14:00', types: null,
  ver: '2026-12-03 14:12:02.931106+00', safety: SAFETY, desc: 'ריתוך צינור בגג' });
const HOT = CATS.find((c) => c.k === 'hot'), ROF = CATS.find((c) => c.k === 'rof');
const iHot = (t) => HOT.items.indexOf(t), iRof = (t) => ROF.items.indexOf(t);
const MICHAEL = ['תוסיף להרשאה של הריתוך בגג: מטף כיבוי, הרחקת חומרים דליקים, קו חיים. צופה אש יוסי כהן. תנאי: לנתק את הקיטור בקו לפני הריתוך'];

console.log('1. only his words');
check('a phrase he said, with a prefix letter', condSaid(MICHAEL, 'לנתק את הקיטור בקו לפני הריתוך') && condSaid(['ולנתק את הקיטור בקו'], 'לנתק את הקיטור בקו'));
check('a negation before it is not his ask ("לא לנתק")', !condSaid(['לא לנתק את הקיטור בקו'], 'לנתק את הקיטור בקו') && !condSaid(['בלי לנתק את הקיטור'], 'לנתק את הקיטור') && condSaid(['לא לעבוד לבד, לנתק את הקיטור'], 'לנתק את הקיטור'));
check('a phrase he did not say', !condSaid(MICHAEL, 'לנתק את החשמל'));
// security review 20/12/2026 (#3685): a measure he gave up, or someone else's claim, inside a sentence is not his ask
check('"אפשר לוותר על מטף" is not his ask', !condSaid(['אפשר לוותר על מטף בקרבת מקום'], 'מטף בקרבת מקום'));
check('"הקבלן טוען שצריך מטף" is not his ask', !condSaid(['הקבלן טוען שצריך מטף'], 'מטף') && !condSaid(['הקבלן טוען שצריך מטף בקרבת מקום'], 'מטף בקרבת מקום'));
check('"ביטלתי את" / "ויתרתי על" are not his ask', !condSaid(['ביטלתי את הצופה, ולפרוש שמיכות אין צורך'], 'הצופה') && !condSaid(['ויתרתי על מטף בקרבת מקום'], 'מטף בקרבת מקום'));
check('his own ask in the same message still counts', condSaid(['אפשר לוותר על השילוט, מטף בקרבת מקום'], 'מטף בקרבת מקום'));
check('a part of a word is not the phrase', !condSaid(['מטפים'], 'מטף'));
check('measure "מטף כיבוי באתר" from "מטף כיבוי"', itemSaid(MICHAEL, HOT.items[iHot('מטף כיבוי באתר')]));
check('measure "קו חיים תקין" from "קו חיים"', itemSaid(MICHAEL, ROF.items[iRof('קו חיים תקין')]));
check('measure he did not name ("עבודה בזוגות")', !itemSaid(MICHAEL, HOT.items[iHot('עבודה בזוגות')]));
check('a generic word alone is not a measure ("בדיקת")', !itemSaid(['בדיקת עבודה'], HOT.items[iHot('בדיקת האזור בסיום העבודה')]));

// the refutation of 03/12/2026, each case it proved by running (all were true before the fix)
const NOT = [
  ['לא צריך לנתק את הקיטור בקו', 'לנתק את הקיטור בקו'], ['אין צורך לנתק את הקיטור', 'לנתק את הקיטור'], ['להימנע מלנתק את הקיטור', 'לנתק את הקיטור'],
  ['לנתק את הקיטור? ממש לא', 'לנתק את הקיטור'], ['תזכור שאסור לנתק את הקיטור', 'לנתק את הקיטור'], ['אסור לכם לעבוד בלי קו חיים', 'לעבוד בלי קו חיים'],
  ['נחום אמר לנתק את הקיטור, אני לא מסכים', 'לנתק את הקיטור'], ['צריך לנתק את הקיטור?', 'לנתק את הקיטור'], ['לא​ לנתק את הקיטור', 'לנתק את הקיטור'],
  ['אסור בשום אופן לבצע ריתוך בלי אישור', 'לבצע ריתוך בלי אישור'], ['לא, לנתק את הקיטור', 'לנתק את הקיטור'],
];
NOT.forEach(([said, c]) => check('refutation: "' + said + '" does not hold "' + c + '"', !condSaid([said], c)));
const NOT_ITEM = [['אין צורך במטף', 'מטף כיבוי באתר'], ['בלי מטף', 'מטף כיבוי באתר'], ['אני באתר', 'מטף כיבוי באתר'], ['תביא ציוד לריתוך', 'הציוד תקין'],
  ['עניין של חיים ומוות', 'קו חיים תקין'], ['נחום לבד היום', 'אין עבודה לבד'], ['קשה בחום הזה', 'היתר עבודה בחום'], ['זה עניין אישי', 'ציוד מגן אישי']];
NOT_ITEM.forEach(([said, l]) => check('refutation: "' + said + '" is not the measure "' + l + '"', !itemSaid([said], l)));
check('refutation: "בצד המזרחי של הגג" is not a fire watch "מזרחי"', !fwSaid(['הריתוך בצד המזרחי של הגג, בלי מטף ובלי שום דבר'], 'מזרחי'));
check('a fire watch he named', fwSaid(MICHAEL, 'יוסי כהן') && fwSaid(['שומר אש: אבי מזרחי'], 'אבי מזרחי'));
check('measures he did name still count', itemSaid(['להרחיק חומרים דליקים ולשים מטף'], HOT.items[iHot('הרחקת חומרים דליקים לרדיוס 10 מטר או כיסוי בשמיכת ריתוך')]) && itemSaid(['עם רתמה'], 'רתמת בטיחות') || itemSaid(['עם רתמת בטיחות'], 'רתמת בטיחות'));

// 24/12/2026: a double negation, or a cancelled energy source next to an ask, is his ask; two columns (lesson 327)
const ASK_YES = [['תאשר, יש לבטל את החשמל ולהציב מטף', 'מטף'], ['אל תשכח מטף', 'מטף'], ['אין לוותר על מטף', 'מטף'], ['יש לבטל חשמל ולהציב מטף', 'מטף'], ['יש לבטל חשמל ולהציב מטף', 'להציב מטף'],
  ['תאשר את העבודה, ואל תשכחו להביא מטף בקרבת מקום. תודה', 'מטף בקרבת מקום'], ['לא לוותר על המטף', 'מטף'], ['אסור לוותר על קו חיים', 'קו חיים'], ['תנאי: אי אפשר לוותר על מטף', 'מטף']];
ASK_YES.forEach(([said, c]) => check('his ask: "' + said + '" holds "' + c + '"', condSaid([said], c)));
check('his ask as a measure of the form', itemSaid(['אל תשכח מטף'], HOT.items[iHot('מטף כיבוי באתר')]));
const ASK_NO = [['אל תשכח מטף, בעצם עזוב', 'מטף'], ['אל תשכח מטף?', 'מטף'], ['אל תשכח שמטף לא צריך', 'מטף'], ['אל תשכח מטף לא צריך', 'מטף'], ['אל תשכח לוותר על מטף', 'מטף'],
  ['אל תשכח לבטל את המטף', 'מטף'], ['אל תשכח להוריד מטף', 'מטף'], ['אל תשכח שאין צורך במטף', 'מטף'], ['נחום אמר שאין לוותר על מטף', 'מטף'], ['נחום אמר: אין לוותר על מטף', 'מטף'],
  ['הקבלן טוען: אין לוותר על מטף', 'מטף'], ['אין לוותר על מטף, אני חולק על זה', 'מטף'], ['אין בעיה לוותר על מטף', 'מטף'], ['לא נורא לוותר על מטף', 'מטף'], ['לא אין לוותר על מטף', 'מטף'],
  ['אין לוותר על מטף', 'לוותר על מטף'], ['לא לשכוח מטף', 'לשכוח מטף'], ['יש לבטל מטף', 'מטף'], ['יש לבטל חשמל ומטף', 'מטף'], ['יש לבטל חשמל ולהציב מטף', 'חשמל'],
  ['לא לבטל חשמל ולהציב מטף', 'מטף'], ['לא לבטל חשמל ולהציב מטף', 'להציב מטף'], ['יש לבטל את הדרישה להציב מטף', 'להציב מטף'], ['יש לבטל חשמל ולא להציב מטף', 'להציב מטף'],
  ['אל תשכח מטף. סתם', 'מטף'], ['אל תשכח מטף רק אם יבקשו', 'מטף']];
ASK_NO.forEach(([said, c]) => check('not his ask: "' + said + '" does not hold "' + c + '"', !condSaid([said], c)));

console.log('\n2. the fire watch is a worker');
const EMP = ['יוסי כהן', 'יוסי לוי', 'אבי מזרחי'];
check('full name: the worker', fwMatch('יוסי כהן', EMP, '').name === 'יוסי כהן');
check('first name of two workers: many, both shown', fwMatch('יוסי', EMP, '').error === 'many' && fwMatch('יוסי', EMP, '').near.length === 2);
check('unknown: not found, the near names shown', fwMatch('יוסי כהנא', EMP, '').error === 'not_found' && fwMatch('יוסי כהנא', EMP, '').near.indexOf('יוסי כהן') >= 0, fwMatch('יוסי כהנא', EMP, ''));
check('free text in the workers field is not a name (security review)', fwMatch('דוד', EMP, 'דוד ומי שירצה לעבוד בלי צופה בכלל').error === 'not_found');
check('refutation: maintenance typing a first name does not settle two workers', fwMatch('יוסי', EMP, 'יוסי').error === 'many' && fwMatch('יוסי', EMP, 'מוחמד, יוסי').error === 'many');
check('a contractor\'s worker of this work counts', fwMatch('מוחמד', EMP, 'מוחמד עלי, סאמר').name === 'מוחמד עלי');

console.log('\n3. the work with his additions');
const w = rowToWork(ROW(), FRI);
const A = { items: { hot: [iHot('מטף כיבוי באתר'), iHot('הרחקת חומרים דליקים לרדיוס 10 מטר או כיסוי בשמיכת ריתוך')], rof: [iRof('קו חיים תקין')] }, fw: 'יוסי כהן', cond: ['לנתק את הקיטור בקו לפני הריתוך'] };
const b = condBuild(w, A);
check('built', !b.error, b);
check('no gate any more (the fire watch is in)', b.st && !b.st.gate.length, b.st && b.st.gate);
check('the "no measure" flags are gone for both kinds', b.st && !b.st.flags.some((f) => /לא סומן/.test(f)), b.st && b.st.flags);
const saf = buildSafety(b.st);
check('the conditions are a line of their own', saf.split('\n').some((l) => l === COND_MARK + 'לנתק את הקיטור בקו לפני הריתוך'), saf);
const back = parseSafety(saf);
check('round trip: conditions, measures and the fire watch', back.cond.length === 1 && back.chk.hot.fw === 'יוסי כהן' && back.chk.hot.items.length === 2 && back.chk.rof.items.length === 1, back);
check('a kind not of this work: refused', !!condBuild(w, { items: { cnf: [0] } }).error);
check('an index out of range: refused', !!condBuild(w, { items: { hot: [99] } }).error);
check('nothing to add: refused', !!condBuild(w, {}).error);
check('a ; in a condition is a comma already in what he is shown', condBuild(w, { cond: ['מטף; ושמיכה'] }).st.cond[0] === 'מטף, ושמיכה');
check('9 conditions: refused', !!condBuild(w, { cond: Array(9).fill('תנאי ארוך מספיק') }).error);
check('the fire watch on a work with no hot work: refused', !!condBuild(Object.assign({}, w, { cats: ['rof'] }), { fw: 'יוסי כהן' }).error);
const txt = condAskText(w, FRI, b.st, 'abcd1234');
check('the question shows the measures, the fire watch, the conditions and what the tap does', /^\[abcd1234\]/.test(txt) && txt.includes('מטף כיבוי באתר') && txt.includes('יוסי כהן') && txt.includes(COND_TITLE) && txt.includes('04/12/2026') && txt.includes('נחתמת'), txt);
check('keyboard characters only in the question', !/[–—־“”…]/.test(txt));

console.log('\n4. the mail, the PDF and closing');
const w2 = rowToWork(Object.assign(ROW(), { s: S_OK, safety: saf }), FRI);
const dh = decisionHtml(true, w2, FRI, '', 'https://x/l');
check('the mail to maintenance opens with the conditions, highlighted', dh.indexOf(COND_TITLE) > 0 && dh.indexOf(COND_TITLE) < dh.indexOf('העבודה אושרה') && dh.includes('#b91c1c') && dh.includes('יוסי כהן'), dh.slice(0, 600));
check('the signed permit mail too', permitHtml(w2, FRI, false, 'a.pdf', '', true).includes(COND_TITLE));
check('a mail of a work with no conditions: no block', !decisionHtml(true, w, FRI, '', 'https://x/l').includes(COND_TITLE));
const ls = condLines(w2);
check('PDF lines: the title, the numbered condition, the fire watch', ls[0] === COND_TITLE + ':' && ls[1] === '1. לנתק את הקיטור בקו לפני הריתוך' && ls[2] === 'צופה האש: יוסי כהן', ls);
check('both forms carry them under the description', permitSpec('work', w2, { num: '1', date: '04/12/2026' }).under.lines.length === 3 && permitSpec('safety', w2, { num: '1', date: '04/12/2026' }).under.at === 'תיאור העבודה');
check('no conditions, no fire watch: no lines', !permitSpec('work', rowToWork(Object.assign(ROW(), { safety: 'עבודה על גגות: שילוט' }), FRI), { num: '1', date: '' }).under);
const C = { done: true, end: '12:00', c30: '12:30', by: 'נחום' };
check('closing without confirming the conditions: refused', /תנאים/.test(closeCheck(w2.st, w2.cats, C)), closeCheck(w2.st, w2.cats, C));
check('closing with the conditions confirmed', closeCheck(w2.st, w2.cats, Object.assign({ cond: true }, C)) === '');
check('a work with no conditions closes as before', closeCheck(w.st, w.cats, C) === '');

// ---- the server ----
let ptw = [], owner = [], emp = [], state = {}, calls = [], wa = [], patchVerOk = true;
globalThis.fetch = async (url, opt = {}) => {
  const method = opt.method || 'GET', u = decodeURIComponent(String(url));
  calls.push({ url: String(url), method, body: opt.body });
  if (u.startsWith(SB + '/rest/v1/ptw')) {
    const id = (/id=eq\.([^&]*)/.exec(u) || [])[1];
    if (method === 'PATCH') {
      const r = ptw.find((x) => x.id === id);
      const sOk = !/[?&]s=eq\./.test(u) || r.s === (/[?&]s=eq\.([^&]*)/.exec(u) || [])[1];
      const vOk = !/[?&]ver=eq\./.test(u) || String(r.ver) === (/[?&]ver=eq\.([^&]*)/.exec(u) || [])[1];
      if (!r || !sOk || !vOk || !patchVerOk) return new Response('[]', { status: 200 });
      Object.assign(r, JSON.parse(opt.body)); r.ver = 'v2';
      return new Response(JSON.stringify([r]), { status: 200 });
    }
    return new Response(JSON.stringify(ptw.filter((x) => x.id === id)), { status: 200 });
  }
  if (u.startsWith(SB + '/rest/v1/notifications_log')) return new Response(method === 'GET' ? JSON.stringify(owner) : '[]', { status: method === 'GET' ? 200 : 201 });
  if (u.includes('/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]), { status: 200 });
  if (u.startsWith(SB + '/rest/v1/emp')) return new Response(JSON.stringify(emp.map((n) => ({ n }))), { status: 200 });
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (method === 'GET') { const k = (/key=eq\.([^&]*)/.exec(u) || [])[1]; return new Response(JSON.stringify(k && state[k] !== undefined ? [{ key: k, value: state[k] }] : []), { status: 200 }); }
    if (method === 'DELETE') { const k = (/key=eq\.([^&]*)/.exec(u) || [])[1]; delete state[k]; return new Response('[]', { status: 200 }); }
    const bb = JSON.parse(opt.body); (Array.isArray(bb) ? bb : [bb]).forEach((x) => { if (x && x.key) state[x.key] = x.value; });
    return new Response('[]', { status: 201 });
  }
  if (u.includes('graph.facebook.com')) { wa.push(JSON.parse(opt.body || '{}')); return new Response(JSON.stringify({ messages: [{ id: 'wamid.T' + wa.length }] }), { status: 200 }); }
  return new Response('[]', { status: 200 });
};
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const reset = () => { ptw = [ROW()]; owner = [{ ts: ago(60e3), text: MICHAEL[0] }]; emp = EMP.slice(); state = {}; calls = []; wa = []; patchVerOk = true; };
const call = async (body) => { const r = await routineDb({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
const ASK = { op: 'works_cond_ask', agent: 'routine-wa-assistant', why: 'מיכאל הוסיף אמצעים לריתוך בגג', id: 'wk-2026-12-04-1', items: A.items, fw: 'יוסי כהן', cond: A.cond };
const ptwWrites = () => calls.filter((c) => c.url.includes('/rest/v1/ptw') && c.method !== 'GET');

(async () => {
  // the Friday of the case must not have passed for the ask; the test runs any day, so the case moves to a far Friday
  const FAR = '2099-12-04';
  const far = () => Object.assign(ROW(), { id: 'wk-' + FAR + '-1', ds: FAR, de: FAR });
  console.log('\n5. works_cond_ask: only the question goes out');
  reset(); ptw = [far()];
  let r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1' }));
  check('asked: ok, nothing written to ptw', r.json.ok === true && !ptwWrites().length, r.json);
  const ask = state[WORKS_COND_ASK_KEY] ? JSON.parse(state[WORKS_COND_ASK_KEY]) : null;
  check('the ask is kept with the row fingerprint and the worker\'s full name', ask && ask.fp === condFp(far()) && ask.fw === 'יוסי כהן' && /^[a-z0-9]{8}$/.test(ask.k), ask);
  const sent = JSON.stringify(wa);
  check('the question went to Michael with do-it / no', wa.length === 1 && /בצע/.test(sent), wa); console.log(JSON.stringify(wa[0]).slice(0, 1500));
  reset(); ptw = [far()];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1', cond: ['לנתק את החשמל בלוח'] }));
  check('a condition he did not say: refused, named, no question', !r.json.ok && /לנתק את החשמל בלוח/.test(r.json.error || '') && !wa.length && !state[WORKS_COND_ASK_KEY], r.json);
  reset(); ptw = [far()];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1', items: { hot: [iHot('עבודה בזוגות')] } }));
  check('a measure he did not name: refused', !r.json.ok && !wa.length, r.json);
  reset(); ptw = [far()]; owner = [{ ts: ago(60e3), text: 'צופה אש יוסי' }];
  r = await call({ op: 'works_cond_ask', agent: 'routine-wa-assistant', id: 'wk-' + FAR + '-1', fw: 'יוסי', cond: undefined });
  check('a first name of two workers: refused with both names, no question', !r.json.ok && /יוסי כהן/.test(r.json.error || '') && /יוסי לוי/.test(r.json.error || '') && !wa.length, r.json);
  reset(); ptw = [far()]; owner = [{ ts: ago(60e3), text: MICHAEL[0], forwarded: 'true' }];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1' }));
  check('a forwarded message is not his words', !r.json.ok && !wa.length, r.json);
  reset(); ptw = [far()]; owner = [{ ts: ago(60e3), text: MICHAEL[0], media_id: 'm1' }];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1' }));
  check('a file he sent (its name or caption) is not his words', !r.json.ok && !wa.length, r.json);
  reset(); ptw = [far()];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1', fw: undefined, items: { rof: A.items.rof } }));
  check('without the fire watch the gate stays: refused, he is asked for it', !r.json.ok && /צופה/.test(r.json.error || ''), r.json);
  reset(); ptw = [Object.assign(far(), { s: S_OK })];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1' }));
  check('an approved work: refused', !r.json.ok, r.json);
  reset(); ptw = [far()];
  r = await call(Object.assign({}, ASK, { id: 'wk-' + FAR + '-1', approved: 'בצע' }));
  check('an extra field (approved): refused', r.status === 400, r.json);
  reset();
  r = await call({ op: 'wa_me', agent: 'routine-mail-filing', text: 'לאשר?', choices: ['בצע', 'לא'], ref: 'workscond:ab12cd34' });
  check('another agent cannot send a question with a workscond: ref', r.status === 400 && /reserved/.test(r.json.error || ''), r.json);
  check('the tap ref is read back', worksCondRefOf('', { ref: 'workscond:ab12cd34' }) === 'ab12cd34' && worksCondRefOf('x | ref workscond:ab12cd34 | 1', null) === 'ab12cd34');

  console.log('\n6. his tap: one write, only on the row he was shown');
  mailDeps.accessToken = async () => ({ token: 'gt', email: 'owner@tapugan.co.il' });
  const mails = [];
  mailDeps.sendMailTo = async (t, to, cc, subj, html) => { mails.push({ to, subj, html }); return true; };
  reset(); ptw = [far()];
  const tap = { id: 'wk-' + FAR + '-1', fp: condFp(far()), items: A.items, fw: 'יוסי כהן', cond: A.cond };
  let res = await worksCondApprove(ENV, Object.assign({}, tap, { fp: condFp(Object.assign(far(), { ver: 'other' })) }), Date.now());
  check('the row changed after the question: refused, nothing written', res.err === 'changed' && !ptwWrites().length, res);
  reset(); ptw = [far()];
  res = await worksCondApprove(ENV, tap, Date.now());
  const pw = ptwWrites();
  check('approved in one write, guarded by the version he saw', !res.err && pw.length >= 1 && /ver=eq\./.test(decodeURIComponent(pw[0].url)) && JSON.parse(pw[0].body).s === S_OK, { res, pw: pw.map((x) => x.url) });
  const st = parseSafety(ptw[0].safety);
  check('the row holds the conditions, the measures and the fire watch, and no gate', st.cond[0] === 'לנתק את הקיטור בקו לפני הריתוך' && st.chk.hot.fw === 'יוסי כהן' && !st.gate.length && st.okd, ptw[0].safety);
  check('the mail to maintenance carries the conditions', mails.some((m) => m.html.includes(COND_TITLE)), mails.map((m) => m.subj));
  reset(); ptw = [Object.assign(far(), { s: S_OK })];
  res = await worksCondApprove(ENV, Object.assign({}, tap, { fp: condFp(ptw[0]) }), Date.now());
  check('a work already approved: nothing written', !!res.err && !ptwWrites().length, res);

  console.log('\n7. a condition on the contractor saved after the list went out is in the permit at approval');
  // security review 20/12/2026 (#3685): approval reads ctr_links again
  const ctrRow = () => Object.assign(far(), { con: 'ט.ס. מתכת', wkr: 'אבי' });
  const LINK = [{ company: 'ט.ס. מתכת', status: 'approved', until: '2100-01-01', talk: 'ctr-cabcdef12', cond: ['לפרוש שמיכות', 'מטף בקרבת מקום'] }];
  reset(); ptw = [ctrRow()]; state.ctr_links = JSON.stringify(LINK);
  res = await worksCondApprove(ENV, Object.assign({}, tap, { fp: condFp(ctrRow()) }), Date.now());
  const st7 = parseSafety(ptw[0].safety);
  check('approved, and the row holds Michael\'s added line and the contractor\'s two', !res.err && ptw[0].s === S_OK && st7.cond.length === 3 && st7.cond.indexOf('לפרוש שמיכות') >= 0 && st7.cond.indexOf('לנתק את הקיטור בקו לפני הריתוך') >= 0, { res, safety: ptw[0].safety });
  check('one COND_MARK line only', ptw[0].safety.split('\n').filter((l) => l.indexOf(COND_MARK) === 0).length === 1, ptw[0].safety);
  check('the mail to maintenance shows the contractor\'s conditions', mails.slice(-2).some((m) => m.html.includes('לפרוש שמיכות')), mails.slice(-2).map((m) => m.subj));
  const realFetch = globalThis.fetch;
  reset(); ptw = [ctrRow()];
  globalThis.fetch = async (url, opt) => (decodeURIComponent(String(url)).includes('key=eq.ctr_links') ? new Response('x', { status: 500 }) : realFetch(url, opt));
  res = await worksCondApprove(ENV, Object.assign({}, tap, { fp: condFp(ctrRow()) }), Date.now());
  globalThis.fetch = realFetch;
  check('ctr_links cannot be read: not approved, nothing written, the reason given', res.err === 'gate' && /תנאי הממונה/.test(res.why || '') && !ptwWrites().length, res);
  reset(); ptw = [far()]; state.ctr_links = JSON.stringify(LINK);
  res = await worksCondApprove(ENV, tap, Date.now());
  check('the plant\'s own workers: the contractor\'s conditions do not go in', !res.err && parseSafety(ptw[0].safety).cond.length === 1, ptw[0].safety);

  console.log('\n8. a condition already stored on the work does not block a new one (dev-20261222115751-24oq)');
  // the conditions of the contractor's approval are on the row for weeks; only what the ask adds must be in his recent words
  const STORED = ['לפרוש שמיכות', 'מטף בקרבת מקום'];
  const stRow = (c) => Object.assign(far(), { safety: COND_MARK + (c || STORED).join('; ') + '\n' + SAFETY });
  const id8 = 'wk-' + FAR + '-1';
  reset(); ptw = [stRow()];
  r = await call(Object.assign({}, ASK, { id: id8 }));
  const ask8 = state[WORKS_COND_ASK_KEY] ? JSON.parse(state[WORKS_COND_ASK_KEY]) : null;
  check('a new condition he said is asked, though the stored ones were not said today', r.json.ok === true && wa.length === 1 && !ptwWrites().length, r.json);
  state.__q8 = JSON.stringify(wa);
  const sent8 = state.__q8;
  check('the question shows the stored and the new', STORED.concat(A.cond).every((c) => JSON.stringify(wa).includes(c)), wa);
  res = ask8 ? await worksCondApprove(ENV, ask8, Date.now()) : { err: 'no ask' };
  check('after his tap the stored lines are unchanged, in order, with the new one', !res.err && parseSafety(ptw[0].safety).cond.join('|') === STORED.concat(A.cond).join('|'), { res, safety: ptw[0].safety });
  const q8 = condAskText(w, FRI, Object.assign({}, b.st, { cond: STORED.concat(A.cond) }), 'abcd1234', '', A.cond);
  check('the question marks only the new line', q8.includes(A.cond[0] + ' (חדש)') && !q8.includes(STORED[0] + ' (חדש)') && !condAskText(w, FRI, b.st, 'abcd1234', '', A.cond).includes('(חדש)'), q8);
  check('and the one sent carries the mark', sent8.includes(A.cond[0] + ' (חדש)'), sent8);
  reset(); ptw = [stRow()];
  r = await call(Object.assign({}, ASK, { id: id8, cond: ['לנתק את החשמל בלוח'] }));
  check('a new condition he did not say: still refused, only it is named', !r.json.ok && /לנתק את החשמל בלוח/.test(r.json.error || '') && !/שמיכות/.test(r.json.error || '') && !wa.length, r.json);
  reset(); ptw = [stRow()];
  r = await call(Object.assign({}, ASK, { id: id8, cond: ['לפרוש, שמיכות!'].concat(A.cond) }));
  check('a stored line written again with other marks is the stored one', r.json.ok === true && parseSafety(buildSafety(condBuild(rowToWork(ptw[0], FAR), JSON.parse(state[WORKS_COND_ASK_KEY])).st)).cond.join('|') === STORED.concat(A.cond).join('|'), r.json);
  reset(); ptw = [stRow()];
  r = await call({ op: 'works_cond_ask', agent: 'routine-wa-assistant', id: id8, cond: [STORED[0]] });
  check('only a stored condition, nothing new: refused, no approval question', !r.json.ok && !wa.length && !state[WORKS_COND_ASK_KEY], r.json);
  const FULL = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'תנאי שמור מספר ' + n);
  reset(); ptw = [stRow(FULL)];
  r = await call(Object.assign({}, ASK, { id: id8 }));
  check('8 conditions already: the new one is not dropped in silence, refused', !r.json.ok && !wa.length && /8/.test(r.json.error || ''), r.json);

  console.log('\n9. the refs that run on a tap are the server\'s own');
  for (const pre of ['ctrcond', 'ctra', 'ctrm', 'ctrr']) {
    reset();
    r = await call({ op: 'wa_me', agent: 'routine-mail-filing', text: 'לאשר?', choices: ['בצע', 'לא'], ref: pre + ':cab12cd34' });
    check('wa_me cannot carry ref ' + pre + ':', r.status === 400 && /reserved/.test(r.json.error || '') && !wa.length, r.json);
    reset();
    r = await call({ op: 'wa_me', agent: 'routine-mail-filing', text: 'x | ref ' + pre + ':cab12cd34 | y' });
    check('nor carry ref ' + pre + ': inside the text', r.status === 400 && /reserved/.test(r.json.error || '') && !wa.length, r.json);
  }

  // pairs: refs that only look like the reserved ones still pass the check
  for (const ref of ['ctr-gone', 'ctrx:cab12cd34', 'dev ctra']) {
    reset();
    r = await call({ op: 'wa_me', agent: 'routine-mail-filing', text: 'עדכון קצר על הקבלן', ref });
    check('ref "' + ref + '" is not reserved', !/reserved/.test(r.json.error || ''), r.json);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
