// Suggested open items (14/12/2026, Michael in the questionnaire via the main chat: "do it: open items suggested from the
// sources"): the mail scan, the protocol and Sent Items suggest (open_suggest, state 'sug', on no list); the server sends
// one numbered message (open_sug_ask); Michael's own answer ("1 3", "all", "none") is applied in wa-hook, never by the
// assistant (openSet refuses a suggestion). Mocked network, nothing leaves.
import { openAdd, openSet, openLists, openSuggest, openSugBatch, openSugWaiting, openSugDrop, openSugKeep, openSugUnchecked, openSugCards, openSugPick, openSugApply, openSugRefOf, openSugDoneText, OPEN_SUG_SHOW, OPEN_SUG_MAX, OPEN_SUG_GONE } from './_build/_open.mjs';
import { fastRoute, aboutLine, fastOpenSug } from './_build/wa-hook.mjs';
import { onRequest } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOW = '2026-12-14T08:00:00.000Z', NOWMS = Date.parse(NOW), D = (n) => new Date(NOWMS - n * 86400000).toISOString();
const A = 'mail-triage';
const S = (raw, b, at) => openSuggest(raw, Object.assign({ agent: A, kind: 'mail' }, b), at || NOW);

// ---- suggest
const s1 = S('[]', { what: 'לענות לסמדר על מועד ההדרכה', src: 'מייל מסמדר 13/12', ref: 'mail-abc1' });
check('suggest: state sug, an s- id, want me by default, its first history line', s1.list[0].state === 'sug' && /^s-/.test(s1.id) && s1.list[0].want === 'me' && s1.list[0].hist[0].to === 'sug', s1);
check('suggest: not on either list, and not counted', openLists(JSON.stringify(s1.list), NOWMS, '2026-12-14').me.length === 0 && openLists(JSON.stringify(s1.list), NOWMS, '2026-12-14').counts.me === 0);
check('suggest: the same ref again = nothing new', S(JSON.stringify(s1.list), { what: 'טקסט אחר לגמרי', src: 'מייל', ref: 'mail-abc1' }).dup === true);
check('suggest: a bad kind is refused', !!S('[]', { kind: 'phone', what: 'פריט תקין לגמרי', src: 'מייל' }).error);
check('suggest: want other without who is refused', !!S('[]', { want: 'other', what: 'הצעת מחיר על גלאים', src: 'מייל' }).error);
check('suggest: want closed is refused', !!S('[]', { want: 'closed', what: 'פריט תקין לגמרי', src: 'מייל' }).error);
check('suggest: no source is refused (the openAdd rules hold)', !!S('[]', { what: 'פריט תקין לגמרי' }).error);
let many = '[]'; for (let i = 0; i < OPEN_SUG_MAX; i++) many = JSON.stringify(S(many, { what: 'הצעה מספר ' + i + ' ארוכה', src: 'מייל' }).list);
check('suggest: at most ' + OPEN_SUG_MAX + ' waiting for Michael', !!S(many, { what: 'עוד הצעה אחת ארוכה', src: 'מייל' }).error);

// ---- the assistant cannot pick for him
check('set: a suggestion cannot be moved to a list by open_set', /suggestion/.test(openSet(JSON.stringify(s1.list), { agent: 'routine-wa-assistant', id: s1.id, state: 'me' }, NOW).error || ''));
check('set: nor by its ref', /suggestion/.test(openSet(JSON.stringify(s1.list), { agent: 'routine-wa-assistant', ref: 'mail-abc1', state: 'other', who: 'x y' }, NOW).error || ''));
check('add: open_add of the same ref is a new live item, the suggestion is not it', openAdd(JSON.stringify(s1.list), { agent: 'routine-wa-assistant', what: 'לענות לסמדר', src: 'וואטסאפ', ref: 'mail-abc1' }, NOW).dup !== true);

