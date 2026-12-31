// BACKLOG 7, the part that was not built: the management review (9.3) and the
// evaluation of compliance (9.1.2) as yearly duties on the expiry page, like the
// drills and the internal audits. Computed, nothing stored: _mrNext / _legNext feed
// _expCollect and _expNoDate, and rExp gives each its own buttons.
// SHOT=<file.png> also saves a 390px screenshot of the page.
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
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    Object.keys(DB).forEach((k) => { if (Array.isArray(DB[k])) DB[k] = []; });
    window.__upd = []; window.sbIns = function () {}; window.sbUpd = function (t, r) { window.__upd.push({ t: t, r: JSON.parse(JSON.stringify(r)) }); };
    window.sdb = function () {}; window.addLog = function () {}; window.toast = function () {};
    window._currentUser = { username: 'michael' }; window._role = () => 'admin'; window._isAdminUser = () => true;
  });
  const of = (mod) => page.evaluate((m) => ({
    dated: _expCollect().filter((x) => x.mod === m),
    none: _expNoDate().filter((x) => x.mod === m),
  }), mod);

  console.log('\n1. empty registers');
  await page.evaluate(() => { SB_ON = false; });
  let r = await of('mr');
  check('before sync: no management review row (the local copy may just be empty)', !r.dated.length && !r.none.length, r);
  await page.evaluate(() => { SB_ON = true; });
  r = await of('mr');
  check('after sync, no review saved: one row "never recorded" (01/11/2026, the weekly summary wording, maybe done on paper), no date', !r.dated.length && r.none.length === 1 && r.none[0].owner === 'לא נרשמה במערכת אף פעם', r);
  r = await of('leg');
  check('empty legal register: no rows at all (9.1.2 is na)', !r.dated.length && !r.none.length, r);

  console.log('\n2. management review: 12 months after the latest of any kind');
  await page.evaluate(() => {
    DB.mgmt_reviews = [
      { id: 'm1', kind: 'annual', ts: '2025-01-10T08:00:00Z' },
      { id: 'm2', kind: 'review', ts: '2026-03-31T09:00:00Z' },
    ];
  });
  r = await of('mr');
  check('one dated row, due 31/03/2027, from the latest review', r.dated.length === 1 && r.dated[0].e === '2027-03-31' && r.dated[0].id === 'm2' && !r.none.length, r);
  check('the owner shows the last date', r.dated[0] && r.dated[0].owner === 'אחרונה: 31/03/2026', r.dated[0]);
  r = await page.evaluate(() => _plusMonths('2024-02-29', 12));
  check('29/02 plus a year = 28/02', r === '2025-02-28', r);

  console.log('\n3. evaluation of compliance: each law 12 months after its determination');
  await page.evaluate(() => {
    DB.leg = [
      { id: 'L1', s: 'תקנות הבטיחות בעבודה (גהות תעסוקתית)', c: 'עומד', c_date: '2025-09-01', c_by: 'dana' },
      { id: 'L2', s: 'חוק החומרים המסוכנים', c: 'טרם הוערך', c_date: null },
    ];
  });
  r = await of('leg');
  check('evaluated law: dated row due 01/09/2026 (expired)', r.dated.length === 1 && r.dated[0].id === 'L1' && r.dated[0].e === '2026-09-01', r);
  check('law not yet evaluated: on the no-date tab', r.none.length === 1 && r.none[0].id === 'L2' && r.none[0].owner === 'טרם הוערך', r);

  console.log('\n4. the buttons on the expiry page');
  r = await page.evaluate(() => {
    expFilter('all'); goPage('exp'); rExp();
    const rows = [...document.querySelectorAll('#tb-exp tr')];
    const row = (txt) => rows.find((tr) => tr.textContent.includes(txt));
    const l1 = row('גהות תעסוקתית'), l2 = row('החומרים המסוכנים'), mr = row('סקירת הנהלה');
    return {
      l1: l1 && [...l1.querySelectorAll('button')].map((b) => b.textContent.trim()),
      l2: l2 && [...l2.querySelectorAll('button')].map((b) => b.textContent.trim()),
      mr: mr && [...mr.querySelectorAll('button')].map((b) => b.textContent.trim()),
      badge: l1 && l1.textContent,
    };
  });
  check('evaluated law: view, still holds, change', JSON.stringify(r.l1) === JSON.stringify(['👁️', '✅ בתוקף', '✏️ קביעה']), r.l1);
  check('law not yet evaluated: view and change only', JSON.stringify(r.l2) === JSON.stringify(['👁️', '✏️ קביעה']), r.l2);
  check('management review: one button to the review page', JSON.stringify(r.mr) === JSON.stringify(['+ סקירה']), r.mr);

  r = await page.evaluate(() => {
    document.querySelector('#tb-exp [data-li="L1"][onclick^="_legReconfirm"]').click();
    const l = DB.leg[0], today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    return { cd: l.c_date, by: l.c_by, c: l.c, today, upd: window.__upd.filter((x) => x.t === 'leg').map((x) => x.r.c_date), next: _legNext()[0].e };
  });
  check('"still holds" stamps today and the user, keeps the determination', r.cd === r.today && r.by === 'michael' && r.c === 'עומד', r);
  check('the law is synced with the new date', r.upd.length === 1 && r.upd[0] === r.today, r);
  check('the next due date moves a year on', r.next === String(+r.today.substring(0, 4) + 1) + r.today.substring(4) || r.today.substring(5) === '02-29', r);

  r = await page.evaluate(() => { document.querySelector('#tb-exp [data-li="L2"][onclick^="editLeg"]').click(); return { open: g('m-leg').style.display !== 'none', id: g('leg-id').value, s: gv('leg-s') }; });
  check('"change" opens the law form on that law', r.open && r.id === 'L2' && r.s === 'חוק החומרים המסוכנים', r);
  await page.evaluate(() => closeModal('m-leg'));

  r = await page.evaluate(() => {
    goPage('exp'); rExp();
    const b = [...document.querySelectorAll('#tb-exp button')].find((x) => x.textContent.trim() === '+ סקירה');
    b.click();
    return document.getElementById('pg-mr').classList.contains('active') || getComputedStyle(document.getElementById('pg-mr')).display !== 'none';
  });
  check('"+ review" goes to the management review page', r, r);

  console.log('\n5. factory measurements (04/10/2026, factory.md): stacks once a calendar year, sewage 12 months and monthly');
  await page.evaluate(() => { DB.env = []; });
  r = await of('env');
  check('empty env register: no rows at all', !r.dated.length && !r.none.length, r);
  await page.evaluate(() => {
    DB.env = [
      { id: 'e1', ty: 'בדיקת פליטות בארובות', d: '2025-03-10' },
      { id: 'e2', ty: 'בדיקת פליטות בארובות', d: '2026-02-01' },
      { id: 'e3', ty: 'דיגום שפכים חודשי', d: '2026-01-31' },
      { id: 'e4', ty: 'צריכת מים', d: '2026-09-01' },
    ];
  });
  r = await of('env');
  const by = (l, n) => l.find((x) => x.name === n);
  check('stacks: the latest counts, due 31/12 of the next year', by(r.dated, 'בדיקת פליטות בארובות') && by(r.dated, 'בדיקת פליטות בארובות').e === '2027-12-31' && by(r.dated, 'בדיקת פליטות בארובות').id === 'e2', r.dated);
  check('monthly sewage: one month on, 31/01 to 28/02', by(r.dated, 'דיגום שפכים חודשי') && by(r.dated, 'דיגום שפכים חודשי').e === '2026-02-28', r.dated);
  check('yearly sewage never measured: a no-date row "never done"', r.none.length === 1 && r.none[0].name === 'דיגום שפכים שנתי' && r.none[0].owner === 'לא נרשם במערכת אף פעם', r.none);
  check('an ordinary measurement type is not a duty', r.dated.length === 2, r.dated);
  r = await page.evaluate(() => {
    goPage('exp'); expFilter('all'); rExp();
    const b = document.querySelector('#tb-exp [data-ety="דיגום שפכים שנתי"]');
    if (!b) return null;
    b.click();
    return { open: g('m-env').style.display !== 'none', ty: gv('env-ty'), d: gv('env-d') };
  });
  check('"+ measurement" opens the env form on that type', r && r.open && r.ty === 'דיגום שפכים שנתי', r);
  await page.evaluate(() => closeModal('m-env'));

  if (process.env.SHOT) {
    await page.evaluate(() => { goPage('exp'); expFilter('all'); rExp(); });
    await page.locator('#tb-exp').locator('xpath=ancestor::div[contains(@class,"card")][1]').screenshot({ path: process.env.SHOT });
  }
  console.log('\nSafety management programme, yearly (07/10/2026)');
  const smp = () => page.evaluate(() => ({ none: _expNoDate().filter((x) => x.mod === 'smp'), dated: _expCollect().filter((x) => x.mod === 'smp') }));
  await page.evaluate(() => { SB_ON = false; DB.docs = []; });
  let s = await smp();
  check('before sync: no row', !s.none.length && !s.dated.length, s);
  await page.evaluate(() => { SB_ON = true; DB.docs = [{ id: 'd1', n: 'נוהל עבודה בגובה', e: '2027-01-01' }]; });
  s = await smp();
  check('no such document: one fixed row in "no date", never in the dated list', s.none.length === 1 && !s.dated.length && /3\(ב\)/.test(s.none[0].name), s);
  await page.evaluate(() => { DB.docs.push({ id: 'd2', n: 'תוכנית לניהול הבטיחות 2026', e: '2027-10-01' }); });
  s = await smp();
  check('document added (spelled תוכנית): the fixed row is gone', !s.none.length, s);
  const docRow = await page.evaluate(() => _expCollect().some((x) => x.mod === 'docs' && x.id === 'd2' && x.e === '2027-10-01'));
  check('...and its expiry comes from docs, like any document', docRow);
  await page.evaluate(() => { DB.docs = [{ id: 'd3', n: 'תכנית לניהול הבטיחות', e: null }]; });
  check('document with no expiry (spelled תכנית): no fixed row, docs shows it with no date', (await smp()).none.length === 0 && await page.evaluate(() => _expNoDate().some((x) => x.mod === 'docs' && x.id === 'd3')));
  const btn = await page.evaluate(() => { DB.docs = []; goPage('exp'); expFilter('all'); rExp();
    return [...document.querySelectorAll('#tb-exp tr')].some((tr) => /3\(ב\)/.test(tr.textContent) && [...tr.querySelectorAll('button')].some((b) => /goPage\('docs'\)/.test(b.getAttribute('onclick') || ''))); });
  check('the row has a button to the documents page', btn);
  console.log('\nOut of tracking ("לא רלוונטי", BACKLOG 12.11, 10/10/2026)');
  const off = await page.evaluate(() => {
    DB.docs = [{ id: 'o1', n: 'רישיון', s: 'לא רלוונטי', e: null }, { id: 'o2', n: 'היתר', s: 'בתוקף', e: null }, { id: 'o3', n: 'ישן', s: 'לא רלוונטי', e: '2023-06-30' }];
    DB.equip_inspections = [{ id: 'q1', n: 'אוטוקלב', s: 'לא רלוונטי', e: null }, { id: 'q2', n: 'דפיברילטור', s: 'טעון אימות', e: null }, { id: 'q3', n: 'עמדה', s: 'לא רלוונטי', e: '2026-06-30' }];
    const none = _expNoDate().map((x) => x.id), dated = _expCollect().map((x) => x.id);
    DB.docs = []; DB.equip_inspections = [];
    return { none, dated };
  });
  check('not relevant, no date: not in "no date"; another status still is', !off.none.includes('o1') && !off.none.includes('q1') && off.none.includes('o2') && off.none.includes('q2'), off);
  check('not relevant with an old date: not counted as expired', !off.dated.includes('o3') && !off.dated.includes('q3'), off);
  check('no page errors', !errs.length, errs);
  // 01/11/2026 (#2379 retro: the summary and the app drifted apart): the weekly summary says "never recorded" too.
  const dg = require('fs').readFileSync(path.join(__dirname, '../../functions/api/weekly-digest.js'), 'utf8');
  check('the weekly summary uses the same "never recorded" wording as this screen', dg.indexOf(JSON.stringify('לא נרשם במערכת אף פעם').slice(1, -1).replace(/[\u0590-\u05ff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))) >= 0);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
