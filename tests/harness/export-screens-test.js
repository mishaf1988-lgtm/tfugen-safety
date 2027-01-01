// Every screen's Excel / CSV file (01/01/2027): all rows, full text where the screen cuts it, no button
// columns, words not glued, right-to-left sheet; and the window of an existing record says "edit".
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const LONG = 'מעקה בטיחות חסר בקצה משטח העמסה ליד שער שלוש, נדרש להתקין מעקה קבוע בגובה תקני לפני המשך העבודה באזור';

(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ locale: 'he-IL' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate((LONG) => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window.sbIns = window.sbUpd = window.sdb = window.addLog = function () {};
    window._currentUser = { username: 'admin' }; _isAdmin = true;
    window.__t = []; window.toast = (m) => window.__t.push(String(m));
    window.__saved = null; window._saveFile = (blob, name) => { window.__saved = { blob, name }; };
    window.XLSX = { utils: { aoa_to_sheet: (a) => ({ a }), book_new: () => ({}), book_append_sheet: (wb, ws) => { wb.ws = ws; } }, writeFile: (wb, name) => { window.__xl = { rows: wb.ws.a, name, wb: wb.Workbook }; } };
    DB.near_miss = [{ id: 'n1', d: '2026-12-01', descr: LONG, area: 'חצר', s: 'פתוח' }];
    DB.tour_hazards = [{ id: 'h1', n: 7, d: '2026-12-01', descr: LONG, s: 'פתוח' }];
    DB.ncr = [{ id: 'c1', num: 'NCR-1', d: LONG, o: 'מנהל המחסן הראשי והלוגיסטיקה', s: 'פתוח', sd: '2026-12-01', p: 'גבוה' }];
    DB.inc = [{ id: 'i1', dt: '2026-12-01', d: LONG, ty: 'תאונה', s: 'פתוח' }];
    DB.emp = Array.from({ length: 260 }, (_, i) => ({ id: 'e' + i, n: 'עובד ' + i, r: '=HYPERLINK("x")', dep: 'מחסן', ph: '050' }));
    DB.env_aspects = [{ id: 'a1', aspect: 'פליטות', activity: 'טיגון', s: 'פתוח' }];
  }, LONG);
  const xlsx = (pg) => page.evaluate(async (pg) => {
    goPage(pg); await new Promise((r) => setTimeout(r, 80));
    window.__xl = null; document.querySelector('#pg-' + pg + ' .tfu-exp-row[data-exp-for^="tb-"] button').click();
    return window.__xl;
  }, pg);
  const csv = (pg) => page.evaluate(async (pg) => {
    goPage(pg); await new Promise((r) => setTimeout(r, 80));
    window.__saved = null; _exportCSV();
    return window.__saved && { name: window.__saved.name, text: await window.__saved.blob.text() };
  }, pg);

  console.log('\n1. the full text, not the cut one on screen');
  for (const pg of ['nm', 'thz', 'ncr', 'inc']) {
    const x = await xlsx(pg), c = await csv(pg);
    check(pg + ': Excel holds the whole description', x && x.rows.flat().some((v) => v.includes(LONG)), x && x.rows);
    check(pg + ': CSV holds the whole description', c && c.text.includes(LONG), c && c.text);
  }
  const n = await xlsx('ncr');
  check('ncr: the long owner is whole and the type icon is a word', n.rows[1].includes('מנהל המחסן הראשי והלוגיסטיקה') && n.rows[1].some((v) => v === 'סביבה' || v === 'בטיחות'), n.rows);

  console.log('\n2. rows, columns, file');
  const e = await xlsx('emp');
  check('Excel carries all 260 rows past the 200 painted', e.rows.length === 261, e.rows.length);
  check('the screen goes back to 200 rows afterwards', await page.evaluate(() => document.querySelectorAll('#tb-emp tr:not(.cap-note)').length) === 200);
  check('no button column and no empty headings', e.rows[0].every((h) => h && h !== 'פעולות') && e.rows[1].length === e.rows[0].length, e.rows.slice(0, 2));
  check('the sheet opens right to left', e.wb && e.wb.Views[0].RTL === true, e.wb);
  check('the file is named after the screen, not the table id', /^tapugan_עובדים_\d{4}-\d{2}-\d{2}\.xlsx$/.test(e.name), e.name);
  const ec = await csv('emp');
  check('a cell that looks like a formula is text in the CSV', ec.text.includes('"\'=HYPERLINK(""x"")"'), ec.text.slice(0, 200));
  const a = await csv('easp');
  check('aspects: the CSV is the aspects table, not the risk matrix above it', a && a.text.includes('פליטות') && a.text.includes('פליטות טיגון'), a && a.text);
  const u = await csv('emp');
  check('no emoji in the file name', u.name.replace(/[A-Za-z0-9֐-׿_.'-]/g, '') === '', u.name);

  const f = await page.evaluate(() => ({
    bad: ['=1+1', '@SUM(A1)', "+cmd|'x'!A1"].map(_csvSafe), ok: ['+972-50-1234567', '-', '-5'].map(_csvSafe),
    kept: (() => { const d = document.createElement('table'); d.innerHTML = '<thead><tr>' + ['תאריך', 'P', 'תוקף הבא ↑', '📷', '', 'פעולות'].map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody></tbody>'; return _expRows(d)[0]; })(),
    tru: (() => { DB.trustee_reports = [{ id: 't1', u: '=HYPERLINK("x")', t: 1, d: _ilToday(), f: 'ממצא', s: 'פתוח', ts: new Date().toISOString() }]; window.__saved = null; _truExportCsv(); return !!window.__saved; })(),
  }));
  check('formula-like values get a quote mark, three of three', f.bad.every((v) => v[0] === "'"), f.bad);
  check('a phone number, a dash and a negative number stay as they are', f.ok.join('|') === '+972-50-1234567|-|-5', f.ok);
  check('headings kept: date, P and the sorted one; dropped: photo, empty, actions', f.kept.join('|') === 'תאריך|P|תוקף הבא', f.kept);
  check('the trustees CSV guards a name that looks like a formula', (await page.evaluate(() => window.__saved.blob.text())).includes("'=HYPERLINK"));

  console.log('\n3. the window of an existing record says edit, a new one says add');
  const t = await page.evaluate(() => {
    const out = {};
    [['rsk', 'm-rsk'], ['tr', 'm-tr'], ['emp', 'm-emp'], ['docs', 'm-doc']].forEach(([tbl, m]) => {
      DB[tbl] = [{ id: 'x1', n: 'שם', d: 'תיאור' }];
      const head = () => g(m).querySelector('.modal-title').textContent.trim();
      _genEdit(tbl, 'x1'); const edit = head(); closeModal(m);
      openModal(m); out[m] = [edit, head()]; closeModal(m);
    });
    return out;
  });
  Object.keys(t).forEach((m) => check(m + ': ' + t[m].join(' / '), t[m][0].startsWith('עריכת ') && t[m][1].startsWith('הוספת '), t[m]));

  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
