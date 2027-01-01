// Phone sweep (01/01/2027, Michael asked for every screen at iPhone width): at 390px no field is
// small enough for iOS to zoom on focus, the Excel import close button is a real touch target,
// and the two page titles that read backwards stay in Hebrew order.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(500);
  const small = await page.evaluate(() => [].slice.call(document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]):not([type=file]),select,textarea'))
    .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.id || el.name || el.tagName));
  check('every field is at least 16px on a phone', !small.length, small);
  const x = await page.evaluate(() => { const m = document.getElementById('m-xl'); m.style.display = 'block'; const r = m.querySelector('button[aria-label]').getBoundingClientRect(); return [r.width, r.height]; });
  check('Excel import close button is at least 44px', x[0] >= 44 && x[1] >= 44, x);
  const titles = await page.evaluate(() => ['pg-nm', 'pg-users'].map((id) => document.querySelector('#' + id + ' .page-title').textContent.replace(/[^\u0590-\u05ff ]/g, '').trim()));
  check('near miss title reads "diwuchei kim\'at"', titles[0].indexOf('\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05db\u05de\u05e2\u05d8') === 0, titles[0]);
  check('users title starts with "nihul"', titles[1].indexOf('\u05e0\u05d9\u05d4\u05d5\u05dc \u05de\u05e9\u05ea\u05de\u05e9\u05d9\u05dd') === 0, titles[1]);
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
