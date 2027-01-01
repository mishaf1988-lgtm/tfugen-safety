// A QR poster per area for near-miss reports (01/01/2027). The link (?area=&an=) opens the
// form with the area filled in, only after the same entry as before: nobody gets in by scanning.
const path = require('path');
const fs = require('fs');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const SRC = path.resolve(__dirname, '../../index.html');
const ORIGIN = 'https://tapugan.test';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

async function open(browser, query, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (u.startsWith(ORIGIN + '/api/trustee-gate')) return r.fulfill({ contentType: 'application/json', body: '{"ok":true,"remember":true}' });
    if (u === ORIGIN + '/' || u.startsWith(ORIGIN + '/?')) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(SRC, 'utf8') });
    return r.abort();
  });
  if (init) await page.addInitScript(init);
  await page.goto(ORIGIN + '/' + query, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  return page;
}
const state = (page) => page.evaluate(() => {
  const m = document.getElementById('m-nm'), s = document.getElementById('nm-location-id');
  return { open: !!m && getComputedStyle(m).display !== 'none', loc: s ? s.value : null,
    text: s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent : '', area: document.getElementById('nm-area').value,
    url: location.search, login: getComputedStyle(document.getElementById('login')).display !== 'none' };
});
const NAME = '?emp=1&area=loc_7&an=' + encodeURIComponent('אולם טיגון');

(async () => {
  const browser = await pw.chromium.launch();

  let page = await open(browser, NAME, () => { try { localStorage.setItem('tfgn_emp_code', '1234'); } catch (e) {} });
  let s = await state(page);
  check('a phone that remembers the code lands on the form', s.open, s);
  check('with the area chosen and named', s.loc === 'loc_7' && s.text === 'אולם טיגון' && s.area === 'אולם טיגון', s);
  check('the area leaves the address bar, emp stays', s.url === '?emp=1', s.url);
  await page.context().close();

  page = await open(browser, NAME);
  s = await state(page);
  check('a new phone sees the entry screen and no form', s.login && !s.open, s);
  await page.click('#login-emp-btn');
  await page.fill('#emp-gate-code', '1234');
  await page.click('#emp-gate-btn');
  await page.waitForTimeout(1200);
  s = await state(page);
  check('after the code the form opens with the area', s.open && s.loc === 'loc_7', s);
  await page.context().close();

  page = await open(browser, '?emp=1&area=' + encodeURIComponent('x"><img src=1 onerror=alert(1)>') + '&an=a', () => { try { localStorage.setItem('tfgn_emp_code', '1234'); } catch (e) {} });
  s = await state(page);
  check('an id that is not an id opens nothing', !s.open, s);
  await page.context().close();

  page = await open(browser, '?emp=1&area=loc_9&an=' + encodeURIComponent('<img src=1 onerror="window.__x=1">'), () => { try { localStorage.setItem('tfgn_emp_code', '1234'); } catch (e) {} });
  s = await state(page);
  check('a name with markup stays text', s.open && s.text.startsWith('<img') && await page.evaluate(() => !window.__x), s);

  const out = await page.evaluate(() => {
    window.qrcode = () => { let t = ''; return { addData: (x) => { t = x; window.__qr = x; }, make() {}, getModuleCount: () => 2, isDark: () => true }; };
    DB.locations = [{ id: 'a1', name: 'מטבח <b>', level: 1 }, { id: 'a2', name: 'קו 1', level: 2, parent_id: 'a1' }];
    window._invalidateNameCache();
    let h = '';
    window.open = () => ({ document: { open() {}, close() {}, write(x) { h += x; } } });
    window._nmPosters();
    return { h, qr: window.__qr };
  });
  check('one page per top area', (out.h.match(/class="pg"/g) || []).length === 1, out.h.length);
  check('the area name is escaped on the poster', out.h.includes('מטבח &lt;b&gt;') && !out.h.includes('מטבח <b>'));
  check('the code points at the app with the area', out.qr && out.qr.startsWith(ORIGIN + '/?area=a1&an='), out.qr);
  await page.context().close();

  // The report must reach the server from a worker's phone: he may insert and nothing else.
  page = await open(browser, '?emp=1', () => { try { localStorage.setItem('tfgn_emp_code', '1234'); } catch (e) {} });
  const sent = await page.evaluate(async () => {
    const calls = [];
    let answer = () => ({ ok: true, status: 201 });
    window._sbAuth = () => Promise.resolve({ user: { is_anonymous: true } });
    window._fetchT = (u, o) => { calls.push({ u, prefer: o.headers.Prefer || '', method: o.method }); const a = answer(); return Promise.resolve({ ok: a.ok, status: a.status, json: async () => [], text: async () => a.body || '' }); };
    await _obSend({ op: 'ins', tbl: 'near_miss', row: { id: 'n1' } });
    answer = () => ({ ok: false, status: 409, body: '{"code":"23505"}' });
    let again = 'done'; try { await _obSend({ op: 'ins', tbl: 'near_miss', row: { id: 'n1' } }); } catch (e) { again = 'refused'; }
    answer = () => ({ ok: true, status: 201 });
    await _obSend({ op: 'ins', tbl: 'trustee_reports', row: { id: 't1' } });
    window._sbAuth = () => Promise.resolve({ user: { is_anonymous: false } });
    await _obSend({ op: 'ins', tbl: 'near_miss', row: { id: 'n2' } });
    return { calls, again };
  });
  check('a worker sends a plain insert, no upsert', sent.calls[0].prefer === 'return=minimal', sent.calls[0]);
  check('a retry of a report that already landed is done', sent.again === 'done', sent);
  check('the trustee report keeps its upsert', /merge-duplicates/.test(sent.calls[2].prefer), sent.calls[2]);
  check('a signed-in user keeps the upsert', /merge-duplicates/.test(sent.calls[3].prefer), sent.calls[3]);
  await page.context().close();

  await browser.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
