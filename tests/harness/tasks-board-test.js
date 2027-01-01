// The tasks screen has a second view, columns by status, beside the list (01/01/2027).
// What matters: the list stays the default, every task sits in the column of its status,
// the buttons on a card move it, and on a phone nothing pushes the page sideways.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const TASKS = [
  { id: 't1', title: 'פתוחה', status: 'פתוח', priority: 'גבוה', assignee: 'דנה', due: '2020-01-01' },
  { id: 't2', title: 'בדרך', status: 'בהתקדמות', priority: 'רגיל' },
  { id: 't3', title: 'גמורה', status: 'הושלם', closed_date: '2026-12-01' },
  { id: 't4', title: 'מבוטלת', status: 'בוטל' },
];

(async () => {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate((tasks) => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window.sbIns = function () {}; window.sbUpd = function () {}; window.sdb = function () {}; window.addLog = function () {};
    window._currentUser = { username: 'admin' }; _isAdmin = true;
    DB.tasks = tasks; goPage('tasks');
  }, TASKS);
  const state = () => page.evaluate(() => ({
    board: getComputedStyle(document.getElementById('tsk-board')).display !== 'none',
    list: getComputedStyle(document.getElementById('tsk-list-card')).display !== 'none',
    rows: document.querySelectorAll('#tb-tasks-cards .tsk-row').length,
    cols: [...document.querySelectorAll('#tsk-board .tsk-col')].map((c) => c.getAttribute('data-col') + ':' + [...c.querySelectorAll('.tsk-t')].map((b) => b.textContent).join(',')),
    wide: document.documentElement.scrollWidth - window.innerWidth,
  }));

  let s = await state();
  check('the list is the default', s.list && !s.board && s.rows === 2, s);
  await page.click('#tsk-view-cols');
  s = await state();
  check('columns view shows each task under its status, cancelled left out', s.board && !s.list && s.rows === 0 && s.cols.join('|') === 'open:פתוחה|prog:בדרך|done:גמורה', s);
  check('the page itself does not scroll sideways on a phone', s.wide <= 0, s.wide);
  await page.click('#tsk-board .tsk-col[data-col="open"] [data-st="בהתקדמות"]');
  s = await state();
  check('"start" moves the card to in progress', s.cols[0] === 'open:' && /פתוחה/.test(s.cols[1]), s.cols);
  await page.click('#tsk-board .tsk-col[data-col="prog"] [data-tid="t2"][data-st="הושלם"]');
  const t2 = await page.evaluate(() => DB.tasks.find((t) => t.id === 't2'));
  check('"done" saves the status and a close date', t2.status === 'הושלם' && !!t2.closed_date, t2);
  await page.evaluate(() => tskFilter('done'));
  s = await state();
  check('the done tab leaves one column, with the cancelled one in it', s.cols.length === 1 && /^done:/.test(s.cols[0]) && /מבוטלת/.test(s.cols[0]), s.cols);
  await page.evaluate(() => { tskFilter('all'); window._tskViewMode = null; rTasks(); });
  s = await state();
  check('the chosen view is remembered', s.board && !s.list, s);
  await page.click('#tsk-view-list');
  s = await state();
  check('back to the list, done tasks stay out of "all"', s.list && !s.board && s.rows === 1, s);
  // Both exports used to hand over headings only: the rows are not in the table.
  const ex = await page.evaluate(async () => {
    let csv = null, xl = null;
    window._saveFile = (b) => { csv = b; };
    window.XLSX = { utils: { aoa_to_sheet: (r) => { xl = r; return {}; }, book_new: () => ({}), book_append_sheet: () => {} }, writeFile: () => {} };
    _exportCSV(); _expXlsx('tb-tasks');
    return { csv: csv ? await csv.text() : '', xl };
  });
  check('Excel gets a heading row and one row per task on screen', ex.xl && ex.xl.length === 2 && ex.xl[1][0] === 'פתוחה' && ex.xl[1][5] === 'בהתקדמות', ex.xl);
  check('CSV gets the same rows', /פתוחה,דנה,01\/01\/2020,גבוה/.test(ex.csv), ex.csv);
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
