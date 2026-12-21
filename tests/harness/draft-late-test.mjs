// Drafts flow late alert (14/12/2026, Michael in the questionnaire via the main chat: "do it: build it with tests").
// A draft request flow 3 did not report in 15 minutes = one WhatsApp; one more when the report arrives. No false alarms:
// night and weekend quiet, a request taken back, an unreadable report, a request a day old.
import { draftTrashCheckPlan, draftTrashCheckDecide, draftTrashCheckNext, draftTrashLeftText, draftTrashCheckStep, DRAFT_TRASH_CONFIRM_MIN } from './_build/_draftlate.mjs';
import { draftLatePlan, draftLateDecide, draftLateNext, draftLateText, draftBackText, dlReported, dlQuiet, draftLateStep,
  DL_ROOT, DL_DONE_DIR, DL_DONE_HEAD, DRAFT_LATE_KEY, DRAFT_LATE_READS } from './_build/_draftlate.mjs';
import { OD_ROOT, OD_DRAFT_DONE, DRAFT_DONE_HEAD } from './_build/routine-db.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
// Monday 14/12/2026 11:00 UTC = 13:00 Israel (a working hour)
const NOW = Date.parse('2026-12-14T11:00:00Z');
const F = (n) => '20261214-' + String(n).padStart(16, '0') + '.txt';
const made = (n, minAgo, x) => Object.assign({ at: new Date(NOW - minAgo * 60000).toISOString(), to: 'a@b.co.il', subject: 'RE: הצעת מחיר ' + n, reply: 'True', file: F(n) }, x || {});
const ID = '{"id":"' + 'A'.repeat(60) + '","subject":"x"}';

console.log('\n1. the same paths as routine-db.js (a copy, because of the import cycle)');
check('root equals OD_ROOT', DL_ROOT === OD_ROOT, [DL_ROOT, OD_ROOT]);
check('report folder equals OD_DRAFT_DONE', DL_DONE_DIR === OD_DRAFT_DONE, [DL_DONE_DIR, OD_DRAFT_DONE]);
check('report head equals DRAFT_DONE_HEAD', String(DL_DONE_HEAD) === String(DRAFT_DONE_HEAD));
check('a report with an id counts; empty or broken does not', dlReported(ID) && dlReported('﻿' + ID) && !dlReported('') && !dlReported('{"id":"short"}'));

console.log('\n2. the plan');
let p = draftLatePlan([made(1, 5), made(2, 20), made(3, 60 * 25)], [], [], NOW);
check('under 15 minutes is not read, a day old is not read', p.read.length === 1 && p.read[0].file === F(2), p.read);
p = draftLatePlan([made(2, 20)], [{ made: F(2), file: 'x.txt' }], [], NOW);
check('a request taken back (drafts_trashed .made) is skipped', p.read.length === 0, p);
p = draftLatePlan([made(2, 20)], [], [{ file: F(2), at: made(2, 20).at, ok: true }], NOW);
check('a report already seen (ok) is not read again', p.read.length === 0, p);
p = draftLatePlan([made(2, 20), made(4, 40)], [], [{ file: F(2), subject: 's', at: made(2, 20).at, alerted: 'x' }], NOW);
check('an alerted request is read first (for its "back"), the new one after', p.read.length === 2 && p.read[0].alerted && p.read[0].file === F(2) && !p.read[1].alerted, p.read);
p = draftLatePlan(Array.from({ length: 20 }, (_, i) => made(10 + i, 16 + i)), [], [], NOW);
check('at most ' + DRAFT_LATE_READS + ' reads a tick, the oldest first', p.read.length === DRAFT_LATE_READS && p.read[0].file === F(29), p.read.map((x) => x.file));
p = draftLatePlan([], [], [{ file: F(5), at: new Date(NOW - 25 * 3600e3).toISOString(), alerted: 'x' }, { file: F(6), at: made(6, 30).at, alerted: 'x' }], NOW);
check('an alert a day old is dropped (stale), the other waits', p.stale.length === 1 && p.stale[0] === F(5) && p.read.length === 1 && p.read[0].file === F(6), p);
p = draftLatePlan([made(7, 20, { file: '../x.txt' }), made(8, 20, { at: 'bad' })], [], ['junk', null], NOW);
check('a bad file name or date is ignored, junk alerts too', p.read.length === 0 && p.stale.length === 0, p);

