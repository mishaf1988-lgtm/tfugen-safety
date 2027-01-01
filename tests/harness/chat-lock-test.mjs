// 01/01/2027: /chat locks by the app's idle setting, and the app's lock drops the chat tokens (index.html _lockChat).
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { CHAT_PAGE } from './_build/chat-page.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

const html = CHAT_PAGE.replace('__PLAYER__', 'window.tapSay=function(){}').replace('__SITE__', JSON.stringify({ supabaseUrl: 'https://sb.test', supabaseKey: 'k', loginDomain: 'x.test' }));
const b = await pw.chromium.launch();
async function open(seenAgoMin, lockMin) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }), p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', (r) => r.fulfill({ contentType: 'application/json', body: '{"ok":true,"messages":[]}' }));
  await p.route('https://app.test/chat', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await p.goto('https://app.test/blank');
  await p.evaluate(([ago, lm]) => {
    localStorage.setItem('chat_sess', JSON.stringify({ a: 't', r: 'r', x: Date.now() + 3600e3 }));
    if (ago !== null) localStorage.setItem('chat_seen', String(Date.now() - ago * 60000));
    if (lm !== null) localStorage.setItem('tfgn_app_prefs', JSON.stringify({ lockMin: lm }));
  }, [seenAgoMin, lockMin]);
  await p.goto('https://app.test/chat');
  await p.waitForTimeout(300);
  p.errors = errors;
  return p;
}
const state = (p) => p.evaluate(() => ({ sess: !!localStorage.getItem('chat_sess'), login: !document.getElementById('login').classList.contains('hide') }));
for (const [label, ago, lm, locked] of [
  ['31 minutes idle, default: the login screen', 31, null, true],
  ['10 minutes idle, default: stays in', 10, null, false],
  ['never lock: stays in after a day', 1500, 0, false],
  ['every open: asks at load', 0, -1, true],
  ['no stamp yet (first load after this ships): stays in', null, null, false],
]) {
  const p = await open(ago, lm); const s = await state(p);
  check(label, s.sess === !locked && s.login === locked && !p.errors.length, { s, e: p.errors });
  await p.context().close();
}
{ // a page left open past the time: the next tap locks
  const p = await open(1, null);
  await p.evaluate(() => localStorage.setItem('chat_seen', String(Date.now() - 45 * 60000)));
  await p.mouse.click(5, 5); await p.waitForTimeout(600);
  const s = await state(p); check('a tap after the idle time locks', !s.sess && s.login, s);
  await p.context().close();
}
{ // the app drops the tokens from another tab
  const p = await open(1, null);
  const other = await p.context().newPage();
  await other.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<p>x</p>' }));
  await other.goto('https://app.test/other');
  await other.evaluate(() => localStorage.removeItem('chat_sess'));
  await p.waitForTimeout(800);
  const s = await state(p); check('tokens removed by the app: the open chat goes to the login screen', s.login, s);
  await p.context().close();
}
for (const [label, ago, lm, locked] of [
  ['a stamp from the future (the clock moved back): the login screen', -600, null, true],
]) { const p = await open(ago, lm), s = await state(p); check(label, s.sess === !locked && s.login === locked, s); await p.context().close(); }
{ // every open: reading without a touch is not leaving
  const p = await open(null, -1);
  await p.evaluate(() => { localStorage.setItem('chat_sess', JSON.stringify({ a: 't', r: 'r', x: Date.now() + 3600e3 })); localStorage.setItem('chat_seen', String(Date.now() - 5 * 60000)); });
  await p.mouse.click(5, 5); await p.waitForTimeout(500);
  check('every open: a tap on a page left open does not lock', (await state(p)).sess);
  await p.context().close();
}
{ // signing in stamps the time, so leaving right away and coming back later still asks
  const ctx = await b.newContext(), p = await ctx.newPage();
  await p.route('**/*', (r) => r.fulfill({ contentType: 'application/json', body: r.request().url().includes('/auth/v1/token') ? '{"access_token":"t","refresh_token":"r","expires_in":3600,"user":{"factors":[]}}' : '{"ok":true,"messages":[]}' }));
  await p.route('https://app.test/chat', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await p.addInitScript(() => { window.turnstile = { render: (el, o) => { setTimeout(() => o.callback('tok'), 0); return 1; }, remove: () => {} }; });
  await p.goto('https://app.test/chat');
  await p.fill('#u', 'admin'); await p.fill('#p', 'pw'); await p.click('#go'); await p.waitForTimeout(600);
  check('after sign-in the time is stamped', await p.evaluate(() => !!localStorage.getItem('chat_sess') && !!localStorage.getItem('chat_seen')));
  await ctx.close();
}
{ // the app side: the real _lockChat
  const src = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const fn = src.slice(src.indexOf('function _lockChat(){'), src.indexOf('window._lockNow=function(){'));
  const run = (seenAgo, min) => { const m = { chat_sess: 'x' }; if (seenAgo !== null) m.chat_seen = String(Date.now() - seenAgo * 60000);
    const ls = { getItem: (k) => (k in m ? m[k] : null), removeItem: (k) => { delete m[k]; } };
    new Function('localStorage', '_lockMinutes', fn + ';_lockChat();')(ls, () => min); return 'chat_sess' in m; };
  check('app lock: an unused chat is signed out', run(null, 30) === false && run(45, 30) === false);
  check('app lock: a chat used 5 minutes ago stays', run(5, 30) === true);
  check('app lock, every open: the chat is signed out', run(0, -1) === false);
  check('both lock paths of the app call it', (src.match(/_lockChat\(\)/g) || []).length === 3);
}
await b.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
