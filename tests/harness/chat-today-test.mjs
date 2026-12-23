// The "today" tab of /chat (06/12/2026, Michael: "open an app in the morning, very simple, all my activity in one place").
// _today.js (the shared record server_state.waiting and the three areas), /api/chat?today=1 and ?act=1, and the page in a real Chromium.
import { createRequire } from 'module';
import { waitingAdd, waitingClose, todayBuild, checkId, checkClose, CHECKS_TODAY, WAITING_MAX, TAP_KINDS } from './_build/_today.mjs';
import { onRequest } from './_build/chat.mjs';
import { CHAT_PAGE } from './_build/chat-page.mjs';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const NOW = '2026-12-06T08:00:00.000Z', NOWMS = Date.parse(NOW), H = (n) => new Date(NOWMS - n * 3600000).toISOString(), F = (n) => new Date(NOWMS + n * 3600000).toISOString();

// ---- the pure part
let a = waitingAdd('[]', { agent: 'mail-filing', kind: 'decision', title: 'האם לתייק את טפסי הקליטה', ref: 'hr-1' }, NOW);
check('add: a line with an id, open', a.id && /^w-/.test(a.id) && a.list.length === 1 && a.list[0].state === 'open', a);
const a2 = waitingAdd(JSON.stringify(a.list), { agent: 'other-agent', kind: 'decision', title: 'כותרת אחרת לגמרי', ref: 'hr-1' }, NOW);
check('add: the same ref still open = the old line, no second one', a2.dup === true && a2.list.length === 1 && a2.id === a.id, a2);
check('add: a short title is refused', !!waitingAdd('[]', { agent: 'x1', kind: 'idea', title: 'קצר' }, NOW).error);
check('add: a bad kind is refused', !!waitingAdd('[]', { agent: 'x1', kind: 'delete-all', title: 'כותרת תקינה ארוכה' }, NOW).error);
check('add: a bad agent name is refused', !!waitingAdd('[]', { agent: 'X Y', kind: 'idea', title: 'כותרת תקינה ארוכה' }, NOW).error);
check('add: a long dash in the title becomes a plain one', !/[–—־]/.test(waitingAdd('[]', { agent: 'x1', kind: 'idea', title: 'אחד — שניים שלושה' }, NOW).list[0].title));
let big = '[]'; for (let i = 0; i < WAITING_MAX; i++) big = JSON.stringify(waitingAdd(big, { agent: 'x1', kind: 'idea', title: 'שורה מספר ' + i + ' ארוכה' }, NOW).list);
check('add: at the cap with every line open = refused, not dropped', !!waitingAdd(big, { agent: 'x1', kind: 'idea', title: 'עוד שורה אחת ארוכה' }, NOW).error);
const ia = waitingAdd('[]', { agent: 'x1', kind: 'idea', title: 'רעיון לבדיקה כלשהו' }, NOW);
check('close by a tap: an idea closes', !!waitingClose(JSON.stringify(ia.list), ia.id, 'done', NOW, 'michael').closed);
const ap = waitingAdd('[]', { agent: 'x1', kind: 'approval', title: 'לשלוח את המייל לספק' }, NOW), apRaw = JSON.stringify(ap.list);
check('close by a tap: an approval line is refused (chat only)', waitingClose(apRaw, ap.id, 'done', NOW, 'michael').error === 'chat only');
check('close by an agent: an approval line closes', !!waitingClose(apRaw, ap.id, 'done', NOW, 'x1').closed);
const idea = waitingAdd('[]', { agent: 'x1', kind: 'idea', title: 'רעיון לבדיקה כלשהו' }, NOW), ideaRaw = JSON.stringify(idea.list);
const c1 = waitingClose(ideaRaw, idea.id, 'dismissed', NOW, 'michael');
check('close by a tap: an idea closes as dismissed, with who and when', c1.closed && c1.closed.state === 'dismissed' && c1.closed.by === 'michael' && c1.closed.done_at === NOW, c1);
check('close twice: the second says already, writes nothing', waitingClose(JSON.stringify(c1.list), idea.id, 'done', NOW, 'michael').already === 'dismissed');
check('close: an unknown id is an error', !!waitingClose(ideaRaw, 'w-nope', 'done', NOW, 'michael').error);
check('the kinds a tap may close are not the approval', TAP_KINDS.indexOf('approval') < 0 && TAP_KINDS.length === 4, TAP_KINDS);