console.log('\n3. decide and next');
const read = [{ file: F(1), subject: 'a', at: made(1, 20).at, alerted: false }, { file: F(2), subject: 'b', at: made(2, 20).at, alerted: false },
  { file: F(3), subject: 'c', at: made(3, 20).at, alerted: false }, { file: F(4), subject: 'd', at: made(4, 40).at, alerted: true }];
const dec = draftLateDecide(read, { [F(1)]: 'no', [F(2)]: 'yes', [F(3)]: 'unknown', [F(4)]: 'yes' });
check('no report = late; report = ok; unknown = nothing; alerted with report = back', dec.late.length === 1 && dec.late[0].file === F(1) && dec.ok.length === 1 && dec.ok[0].file === F(2) && dec.back.length === 1 && dec.back[0].file === F(4), dec);
const al = [{ file: F(4), subject: 'd', at: made(4, 40).at, alerted: 'x' }];
let nx = draftLateNext(al, { stale: [] }, dec, true, true, 'T');
check('after the sends: the back one turns ok, the late one is alerted, the ok one is remembered, the unknown one is not', nx.some((x) => x.file === F(4) && x.ok) && nx.some((x) => x.file === F(1) && x.alerted === 'T') && nx.some((x) => x.file === F(2) && x.ok) && !nx.some((x) => x.file === F(3)), nx);
nx = draftLateNext(al, { stale: [] }, dec, false, false, 'T');
check('sends that did not go out: the late one is not marked (next tick tries again), the back one stays', !nx.some((x) => x.file === F(1)) && nx.some((x) => x.file === F(4)), nx);
check('back: the entry becomes ok, not deleted (it is not read again)', draftLateNext(al, { stale: [] }, dec, true, true, 'T').some((x) => x.file === F(4) && x.ok && !x.alerted));
check('the same request file twice in drafts_made is read once', draftLatePlan([made(1, 20), made(1, 20)], [], [], NOW).read.length === 1);
check('direction marks and hidden characters leave the subject', !/[\u200b-\u200f\u202a-\u202e]/.test(draftLateText([{ subject: 'a\u202eb\u200bc', at: '2026-12-14T09:36:00Z' }])));
check('a second tick does not alert the same request again', draftLatePlan([made(1, 25)], [], draftLateNext([], { stale: [] }, draftLateDecide([read[0]], { [F(1)]: 'no' }), true, false, 'T'), NOW).read.every((x) => x.alerted));

console.log('\n4. texts');
const t = draftLateText([{ subject: 'RE: הצעת מחיר קורס', at: '2026-12-14T09:36:00Z' }]);
check('late text: one request, the subject without RE, the Israel time, flow 3, "I will write again"', /בקשת טיוטה אחת/.test(t) && /"הצעת מחיר קורס"/.test(t) && /11:36/.test(t) && /זרימה 3/.test(t) && /אכתוב שוב/.test(t), t);
check('late text has no address', !/@/.test(draftLateText([{ subject: 'x', at: '2026-12-14T09:36:00Z', to: 'a@b.co.il' }])));
check('several: count and "more"', /6 בקשות/.test(draftLateText(Array.from({ length: 6 }, (_, i) => ({ subject: 's' + i, at: '2026-12-14T09:36:00Z' })))) && /ועוד 2/.test(draftLateText(Array.from({ length: 6 }, (_, i) => ({ subject: 's' + i, at: '2026-12-14T09:36:00Z' })))));
check('back text: created and in Drafts', /חזרה/.test(draftBackText([{ subject: 'x' }])) && /Drafts/.test(draftBackText([{ subject: 'x' }])));
check('no rows = no text', draftLateText([]) === null && draftBackText([]) === null);
check('no long dash in the texts', !/—/.test(t + draftBackText([{ subject: 'x' }])));

