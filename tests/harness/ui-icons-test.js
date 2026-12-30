// Uniform line icons instead of emoji in headings, the modules menu and the top bar
// (30/12/2026). Buttons with words keep their emoji (DECISIONS 13/10/2026), and the text
// of an element stays the same, so search and other code read it as before.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window._currentUser = { username: 'admin', role: 'admin' };
    _applyRoleGates(); goPage('tasks'); openModal('m-modules-sheet');
  });

  const shown = () => page.evaluate(() => {
    const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('');
    const bad = [];
    const els = [...document.querySelectorAll('.page-title,.modal-title,.card-title,.sheet-group-title,.sheet-btn .sic,button.bell')];
    els.forEach((el) => { if (/^\s*(\u{1F4CB}|\u2705|\u{1F3E0}|\u{1F514}|\u2B50|\u{1F9BA}|\u{1F527}|\u23F0)/u.test(own(el))) bad.push(el.outerHTML.slice(0, 90)); });
    return { n: document.querySelectorAll('.ui-ic svg').length, bad };
  });
  let s = await shown();
  check('icons were drawn', s.n > 40, s.n);
  check('no listed emoji is left visible in a title, a tile or the top bar', s.bad.length === 0, s.bad.slice(0, 4));

  const tile = await page.evaluate(() => {
    const t = document.querySelector('#m-modules-sheet .sheet-btn .sic');
    const svg = t.querySelector('svg').getBoundingClientRect();
    return { w: svg.width, hidden: getComputedStyle(t.querySelector('.ui-em')).display, text: t.textContent };
  });
  check('a menu tile shows the icon and hides the emoji', tile.w > 20 && tile.hidden === 'none', tile);
  check('its text is still the emoji', tile.text.codePointAt(0) > 0x2000, tile.text);

  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('#pg-tasks .page-title .ui-ic')).backgroundColor);
  check('the icon of a page title has no highlight behind it', bg === 'rgba(0, 0, 0, 0)', bg);

  const dyn = await page.evaluate(async () => {
    const d = document.createElement('div'); d.className = 'card-title'; d.textContent = '\u{1F4CA} x';
    document.body.appendChild(d);
    await new Promise((r) => setTimeout(r, 50));
    const first = d.querySelectorAll('svg').length;
    d.textContent = '\u{1F512} y';
    await new Promise((r) => setTimeout(r, 50));
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = '\u{1F4BE} save';
    document.body.appendChild(b);
    await new Promise((r) => setTimeout(r, 50));
    return { first, again: d.querySelectorAll('svg').length, button: b.querySelectorAll('svg').length };
  });
  check('a title rendered later gets its icon, also after its text is rewritten', dyn.first === 1 && dyn.again === 1, dyn);
  check('a button with words keeps its emoji', dyn.button === 0, dyn);
  // Text filter pairs: three lines that must get an icon, three that must stay as they are.
  const pairs = await page.evaluate(async () => {
    const run = async (lines) => {
      const els = lines.map((t) => { const d = document.createElement('div'); d.className = 'card-title'; d.textContent = t; document.body.appendChild(d); return d; });
      await new Promise((r) => setTimeout(r, 50));
      return els.map((d) => [d.querySelectorAll('svg').length, d.textContent]);
    };
    return { yes: await run(['\u{1F4CA} a', '  \u{1F512} b', '\u26A0\uFE0F c']), no: await run(['a \u{1F4CA}', '12 \u{1F512}', '\u{1F984} d']) };
  });
  check('a title that starts with a listed emoji gets an icon', pairs.yes.every((x) => x[0] === 1), pairs.yes);
  check('other titles stay as they are', pairs.no.every((x) => x[0] === 0), pairs.no);
  check('no page errors', errors.length === 0, errors.slice(0, 3));

  await browser.close();
  console.log(`\n  RESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