const waiting = JSON.stringify([{ id: 'w-1', at: H(5), agent: 'mail-filing', kind: 'decision', title: 'ישן יותר', state: 'open' }, { id: 'w-2', at: H(1), agent: 'x1', kind: 'approval', title: 'חדש יותר', state: 'open' }, { id: 'w-3', at: H(9), agent: 'x1', kind: 'idea', title: 'סגור', state: 'done' }]);
const proms = JSON.stringify([{ id: 'p-20261205020000-ab12', at: H(30), agent: 'dev', text: 'לבדוק את הצנרת', status: 'open', check_at: F(10) }, { id: 'p-20261206050000-cd34', at: H(3), agent: 'dev', text: 'רחוק', status: 'open', check_at: F(100) }, { id: 'p-20261206050001-ef56', at: H(3), agent: 'dev', text: 'סגורה', status: 'done', check_at: F(5) }]);
const rows = [{ agent: 'a1', at: H(5), ok: true, line: 'ישן' }, { agent: 'a1', at: H(1), ok: true, line: 'חדש' }, { agent: 'a2', at: H(2), ok: false, line: 'נכשל' }, { agent: 'a3', at: H(3), ok: true, line: 'תקין' }];
const t = todayBuild(waiting, proms, rows, NOWMS);
check('today: what waits = open lines and open promises, oldest first, closed ones left out', t.wait.map((x) => x.id).join() === 'p-20261205020000-ab12,w-1,p-20261206050000-cd34,w-2' && t.waitTotal === 4, t.wait.map((x) => x.id));
check('today: a promise and an idea may be tapped, an approval may not', t.wait.find((x) => x.id === 'p-20261205020000-ab12').tap === true && t.wait.find((x) => x.id === 'w-2').tap === false);
check('today: one line per agent, the newest report, the failed one first', t.agents.map((x) => x.agent + ':' + x.ok).join() === 'a2:false,a1:true,a3:true' && t.agents[1].line === 'חדש', t.agents);
check('today: next = an open promise with a check inside 48 hours only', t.next.length === 1 && t.next[0].id === 'p-20261205020000-ab12', t.next);
check('today: an empty record gives empty areas, not a crash', JSON.stringify(todayBuild(undefined, 'not json', null, NOWMS)) === JSON.stringify({ wait: [], waitTotal: 0, agents: [], next: [] }));

// ---- Michael's checks and the ideas order (23/12/2026)
const checks = JSON.stringify([{ t: 'לבדוק בטלפון שהמספר מופיע', since: '2026-12-01' }, { t: 'בדיקה שכבר בוצעה', since: '2026-12-01', done: 'done' }]);
const oldIdea = JSON.stringify([{ id: 'w-9', at: H(900), agent: 'x1', kind: 'idea', title: 'רעיון ישן מאוד', state: 'open' }, { id: 'w-8', at: H(1), agent: 'x1', kind: 'decision', title: 'החלטה חדשה', state: 'open' }]);
const tc = todayBuild(oldIdea, '[]', [], NOWMS, '[]', checks);
check('today: an open check joins, a done one does not, ideas come last', tc.wait.map((x) => x.kind).join() === 'check,decision,idea' && tc.wait[0].tap === true && tc.wait[0].id === checkId('לבדוק בטלפון שהמספר מופיע') && tc.waitTotal === 3, tc.wait);
check('today: at most CHECKS_TODAY checks', todayBuild('[]', '[]', [], NOWMS, '[]', Array.from({ length: CHECKS_TODAY + 3 }, (_, i) => ({ t: 'בדיקה מספר ' + i, since: '2026-12-01' }))).waitTotal === CHECKS_TODAY);
const cid = checkId('לבדוק בטלפון שהמספר מופיע'), cc = checkClose(checks, cid, 'done', NOW);
check('check close: marked done with the time', cc.closed && cc.list[0].done === 'done' && cc.list[0].done_at === NOW && checkClose(JSON.stringify(cc.list), cid, 'done', NOW).already === 'done', cc);
const dup = checkClose(JSON.stringify([{ t: 'אותה בדיקה' }, { t: 'אותה בדיקה' }]), checkId('אותה בדיקה'), 'done', NOW);
check('check close: two rows with the same text are both closed', dup.list.every((x) => x.done === 'done'), dup);
check('check close: an unknown id is an error', !!checkClose(checks, 'c-0000000', 'done', NOW).error);
check('check id passes the id filter shape', /^c-[0-9a-z-]{6,40}$/.test(checkId('a')), checkId('a'));