console.log('\n5. quiet hours');
check('13:00 on Monday is not quiet', !dlQuiet(NOW, {}));
check('23:30 Israel is quiet (night)', dlQuiet(Date.parse('2026-12-14T21:30:00Z'), {}));
check('06:30 Israel is quiet (night)', dlQuiet(Date.parse('2026-12-14T04:30:00Z'), {}));
check('Friday noon is quiet (weekend)', dlQuiet(Date.parse('2026-12-18T10:00:00Z'), {}));
check('NIGHT_QUIET=off turns off the night only', !dlQuiet(Date.parse('2026-12-14T21:30:00Z'), { NIGHT_QUIET: 'off' }) && dlQuiet(Date.parse('2026-12-18T10:00:00Z'), { NIGHT_QUIET: 'off' }));

console.log('\n6. one tick, end to end (fake fetch)');
const env = { SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_URL: 'https://sb.test' };
const world = (state, reports) => {
  const calls = { graph: [], writes: [] };
  const f = async (u, init) => {
    if (u.startsWith('https://sb.test/rest/v1/server_state?select=key,value')) return { ok: true, json: async () => Object.entries(state).map(([key, value]) => ({ key, value })) };
    if (u.startsWith('https://sb.test/rest/v1/server_state')) {
      if (init && (init.method === 'PATCH' || init.method === 'POST')) { calls.writes.push(JSON.parse(init.body)); const b = JSON.parse(init.body); const row = Array.isArray(b) ? b[0] : b; if (row && row.value !== undefined) state[DRAFT_LATE_KEY] = row.value; return { ok: true, status: 200, json: async () => [{}], text: async () => '' }; }
      return { ok: true, json: async () => (state[DRAFT_LATE_KEY] !== undefined ? [{ value: state[DRAFT_LATE_KEY], updated_at: 'u1' }] : []) };
    }
    if (u.startsWith('https://graph.microsoft.com/')) {
      calls.graph.push(decodeURIComponent(u));
      const name = decodeURIComponent(u).split('/').pop().replace(':', '').replace('/content', '').replace(/:\/content$/, '');
      const hit = Object.keys(reports).find((k) => decodeURIComponent(u).includes(k));
      if (!hit) return { ok: false, status: 404 };
      const r = reports[hit];
      return r === 'err' ? { ok: false, status: 500 } : { ok: true, status: 200, text: async () => r };
    }
    return { ok: false, status: 599 };
  };
  globalThis.fetch = f; // stateCas writes through the global fetch
  return { f, calls };
};
const sent = [];
const alert = async (e, text, ref, now, opts) => { sent.push({ text, ref, key: opts && opts.key }); return { ok: true }; };
let state = { drafts_made: JSON.stringify([made(1, 20), made(2, 25)]), drafts_trashed: '[]' };
let w = world(state, { [F(2)]: ID });
let res = await draftLateStep(env, NOW, { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('tick 1: one late (no report), one ok; one WhatsApp', res && res.late === 1 && res.ok === 1 && sent.length === 1 && /בקשת טיוטה אחת/.test(sent[0].text), { res, sent });
check('the report path is the drafts-made folder', w.calls.graph.every((u) => u.includes(DL_ROOT + DL_DONE_DIR + '/')), w.calls.graph);
check('the alert list is written', w.calls.writes.length >= 1 && /alerted/.test(String(state[DRAFT_LATE_KEY])), state[DRAFT_LATE_KEY]);
sent.length = 0;
w = world(state, { [F(2)]: ID });
res = await draftLateStep(env, NOW + 5 * 60000, { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('tick 2, still no report: no second message, the ok one is not read again', sent.length === 0 && w.calls.graph.length === 1 && w.calls.graph[0].includes(F(1)), { sent, g: w.calls.graph });
w = world(state, { [F(2)]: ID, [F(1)]: ID });
res = await draftLateStep(env, NOW + 10 * 60000, { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('tick 3, the report arrived: one "back" message', res.back === 1 && sent.length === 1 && /חזרה/.test(sent[0].text), { res, sent });
sent.length = 0;
w = world(state, { [F(2)]: ID, [F(1)]: ID });
res = await draftLateStep(env, NOW + 15 * 60000, { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('tick 4: nothing more (no third message)', sent.length === 0, { res, sent });
state = { drafts_made: JSON.stringify([made(9, 20)]), drafts_trashed: '[]' };
w = world(state, {});
res = await draftLateStep(env, Date.parse('2026-12-14T21:30:00Z'), { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('at night: nothing read, nothing sent', res === null && w.calls.graph.length === 0 && sent.length === 0);
w = world(state, { [F(9)]: 'err' });
res = await draftLateStep(env, NOW, { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('a report that cannot be read (500) is unknown: no alert', sent.length === 0 && res.late === 0, res);
state = { drafts_made: JSON.stringify([made(9, 20)]), drafts_trashed: JSON.stringify([{ made: F(9), file: 'y.txt' }]) };
w = world(state, {});
res = await draftLateStep(env, NOW, { alert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('a request taken back: nothing read, nothing sent', res === null && sent.length === 0);
const failAlert = async () => ({ ok: false });
state = { drafts_made: JSON.stringify([made(11, 20)]), drafts_trashed: '[]' };
w = world(state, {});
await draftLateStep(env, NOW, { alert: failAlert, fetch: w.f, accessToken: async () => ({ token: 't' }) });
check('a send that failed is not marked: the next tick tries again', !String(state[DRAFT_LATE_KEY] || '').includes(F(11)), state[DRAFT_LATE_KEY]);

console.log('\n7. wired into the watch');
const wm = fs.readFileSync(new URL('../../functions/api/wa-morning.js', import.meta.url), 'utf8');
check('wa-morning part 3 calls draftLateStep with equipAlert', /inPart\(part, 3\) \? draftLateStep\(env, now\.getTime\(\), \{ alert: equipAlert \}\)/.test(wm));
const src = fs.readFileSync(new URL('../../functions/_draftlate.js', import.meta.url), 'utf8');
check('no raw Hebrew in the source', !/[֐-׿]/.test(src));

console.log('\n8. draft trash confirmation (18/12/2026: two requests recorded as done, still in Drafts, nobody told)');
const TID = (n) => 'AAMkADNmMjhj' + 'x'.repeat(50) + n + 'AAA=';
const tl = (n, minAgo, x) => Object.assign({ at: new Date(NOW - minAgo * 60000).toISOString(), subject: 'RE: הדפסת חוזה ' + n, file: '20261214T1' + String(n).padStart(5, '0') + '-abc' + n + '.txt', made: F(n), id: TID(n) }, x || {});
let tp = draftTrashCheckPlan([tl(1, 5), tl(2, 20), tl(3, 60 * 24 * 4), tl(4, 30, { id: undefined }), tl(5, 30, { checked: 'gone' }), tl(6, 30, { file: undefined })], NOW);
check('plan: only a requested line (request file and id) ' + DRAFT_TRASH_CONFIRM_MIN + ' minutes old and under 3 days, not checked yet', tp.length === 1 && tp[0].file === tl(2, 20).file && tp[0].id === TID(2), tp);
let td = draftTrashCheckDecide([tl(1, 20), tl(2, 20), tl(3, 20), tl(4, 20)], { [tl(1, 20).file]: { status: 404 }, [tl(2, 20).file]: { status: 200, isDraft: false }, [tl(3, 20).file]: { status: 200, isDraft: true, folder: 'DR' }, [tl(4, 20).file]: { status: 500 } }, 'DR');
check('decide: 404 or not a draft = gone; a draft in Drafts = left; another answer = unknown', td.gone.length === 2 && td.left.length === 1 && td.left[0].file === tl(3, 20).file && td.unknown.length === 1 && td.unknown[0].file === tl(4, 20).file, td);
let td2 = draftTrashCheckDecide([tl(3, 20)], { [tl(3, 20).file]: { status: 200, isDraft: true, folder: 'DELETED' } }, 'DR');
check('decide: still isDraft but in another folder (moved to Deleted Items) = gone, no false alert (security review of PR 3642)', td2.gone.length === 1 && td2.left.length === 0, td2);
td2 = draftTrashCheckDecide([tl(3, 20)], { [tl(3, 20).file]: { status: 200, isDraft: true, folder: 'DR' } }, '');
check('decide: the Drafts folder id could not be read = unknown, never left', td2.left.length === 0 && td2.gone.length === 0 && td2.unknown.length === 1, td2);
let tu = [tl(4, 20)];
for (let i = 0; i < 3; i++) tu = draftTrashCheckNext(tu, { gone: [], left: [], unknown: [tl(4, 20)] }, false, 'T');
check('next: an unknown answer counts tries; after 3 it is checked unknown and not read again', tu[0].tries === 3 && tu[0].checked === 'unknown' && draftTrashCheckPlan(tu, NOW).length === 0, tu);
let tn = draftTrashCheckNext([tl(1, 20), tl(3, 20), tl(4, 20)], td, false, 'T');
check('next: gone marked even when no alert went out; left not marked when the alert failed (read again)', tn[0].checked === 'gone' && !tn[1].checked && !tn[2].checked, tn);
tn = draftTrashCheckNext([tl(3, 20)], td, true, 'T');
check('next: left marked once its alert went out', tn[0].checked === 'left' && tn[0].checked_at === 'T', tn);
check('text: the subject without RE:, keyboard only', /^טיוטה שביקשתי/.test(draftTrashLeftText([tl(3, 20)])) && !/RE:/.test(draftTrashLeftText([tl(3, 20)])) && /זרימה 8/.test(draftTrashLeftText([tl(3, 20)])) && draftTrashLeftText([]) === null);
const tworld = (st, msg) => {
  const calls = { graph: [], writes: 0 };
  const f = async (u, init) => {
    if (u.startsWith('https://sb.test/rest/v1/server_state?select=key,value')) return { ok: true, json: async () => [{ key: 'drafts_trashed', value: st.v }] };
    if (u.startsWith('https://sb.test/rest/v1/server_state')) {
      if (init && init.method === 'PATCH') { calls.writes++; st.v = JSON.parse(init.body).value; return { ok: true, json: async () => [{}] }; }
      return { ok: true, json: async () => [{ value: st.v, updated_at: '2026-12-14T00:00:00Z' }] };
    }
    if (u.startsWith('https://graph.microsoft.com/v1.0/me/mailFolders/drafts')) return st.noFolder ? { ok: false, status: 500 } : { ok: true, status: 200, json: async () => ({ id: 'DR' }) };
    if (u.startsWith('https://graph.microsoft.com/v1.0/me/messages/')) {
      calls.graph.push(decodeURIComponent(u));
      const r = msg[Object.keys(msg).find((k) => decodeURIComponent(u).includes(k))];
      if (!r) return { ok: false, status: 404 };
      return r === 500 || r === 403 ? { ok: false, status: r } : { ok: true, status: 200, json: async () => r };
    }
    return { ok: false, status: 599 };
  };
  globalThis.fetch = f;
  return { f, calls };
};
sent.length = 0;
let ts = { v: JSON.stringify([tl(1, 20), tl(2, 20), tl(3, 20)]) };
let tw = tworld(ts, { [TID(2)]: { isDraft: true, parentFolderId: 'DR' }, [TID(3)]: 500 });
res = await draftTrashCheckStep(env, NOW, { alert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
let tv = JSON.parse(ts.v);
check('step: one gone (404), one still a draft = one WhatsApp, one unknown (500) left for the next tick', res && res.gone === 1 && res.left === 1 && sent.length === 1 && /טיוטה שביקשתי/.test(sent[0].text) && sent[0].key === 'draft_trash_left_sent', { res, sent });
check('step: drafts_trashed marked gone and left; the unknown one counts a try, not marked', tv[0].checked === 'gone' && tv[1].checked === 'left' && !tv[2].checked && tv[2].tries === 1, tv);
check('step: the mailbox is asked by the id sent to flow 8, with its folder', tw.calls.graph.some((u) => u.includes('/me/messages/' + TID(2) + '?$select=isDraft,parentFolderId')), tw.calls.graph);
sent.length = 0;
tw = tworld(ts, { [TID(2)]: { isDraft: true, parentFolderId: 'DR' }, [TID(3)]: 500 });
res = await draftTrashCheckStep(env, NOW + 60000, { alert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
check('step again: the marked lines are not read again, no second message', sent.length === 0 && tw.calls.graph.length === 1 && tw.calls.graph[0].includes(TID(3)), { sent, g: tw.calls.graph });
ts = { v: JSON.stringify([tl(9, 20)]) };
tw = tworld(ts, { [TID(9)]: 403 });
sent.length = 0;
res = await draftTrashCheckStep(env, NOW, { alert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
check('step: 403 (the server may not read mail, as live on 18/12/2026) = marked no-mail-read after one read, no WhatsApp, not read again', res.noMailRead === 1 && sent.length === 0 && JSON.parse(ts.v)[0].checked === 'no-mail-read' && draftTrashCheckPlan(JSON.parse(ts.v), NOW).length === 0, { res, v: ts.v });
ts = { v: JSON.stringify([tl(8, 20)]) };
tw = tworld(ts, { [TID(8)]: { isDraft: true, parentFolderId: 'DELETED' } });
sent.length = 0;
res = await draftTrashCheckStep(env, NOW, { alert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
check('step: moved to Deleted Items (still isDraft, another folder) = gone, no WhatsApp', res.gone === 1 && sent.length === 0 && JSON.parse(ts.v)[0].checked === 'gone', { res, sent });
ts = { v: JSON.stringify([tl(8, 20)]), noFolder: true };
tw = tworld(ts, { [TID(8)]: { isDraft: true, parentFolderId: 'DR' } });
res = await draftTrashCheckStep(env, NOW, { alert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
check('step: the Drafts folder unreadable = unknown, no WhatsApp', res.unknown === 1 && sent.length === 0 && !JSON.parse(ts.v)[0].checked, { res, sent });
ts = { v: JSON.stringify([tl(7, 20)]) };
tw = tworld(ts, { [TID(7)]: { isDraft: true, parentFolderId: 'DR' } });
await draftTrashCheckStep(env, NOW, { alert: failAlert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
check('step: a send that failed is not marked left (the next tick tries again)', !JSON.parse(ts.v)[0].checked, ts.v);
tw = tworld(ts, { [TID(7)]: { isDraft: true, parentFolderId: 'DR' } });
res = await draftTrashCheckStep(env, Date.parse('2026-12-14T21:30:00Z'), { alert, fetch: tw.f, accessToken: async () => ({ token: 't' }) });
check('step at night: nothing read, nothing sent', res === null && tw.calls.graph.length === 0);
check('wa-morning part 3 calls draftTrashCheckStep with equipAlert', /inPart\(part, 3\) \? draftTrashCheckStep\(env, now\.getTime\(\), \{ alert: equipAlert \}\)/.test(wm));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