// ---- the numbered message
let L = '[]';
for (let i = 0; i < 9; i++) L = JSON.stringify(S(L, { what: 'פריט מוצע מספר ' + i, src: 'מייל ' + i, ref: 'm-' + i }, D(9 - i)).list);
L = JSON.stringify(S(L, { what: 'להחזיר לחברת הגלאים תשובה', src: 'פריטים שנשלחו 10/12', want: 'other', who: 'חברת הגלאים', kind: 'sent', due: '2026-12-20', ref: 'm-x' }, D(0.5)).list);
const bt = openSugBatch(L, NOW);
check('batch: at most ' + OPEN_SUG_SHOW + ', oldest first', bt.ids.length === OPEN_SUG_SHOW && /1\. פריט מוצע מספר 0/.test(bt.text), bt);
check('batch: no long dash, numbered lines, the way to answer', !/[–—]/.test(bt.text) && /\n7\. /.test(bt.text) && /"הכל"/.test(bt.text) && /"אף אחד"/.test(bt.text));
const bo = openSugBatch(JSON.stringify(S('[]', { what: 'להחזיר לחברת הגלאים תשובה', src: 'פריטים שנשלחו 10/12', want: 'other', who: 'חברת הגלאים', kind: 'sent', due: '2026-12-20' }).list), NOW);
check('batch: "waits for" who, the due in DD/MM/YYYY, the kind of source', /מחכה לחברת הגלאים, עד 20\/12\/2026; פריטים שנשלחו: /.test(bo.text), bo.text);
check('batch: nothing waiting = null', openSugBatch('[]', NOW) === null && openSugBatch('garbage', NOW) === null);
check('batch: a suggestion older than 14 days is not shown', openSugBatch(JSON.stringify(S('[]', { what: 'הצעה ישנה מאוד כאן', src: 'מייל' }, D(15)).list), NOW) === null);

// ---- past due (31/12/2026: the list of 30/12 carried items whose day had passed)
{ const mk = (due, ref) => ({ what: 'פריט עם מועד ' + ref, src: 'מייל', ref, due });
  let P1 = JSON.stringify(S('[]', mk('2026-12-13', 'd-past')).list);
  check('due: only a past one = nothing to send', openSugBatch(P1, NOW) === null);
  P1 = JSON.stringify(S(P1, mk('2026-12-14', 'd-today')).list);
  P1 = JSON.stringify(S(P1, mk('', 'd-none')).list);
  const b = openSugBatch(P1, NOW);
  check('due: today and no due are sent, the past one is not', !!b && b.ids.length === 2 && !/d-past/.test(b.text) && /d-today/.test(b.text) && /d-none/.test(b.text), b);
  check('due: the day is the Israel day (22:30Z is already tomorrow)', openSugBatch(P1, '2026-12-14T22:30:00.000Z').ids.length === 1);
  const again = S(JSON.stringify(S('[]', mk('2026-12-13', 'd-late')).list), mk('', 'd-late'));
  const ab = openSugBatch(JSON.stringify(again.list), NOW);
  check('due: offered again without the past day = one row, sent', !again.dup && again.list.length === 1 && !!ab && /d-late/.test(ab.text), again);
  check('due: offered again with a day still past = nothing new', S(JSON.stringify(S('[]', mk('2026-12-13', 'd-late2')).list), mk('2026-12-12', 'd-late2')).dup === true);
  // pending + drop
  const w = openSugWaiting(P1, NOW);
  check('pending: the waiting ones, without the past due', w.length === 2 && w.every((x) => x.id && x.what && x.since), w);
  const id = w[0].id;
  check('drop: no "seen" = refused', !!openSugDrop(P1, { id, agent: A }, NOW).error);
  check('drop: unknown id = refused', !!openSugDrop(P1, { id: 's-none', seen: 'Sent Items 13/12', agent: A }, NOW).error);
  const d = openSugDrop(P1, { id, seen: 'Sent Items 13/12 08:00', agent: A }, NOW), gone = d.list.find((x) => x.id === id);
  check('drop: state no, where it was seen, not in the batch, not suggested again', gone.state === 'no' && gone.seen === 'Sent Items 13/12 08:00' && openSugBatch(JSON.stringify(d.list), NOW).ids.indexOf(id) < 0 && S(JSON.stringify(d.list), mk('', gone.ref)).dup === true, gone);
  let C = '[]';
  for (let i = 0; i < OPEN_SUG_MAX; i++) C = JSON.stringify(S(C, mk('2026-12-13', 'c-' + i)).list);
  check('cap: past-due ones do not take a place', !S(C, mk('', 'c-new')).error);
  const live = openAdd('[]', { what: 'פריט שכבר ברשימה', src: 'מייל', state: 'me', agent: A }, NOW).list;
  check('drop: an item on his list is not touched', !!openSugDrop(JSON.stringify(live), { id: live[0].id, seen: 'Sent Items 13/12', agent: A }, NOW).error);
}

