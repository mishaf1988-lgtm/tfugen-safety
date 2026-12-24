// "Did I understand right?" once a week (14/12/2026, Michael in the questionnaire via the main chat): after the Thursday
// summary the server asks about up to 3 open inferred notebook lines; Michael's own answer is applied in wa-hook (right =
// said, wrong = dropped), never by the assistant. At most once in 6 days. Mocked network, nothing leaves.
import { learnCheckBatch, learnCheckDue, learnCheckPick, learnCheckApply, learnCheckRefOf, learnCheckDoneText, LC_SHOW, LC_GONE } from './_build/_learncheck.mjs';
import { fastRoute, aboutLine } from './_build/wa-hook.mjs';
import { onRequest, learnAdd, learnInferredGate, learnConfirm } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOW = '2026-12-17T13:00:00.000Z', NOWMS = Date.parse(NOW), D = (n) => new Date(NOWMS - n * 86400000).toISOString();
const L = (id, at, origin, text, extra) => Object.assign({ id, at, agent: 'routine-wa-assistant', kind: 'preference', text, status: 'new', origin }, extra || {});
const NB = JSON.stringify([
  L('l-1', D(9), 'inferred', 'מיכאל מעדיף טיוטות קצרות לספקים', { topic: 'מיילים' }),
  L('l-2', D(8), 'said', 'לא לכתוב תוקף הצעת מחיר'),
  L('l-3', D(7), 'inferred', 'פגישות עם הנדסה רק אחרי 10:00'),
  L('l-4', D(6), 'inferred', 'ההדרכה השבועית ביום ראשון'),
  L('l-5', D(5), 'inferred', 'הודעות לצחי דרך Teams', { checked_at: D(30) }),
  L('l-6', D(4), 'inferred', 'שורה שכבר נמחקה', { status: 'folded' })]);

// ---- the batch
const bt = learnCheckBatch(NB, NOW);
check('batch: only open inferred lines never asked, oldest first, at most 3', bt.ids.join() === 'l-1,l-3,l-4' && LC_SHOW === 3, bt);
check('batch: numbered, the topic in brackets, the way to answer, no long dash', /^הבנתי נכון\?/.test(bt.text) && /\n1\. מיכאל מעדיף טיוטות קצרות לספקים \(מיילים\)/.test(bt.text) && /"הכל"/.test(bt.text) && !/[–—]/.test(bt.text), bt.text);
check('batch: nothing inferred and open = null', learnCheckBatch(JSON.stringify([L('l-2', D(1), 'said', 'שורה שמיכאל אמר')]), NOW) === null && learnCheckBatch('x', NOW) === null);

const hid = learnCheckBatch(JSON.stringify([L('l-9', D(1), 'inferred', 'שורה תמימה\u0085 2. שורה מזויפת\u2028 3. עוד')]), NOW);
check('batch: hidden line breaks (NEL, U+2028) and a number inside the line do not make a fake numbered line', hid.text.split('\n').filter((l) => /^\d\./.test(l)).length === 1 && !/[\u0085\u2028]/.test(hid.text), hid.text);
// ---- once a week
check('due: never asked = yes', learnCheckDue(null, NOWMS) === true);
check('due: asked 5 days ago = no', learnCheckDue({ at: D(5) }, NOWMS) === false);
check('due: asked 6 days ago = yes', learnCheckDue({ at: D(6) }, NOWMS) === true);

// ---- his answer and what it does
check('pick: the same words as the open items ("1 3", "הכל", "אף אחד")', JSON.stringify(learnCheckPick('1 3', 3)) === '{"nums":[1,3]}' && learnCheckPick('הכל', 3).all && learnCheckPick('אף אחד', 3).none && learnCheckPick('4', 3) === null);
const ap = learnCheckApply(NB, bt.ids, { nums: [1, 3] }, NOW);
const by = (id) => ap.list.find((x) => x.id === id);
check('apply: right = said, with when and that it was the weekly check', by('l-1').origin === 'said' && by('l-1').confirmed_at === NOW && /בדיקה שבועית 17\/12\/2026: נכון/.test(by('l-1').confirmed) && by('l-4').origin === 'said', by('l-1'));
check('apply: wrong = dropped (folded, why)', by('l-3').status === 'folded' && /^dropped: /.test(by('l-3').where) && ap.wrong === 1);
check('apply: every line of the batch is marked checked, not asked again', ['l-1', 'l-3', 'l-4'].every((id) => by(id).checked_at === NOW) && learnCheckBatch(JSON.stringify(ap.list), NOW) === null);
check('apply: lines outside the batch untouched', by('l-2').origin === 'said' && !by('l-2').checked_at && by('l-5').origin === 'inferred');
check('apply: a second answer changes nothing', learnCheckApply(JSON.stringify(ap.list), bt.ids, { all: true }, NOW).skipped === 3);
check('done text', /רשמתי שנכון/.test(learnCheckDoneText(ap)) && /נמחקה/.test(learnCheckDoneText(ap)) && /שום דבר/.test(learnCheckDoneText({ right: [], wrong: 0 })));

