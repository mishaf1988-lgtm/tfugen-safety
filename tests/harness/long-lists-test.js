// 01/01/2027: long lists on the phone skip the cards that are off screen (content-visibility from the
// 16th row). Measured at 4x CPU slowdown: a switch to a 200-250 row screen went from 300-400 ms to 150.
// Checked: short lists untouched (the 04/05/2026 version blanked them), a deep row still renders and its
// button is reachable, and the task rows keep their separator line.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'he-IL' });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const fill = (n) => page.evaluate((n) => {
    const lg = document.getElementById('login'); if (lg) lg.style.display = 'none';
    const app = document.getElementById('app'); if (app) app.style.display = 'block';
    window._currentUser = { username: 'admin' }; _applyRoleGates();
    DB.tasks = Array.from({ length: n }, (_, i) => ({ id: 'T' + i, title: 'task ' + i, status: '\u05e4\u05ea\u05d5\u05d7', due: '2027-03-01' }));
    DB.emp = Array.from({ length: n }, (_, i) => ({ id: 'E' + i, n: 'name ' + i, dep: 'd' }));
  }, n);
  const state = (id, sel) => page.evaluate(([id, sel]) => {
    goPage(id);
    const rows = [...document.querySelectorAll('#pg-' + id + ' ' + sel)];
    return rows.map((r) => getComputedStyle(r).contentVisibility);
  }, [id, sel]);
  const deep = (id, sel, at) => page.evaluate(async ([id, sel, at]) => {
    const r = document.querySelectorAll('#pg-' + id + ' ' + sel)[at];
    // 'instant': the page scrolls smoothly (html{scroll-behavior:smooth}), and under load the row was still on
    // its way, under the top tabs, when a fixed wait ended (01/01/2027). The rows above it also take their real
    // height as they come in, so scroll again until the button is where the finger can reach it (up to 5 s).
    const b = r.querySelector('button');
    let bb, hit;
    for (const end = Date.now() + 5000; ;) {
      r.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 50)));
      bb = b && b.getBoundingClientRect();
      hit = b && document.elementFromPoint(bb.x + bb.width / 2, bb.y + bb.height / 2);
      if ((hit && r.contains(hit)) || Date.now() > end) break;
    }
    return { h: r.offsetHeight, text: r.innerText.trim().length, hit: !!(hit && r.contains(hit)), line: getComputedStyle(r, '::after').height };
  }, [id, sel, at]);

  for (const [id, sel] of [['tasks', '.tsk-row'], ['emp', 'tbody tr']]) {
    console.log('\n' + id);
    await fill(5);
    let s = await state(id, sel);
    check('5 rows: none is skipped', s.length >= 5 && s.every((v) => v === 'visible'), s);
    await fill(120);
    s = await state(id, sel);
    check('120 rows: the first 15 are always drawn', s.length >= 120 && s.slice(0, 15).every((v) => v === 'visible'), s.slice(0, 16));
    check('...and from the 16th on they are skipped while off screen', s.slice(15).every((v) => v === 'auto'), s.slice(14, 18));
    const d = await deep(id, sel, 100);
    check('row 101 renders when scrolled to, and its button is reachable', d.h > 40 && d.text > 0 && d.hit, d);
    if (id === 'tasks') check('the task row draws its separator inside the row', d.line === '1px', d);
  }
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