// ---- his answer
const P = (t, n) => JSON.stringify(openSugPick(t, n));
check('pick: "1 3"', P('1 3', 5) === '{"nums":[1,3]}');
check('pick: "1,3", "1, 3", "3 1 1"', P('1,3', 5) === '{"nums":[1,3]}' && P('1, 3', 5) === '{"nums":[1,3]}' && P('3 1 1', 5) === '{"nums":[1,3]}');
check('pick: "1 ו-3", "1 ו3", "רק 2", "תרשום 2"', P('1 ו-3', 5) === '{"nums":[1,3]}' && P('1 ו3', 5) === '{"nums":[1,3]}' && P('רק 2', 5) === '{"nums":[2]}' && P('תרשום 2', 5) === '{"nums":[2]}');
check('pick: "הכל", "כולם", "את הכל."', P('הכל', 5) === '{"all":true}' && P('כולם', 5) === '{"all":true}' && P('את הכל.', 5) === '{"all":true}');
check('pick: "אף אחד", "לא", "0"', P('אף אחד', 5) === '{"none":true}' && P('לא', 5) === '{"none":true}' && P('0', 5) === '{"none":true}');
check('pick: a number past the list = null', openSugPick('6', 5) === null && openSugPick('1 9', 3) === null);
check('pick: a sentence or a question = null (goes to the assistant)', openSugPick('מה זה 3?', 5) === null && openSugPick('תזכיר לי מחר את 1', 5) === null && openSugPick('', 5) === null);
check('pick: a phone or a date is not a pick', openSugPick('0521234567', 5) === null && openSugPick('14/12', 5) === null);

// ---- apply
const ids = bt.ids;
const ap = openSugApply(L, ids, { nums: [1, 3] }, NOW);
const byId = (l, id) => l.find((x) => x.id === id);
check('apply: 1 and 3 join "waits for me", Michael in the history', byId(ap.list, ids[0]).state === 'me' && byId(ap.list, ids[2]).state === 'me' && byId(ap.list, ids[0]).hist.slice(-1)[0].by === 'michael', ap.added);
check('apply: the rest of the batch is "no", and counted', byId(ap.list, ids[1]).state === 'no' && ap.dropped === OPEN_SUG_SHOW - 2 && ap.added.length === 2);
check('apply: what was not in the batch still waits', ap.list.filter((x) => x.state === 'sug').length === 3);
check('apply: the picked ones are now on the list', openLists(JSON.stringify(ap.list), NOWMS, '2026-12-14').counts.me === 2);
check('apply: a second answer to the same batch changes nothing', openSugApply(JSON.stringify(ap.list), ids, { all: true }, NOW).skipped === OPEN_SUG_SHOW);
check('apply: a "no" ref is not suggested again', S(JSON.stringify(ap.list), { what: 'שוב אותו מייל', src: 'מייל', ref: byId(ap.list, ids[1]).ref }).dup === true);
const oth = S('[]', { what: 'להחזיר לחברת הגלאים תשובה', src: 'פריטים שנשלחו', want: 'other', who: 'חברת הגלאים', kind: 'sent' });
check('apply: want other goes to "waits for another"', openSugApply(JSON.stringify(oth.list), [oth.id], { all: true }, NOW).list[0].state === 'other');
const live = openAdd(JSON.stringify(oth.list), { agent: 'routine-wa-assistant', what: 'להחזיר לחברת הגלאים תשובה', src: 'וואטסאפ', state: 'other', who: 'חברת הגלאים' }, NOW);
const tw = openSugApply(JSON.stringify(live.list), [oth.id], { all: true }, NOW);
check('apply: already live with the same text = no second copy', tw.added.length === 0 && tw.list.filter((x) => x.state === 'other').length === 1, tw);
check('done text: names what was added, says the rest is not suggested again', /נרשם ברשימת הפתוחים: פריט מוצע מספר 0; פריט מוצע מספר 2\./.test(openSugDoneText(ap)) && /לא יוצע שוב/.test(openSugDoneText(ap)));
check('done text: none picked', /שום דבר לא נרשם/.test(openSugDoneText({ added: [], dropped: 3 })));

