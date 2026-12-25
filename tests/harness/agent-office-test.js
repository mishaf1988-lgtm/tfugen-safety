// The agents' office page (project-files/agent-office-page.txt), with the db snapshots the platform
// really delivers: frozen, data() frozen too. 18/10/2026: the page wrote x.id onto data(), the write
// failed silently, every desk was "desk-undefined", a click opened every desk and no agent link showed
// (lesson 115). The fake db below freezes like the real one, so that bug fails here.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const fs = require('fs');

const SRC = require('./lib/internal.mjs').internalPath('project-files/agent-office-page.txt') /* INTERNAL_DIR, 25/12/2026 */;
let passed = 0, failed = 0;
const check = (label, cond, detail) => {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); }
};

const FAKE = `
window.claude = { use: (name) => Promise.resolve(name !== 'db' ? null : {
  collection: (n) => ({ onSnapshot: (fn) => { setTimeout(() => fn(Object.freeze({ docs: (n === 'chat' ? [
    ['c1', { from: 'worker', worker: 'W2', at: '2026-10-21T06:00:00Z', text: 'word '.repeat(80) + 'END' }],
    ['c2', { from: 'handoff', by: 'W1', worker: 'W2', status: 'wait', at: '2026-10-21T06:01:00Z', text: 't' }],
  ] : [
    ['trig_A1', { name: 'one', worker: 'W1', order: 1, cost: 'S (Sonnet 5.5): \u05db-1.3$ \u05dc\u05d9\u05d5\u05dd' , status: 'done', last_run: '2026-10-17T19:44:49Z' }],
    ['trig_B2', { name: 'two', worker: 'W1', order: 2, cost: 'S (Sonnet 5.5): \u05db-1.3$ \u05dc\u05d9\u05d5\u05dd' , status: 'done', waiting: 'x' }],
    ['trig_C3', { name: 'three', worker: 'W2', status: 'fail', waiting: 'long '.repeat(60) }],
  ]).map(([id, body]) => { const b = Object.freeze(body); return Object.freeze({ id, exists: true, data: () => b }); }) })), 0); return () => {}; } }),
  doc: () => ({ onSnapshot: () => () => {} }),
}) };`;

(async () => {
  const html = fs.readFileSync(SRC, 'utf8').replace('<script>', '<script>' + FAKE + '</script><script>');
  const browser = await pw.chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForSelector('button.desk');
  // 18/10/2026: one desk per worker (a working session), its tasks listed on it.
  const desks = await page.$$eval('button.desk', (bs) => bs.map((b) => [b.getAttribute('data-worker'), b.querySelectorAll('.tasks li').length]));
  check('one desk per worker, each listing its tasks', JSON.stringify(desks.sort()) === JSON.stringify([['W1', 2], ['W2', 1]]), desks);
  await page.click('button.desk[data-worker="W1"]');
  // 18/10/2026: a click docks the chat of that worker under the office; the office stays visible.
  const dock = await page.$eval('#dock', (d) => ({ hidden: d.hidden, title: (d.querySelector('b') || {}).textContent || '' }));
  check('a click docks the chat of one worker under the office', !dock.hidden && /W1/.test(dock.title), dock);
  check('the office stays visible with the chat open', (await page.$$eval('button.desk', (bs) => bs.filter((b) => b.getBoundingClientRect().height > 20).length)) === 2);
  check('no detail card until "details" is pressed', (await page.$$eval('.detail', (ds) => ds.length)) === 0);
  await page.click('#dock .hd button');
  const open = await page.$$eval('.detail', (ds) => ds.length);
  check('"details" opens one worker, not all of them', open === 1, open);
  const hrefs = await page.$$eval('.detail .go', (as) => as.map((a) => a.href));
  check('the open worker links each task to its own agent page (ids from frozen snapshots)', JSON.stringify(hrefs) === JSON.stringify(['https://claude.ai/code/routines/trig_A1', 'https://claude.ai/code/routines/trig_B2']), hrefs);
  check('no page errors', errors.length === 0, errors);
  // 20/10/2026 (Michael, phone: "can't see well on the phone"; "do it: a list, a row per worker"): on a phone
  // each desk is a row with the lamp, the name in large type, the next run, no scene, and the page scrolls.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phone.setContent(html, { waitUntil: 'load' });
  await phone.waitForSelector('button.desk');
  const rows = await phone.$$eval('button.desk', (bs) => bs.map((b) => { const r = b.getBoundingClientRect(), nm = b.querySelector('.nm');
    return { w: Math.round(r.width), nm: parseFloat(getComputedStyle(nm).fontSize), scene: getComputedStyle(b.querySelector('.scene')).display, lamp: getComputedStyle(b, '::before').backgroundColor }; }));
  check('phone: one full-width row per worker, name in 16px, no scene, a coloured lamp', rows.length === 2 && rows.every((r) => r.w > 330 && r.nm >= 16 && r.scene === 'none' && r.lamp !== 'rgba(0, 0, 0, 0)'), rows);
  check('phone: the page scrolls instead of squeezing', await phone.evaluate(() => getComputedStyle(document.body).overflow !== 'hidden'));
  // 21/10/2026 (Michael's phone screenshot): what waits is one line per item, a handoff says what it is,
  // a tap opens the worker of the item tapped, and a long answer is cut at a word with "...".
  await phone.waitForSelector('#inbox .it');
  const its = await phone.$$eval('#inbox .it', (xs) => xs.map((x) => ({ top: Math.round(x.getBoundingClientRect().top), t: x.textContent })));
  check('phone: what waits, one line per item', its.length === 3 && new Set(its.map((x) => x.top)).size === 3, its);
  check('phone: a handoff says who handed to whom', its.some((x) => /^\u05d4\u05e2\u05d1\u05e8\u05d4 \u05deW1 \u05dcW2: /.test(x.t)), its.map((x) => x.t));
  const say = await phone.$eval('button.desk[data-worker="W2"] .say', (x) => x.textContent);
  check('phone: a long answer is cut at a word, with "..."', /word\.\.\.$/.test(say) && say.length > 150 && say.length <= 224, say);
  if (process.env.SHOT) await phone.screenshot({ path: process.env.SHOT, fullPage: true });
  await phone.click('#inbox .it[data-i="1"]');
  const opened = await phone.$eval('.detail', (d) => d.getAttribute('aria-label')).catch(() => null);
  check('phone: a tap on an item opens that worker', opened === 'W2', opened);
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desk.setContent(html, { waitUntil: 'load' });
  await desk.waitForSelector('button.desk');
  check('computer: the one-screen office with scenes stays', await desk.$eval('button.desk .scene', (sv) => getComputedStyle(sv).display !== 'none'));
  // 07/11/2026: the org chart read the model number (Sonnet 5.5) as the cost and summed it per task of one session.
  const orgErr = []; desk.on('pageerror', (e) => orgErr.push(e.message)); await desk.click('#vorg'); await desk.waitForSelector('.org .node');
  const orgN = await desk.$$eval('.org .node .t .n', (ns) => ns.map((n) => n.textContent));
  check('org chart: a worker cost is "N$ per day" once per session, not the model number summed', orgN.some((t) => /\u05db-1\.3 \u05d3\u05d5\u05dc\u05e8 \u05dc\u05d9\u05d5\u05dd/.test(t)) && !orgN.some((t) => /5\.5|2\.6|11/.test(t)), orgN);
  check('org chart: no assistant tasks still draws the chart (no page error)', orgErr.length === 0, orgErr);
  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
