// Small defects a walk through every screen found (24/12/2026): the trash of a permit deleted with one tap, a critical NCR
// or incident was a "regular" task (and the incident's notes were shown as its owner), hazard statements typed without H
// vanished on save, the quick-filter toast was in English, the trash of saved views did nothing with no view chosen.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' })).newPage();
  let accept = false; const dialogs = [];
  page.on('dialog', async (d) => { dialogs.push(d.message()); await (accept ? d.accept() : d.dismiss()).catch(() => {}); });
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
    window.sbIns = window.sbUpd = window.sbDel = window.sdb = window.addLog = function () {};
    window._currentUser = { username: 'admin' }; _isAdmin = true;
    window.__t = []; const t0 = window.toast; window.toast = function (m, o) { __t.push(String(m)); return t0(m, o); };
  });

  console.log('permit trash');
  const p = await page.evaluate(() => {
    DB.ptw = [{ id: 'p1', num: 'W1', con: 'x', ds: '2026-12-24', s: 'פתוח' }]; goPage('ptw');
    document.querySelector('#tb-ptw [data-did="p1"]').click();
    const r = { left: DB.ptw.length, asks: getComputedStyle(document.getElementById('m-del-confirm')).display !== 'none' }; cancelDel(); return r;
  });
  check('one tap asks first, the permit stays', p.left === 1 && p.asks, p);

  console.log('tasks from records');
  const v = await page.evaluate(() => {
    DB.tasks = [];
    DB.ncr = ['קריטי', 'גבוהה', 'בינונית', 'נמוכה'].map((x, i) => ({ id: 'n' + i, d: 'd', p: x, s: 'פתוח', o: 'דנה' }));
    DB.inc = ['קריטי', 'חמור', 'קל'].map((x, i) => ({ id: 'i' + i, d: 'd', sv: x, s: 'פתוח', r: 'החליק על מים' }));
    const m = {}; _collectVirtualTasks().forEach((t) => { m[t.source_id] = [t.priority, t.assignee]; }); return m;
  });
  check('NCR: critical, high, the rest regular', ['n0', 'n1', 'n2', 'n3'].map((k) => v[k][0]).join() === 'קריטי,גבוה,רגיל,רגיל', v);
  check('the owner of an NCR is kept', v.n0[1] === 'דנה');
  check('incident: critical like severe', ['i0', 'i1', 'i2'].map((k) => v[k][0]).join() === 'קריטי,קריטי,רגיל', v);
  check('the notes of an incident are not its owner', ['i0', 'i1', 'i2'].every((k) => v[k][1] === null), v);

  const cut = await page.evaluate(() => {
    const long = 'מעקה רופף '.repeat(12); DB.ncr = [{ id: 'n', d: long, s: 'פתוח' }]; DB.inc = [{ id: 'i', d: long, s: 'פתוח' }]; DB.near_miss = [{ id: 'm', descr: 'קצר', s: 'פתוח' }, { id: 'l', descr: long, s: 'פתוח' }];
    const m = {}; _collectVirtualTasks().forEach((t) => { m[t.source_id] = t.title; }); DB.near_miss = []; return m;
  });
  check('a cut title ends with ..., a short one does not', ['n', 'i', 'l'].every((k) => cut[k].endsWith('...')) && cut.m.endsWith('קצר'), cut);

  // security review 25/12/2026 (gap 6): the assistant's task_add now writes tasks on tr, ctr and near_miss. A task that is done
  // or cancelled no longer hides the row's own automatic task there; an open one still does (DECISIONS 22/04/2026: no doubles).
  const sib = await page.evaluate(() => {
    const old = '2020-01-01';
    DB.ncr = []; DB.inc = []; DB.near_miss = [{ id: 'm1', descr: 'x', s: 'פתוח' }];
    DB.tr = [{ id: 't1', n: 'גובה', w: 'דוד', e: old }, { id: 't2', n: 'מלגזה', w: 'רון', e: old }];
    DB.ctr = [{ id: 'c1', n: 'קבלן', e: old }]; DB.docs = [{ id: 'd1', n: 'נוהל', e: old }];
    const has = () => _collectVirtualTasks().map((t) => t.source_table + ':' + t.source_id);
    const mk = (st) => [['tr', 't1'], ['ctr', 'c1'], ['near_miss', 'm1'], ['docs', 'd1']].map((x) => ({ id: 'x' + x[1], title: 'כל כותרת', status: st, source_table: x[0], source_id: x[1] }));
    const o = {};
    DB.tasks = mk(_TSK_OPEN); o.open = has();
    DB.tasks = mk(_TSK_PROG); o.prog = has();
    DB.tasks = mk(_TSK_DONE); o.done = has();
    DB.tasks = mk(_TSK_CANC); o.canc = has();
    o.consts = [_TSK_DONE, _TSK_CANC].join();
    DB.tasks = []; DB.tr = []; DB.ctr = []; DB.docs = []; DB.near_miss = [];
    return o;
  });
  const MINE = ['tr:t1', 'ctr:c1', 'near_miss:m1'];
  check('the closed states of a task are the ones the server uses (TASK_CLOSED)', sib.consts === 'הושלם,בוטל', sib.consts);
  check('an open task (or one in work) on the row hides its automatic task, the next row stays', [sib.open, sib.prog].every((l) => MINE.concat(['docs:d1']).every((k) => !l.includes(k)) && l.includes('tr:t2')), sib);
  check('a done or cancelled task on tr, ctr, near_miss: the automatic task is back (an expired training is not lost)', [sib.done, sib.canc].every((l) => MINE.every((k) => l.includes(k))), sib);
  check('docs keep the 22/04/2026 rule as it was: any task on the row hides it', !sib.done.includes('docs:d1') && !sib.canc.includes('docs:d1'), sib);

  console.log('hazard statements');
  const lost = await page.evaluate(() => ['H314, H290', 'H360FD; H350i', 'H300+H310', 'Skin Corr. 1B H314', '', '314, 290', 'H314, 290', 'H314 EUH066'].map(_hzmHLost));
  check('readable text loses nothing', lost.slice(0, 5).every((x) => x === ''), lost);
  check('what cannot be read is named', lost.slice(5).join('|') === '314, 290|290|EUH066', lost);
  const save = () => page.evaluate(() => {
    DB.hzm = []; openModal('m-hzm'); document.getElementById('hzm-n').value = 'חומצה'; document.getElementById('hzm-h').value = '314'; svHzm(); return { n: DB.hzm.length, h: document.getElementById('hzm-h').value };
  });
  dialogs.length = 0; let r = await save();
  check('declined: nothing saved, the text stays', r.n === 0 && r.h === '314' && dialogs.some((d) => d.includes('314')), { r, dialogs });
  accept = true; r = await save(); check('accepted: saved', r.n === 1, r);

  console.log('NCR quick filter');
  const q = await page.evaluate(() => { goPage('ncr'); const o = []; ['critical', 'week', 'm1', 'm3', 'stale', 'overdue', 'capa', ''].forEach((k) => { __t.length = 0; ncrQuickFilter(k); o.push(__t[0]); }); return o; });
  check('no English in any toast', q.every((x) => x && !/[A-Za-z]/.test(x)) && q[5].includes('חורגים'), q);

  console.log('saved views trash');
  const s = await page.evaluate(() => {
    DB.saved_views = [{ id: 'v1', user_email: _svUser(), page_slug: 'ncr', name: 'שלי', filters: {} }];
    const o = {}; ['Ncr', 'Nm', 'Tsk', 'Eqi', 'Ptw', 'Hzm'].forEach((k) => { __t.length = 0; window['sv' + k + 'Delete'](); o[k] = __t.join(); });
    o.left = DB.saved_views.length;
    _svRenderSelect('ncr-sv-select', 'ncr', 'v1'); svNcrDelete(); o.after = DB.saved_views.length; return o;
  });
  check('nothing chosen: every page says so', ['Ncr', 'Nm', 'Tsk', 'Eqi', 'Ptw', 'Hzm'].every((k) => s[k].includes('לבחור')) && s.left === 1, s);
  check('a chosen view is deleted', s.after === 0, s);

  const us = await page.evaluate(() => { DB.app_users = []; rUsers(); return document.getElementById('tb-users').textContent; });
  check('the empty users page has no developer text', us.includes('אין משתמשים') && !/migration|app_users/.test(us), us);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
