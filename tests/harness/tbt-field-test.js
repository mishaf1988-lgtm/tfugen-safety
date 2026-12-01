// A new worker's training in a field (01/12/2026, Michael: "a training for one worker ... a new worker in a certain field
// who starts"; questionnaire: "11_trainings/new worker training in a field/<field>/<year>"): the kind "field" in the training
// form turns the department select into the four fields, a field is required before publishing, and edit brings it back.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'he-IL' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => {
    window.sdb = function () {}; window.addLog = function () {}; window.toast = () => {};
    _currentUser = { username: 'admin' };
    DB.emp = []; DB.toolbox_talks = []; DB.toolbox_reads = [];
    goPage('training');
    const o = {}, dept = () => document.getElementById('tbt-dept'), label = () => dept().closest('.field').querySelector('label').textContent;
    openModal('m-tbt');
    o.kindOpt = Array.from(document.getElementById('tbt-kind').options).some((x) => x.value === 'field');
    o.weeklyLabel = label(); o.weeklyOpts = Array.from(dept().options).map((x) => x.value);
    document.getElementById('tbt-kind').value = 'field'; _tbtKindUi();
    o.fieldOpts = Array.from(dept().options).map((x) => x.value); o.fieldLabel = label();
    dept().value = 'חשמל';
    o.missNo = _tbtTypedMissing({ kind: 'field', dept: '' }, true).indexOf('תחום') >= 0;
    o.missOk = _tbtTypedMissing({ kind: 'field', dept: 'חשמל' }, true).indexOf('תחום') < 0;
    o.missAnnual = _tbtTypedMissing({ kind: 'annual', dept: '' }, true).indexOf('תחום') < 0;
    document.getElementById('tbt-kind').value = 'annual'; _tbtKindUi();
    o.backOpts = Array.from(dept().options).map((x) => x.value); o.backVal = dept().value;
    closeModal('m-tbt');
    DB.toolbox_talks = [{ id: 'f1', d: '2026-12-01', title: 'חשמלאי חדש', kind: 'field', dept: 'חשמל', s: 'טיוטה', body: '', subjects: 'חשמל' }];
    _genEdit('toolbox_talks', 'f1');
    o.editVal = dept().value; o.editKind = document.getElementById('tbt-kind').value; o.editLabel = label();
    closeModal('m-tbt');
    o.typed = _tbtTyped('field');
    return o;
  });
  check('the kind select offers "a new worker in a field"', r.kindOpt);
  check('a weekly talk: the department select as before', r.weeklyLabel === 'מחלקה' && r.weeklyOpts[0] === '' && r.weeklyOpts.indexOf('חשמל') < 0, r);
  check('field: the select lists the four fields, labelled as required', JSON.stringify(r.fieldOpts) === JSON.stringify(['', 'ייצור', 'אריזה', 'חשמל', 'אחזקה']) && /תחום/.test(r.fieldLabel), r);
  check('field with no field: "תחום" is missing before publishing', r.missNo);
  check('field with a field: nothing missing for it', r.missOk);
  check('annual: no field needed', r.missAnnual);
  check('back to annual: the departments again, the field cleared', r.backOpts.indexOf('אחזקה וחשמל') >= 0 && r.backVal === '', r);
  check('edit brings the kind and the field back', r.editKind === 'field' && r.editVal === 'חשמל' && /תחום/.test(r.editLabel), r);
  check('field is signed like annual (typed)', r.typed);
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