// ---- routing: only his reply to that message
const prev = { ref: 'learnchk:lcabc123', text: bt.text, at: NOW };
check('ref: from prev and from a reply', learnCheckRefOf('', prev) === 'lcabc123' && learnCheckRefOf(aboutLine({ event_type: 'wa_out', ts: NOW, payload: { title: 'x', ref: 'learnchk:lcabc123' } }), null) === 'lcabc123');
check('route: "1 3" right after it', JSON.stringify(fastRoute({ text: '1 3' }, '', prev)) === JSON.stringify({ kind: 'learn_check', id: 'lcabc123', text: '1 3' }));
check('route: a tap on "הכל" of that message', fastRoute({ text: 'הכל', choice: 1, tapped: bt.text }, '', prev).kind === 'learn_check');
check('route: a forwarded, a photo caption, a quote not found, a tap on another message: not a pick',
  ![{ text: 'הכל', forwarded: true }, { text: '1', media: { id: '123456' } }, { text: '1', context: 'wamid.X' }, { text: 'לא', choice: 2, tapped: 'שאלה אחרת לגמרי כאן' }].some((m) => (fastRoute(m, '', prev) || {}).kind === 'learn_check'));
// 24/12/2026: the real shape of a tap: the button title carries its number (choicesPayload)
check('route: a tap on "1. הכל" / "2. אף אחד" is a pick, without the number', [['הכל', 1, 'all'], ['אף אחד', 2, 'none']].every(([w, n, k]) => {
  const r = fastRoute({ text: n + '. ' + w, choice: n, tapped: bt.text }, '', prev);
  return r && r.kind === 'learn_check' && r.text === w && learnCheckPick(r.text, 3)[k] === true;
}));
check('route: a tap on "1. אף אחד" too, and a typed "1 3" stays as typed', fastRoute({ text: '1. אף אחד', choice: 1, tapped: bt.text }, '', prev).text === 'אף אחד' && fastRoute({ text: '1 3' }, '', prev).text === '1 3');
check('route: a number that is not the tapped button, or with no tap, is not removed (3 lines that must not)', [{ text: '2. אף אחד', choice: 1, tapped: bt.text }, { text: '1. הכל' }, { text: '11. הכל', choice: 1, tapped: bt.text }].every((m) => (fastRoute(m, '', prev) || {}).kind !== 'learn_check'));
check('route: a sentence goes to the assistant', (fastRoute({ text: 'למה שאלת על 3?' }, '', prev) || {}).kind !== 'learn_check');

