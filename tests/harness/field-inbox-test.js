// 01/01/2027: the home screen lists reports that came from the field and were not opened yet
// (done link, near-miss, trustee hazard, hazard closed by a link). Opening one marks it seen in
// saved_views (insert only, no schema change). A reporter sees nothing.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' })).newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window.sdb = function () {}; window.toast = function () {};
    window.__ins = []; window.sbIns = function (t, r) { window.__ins.push([t, r]); };
    window.__role = 'admin'; window._role = function () { return window.__role; };
    // the signed-in address is read from the session token
    window._sbToken = 'x.' + btoa(JSON.stringify({ email: 'boss@example.com' })) + '.y';
    ['tasks','near_miss','trustee_reports','tour_hazards','saved_views','inc','ncr'].forEach((k) => { DB[k] = []; });
    const mark = 'דווח כבוצע מקישור';
    DB.tasks = [{ id: 'k1', title: 'להחליף מטף', status: 'בהתקדמות', notes: 'הערה\n' + mark + ' 30/12/2026, דני: הוחלף <img src=x onerror="window.__xss=1"> | https://x/p.jpg' },
      { id: 'k2', title: 'בלי דיווח', notes: 'הערה רגילה' }];
    DB.near_miss = [{ id: 'm1', descr: 'מלגזה כמעט פגעה', d: '2026-12-23', received_at: '2026-12-23T08:13:00Z', ts: '2026-12-23T08:13:00Z' },
      { id: 'm0', descr: 'ישן', d: '2026-10-01', received_at: '2026-10-01T08:00:00Z', ts: '2027-01-01T08:00:00Z' }];
    DB.tour_hazards = [{ id: 'th-1', descr: 'מעקה שבור', s: 'סגור', closed_d: '2026-12-23', closed_by: 'יוסי', close_note: 'תוקן (נסגר מקישור במייל)' },
      { id: 'th-2', descr: 'נסגר באפליקציה', s: 'סגור', closed_d: '2026-12-29', close_note: 'טופל' }];
    DB.trustee_reports = [{ id: 'c1', ok: true, ref: 'f1', u: 'רון', mgr_note: 'נסגר מקישור במייל', d: '2026-12-28' }];
  });
  const state = () => page.evaluate(() => {
    rDash();
    const b = document.getElementById('dash-field');
    return { shown: !!b && b.style.display !== 'none', n: (document.getElementById('dash-field-count') || {}).textContent || null,
      keys: Array.from(b.querySelectorAll('[data-fi]')).map((e) => e.dataset.fi), text: b.textContent, xss: window.__xss || 0, img: b.querySelectorAll('img').length };
  });

  console.log('\n1. what counts as new');
  let s = await state();
  check('four reports, newest first', s.shown && s.n === '4' && s.keys.length === 4 && /^t:k1:\w+$/.test(s.keys[0]) && s.keys.slice(1).join() === 'c:c1,n:m1,h:th-1:2026-12-23', s);
  check('old report edited later, and a close in the app, are not listed', !s.keys.includes('n:m0') && !s.text.includes('נסגר באפליקציה'), s.keys);
  check('the link text is shown as text, without the photo address', s.img === 0 && !s.xss && !s.text.includes('p.jpg'), s.text);

  console.log('\n2. a click opens the record and marks it seen');
  const o = await page.evaluate(() => {
    document.querySelector('#dash-field [data-fi="n:m1"]').click();
    return { title: (document.getElementById('view-title') || {}).textContent, ins: window.__ins.map((x) => [x[0], x[1].name, x[1].user_email, x[1].page_slug]) };
  });
  check('one saved_views row, for this user only', o.ins.length === 1 && o.ins[0].join() === 'saved_views,n:m1,boss@example.com,_field_seen', o);
  check('the record view opened', /כמעט/.test(o.title || ''), o.title);
  await page.evaluate(() => goPage('dash'));
  s = await state();
  check('it left the list', s.n === '3' && !s.keys.includes('n:m1'), s);

  console.log('\n3. opening from another screen counts too, and a second report comes back');
  await page.evaluate(() => { showView('tasks', 'k1'); goPage('dash'); });
  s = await state();
  check('the task left the list', !s.keys.some((k) => k.startsWith('t:')), s.keys);
  const seenKey = await page.evaluate(() => DB.saved_views.map((v) => v.name).find((k) => k.startsWith('t:')));
  await page.evaluate(() => { DB.tasks[0].notes += '\nדווח כבוצע מקישור 01/01/2027, דני: שוב'; });
  s = await state();
  check('a second done report is new again', s.keys[0].startsWith('t:k1:') && s.keys[0] !== seenKey, s.keys);
  await page.evaluate(() => { DB.tasks[0].notes = 'הערה\nדווח כבוצע מקישור 02/01/2027, דני: אחרי מחיקת השורות'; });
  s = await state();
  check('a report written after the old lines were deleted is new too', s.keys[0].startsWith('t:k1:') && s.keys[0] !== seenKey, s.keys);

  console.log('\n4. a reporter sees nothing and writes nothing');
  const r = await page.evaluate(() => { window.__role = 'reporter'; const n = window.__ins.length; _fiAllSeen(); rDash(); return { d: document.getElementById('dash-field').style.display, more: window.__ins.length - n }; });
  check('hidden, no rows', r.d === 'none' && r.more === 0, r);

  console.log('\n5. a viewer sees the list and writes nothing');
  const v = await page.evaluate(() => { window.__role = 'viewer'; const n = window.__ins.length; rDash(); const b = document.getElementById('dash-field'); const btn = !!b.querySelector('button'); _fiAllSeen(); return { d: b.style.display, btn, more: window.__ins.length - n }; });
  check('shown without the button, no rows', v.d !== 'none' && !v.btn && v.more === 0, v);

  console.log('\n6. mark all marks only what is on the screen');
  const many = await page.evaluate(() => { window.__role = 'admin'; for (let i = 0; i < 12; i++) DB.near_miss.push({ id: 'x' + i, descr: 'd' + i, received_at: '2027-01-01T10:00:00Z' }); rDash(); const total = _fiNew().length; document.querySelector('#dash-field button').click(); return { total, left: _fiNew().length }; });
  check('eight marked, the rest stay', many.total - many.left === 8 && many.left > 0, many);
  await page.evaluate(() => { document.querySelector('#dash-field button').click(); });

  console.log('\n7. mark all');
  await page.evaluate(() => { rDash(); const b = document.querySelector('#dash-field button'); if (b) b.click(); });
  s = await state();
  check('the card is gone', !s.shown, s);

  console.log('\n8. pairs: which task note lines count as a done report');
  const pairs = await page.evaluate(() => {
    const m = 'דווח כבוצע מקישור';
    const n = (notes) => { DB.tasks = [{ id: 'p', title: 't', notes }]; return _fiItems().filter((x) => x.tbl === 'tasks').length; };
    return { yes: [m + ' 30/12/2026, דני: הוחלף', 'הערה קודמת\n' + m + ' 01/01/2027, דני: נעשה | https://x/p.jpg', m + ' 31/12/2026, Dan B.: ok, done'].map(n),
      no: ['לבקש שידווח כבוצע מקישור 30/12/2026, דני: x', m + ' אתמול, דני: הוחלף', 'בוצע 30/12/2026, דני: הוחלף'].map(n) };
  });
  check('three real report lines count, three look-alikes do not', pairs.yes.join() === '1,1,1' && pairs.no.join() === '0,0,0', pairs);

  check('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