// ---- which message he answers
check('ref: from the newest message the server sent', openSugRefOf('', { ref: 'opensug:osabc123' }) === 'osabc123');
check('ref: from a reply to it', openSugRefOf(aboutLine({ event_type: 'wa_out', ts: NOW, payload: { title: 'מצאתי', ref: 'opensug:osabc123' } }), null) === 'osabc123');
check('ref: a reply to another message wins over prev', openSugRefOf(aboutLine({ event_type: 'wa_out', ts: NOW, payload: { title: 'x', ref: 'tourclose:th-1' } }), { ref: 'opensug:osabc123' }) === null);
check('ref: no ref = null', openSugRefOf('', { ref: 'brief' }) === null && openSugRefOf('', null) === null);

// ---- the fast lane routes it, only after the numbered message
const prev = { ref: 'opensug:osabc123', text: bt.text, at: NOW };
check('route: "1 3" right after the message', JSON.stringify(fastRoute({ text: '1 3' }, '', prev)) === JSON.stringify({ kind: 'open_sug', id: 'osabc123', text: '1 3' }));
check('route: a tap on "הכל"', fastRoute({ text: 'הכל', choice: 1, tapped: bt.text }, '', prev).kind === 'open_sug');
check('route: a tap on "לא" of an older question (/chat, no about) is not a pick', (fastRoute({ text: 'לא', choice: 2, tapped: 'האם לשלוח את הזימון לפגישה מחר?' }, '', prev) || {}).kind !== 'open_sug');
check('route: a tap with no tapped text is not a pick', (fastRoute({ text: 'הכל', choice: 1 }, '', prev) || {}).kind !== 'open_sug');
check('route: a forwarded "לא" is not a pick', (fastRoute({ text: 'לא', forwarded: true }, '', prev) || {}).kind !== 'open_sug');
check('route: a photo captioned "1" is not a pick', (fastRoute({ type: 'image', text: '1', media: { id: '123456' } }, '', prev) || {}).kind !== 'open_sug');
check('route: a quote of another message whose row was not found is not a pick', (fastRoute({ text: '2', context: 'wamid.OTHER' }, '', prev) || {}).kind !== 'open_sug');
check('pick: "1-3" is not read as 1 and 3 (goes to the assistant)', openSugPick('1-3', 7) === null && openSugPick('2-5', 7) === null);
check('suggest: a number inside the text is removed too', S('[]', { what: 'לבדוק את X 2. לשלם לספק', src: 'מייל 3. משהו' }).list[0].what === 'לבדוק את X לשלם לספק');
check('suggest: a number at the start of the text is removed', S('[]', { what: '2. לשלוח את הטופס לאילנה', src: 'מייל' }).list[0].what === 'לשלוח את הטופס לאילנה');
check('route: "1 3" after another message is not a pick', (fastRoute({ text: '1 3' }, '', { ref: 'brief', text: 'x', at: NOW }) || {}).kind !== 'open_sug');
// 24/12/2026: the real shape of a tap: the button title carries its number (choicesPayload)
check('route: a tap on "1. הכל" / "2. אף אחד" is a pick, without the number', [['הכל', 1, 'all'], ['אף אחד', 2, 'none']].every(([w, n, k]) => {
  const r = fastRoute({ text: n + '. ' + w, choice: n, tapped: bt.text }, '', prev);
  return r && r.kind === 'open_sug' && r.text === w && openSugPick(r.text, 3)[k] === true;
}));
check('route: a tap on "1. אף אחד" too, and a typed "1 3" stays as typed', fastRoute({ text: '1. אף אחד', choice: 1, tapped: bt.text }, '', prev).text === 'אף אחד' && fastRoute({ text: '1 3' }, '', prev).text === '1 3');
check('route: a sentence after the message goes to the assistant', (fastRoute({ text: 'מה זה הפריט השלישי?' }, '', prev) || {}).kind !== 'open_sug');