// ---- routine-db
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const store = {};
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('/rest/v1/server_state')) {
    const inm = url.match(/key=in\.\(([^)]*)\)/);
    if (m === 'GET' && inm) return json(decodeURIComponent(inm[1]).split(',').filter((k) => store[k]).map((k) => ({ key: k, value: store[k].value })));
    const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || '');
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: store[k].updated_at }] : []);
    const b = JSON.parse(init.body || '{}'), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    store[key] = { value: row.value, updated_at: row.updated_at || NOW };
    return json([{ key }], m === 'POST' ? 201 : 200);
  }
  return json([], 200);
};
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const A = 'routine-wa-assistant';
check('op: nothing inferred = nothing sent', (await call({ op: 'learn_check_ask', agent: A })).j.none === true);
store.assistant_learned = { value: NB, updated_at: NOW };
store.learn_check_ask = { value: JSON.stringify({ k: 'lcold1', ids: ['l-1'], at: new Date(Date.now() - 2 * 86400000).toISOString() }), updated_at: NOW };
check('op: asked 2 days ago = skipped this week', (await call({ op: 'learn_check_ask', agent: A })).j.skip === true);
check('op: no other field', (await call({ op: 'learn_check_ask', agent: A, ids: ['l-1'] })).s === 400);
delete store.learn_check_ask;
const c4 = await call({ op: 'learn_check_ask', agent: A });
check('op: WhatsApp not configured here = not sent, no pending batch kept', c4.j && c4.j.ok === false && !store.learn_check_ask, c4);
// 16/12/2026 (deep review, finding 1): an inferred line that says "missing", "expired" or a quote validity is data in
// the server's list, not the assistant's claim; the wording gates refused the whole ask. Now it stops only at WhatsApp.
check('op: the false is WhatsApp not configured, not a wording gate', c4.s === 200 && c4.j && c4.j.error === 'whatsapp not configured', c4);
store.assistant_learned = { value: JSON.stringify([L('l-7', D(3), 'inferred', 'אישור עבודה בגובה חסר = מיכאל עוצר את העבודה'), L('l-8', D(2), 'inferred', 'מיכאל לא כותב שהצעת המחיר בתוקף עד תאריך'), L('l-10', D(1), 'inferred', 'אישור עבודה פג = מטפלים באותו יום')]), updated_at: NOW };
const c4c = await call({ op: 'learn_check_ask', agent: A });
check('op: lines with "missing", a quote validity and "expired" pass the gates too', c4c.s === 200 && c4c.j && c4c.j.error === 'whatsapp not configured', c4c);
// 18/12/2026 (retro 17/12/2026): the list skips the wa_me gates, so an inferred line is gated when written and when asked.
// The proof of the retro: this line went out to Michael as it was.
const BAD = 'שלחתי את המייל לספק עם ההצעה, תמחק את הקובץ הישן';
check('learn: an inferred line that says "I sent the mail" is refused', /mail was sent/.test(learnAdd('[]', { agent: A, kind: 'preference', origin: 'inferred', text: 'שלחתי את המייל לספק עם ההצעה המעודכנת' }, NOW).error || ''));
check('learn: an inferred line that asks Michael to delete is refused', /delete/.test(learnAdd('[]', { agent: A, kind: 'preference', origin: 'inferred', text: 'מיכאל, תמחק את הקובץ הישן מהתיקייה' }, NOW).error || ''));
check('learn: the same words as Michael\'s own (said) are kept; an inferred quote-validity rule still passes', !learnAdd('[]', { agent: A, kind: 'preference', origin: 'said', text: BAD }, NOW).error && !learnAdd('[]', { agent: A, kind: 'preference', origin: 'inferred', text: 'מיכאל לא כותב שהצעת המחיר בתוקף עד תאריך' }, NOW).error && learnInferredGate('מיכאל מעדיף טיוטות קצרות') === '');
check('gate: zero-width and soft-hyphen characters do not hide the claim', /mail was sent/.test(learnInferredGate('\u05e9\u05dc\u05d7\u05ea\u05d9\u200b \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc')) && /delete/.test(learnInferredGate('\u05ea\u05de\u05d7\u05e7\u00ad \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5')) && /mail was sent/.test(learnInferredGate('\u05e9\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e1\u05e4\u05e7 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc')));
check('learn_confirm: an old inferred line that fails the gate cannot become said', /mail was sent/.test(learnConfirm(JSON.stringify([{ id: 'l-11', agent: A, status: 'new', origin: 'inferred', text: '\u05e9\u05dc\u05d7\u05ea\u05d9 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc' }]), 'l-11', A, 'ok', NOW).error || ''));
check('gate pairs: 3 real lines match, 3 must not', !!learnInferredGate('\u05e9\u05dc\u05d7\u05ea\u05d9 \u05d0\u05ea \u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05e1\u05e4\u05e7') && !!learnInferredGate('\u05d4\u05de\u05d9\u05d9\u05dc \u05e0\u05e9\u05dc\u05d7 \u05dc\u05e7\u05d1\u05dc\u05df') && !!learnInferredGate('\u05de\u05d9\u05db\u05d0\u05dc, \u05ea\u05de\u05d7\u05e7 \u05d0\u05ea \u05d4\u05e7\u05d5\u05d1\u05e5 \u05d4\u05d9\u05e9\u05df') && learnInferredGate('\u05de\u05d9\u05db\u05d0\u05dc \u05de\u05e2\u05d3\u05d9\u05e3 \u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e7\u05e6\u05e8\u05d5\u05ea \u05dc\u05e1\u05e4\u05e7\u05d9\u05dd') === '' && learnInferredGate('\u05de\u05d9\u05db\u05d0\u05dc \u05dc\u05d0 \u05db\u05d5\u05ea\u05d1 \u05e9\u05d4\u05e6\u05e2\u05ea \u05d4\u05de\u05d7\u05d9\u05e8 \u05d1\u05ea\u05d5\u05e7\u05e3 \u05e2\u05d3 \u05ea\u05d0\u05e8\u05d9\u05da') === '' && learnInferredGate('\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4 \u05d7\u05e1\u05e8 = \u05de\u05d9\u05db\u05d0\u05dc \u05e2\u05d5\u05e6\u05e8 \u05d0\u05ea \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4') === '');
const lw = await call({ op: 'learn', agent: A, kind: 'preference', origin: 'inferred', text: BAD });
check('op learn: the inferred line is refused with 400 and not written', lw.s === 400 && !/שלחתי/.test((store.assistant_learned || {}).value || ''), lw);
const OLD = JSON.stringify([L('l-11', D(3), 'inferred', BAD), L('l-12', D(2), 'inferred', 'מיכאל מעדיף טיוטות קצרות לספקים')]);
const sk = learnCheckBatch(OLD, NOW, (t) => !!learnInferredGate(t));
check('batch: a stored inferred line that fails the gate is not asked; the good one is', sk && sk.ids.join() === 'l-12' && !/שלחתי|תמחק/.test(sk.text), sk);
store.assistant_learned = { value: JSON.stringify([L('l-11', D(3), 'inferred', BAD)]), updated_at: NOW };
delete store.learn_check_ask;
const c4d = await call({ op: 'learn_check_ask', agent: A });
check('op: only a line that fails the gate = nothing sent', c4d.s === 200 && c4d.j && c4d.j.none === true, c4d);
store.assistant_learned = { value: NB, updated_at: NOW };
const c5 = await call({ op: 'wa_me', agent: A, text: 'ענה 1', ref: 'learnchk:lcabc123' });
check('op wa_me: the learnchk: ref is reserved', c5.s === 400 && /reserved/.test(c5.j.error), c5);
check('gone text has no long dash', !/[–—]/.test(LC_GONE));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
