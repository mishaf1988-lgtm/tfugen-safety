// The sign link in the app (29/11/2026, Michael on WhatsApp: "do it: sign link"): index.html#sign-tbt-<id> opens the
// draft's editor once the data is there, and saving a complete, signed draft from there offers to publish in the same
// save (svTbt send: publish, then the workers' link and QR). Cancel = saved as a draft. A published talk opens its card.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const pw = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const DRAFT = 'טיוטה', PUB = 'פורסמה';
const TALK = { id: 'vid-20261129-e04r', title: 'רענון שנתי למלגזנים', d: '2026-11-29', s: DRAFT, kind: 'annual', subjects: 'מלגזות', dur: '1', video_url: 'https://x/v.mp4' };

(async () => {
  const browser = await pw.chromium.launch();
  const run = async (talk, answer) => {
    const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'he-IL' })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.route('**/*', (r) => (r.request().url().startsWith('file://') ? r.continue() : r.abort()));
    await page.addInitScript(() => { window.__toasts = []; });
    await page.goto('file://' + path.resolve(HERE, '../../index.html') + '#sign-tbt-' + encodeURIComponent(talk.id), { waitUntil: 'load' });
    // the data arrives after the hash was read (as after login): the opener waits for it
    await page.evaluate((t) => {
      window.sdb = function () {}; window.addLog = function () {}; window.sbUpd = function () {};
      window.toast = function (m) { window.__toasts.push(m); };
      _currentUser = { username: 'admin', role: 'admin' };
      DB.toolbox_talks = [JSON.parse(JSON.stringify(t))];
    }, talk);
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => ({ open: !!g('m-tbt') && g('m-tbt').style.display !== 'none', sign: _tbtSignId, title: gv('tbt-title'), hash: location.hash, toasts: window.__toasts.slice() }));
    let saved = null;
    if (st.open) {
      saved = await page.evaluate((ans) => {
        g('tbt-trainer').value = 'מיכאל'; g('tbt-trainer-q').value = 'ממונה בטיחות';
        var e = g('tbt-eff-ok-f'); if (e) e.value = '1';
        _tbtSigDrawn = true;
        let asked = '', linked = null, put = null;
        window.confirm = (m) => { asked = m; return ans; };
        window._tbtSigUpload = function (id, cb) { cb('https://x/sig.png'); };
        window._svPut = function (tbl, r) { put = JSON.parse(JSON.stringify(r)); var a = DB[tbl]; for (var i = 0; i < a.length; i++) if (a[i].id === r.id) a[i] = r; };
        window._obIdle = function () { return Promise.resolve(); };
        window.tbtLink = function (id) { linked = id; return Promise.resolve('shown'); };
        svTbt();
        return new Promise((res) => setTimeout(() => res({ asked, linked, s: put && put.s, signId: _tbtSignId }), 200));
      }, answer);
    }
    await page.close();
    return { st, saved, errors };
  };

  console.log('\n1. a draft from the sign link, publish accepted');
  let r = await run(TALK, true);
  check('the editor opened on the draft, after the data arrived', r.st.open && r.st.sign === TALK.id && r.st.title === TALK.title, r.st);
  check('the hash is cleared (a reload does not reopen it)', r.st.hash === '', r.st.hash);
  check('saving asked to publish', /לפרסם/.test(r.saved && r.saved.asked || ''), r.saved);
  check('accepted: saved as published and the workers link + QR shown', r.saved && r.saved.s === PUB && r.saved.linked === TALK.id, r.saved);
  check('no page errors', !r.errors.length, r.errors);

  console.log('\n2. publish declined');
  r = await run(TALK, false);
  check('cancel: saved as a draft, no link', r.saved && r.saved.s === DRAFT && r.saved.linked === null, r.saved);

  console.log('\n3. already published');
  r = await run({ ...TALK, s: PUB }, true);
  check('a published talk does not open the editor', !r.st.open && r.st.sign === null, r.st);
  check('and says so', r.st.toasts.some((m) => /כבר פורסמה/.test(m)), r.st.toasts);

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