// ---- routine-db, with a server_state in memory
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const store = {};
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('/rest/v1/server_state')) {
    const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || '');
    const many = (url.match(/key=in\.\(([^)]*)\)/) || [])[1];
    if (m === 'GET' && many) return json(many.split(',').filter((x) => store[x]).map((x) => ({ key: x, value: store[x].value, updated_at: store[x].updated_at })));
    if (m === 'GET') return json(store[k] ? [{ key: k, value: store[k].value, updated_at: store[k].updated_at }] : []);
    const b = JSON.parse(init.body || '{}'), row = Array.isArray(b) ? b[0] : b, key = k || row.key;
    store[key] = { value: row.value, updated_at: row.updated_at || NOW };
    return json([{ key }], m === 'POST' ? 201 : 200);
  }
  return json([], 200);
};
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const n0 = await call({ op: 'open_sug_ask', agent: A });
check('op open_sug_ask: nothing waiting = nothing sent', n0.j && n0.j.ok === true && n0.j.none === true, n0);
const c1 = await call({ op: 'open_suggest', agent: A, kind: 'protocol', what: 'לשלוח לצחי את סיכום הישיבה', src: 'פרוטוקול ועדת בטיחות 11/12' });
check('op open_suggest: written as sug', c1.j && c1.j.ok && /^s-/.test(c1.j.id) && JSON.parse(store.open_items.value)[0].state === 'sug', c1);
const c1b = await call({ op: 'open_suggest', agent: A, kind: 'mail', what: 'הצעת המחיר של הספק בתוקף עד 01/01/2027', src: 'מייל מהספק' });
check('op open_suggest: a quote validity date is refused when written (the ask skips the wa_me gates)', c1b.s === 400 && /quote validity/.test(c1b.j.error), c1b);
const c1c = await call({ op: 'open_suggest', agent: A, kind: 'sent', what: 'שלחתי לו את הבקשה, לחכות לתשובה מהספק', src: 'פריטים שנשלחו' });
check('op open_suggest: "I sent" is refused when written', c1c.s === 400 && /sent/.test(c1c.j.error), c1c);
const c1d = await call({ op: 'open_suggest', agent: A, kind: 'mail', what: 'לבדוק את בקשה dev-20261216103310-el1k', src: 'מייל' });
check('op open_suggest: an internal id is refused when written', c1d.s === 400 && /internal id/.test(c1d.j.error) && JSON.parse(store.open_items.value).length === 1, c1d);
check('op open_list: the suggestion is on no list', (await call({ op: 'open_list', agent: A })).j.me.length === 0);
// 28/12/2026 (Michael: the same 7 items went out on 23, 24 and 27/12): sent again only when something new joined
{ const now = new Date().toISOString(), one = JSON.parse(store.open_items.value);
  const ids = openSugBatch(store.open_items.value, now).ids;
  check('same list: everything already asked = no batch', openSugBatch(store.open_items.value, now, ids) === null);
  const more = openSuggest(store.open_items.value, { agent: 'routine-mail-triage', kind: 'mail', what: 'פריט חדש שלא נשאל עליו', src: 'מייל חדש' }, now);
  const bt = openSugBatch(JSON.stringify(more.list), now, ids);
  check('same list: one new item = only it is sent, the asked ones do not fill places', !!bt && bt.ids.length === 1 && bt.ids[0] === more.id, bt && bt.ids);
  store.open_sug_ask = { value: JSON.stringify({ k: 'osold', ids, at: now }) };
  const again = await call({ op: 'open_sug_ask', agent: A });
  check('op open_sug_ask: nothing new since the last ask (the stored ids) = nothing sent', again.j && again.j.ok === true && again.j.none === true, again);
  delete store.open_sug_ask; }
const c2 = await call({ op: 'open_set', agent: 'routine-wa-assistant', id: c1.j.id, state: 'me' });
check('op open_set on a suggestion = 400', c2.s === 400, c2);
{ const p0 = await call({ op: 'open_sug_pending', agent: 'routine-wa-assistant' });
  check('op open_sug_pending: only the mail scan', p0.s === 400, p0);
  const added = await call({ op: 'open_suggest', agent: A, kind: 'sent', what: 'לשלוח הזמנה לבית הספר לנהיגה', src: 'מייל 29/12', ref: 'mt-drive' });
  const p1 = await call({ op: 'open_sug_pending', agent: A });
  check('op open_sug_pending: the new one is listed', p1.s === 200 && p1.j.items.some((x) => x.id === added.j.id), p1);
  const x0 = await call({ op: 'open_sug_drop', agent: 'routine-wa-assistant', id: added.j.id, seen: 'Sent Items 29/12' });
  check('op open_sug_drop: the assistant cannot', x0.s === 400, x0);
  const xi = await call({ op: 'open_sug_drop', agent: A, id: added.j.id, seen: 'Sent Items ת.ז 123456782' });
  check('op open_sug_drop: no ID number in seen', xi.s === 400, xi);
  const x1 = await call({ op: 'open_sug_drop', agent: A, id: added.j.id, seen: 'Sent Items 29/12 08:00' });
  const p2 = await call({ op: 'open_sug_pending', agent: A });
  check('op open_sug_drop: written, gone from pending', x1.s === 200 && x1.j.ok && !p2.j.items.some((x) => x.id === added.j.id), [x1, p2]); }
