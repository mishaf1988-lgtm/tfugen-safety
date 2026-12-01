// A visible message when a required field is empty on the new-worker form (01/12/2026, Michael: "the new-worker
// form does not work, it does not respond to the buttons"). The page relied on the browser's own required-field
// bubble, which some phones (in-app browsers) never show: the press looked dead. Now the page checks the fields
// itself, shows a red message above the button, outlines and scrolls to the first empty field, and sends nothing.
import { createRequire } from 'module';
import { onRequest, makePermToken, makeCodeCookie } from './_build/talk.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', GEMINI_API_KEY: 'g' };
const T = { id: 'ind1', d: '2026-10-11', title: 'הוראות כניסה', body: 'כללי', s: 'פורסמה', kind: 'induction', link_v: 0, quiz: [{ q: 'שאלה', a: ['א', 'ב'], c: 1 }] };
let posts = 0;
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json([T]);
  if (u.startsWith(SB + '/rest/v1/emp')) return m === 'PATCH' ? new Response(null, { status: 204 }) : json([]);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) { if (m === 'POST') posts++; return m === 'POST' ? new Response(null, { status: 201 }) : json([]); }
  if (u.startsWith(SB + '/storage/v1/object/')) return json({ Key: 'x' });
  if (u.startsWith(SB + '/rest/v1/server_state')) return json([{ value: '246810' }]);
  return json({}, 404);
};
const tok = await makePermToken(ENV, 'ind1', 0);
const cookie = 'tsind=' + (await makeCodeCookie(ENV, 'ind1', '246810'));
const browser = await pw.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
await ctx.route('https://tapugan-safety.pages.dev/**', async (route) => {
  const q = route.request();
  const r = await onRequest({ request: new Request(q.url(), { method: q.method(), headers: { ...q.headers(), cookie }, body: q.method() === 'POST' ? q.postDataBuffer() : undefined }), env: ENV, waitUntil: () => {} });
  try { await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) }); } catch (e) { /* closed */ }
});
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
await pg.goto('https://tapugan-safety.pages.dev/api/talk?k=' + encodeURIComponent(tok), { waitUntil: 'load' });

console.log('\n1. an empty form: a visible message, nothing sent');
await pg.locator('#go').scrollIntoViewIfNeeded();
await pg.locator('#go').tap();
await pg.waitForTimeout(300);
check('the red message is shown', await pg.locator('#ferr').isVisible());
check('the message has text', (await pg.locator('#ferr').innerText()).trim().length > 10);
check('the first empty field is outlined and focused', await pg.evaluate(() => { const a = document.activeElement; return !!a && a.id === 'oname' && a.style.outline.indexOf('220, 38, 38') >= 0; }));
check('nothing was sent', posts === 0, posts);
check('the button was not left disabled', !(await pg.locator('#go').isDisabled()));

console.log('\n2. a typed character clears the message');
await pg.fill('#oname', 'דני חדש');
check('the message is gone after typing', !(await pg.locator('#ferr').isVisible()));

console.log('\n3. only the radio and the tick are missing: it points at them');
await pg.fill('#oid', '7777777'); await pg.fill('#ino', '55');
await pg.selectOption('#idep', (await pg.$$eval('#idep option', (o) => o.map((x) => x.value))).find((v) => v));
await pg.fill('#iph', '0501234567'); await pg.fill('#ijob', 'מפעיל');
await pg.locator('#go').scrollIntoViewIfNeeded(); await pg.locator('#go').tap(); await pg.waitForTimeout(300);
check('the message shows again for the equipment choice', await pg.locator('#ferr').isVisible());
check('still nothing sent', posts === 0, posts);

console.log('\n4. everything filled: it goes');
await pg.locator('input[name=eqc][value=no]').check();
await pg.locator('input[name=ok]').check();
const b = await pg.locator('#pad').boundingBox();
await pg.locator('#pad').scrollIntoViewIfNeeded();
const b2 = await pg.locator('#pad').boundingBox();
await pg.mouse.move(b2.x + 20, b2.y + 40); await pg.mouse.down(); await pg.mouse.move(b2.x + 120, b2.y + 100, { steps: 8 }); await pg.mouse.up();
const nav = pg.waitForNavigation({ timeout: 8000 }).catch(() => null);
await pg.locator('#go').tap(); await nav;
check('one signature was saved', posts === 1, posts);
check('the thank-you page', (await pg.title()).indexOf('דני') >= 0, await pg.title());
check('no script errors', errs.length === 0, errs);
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