// ---- the API
const SB = 'https://sb.test';
const ENV = { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'svc', ALLOWED_ORIGINS: 'https://app.test' };
const store = { waiting: { value: ideaRaw, updated_at: '2026-12-06T07:00:00.000Z' }, promises: { value: proms, updated_at: '2026-12-06T07:00:00.000Z' } };
let reports = rows, logged = [], users = { 'good.t': { id: 'u1', email: 'admin@tfugen.local' }, 'other.t': { id: 'u2', email: 'someone@tapugan.co.il' } };
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, init) => {
  const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (url.startsWith(SB + '/auth/v1/user')) { const tk = ((init && init.headers && init.headers.Authorization) || '').replace('Bearer ', ''); return users[tk] ? json(users[tk]) : json({ msg: 'bad' }, 401); }
  if (url.startsWith(SB + '/rest/v1/app_users')) return json([{ role: 'admin', active: true }]);
  if (url.startsWith(SB + '/rest/v1/server_state') && m === 'GET') {
    const inm = url.match(/key=in\.\(([^)]*)\)/); if (inm) return json(inm[1].split(',').filter((k) => store[k]).map((k) => ({ key: k, value: store[k].value })));
    const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || ''); return json(store[k] ? [{ value: store[k].value, updated_at: store[k].updated_at }] : []);
  }
  if (url.startsWith(SB + '/rest/v1/server_state') && m === 'PATCH') { const k = decodeURIComponent(url.match(/key=eq\.([^&]*)/)[1]); const b = JSON.parse(init.body); store[k] = { value: b.value, updated_at: b.updated_at }; return json([{ key: k }]); }
  if (url.startsWith(SB + '/rest/v1/notifications_log') && m === 'GET') return json(reports.map((r) => ({ payload: r })));
  if (url.startsWith(SB + '/rest/v1/notifications_log') && m === 'POST') { logged.push(JSON.parse(init.body)[0]); return new Response('', { status: 201 }); }
  return json({ error: 'unexpected ' + url }, 599);
};
const req = (path, method, tok, body) => new Request('https://app.test' + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined });
const jwt = (aal) => 'h.' + Buffer.from(JSON.stringify({ aal })).toString('base64url') + '.s';
users[jwt('aal2')] = users['good.t']; users[jwt('aal1')] = users['good.t']; users['other.' + jwt('aal2')] = users['other.t'];
const ADM = jwt('aal2'), ADM1 = jwt('aal1');
const call = async (path, method, tok, body) => { const r = await onRequest({ request: req(path, method, tok, body), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
let r = await call('/api/chat?today=1', 'GET', ADM);
check('GET ?today=1: the three areas for the owner', r.s === 200 && r.j.ok && r.j.wait.length === 3 && r.j.agents.length === 3 && Array.isArray(r.j.next), r);
r = await call('/api/chat?today=1', 'GET', ADM1);
check('GET ?today=1 without the second factor: 401', r.s === 401, r);
r = await call('/api/chat?today=1', 'GET', null);
check('GET ?today=1 with no login: refused', r.s === 401 || r.s === 403, r);
r = await call('/api/chat?act=1', 'POST', ADM1, { id: idea.id, state: 'done' });
check('POST ?act=1 without the second factor: 401, the line stays open', r.s === 401 && JSON.parse(store.waiting.value)[0].state === 'open', r);
r = await call('/api/chat?act=1', 'POST', ADM, { id: 'zzz', state: 'done' });
check('POST ?act=1 with a bad id: 400', r.s === 400, r);
r = await call('/api/chat?act=1', 'POST', ADM, { id: idea.id, state: 'dismissed' });
const sv = JSON.parse(store.waiting.value)[0];
check('POST ?act=1: the idea is closed in the record, by michael', r.j && r.j.ok && sv.state === 'dismissed' && sv.by === 'michael', { r, sv });
check('POST ?act=1: a trail row today_act, not a chat line', logged.length === 1 && logged[0].event_type === 'today_act', logged);
r = await call('/api/chat?act=1', 'POST', ADM, { id: idea.id, state: 'done' });
check('POST ?act=1 again: already, nothing written twice', r.j.ok && r.j.already === true && logged.length === 1, r);
store.waiting = { value: apRaw, updated_at: '2026-12-06T07:00:00.000Z' };
r = await call('/api/chat?act=1', 'POST', ADM, { id: ap.id, state: 'done' });
check('POST ?act=1 on an approval line: 403 chat only, still open', r.s === 403 && JSON.parse(store.waiting.value)[0].state === 'open', r);
r = await call('/api/chat?act=1', 'POST', ADM, { id: 'p-20990101000000-zz99', state: 'done' });
check('POST ?act=1 on a promise that does not exist: 400, not already (retro 07/12/2026)', r.s === 400 && !(r.j && r.j.ok), r);
r = await call('/api/chat?act=1', 'POST', ADM, { id: 'p-20261205020000-ab12', state: 'done' });
const p1 = JSON.parse(store.promises.value).find((x) => x.id === 'p-20261205020000-ab12');
check('POST ?act=1 on a promise: closed, with a note, no WhatsApp call', r.j.ok && p1.status === 'done' && !!p1.note, { r, p1 });
// pairs (the id filter of ?act=1): three real ids pass the filter (an unknown one then gets 'no line'), three others are refused as 'bad id' and write nothing
{
  const before = JSON.stringify(store);
  globalThis.fetch = async (u, init) => { const url = String(u), json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (url.startsWith(SB + '/auth/v1/user')) return json({ id: 'u1', email: 'admin@tfugen.local' });
    if (url.startsWith(SB + '/rest/v1/app_users')) return json([{ role: 'admin', active: true }]);
    return json([], 200); };
  for (const id of ['w-20261206101153-e33v', 'p-20261122044648-sf75', 'w-1abc2d9', 'c-0hg2frc']) { const x = await call('/api/chat?act=1', 'POST', ADM, { id, state: 'done' }); check('id filter, must pass: ' + id, !(x.j && x.j.error === 'bad id'), x); }
  for (const id of ['x-123456789', 'w-12', 'w-../../etc/passwd']) { const x = await call('/api/chat?act=1', 'POST', ADM, { id, state: 'done' }); check('id filter, must be refused: ' + id, x.s === 400 && x.j.error === 'bad id', x); }
  check('the refused ids wrote nothing', JSON.stringify(store) === before);
}
{
  store.michael_checks = { value: checks, updated_at: '2026-12-06T07:00:00.000Z' };
  globalThis.fetch = async (u, init) => { const url = String(u), m = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (url.startsWith(SB + '/auth/v1/user')) return json({ id: 'u1', email: 'admin@tfugen.local' });
    if (url.startsWith(SB + '/rest/v1/app_users')) return json([{ role: 'admin', active: true }]);
    if (url.startsWith(SB + '/rest/v1/server_state') && m === 'GET') { const inm = url.match(/key=in\.\(([^)]*)\)/); if (inm) return json(inm[1].split(',').filter((k) => store[k]).map((k) => ({ key: k, value: store[k].value }))); const k = decodeURIComponent((url.match(/key=eq\.([^&]*)/) || [])[1] || ''); return json(store[k] ? [{ value: store[k].value, updated_at: store[k].updated_at }] : []); }
    if (url.startsWith(SB + '/rest/v1/server_state') && m === 'PATCH') { const k = decodeURIComponent(url.match(/key=eq\.([^&]*)/)[1]); store[k] = { value: JSON.parse(init.body).value, updated_at: new Date().toISOString() }; return json([{ key: k }]); }
    if (url.startsWith(SB + '/rest/v1/notifications_log') && m === 'GET') return json([]);
    return new Response('', { status: 201 }); };
  let x = await call('/api/chat?today=1', 'GET', ADM);
  check('GET ?today=1 reads michael_checks', x.j && x.j.wait.some((w) => w.id === cid), x.j);
  x = await call('/api/chat?act=1', 'POST', ADM, { id: cid, state: 'done' });
  check('POST ?act=1 on a check: marked done in michael_checks', x.j && x.j.ok && JSON.parse(store.michael_checks.value)[0].done === 'done', { x, v: store.michael_checks.value });
}
globalThis.fetch = realFetch;

// ---- the page, in a real Chromium
(async () => {
  const html = CHAT_PAGE.replace('__PLAYER__', 'window.tapSay=function(){}').replace('__SITE__', JSON.stringify({ supabaseUrl: 'https://sb.test', supabaseKey: 'k', loginDomain: 'x.test' }));
  const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 800 } });
  let today = { ok: true, wait: [{ id: 'w-1', kind: 'decision', title: 'רעיון <b>מסוכן</b> לבדיקה', src: 'x1', at: NOW, h: 5, tap: true }, { id: 'w-2', kind: 'approval', title: 'לשלוח מייל לספק', src: 'x1', at: NOW, h: 1, tap: false }], waitTotal: 2,
    agents: [{ agent: 'mail-filing', at: NOW, ok: false, line: 'תקוע' }, { agent: 'expiry', at: NOW, ok: true, line: 'הכול תקין' }], next: [{ id: 'p-20261205020000-ab12', title: 'בדיקת צנרת גז', at: F(10) }] };
  const acts = [];
  await p.route(/\/api\/chat(\?|$)/, (r) => { const u = r.request().url(), m = r.request().method();
    if (/today=1/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(today) });
    if (/act=1/.test(u)) { acts.push(JSON.parse(r.request().postData())); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) }); }
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(m === 'GET' ? { rows: [] } : { ok: true }) }); });
  await p.route('https://app.test/chat', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await p.addInitScript(() => localStorage.setItem('chat_sess', JSON.stringify({ a: 't', r: 'r', x: Date.now() + 3600e3 })));
  await p.goto('https://app.test/chat');
  await p.waitForSelector('#wl .w');
  check('opens on the today tab, the chat log is hidden', await p.$eval('#today', (e) => !e.classList.contains('hide')) && await p.$eval('#log', (e) => e.classList.contains('hide')));
  check('three areas with their lines: 2 waiting, 2 agents, 1 next', (await p.$$('#wl .w')).length === 2 && (await p.$$('#al .ag')).length === 2 && (await p.$$('#nl .ag')).length === 1);
  check('a title from an agent is text, not markup (no <b> element made)', (await p.$$('#wl b')).length === 0 && /<b>/.test(await p.$eval('#wl .w .ti', (e) => e.textContent)));
  check('a failed agent is marked red', await p.$eval('#al .ag.bad b', (e) => e.textContent) === 'mail-filing');
  check('a tappable line has done and not-relevant; an approval line has neither, only open in chat', (await p.$$('#wl .w:nth-child(1) .ac button')).length === 3 && (await p.$$('#wl .w:nth-child(2) .ac button')).length === 1);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check('no sideways scroll at phone width', wide);
  await p.click('#wl .w:nth-child(1) .ac .go');
  await p.waitForFunction(() => document.querySelectorAll('#wl .w').length === 1);
  check('a tap on done sends the id and the state, and the line leaves', acts.length === 1 && acts[0].id === 'w-1' && acts[0].state === 'done', acts);
  await p.click('#wl .w .ac button');
  check('open in chat: the chat tab, the box holds the subject', await p.$eval('#log', (e) => !e.classList.contains('hide')) && /לשלוח מייל לספק/.test(await p.$eval('#x', (e) => e.value)));
  await p.click('#tt');
  today = { ok: true, wait: [{ id: 'w-3', kind: 'decision', title: 'החלטה', src: 'x1', at: NOW, h: 1, tap: true }, { id: 'w-4', kind: 'idea', title: 'רעיון ראשון', src: 'x1', at: NOW, h: 1, tap: true }, { id: 'w-5', kind: 'idea', title: 'רעיון שני', src: 'x1', at: NOW, h: 1, tap: true }], waitTotal: 3, agents: [], next: [] };
  await p.click('#rf'); await p.waitForSelector('#wl details.ids');
  check('ideas are folded into one line', (await p.$eval('#wl details.ids summary', (e) => e.textContent)) === '2 רעיונות מחכים' && !(await p.isVisible('#wl details.ids .w')) && (await p.isVisible('#wl > .w')));
  await p.click('#wl details.ids summary'); await p.click('#rf'); await p.waitForTimeout(300);
  check('an open ideas fold stays open after a refresh', await p.$eval('#wl details.ids', (e) => e.open));
  check('the today tab comes back with its tab button on', await p.$eval('#today', (e) => !e.classList.contains('hide')) && await p.$eval('#tt', (e) => e.classList.contains('on')));
  today = { ok: true, wait: [], waitTotal: 0, agents: [], next: [] };
  await p.click('#rf'); await p.waitForFunction(() => /אין כרגע מה שמחכה לך/.test(document.getElementById('wl').textContent));
  check('nothing waiting: a calm line, not an empty screen', true);
  await b.close();
  console.log(`\nchat-today-test: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('HARNESS ERROR: ' + (e && e.stack || e)); process.exit(1); });

// 22/12/2026 (security review): bidi and zero-width characters are stripped from a waiting title
{
  const r = waitingAdd('[]', { agent: 'test-agent', kind: 'idea', title: 'abc\u202edef\u200bghi jkl' }, NOW);
  // pairs (retro 28/10/2026 d): 3 titles that must lose a hidden character, 3 that must stay as they are
  const strip = ['\u05e9\u05dc\u05d5\u05dd\u202e \u05d1\u05d3\u05d9\u05e7\u05d4', 'hello\u200bworld ok', 'x\u2066yz abc\u2069'];
  const keep = ['\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc \u05d9\u05d5\u05e1\u05d9 \u05e9\u05d8\u05e8\u05df', 'plain title here', 'date 22/12/2026 ok'];
  for (const t of strip) { const q = waitingAdd('[]', { agent: 'test-agent', kind: 'idea', title: t }, NOW); check('hidden character removed: ' + JSON.stringify(t), !q.error && !/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(q.list[0].title), JSON.stringify(q)); }
  for (const t of keep) { const q = waitingAdd('[]', { agent: 'test-agent', kind: 'idea', title: t }, NOW); check('normal title unchanged: ' + t, !q.error && q.list[0].title === t, JSON.stringify(q)); }
  check('a waiting title loses bidi and zero-width characters', !r.error && r.list[0].title === 'abcdefghi jkl', JSON.stringify(r));
}