// 31/12/2026: nothing goes out before each item of the batch was checked in the source
{ { const l = JSON.parse(store.open_items.value); l[0].kind = 'mail'; store.open_items.value = JSON.stringify(l); }
  const c4u = await call({ op: 'open_sug_ask', agent: A });
  check('proof: an unchecked item = not sent, its id returned', c4u.j && c4u.j.ok === false && c4u.j.unchecked && c4u.j.unchecked.length === 1 && !store.open_sug_ask, c4u);
  const id = c4u.j.unchecked[0];
  const k0 = await call({ op: 'open_sug_keep', agent: A, id, seen: 'checked, still open' });
  check('proof: keep without a date = refused', k0.s === 400 && /date/.test(k0.j.error), k0);
  const kx = await call({ op: 'open_sug_keep', agent: 'routine-wa-assistant', id, seen: 'Sent Items and thread: last mail 13/12' });
  check('proof: the assistant cannot mark', kx.s === 400, kx);
  const k1 = await call({ op: 'open_sug_keep', agent: A, id, seen: 'Sent Items and thread: last mail 13/12, no answer' });
  check('proof: keep = still waiting, with the check on it', k1.j && k1.j.ok && k1.j.state === 'sug' && JSON.parse(store.open_items.value).find((x) => x.id === id).chk.seen.indexOf('13/12') > 0, k1);
  const now = new Date().toISOString();
  check('proof: a check of 3 hours ago no longer counts', openSugUnchecked(store.open_items.value, [id], new Date(Date.parse(now) + 4 * 3600e3).toISOString()).length === 1 && openSugUnchecked(store.open_items.value, [id], now).length === 0);
  check('proof: keep on an unknown id = refused', !!openSugKeep(store.open_items.value, { id: 's-none', seen: 'Sent Items 13/12 nothing' }, now).error);
  const pj = await call({ op: 'open_sug_pending', agent: 'project-chat' });
  check('proof: the project chat may read and clean', pj.s === 200 && pj.j.ok, pj);
  store.topic_facts = { value: JSON.stringify([{ topic: 'צחי: סיכום ישיבה', facts: [{ key: 'מצב', value: '13/12: מיכאל כבר שלח' }] }, { topic: 'איטום גג', facts: [] }]) };
  const pc = await call({ op: 'open_sug_pending', agent: A });
  const it = pc.j.items.find((x) => x.id === id);
  check('cards: the card that names the same thing comes with the item, others do not', it && it.cards && it.cards.length === 1 && /כבר שלח/.test(it.cards[0].facts[0]), it);
  check('cards: a plain word alone does not match, broken data = none', openSugCards(JSON.stringify([{ topic: 'אישור קבלן', facts: [] }]), { what: 'אישור קבלן חסר' }).length === 0 && openSugCards('garbage', { what: 'x' }).length === 0);
  delete store.topic_facts;
  const proto = openSuggest('[]', { agent: A, kind: 'protocol', what: 'החלטה טרייה מהישיבה', src: 'פרוטוקול 31/12' }, now);
  check('proof: a fresh protocol item needs no mail check, an old one does', openSugUnchecked(JSON.stringify(proto.list), [proto.id], now).length === 0 && openSugUnchecked(JSON.stringify(proto.list), [proto.id], new Date(Date.parse(now) + 4 * 3600e3).toISOString()).length === 1);
  const five = JSON.stringify([{ topic: 'סטארפרו', facts: [1, 2, 3, 4, 5].map((n) => ({ key: 'k' + n, value: 'v', at: '2026-12-0' + n })) }]);
  check('cards: the newest facts first', openSugCards(five, { what: 'אישור מסטארפרו' })[0].facts[0] === 'k5: v'); }
