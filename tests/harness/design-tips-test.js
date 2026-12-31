// The design tips pass of 31/12/2026: one loading skeleton, no coloured side stripe on screen,
// line icons on icon-only buttons (a button with words keeps its emoji, 13/10/2026), and a fill
// colour on a status only when it is an exception.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.route(/^https?:/, (r) => r.abort());
  await page.goto(HTML);
  await page.waitForTimeout(600);
  const r = await page.evaluate(async () => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window._currentUser = { username: 'admin' }; _isAdmin = true;
    const box = document.createElement('div');
    box.innerHTML = '<button id="t-i">\ud83d\uddd1\ufe0f</button><button id="t-w">\ud83d\uddd1\ufe0f \u05de\u05d7\u05e7</button><span class="sk" id="t-sk">\u05d8\u05d5\u05e2\u05df...</span><div class="alert al-r" id="t-al">x</div>' + sb('\u05e4\u05ea\u05d5\u05d7') + sb('\u05e1\u05d2\u05d5\u05e8') + sb('\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3');
    document.body.appendChild(box);
    DB.docs = []; goPage('docs'); rDocs(); goPage('agents');
    await new Promise((res) => setTimeout(res, 100));
    const i = document.getElementById('t-i'), w = document.getElementById('t-w'), sk = document.getElementById('t-sk'), al = getComputedStyle(document.getElementById('t-al'));
    return {
      icon: !!i.querySelector('svg'), name: i.getAttribute('aria-label'), text: i.textContent, word: !!w.querySelector('svg'),
      skSize: getComputedStyle(sk).fontSize, skBar: getComputedStyle(sk, '::before').height, skText: sk.textContent,
      al: [al.borderLeftWidth, al.borderRightWidth],
      badges: Array.from(box.querySelectorAll('.b')).map((b) => b.className),
      empty: !!document.querySelector('#tb-docs .et-ic svg'),
      agentsBlue: document.querySelectorAll('#agents-cards .btn-p, #agents-cards button[style]').length,
      agentsInPage: !!document.querySelector('#pg-agents #agents-cards') && !!document.querySelector('#pg-agents #dash-ai-today-card'),
    };
  });
  check('a button that is one emoji gets a line icon and a name', r.icon && r.name === '\u05de\u05d7\u05e7' && r.text === '\ud83d\uddd1\ufe0f', r);
  check('a button with words keeps its emoji', r.word === false);
  check('loading shows a skeleton and keeps the text for readers', r.skSize === '0px' && r.skBar === '12px' && r.skText.indexOf('\u05d8\u05d5\u05e2\u05df') === 0, r);
  check('an alert has an even border, no side stripe', r.al[0] === r.al[1], r.al);
  check('open is amber, closed is plain, expired stays red', r.badges.join() === 'b bY,b bN,b bR', r.badges);
  check('the empty state draws a line icon', r.empty);
  check('tool cards have no filled or coloured buttons, and the page keeps its sections', r.agentsBlue === 0 && r.agentsInPage, r);
  const r2 = await page.evaluate(async () => {
    const light = (e) => { const c = getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number); return c[0] > 200 && c[1] > 200 && c[2] > 200; };
    const filled = (id) => Array.from(document.querySelectorAll('#pg-' + id + ' .btn, #pg-' + id + ' .et-cta')).filter((e) => e.offsetParent && !light(e)).length;
    DB.docs = []; goPage('docs'); rDocs(); const docs = filled('docs');
    goPage('loc'); const loc = filled('loc');
    goPage('tasks'); const tasks = filled('tasks');
    goPage('agents'); await new Promise((res) => setTimeout(res, 100));
    const words = Array.from(document.querySelectorAll('#pg-agents button, #pg-agents .page-title, #pg-agents .card-title')).map((e) => e.textContent).filter((s) => /\bAI\b/.test(s) && !/Suggest/.test(s));
    return { docs, loc, tasks, words, ic: document.querySelectorAll('#agents-cards .emi .ui-ic').length };
  });
  check('one filled button on an empty list, and on the task screen', r2.docs === 1 && r2.loc === 1 && r2.tasks === 1, r2);
  check('the tools screen says no "AI" on headings and buttons, and draws line icons', r2.words.length === 0 && r2.ic >= 5, r2);
  check('no page errors', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