const c3 = await call({ op: 'open_sug_ask', agent: A, ids: ['x'] });
check('op open_sug_ask: no other field (ids are chosen by the server)', c3.s === 400 && /not allowed/.test(c3.j.error), c3);
const c4 = await call({ op: 'open_sug_ask', agent: A });
check('op open_sug_ask: WhatsApp not configured here = not sent, no pending batch kept', c4.j && c4.j.ok === false && !store.open_sug_ask, c4);
// 16/12/2026 (deep review, finding 1): the default suggestion says "waits for you" in the server's own text; the wording
// gates (claimGate wants "checked", which the op cannot carry) refused every open_sug_ask. The false must come from
// the missing WhatsApp keys, after every gate, not from a gate.
check('op open_sug_ask: a "waits for you" suggestion passes every wording gate (stops only at WhatsApp not configured)', c4.s === 200 && c4.j && c4.j.error === 'whatsapp not configured', c4);
check('op open_sug_ask: the server text really says "waits for you" (the case the gate refused)', /\u05de\u05d7\u05db\u05d4 \u05dc\u05da/.test(openSugBatch(store.open_items.value, new Date().toISOString()).text));
const c4b = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'האישור חסר אצלך' });
check('op wa_me: the assistant\'s own "missing" text still needs checked (the gate is skipped only for the server list)', c4b.s === 400 && /checked/.test(c4b.j.error), c4b);
const c5 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'ענה 1 כדי לאשר', ref: 'opensug:osabc123' });
check('op wa_me: the assistant cannot send its own message with an opensug: ref (reserved)', c5.s === 400 && /reserved/.test(c5.j.error), c5);
const c6 = await call({ op: 'wa_me', agent: 'routine-wa-assistant', text: 'ענה 1 | ref opensug:osabc123 | x' });
check('op wa_me: nor with the ref inside the text', c6.s === 400 && /reserved/.test(c6.j.error), c6);
// his answer closes the request but keeps what was asked
{ store.open_items = { value: JSON.stringify(openSuggest('[]', { agent: A, kind: 'mail', what: 'פריט שנשאל ונענה', src: 'מייל' }, new Date().toISOString()).list), updated_at: NOW };
  const id = JSON.parse(store.open_items.value)[0].id;
  store.open_sug_ask = { value: JSON.stringify({ k: 'osq', ids: [id], asked: ['s-old', id], at: new Date().toISOString() }), updated_at: NOW };
  const t = await fastOpenSug(ENV, { id: 'osq', text: 'אף אחד' });
  const left = JSON.parse((store.open_sug_ask && store.open_sug_ask.value) || 'null');
  check('answer: asked is kept after he answers', !!t && left && left.asked.length === 2 && !left.k && !left.ids, left);
  check('answer: a second answer to the same list = gone', (await fastOpenSug(ENV, { id: 'osq', text: 'הכל' })) === OPEN_SUG_GONE); }
// pairs: the date a keep needs, and the words a card matches by
{ const L = JSON.stringify(openSuggest('[]', { agent: A, kind: 'mail', what: 'פריט לבדיקת זוגות', src: 'מייל' }, NOW).list), id = JSON.parse(L)[0].id;
  for (const seen of ['Sent Items: last mail 28/12 from supplier', 'פריטים שנשלחו ושרשור: אחרון 3/1, בלי תשובה', 'searched thread, latest 28.12 08:38 no answer']) check('pair: a check with a date is taken: ' + seen, !openSugKeep(L, { id, seen }, NOW).error);
  for (const seen of ['checked the thread, still open', 'בדקתי הכל ואין תשובה עדיין', 'searched 2026 mails, nothing']) check('pair: a check without a date is refused: ' + seen, !!openSugKeep(L, { id, seen }, NOW).error);
  const hit = (topic, what) => openSugCards(JSON.stringify([{ topic, facts: [] }]), { what }).length;
  check('pair: telling words match', hit('חומרי YWT', 'להעביר ניירת ל-YWT') === 1 && hit('סטארפרו', 'אישור מסטארפרו') === 1 && hit('גלאי הגפמ', 'מועד כיול גלאי גז') === 1);
  check('pair: plain or short words do not', hit('אישור קבלן', 'אישור קבלן חדש') === 0 && hit('טופס 16', 'לקבל טופס 16') === 0 && hit('על גג', 'לעלות על גג') === 0); }
check('gone text has no long dash', !/[–—]/.test(OPEN_SUG_GONE));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
