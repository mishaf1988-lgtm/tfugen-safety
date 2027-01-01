// 01/01/2027, a verified bug list: the startup lock kept employee, medical and hearing rows on the phone,
// Excel imports closed unknown NCRs and shifted dates, month arithmetic ran past the end of the month and
// through UTC, and several saves failed in silence. Each check fails on the code before the fix.
const fs = require('fs');
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const FILE = path.resolve(__dirname, '../../index.html');
const SRC = fs.readFileSync(FILE, 'utf8').replace(/<script[^>]*supabase-js[^>]*>/, (t) => t.replace(/ integrity="[^"]*"/, ''));
const ORIGIN = 'https://tapugan.test';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();

  console.log('\nS1. a phone whose session is dropped keeps no employee, medical or hearing rows');
  const AT = String.fromCharCode(64);
  const bootLocked = async (aal) => {
    const ctx = await browser.newContext({ locale: 'he-IL', timezoneId: 'Asia/Jerusalem' });
    const p = await ctx.newPage();
    const session = { access_token: 'tok', user: { email: 'dani' + AT + 'tfugen.local', is_anonymous: false } };
    await p.addInitScript((a) => {
      if (localStorage.getItem('__seeded')) return;
      localStorage.setItem('__seeded', '1');
      // aal: the lock itself is satisfied, and the second factor is what drops the session
      localStorage.setItem('tfgn_app_prefs', JSON.stringify({ lockMin: a ? 720 : -1 }));
      localStorage.setItem('tfgn_last_seen', String(Date.now()));
      localStorage.setItem('tfgn2', JSON.stringify({ emp: [{ id: 'e1' }], med: [{ id: 'm1' }], hearing_tests: [{ id: 'h1' }], docs: [{ id: 'd1' }] }));
    }, aal);
    const lib = `window.__out=0;window.supabase={createClient:function(){return {auth:{
      getSession:function(){return Promise.resolve({data:{session:${JSON.stringify(session)}}})},
      onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}}},
      signInAnonymously:function(){return Promise.resolve({data:{session:null},error:null})},
      mfa:{getAuthenticatorAssuranceLevel:function(){return Promise.resolve({data:{currentLevel:'aal1',nextLevel:${aal ? "'aal2'" : "'aal1'"}},error:null})},
        listFactors:function(){return Promise.resolve({data:{totp:[],all:[]},error:null})}},
      signOut:function(){window.__out++;return Promise.resolve({})}}}}};`;
    await p.route('**/*', (r) => {
      const u = r.request().url();
      if (u === ORIGIN + '/') return r.fulfill({ contentType: 'text/html', body: SRC });
      if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: lib });
      return r.abort();
    });
    await p.goto(ORIGIN + '/', { waitUntil: 'load' });
    await p.waitForTimeout(900);
    const o = await p.evaluate(() => ({ out: window.__out, login: getComputedStyle(document.getElementById('login')).display, keys: Object.keys(JSON.parse(localStorage.getItem('tfgn2') || '{}')) }));
    await ctx.close();
    return o;
  };
  {
    const a = await bootLocked(false);
    check('the "every open" lock at startup: signed out, login shown, only docs left', a.out > 0 && a.login !== 'none' && a.keys.join() === 'docs', a);
    const b = await bootLocked(true);
    check('a saved session with no second factor: the same', b.out > 0 && b.login !== 'none' && b.keys.join() === 'docs', b);
  }

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'he-IL', timezoneId: 'Asia/Jerusalem' });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? '6' : undefined).catch(() => {}));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto('file://' + FILE, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => {
    document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
    window._currentUser = { username: 'admin' }; _isAdmin = true; SB_ON = false; _sbToken = 't';
    window._sbAuth = () => Promise.resolve({ access_token: 't' });
    window.__sent = []; window.__toasts = [];
    window.sbIns = (t, r) => window.__sent.push(['ins', t, JSON.parse(JSON.stringify(r))]);
    window.sbUpd = (t, r, p) => window.__sent.push(['upd', t, JSON.parse(JSON.stringify(r)), p]);
    window.sdb = function () {}; window.addLog = function () {};
    window.toast = (m) => window.__toasts.push(String(m));
    window.alert = (m) => window.__toasts.push(String(m));
  });

  console.log('\nS1b/S2. leaving the worker screen, and what the lock leaves on the page');
  {
    const r = await ev(() => {
      const keep = _sbClient; _sbClient = null; _isAdmin = false;
      DB.emp = [{ id: 'e1', n: 'x' }]; localStorage.setItem('tfgn2', JSON.stringify({ emp: DB.emp, docs: [] }));
      document.body.classList.add('emp-mode'); empToggle(false);
      const k = Object.keys(JSON.parse(localStorage.getItem('tfgn2')));
      _isAdmin = true; _sbClient = keep;
      DB.emp = [{ id: 'e1', n: 'ZZNAME' }]; DB.hearing_tests = [{ id: 'h1', emp_name: 'ZZHEAR', test_date: '2026-01-01' }];
      rEmp(); rHearing(); showView('hearing_tests', 'h1');
      document.getElementById('tb-exp').innerHTML = '<tr><td>ZZEXP</td></tr>';
      const before = /ZZNAME/.test(document.body.textContent) && /ZZHEAR/.test(document.body.textContent);
      _lockNow();
      const t = document.body.textContent;
      const o = { k: k.join(), before, after: [/ZZNAME/.test(t), /ZZHEAR/.test(t), /ZZEXP/.test(t)] };
      _isAdmin = true; _sbToken = 't'; document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
      return o;
    });
    check('the worker screen exit to the login wipes the stored copy', r.k === 'docs', r);
    check('the lock empties the expiry list', r.after[2] === false, r);
    check('the lock empties the rendered employee and hearing lists and the open record', r.before && !r.after[0] && !r.after[1], r);
  }

  console.log('\nD1. NCR import: status, duplicates, skipped count');
  // The mock answers like SheetJS: raw:false gives a date cell as US text (m/d/yyyy), raw:true as the serial.
  const D2026_02_05 = Date.UTC(2026, 1, 5) / 86400000 + 25569;
  const D2026_08_31 = Date.UTC(2026, 7, 31) / 86400000 + 25569;
  const parse = (rows) => ev(({ rows }) => {
    window.XLSX = { utils: { sheet_to_json: (ws, o) => rows.map((r) => r.map((c) => (typeof c === 'number' ? (o.raw ? c : new Date((c - 25569) * 86400000).toLocaleDateString('en-US', { timeZone: 'UTC' })) : c))) } };
    return xlParse({ SheetNames: ['\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4'], Sheets: { x: {} } });
  }, { rows });
  const HEAD = ['#', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
  const line = (d, date, st) => ['1', d, date, 'rc', '', 'ca', 'own', '', st, ''];
  {
    const rows = await parse([HEAD, line('one', '1/9/2026', ''), line('two', '1/9/2026', '???'), line('three', '1/9/2026', 'פתוח'), line('four', '1/9/2026', 'סגור'), line('five', '1/9/2026', 'בוצע'), line('six', '1/9/2026', 'בתהליך')]);
    check('empty and unknown status = open, open/closed/done/in progress mapped', rows.map((r) => r.s).join() === 'פתוח,פתוח,פתוח,סגור,סגור,בטיפול', rows.map((r) => r.s));
    const r = await ev(() => {
      window.__toasts = []; window.__sent = [];
      DB.ncr = [{ id: 'old', num: 'NCR-0001', d: 'leak', sd: '2026-09-01' }];
      window._xlData = [{ id: 'a', d: 'leak', sd: '2026-09-01' }, { id: 'b', d: 'leak', sd: '2026-10-01' }, { id: 'c', d: 'new', sd: '2026-10-01' }, { id: 'd', d: 'new', sd: '2026-10-01' }];
      xlOk();
      return { ids: window.__sent.map((x) => x[2].id), t: window.__toasts.join('|') };
    });
    check('same text on another date is a new finding; same text and date is skipped', r.ids.join() === 'b,c', r);
    check('the message says how many were skipped', /2 .*\u05d3\u05d5\u05dc\u05d2\u05d5/.test(r.t), r.t);
  }

  console.log('\nD2. Excel dates: the exact day, and text is day/month/year');
  {
    const rows = await parse([HEAD, line('x', D2026_08_31, ''), line('y', D2026_02_05, '')]);
    check('NCR: a date cell gives the day in the cell, 5 February is not 2 May', rows[0].sd === '2026-08-31' && rows[1].sd === '2026-02-05', rows.map((x) => x.sd));
    const r = await ev((n) => {
      const all = (v) => [xlDate(v), _eqiDate(v), _hearDate(v)];
      return { serial: all(n), frac: all(n + 0.99), text: all('5/2/2026'), two: all('5.2.26'), iso: all('2026-02-05T00:00:00'), local: all(new Date(2026, 7, 31)), us: all('8/31/2026'), word: all('soon'),
        yf: ['2026/12/31', '2026.12.31', '2026-12-31', '2026/2/5'].map(xlDate), names: ['31-Dec-2026', '31 December 2026', '31 dec 26', 'Dec 31, 2026', '5 Sept 2026', '1-May-2026'].map(xlDate),
        bad: ['2026/13/01', '31-Feb-2026', '31 Foo 2026', '2026/12-31', '31 Dec', 'Ma 5, 2026'].map(xlDate) };
    }, D2026_08_31);
    const same = (a, v) => a.every((x) => x === v);
    check('a serial number, with or without a time', same(r.serial, '2026-08-31') && same(r.frac, '2026-08-31'), r);
    check('text 5/2/2026 and 5.2.26 are 5 February', same(r.text, '2026-02-05') && same(r.two, '2026-02-05'), r);
    check('ISO text, and a Date at local midnight, stay the same day', same(r.iso, '2026-02-05') && same(r.local, '2026-08-31'), r);
    check('an impossible day/month is null, never swapped', same(r.us, null) && same(r.word, null), r);
    check('year first with / . or -', r.yf.join() === '2026-12-31,2026-12-31,2026-12-31,2026-02-05', r.yf);
    check('English month names', r.names.join() === '2026-12-31,2026-12-31,2026-12-31,2026-12-31,2026-09-05,2026-05-01', r.names);
    check('an impossible or partial one is still null', r.bad.every((x) => x === null), r.bad);
    // The two other imports, through their own file readers.
    const imp = await ev(async (n) => {
      const opts = [];
      const sheets = {
        eqi: [['code', 'name', 'last', 'next'], ['007', 'pump', n, '5/2/2026']],
        hear: [['employee', 'id', 'test date', 'gender'], ['a b', '012', n, 'm']],
      };
      const mock = (rows) => ({ read: (b, o) => { opts.push(!!(o && o.cellDates)); return { SheetNames: ['s'], Sheets: { s: {} } }; }, utils: { sheet_to_json: (ws, o) => rows.map((r) => r.map((c) => (typeof c === 'number' ? (o.raw ? c : new Date((c - 25569) * 86400000).toLocaleDateString('en-US', { timeZone: 'UTC' })) : c))) } });
      const f = new File([new Uint8Array([1])], 'a.xlsx');
      window.XLSX = mock(sheets.eqi); eqiXlRead(f); await new Promise((r) => setTimeout(r, 150));
      window.XLSX = mock(sheets.hear); hearXlRead(f); await new Promise((r) => setTimeout(r, 150));
      return { e: window._eqiXlData[0], h: window._hearXlData[0], opts };
    }, D2026_08_31);
    check('equipment import: both dates right, the code keeps its zeros', imp.e && imp.e.d === '2026-08-31' && imp.e.e === '2026-02-05' && imp.e.code === '007', imp.e);
    check('hearing import: the test date is right', imp.h && imp.h.test_date === '2026-08-31', imp.h);
  }

  console.log('\nD2b. dates that could not be read are counted before the import is approved; the NCR button comes back');
  {
    const r = await ev(async () => {
      const wait = () => new Promise((q) => setTimeout(q, 150)), f = new File([new Uint8Array([1])], 'a.xlsx'), o = { raw: [] };
      const mock = (name, rows) => ({ read: (b, p) => { o.raw.push(!!(p && p.raw)); return { SheetNames: [name], Sheets: { [name]: {} } }; }, utils: { sheet_to_json: () => rows } });
      const txt = (id) => document.getElementById(id).textContent, NC = ['#', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
      const ncr = (x, sd, u) => ['1', x, sd, 'rc', '', 'ca', 'own', u, '', ''], S = '\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4';
      const btn = document.getElementById('xl-ok');
      // the last row has no finding text, so it is not imported and its date is not counted
      window.XLSX = mock(S, [NC, ncr('b1', 'soon', '2026/12/31'), ncr('b2', '', '31/31/2026'), ncr('', 'soon', 'soon')]); xlRead(f); await wait();
      o.ncr = txt('xl-st'); DB.ncr = []; window.__sent = []; xlOk(); o.saved = window.__sent.length;
      window.XLSX = mock(S, [NC, ncr('b3', '1/9/2026', '')]); xlRead(f); await wait();
      o.ncr0 = txt('xl-st'); o.btn = [btn.disabled, /^\u25b6 \u05d9\u05d9\u05d1\u05d0$/.test(btn.textContent.trim()), btn.style.display]; xlOk(); o.saved2 = window.__sent.length;
      window.XLSX = mock('s', [['code', 'name', 'last', 'next'], ['1', 'p', 'soon', '5/2/2026']]); eqiXlRead(f); await wait(); o.eqi = txt('eqi-xl-st');
      eqiXlRead(new File(['code,name,last,next\n1,p,x1,x2\n'], 'a.csv')); await wait(); o.csv = txt('eqi-xl-st');
      window.XLSX = mock('s', [['employee', 'id', 'test date', 'birth'], ['a', '1', 'soon', 'n/a'], ['b', '2', '', 1965]]); hearXlRead(f); await wait(); o.hear = txt('hear-xl-st');
      return o;
    });
    check('NCR: 2 dates not read are said before saving, in a row that is imported only', /\u05e0\u05de\u05e6\u05d0\u05d5 2 .*\. 2 \u05ea\u05d0\u05e8\u05d9\u05db\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5/.test(r.ncr), r);
    check('nothing to say when every date was read', /\u05e0\u05de\u05e6\u05d0\u05d5 1 /.test(r.ncr0) && !/\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0/.test(r.ncr0), r.ncr0);
    check('equipment: one from Excel, two from CSV', /\u05ea\u05d0\u05e8\u05d9\u05da \u05d0\u05d7\u05d3 \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0/.test(r.eqi) && /\. 2 /.test(r.csv), r);
    check('hearing: text, n/a and a bare year', /\. 3 /.test(r.hear), r.hear);
    check('after an import the button works again with its own label', r.saved === 2 && !r.btn[0] && r.btn[1] && r.btn[2] === 'block' && r.saved2 === 3, r);
    check('a CSV goes in as plain text in the NCR and hearing imports (SheetJS reads 5/2/2026 as 2 May)', r.raw[0] && r.raw[1] && r.raw[3], r.raw);
  }

  console.log('\nD3. month arithmetic: end of month, and no UTC day lost');
  {
    const r = await ev(() => {
      DB.hearing_tests = [{ id: 'a', test_date: '2026-08-31' }, { id: 'b', test_date: '2027-01-15' }];
      window.prompt = () => '6'; window.confirm = () => true;
      _hearFillExp();
      const x = (d, c) => _eqiResolveExpiry({ inspection_date: d, cycle_months: c }, {});
      return {
        itp: [_itpNextDue('2026-08-31', 6, 'month'), _itpNextDue('2027-01-15', 6, 'month'), _itpNextDue('2026-03-26', 1, 'week'), _itpNextDue('2027-01-31', 1, 'day'), _itpNextDue('2028-02-29', 1, 'year')],
        eqi: [x('2026-08-31', 6), x('2027-01-15', 6)],
        hear: DB.hearing_tests.map((h) => h.e),
      };
    });
    check('inspection types', r.itp.join() === '2027-02-28,2027-07-15,2026-04-02,2027-02-01,2029-02-28', r.itp);
    check('equipment expiry from the inspection date', r.eqi.join() === '2027-02-28,2027-07-15', r.eqi);
    check('bulk hearing expiry', r.hear.join() === '2027-02-28,2027-07-15', r.hear);
    // The early hours of 1 January in Israel are still 31 December in UTC.
    const early = await browser.newContext({ locale: 'he-IL', timezoneId: 'Asia/Jerusalem' });
    const p2 = await early.newPage();
    await p2.route('**/*', (q) => q.request().url().startsWith('file://') ? q.continue() : q.abort());
    await p2.goto('file://' + FILE, { waitUntil: 'load' });
    const t = await p2.evaluate(() => {
      const keep = _ilNow; window._ilNow = () => '2027-01-01T00:30'; const RD = Date;
      window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.UTC(2026, 11, 31, 22, 30)); } static now() { return RD.UTC(2026, 11, 31, 22, 30); } };
      window.sbIns = function () {}; window.sdb = function () {}; window.addLog = function () {}; window.toast = function () {}; window.rTasks = function () {}; window.rDash = function () {};
      DB.tasks = []; DB.equip_inspections = [{ id: 'q1', n: 'late', e: '2026-12-20' }, { id: 'q2', n: 'soon', e: '2027-01-03' }, { id: 'q3', n: 'later', e: '2027-01-20' }];
      try { _eqiAutoTasksRun(); } catch (e) {}
      window.Date = RD; window._ilNow = keep;
      return DB.tasks.map((x) => x.due);
    });
    await early.close();
    check('D6. automatic equipment tasks: due today in Israel, or 7 days before the expiry', t.join() === '2027-01-01,2027-01-01,2027-01-13', t);
  }

  console.log('\nD4. an analysis or an apply the server did not save is not shown as saved');
  {
    const r = await ev(async () => {
      const wait = () => new Promise((q) => setTimeout(q, 120));
      const out = {};
      window._ncrRender = function () {}; window._ncrSel = function () {}; window.confirm = () => true;
      DB.ncr = [{ id: 'n1', num: 'NCR-1', d: 'guard rail missing on the north stairs of the store', rc: '', c: '', o: '', u: null }]; _nad = [DB.ncr[0]];
      _naf = { n1: { root_cause: 'cause', corrective_actions: ['act'], version: 1 } };
      window.__toasts = [];
      window.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      _ncrApply('n1'); await wait();
      out.apply = { rc: DB.ncr[0].rc, t: window.__toasts.join('|') };
      _naf = {}; _naVer = {}; window.__toasts = [];
      window._aiThin = () => false;
      window.fetch = (u) => Promise.resolve(/ncr_ai/.test(String(u)) ? { ok: false, status: 500, text: () => Promise.resolve(''), json: () => Promise.resolve({}) } : { ok: true, status: 200, json: () => Promise.resolve({ content: [{ text: '{"risk":"x","root_cause":"cause","corrective_actions":["a"]}' }] }) });
      _ncrAI('n1'); await wait();
      out.ai = { rc: _naf.n1 && _naf.n1.root_cause, v: _naf.n1 && _naf.n1.version, next: _naVer.n1 || 0, t: window.__toasts.join('|') };
      return out;
    });
    check('apply that updated 0 rows: the record is unchanged and the user is told', r.apply.rc === '' && /\u05e9\u05d2\u05d9\u05d0\u05d4/.test(r.apply.t), r.apply);
    check('analysis not saved (500): shown, with a message that it was not saved', r.ai.rc === 'cause' && !r.ai.v && r.ai.next === 0 && /\u05dc\u05d0 \u05e0\u05e9\u05de\u05e8/.test(r.ai.t), r.ai);
  }

  console.log('\nD5. the inspection history row goes through the queue that retries');
  {
    const r = await ev(async () => {
      window.__sent = []; window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
      await _eqiHistoryWrite('q1', { inspection_date: '2026-08-31', cycle_months: 6 }, {}, null);
      return window.__sent;
    });
    check('offline: the row is queued, not dropped', r.length === 1 && r[0][1] === 'equip_inspection_history' && r[0][2].equip_id === 'q1' && !!r[0][2].id, r);
  }

  console.log('\nD7. a double tap posts one comment');
  {
    const r = await ev(async () => {
      let n = 0; const wait = (ms) => new Promise((q) => setTimeout(q, ms));
      let i = document.getElementById('ncr-comment-input'); if (!i) { i = document.createElement('textarea'); i.id = 'ncr-comment-input'; document.body.appendChild(i); }
      window.fetch = (u, o) => { if (o && o.method === 'POST') n++; return wait(60).then(() => ({ ok: true, status: 201, json: () => Promise.resolve([]) })); };
      i.value = 'hello'; _ncrCommentAdd('n1'); _ncrCommentAdd('n1'); await wait(200);
      const first = n; i.value = 'again'; _ncrCommentAdd('n1'); await wait(200);
      window.fetch = () => Promise.reject(new TypeError('Failed to fetch')); i.value = 'kept'; _ncrCommentAdd('n1'); await wait(60);
      window.fetch = (u, o) => { if (o && o.method === 'POST') n++; return Promise.resolve({ ok: true, status: 201, json: () => Promise.resolve([]) }); };
      const kept = i.value; _ncrCommentAdd('n1'); await wait(60);
      return { first, n, kept };
    });
    check('two taps, one post', r.first === 1, r);
    check('the next comment, and a retry after a failure, still go out', r.n === 3 && r.kept === 'kept', r);
  }

  console.log('\nD8. every save of a tour hazard moves its version');
  {
    const r = await ev(() => {
      const OLD = '2026-10-01T00:00:00+00:00', row = () => ({ id: 'th-1', n: 1, d: '2026-10-01', dept: '\u05d9\u05d9\u05e6\u05d5\u05e8', descr: 'x', s: '\u05e4\u05ea\u05d5\u05d7', ts: OLD });
      const last = () => { const u = window.__sent.filter((x) => x[0] === 'upd' && x[1] === 'tour_hazards').pop(); return u && u[2].ts; };
      const out = {};
      DB.tour_hazards = [row()]; window.__sent = [];
      _genEdit('tour_hazards', 'th-1'); svThz(); out.edit = last();
      DB.tour_hazards = [row()]; window.__sent = [];
      _thzRckDo('th-1', true); out.recheck = last();
      DB.tour_hazards = [row()]; window.__sent = [];
      _mf = { dept: '\u05d9\u05d9\u05e6\u05d5\u05e8', closedNow: {} }; window._mfRender = function () {};
      const f = Object.getOwnPropertyNames(window).filter((k) => /^_?mf|^mgrField/i.test(k) && typeof window[k] === 'function' && /sbUpd\('tour_hazards'/.test(String(window[k])))[0];
      window[f]('th-1', true); out.close = last();
      return { out, OLD, f };
    });
    check('the form, the recheck and the close on the phone', ['edit', 'recheck', 'close'].every((k) => r.out[k] && r.out[k] > r.OLD), r);
  }

  {
    const r = await ev(async () => {
      const NEW = '2027-01-01T10:00:00.000Z', o = {};
      const run = async () => {
        DB.tour_hazards = [{ id: 'th-1', n: 1, resp: 'a', descr: 'old', ts: '2026-10-01T00:00:00Z' }]; _verSet('tour_hazards', 'th-1', '2026-10-01T00:00:00Z');
        _hzr = { reports: [] }; window._hzrRender = function () {}; window._hzrPicks = () => [];
        window._truApi = (u, b) => Promise.resolve(b.op === 'setResp' ? { ok: true, saved: true, row: { id: 'th-1', n: 1, resp: 'b', resp2: null, descr: 'from another device', ts: NEW } } : {});
        const s = document.createElement('select'); s.dataset.id = 'h:th-1'; s.dataset.d = 'x'; s.innerHTML = '<option>b</option>';
        await hzrSetResp(s); return [_verOf('tour_hazards', 'th-1') === NEW, DB.tour_hazards[0].descr];
      };
      o.a = await run();
      const keep = window._obLocalState; window._obLocalState = () => ({ 'th-1': 'upd' }); o.b = await run(); window._obLocalState = keep;
      return o;
    });
    check('a routing change from the app takes the saved row and its version, so the next edit is not a conflict with itself', r.a[0] && r.a[1] === 'from another device', r);
    check('a row with an edit still waiting keeps its own version', !r.b[0] && r.b[1] === 'old', r);
  }

  console.log('\nScreens');
  {
    const r = await ev(async () => {
      const wait = (ms) => new Promise((q) => setTimeout(q, ms)), o = {};
      document.querySelectorAll('.modal').forEach((m) => { if (m.style.display === 'block') closeModal(m.id); });
      openModal('m-ncr'); await wait(400);
      const b = document.querySelector('#m-ncr .close-btn'), c = b.getBoundingClientRect();
      o.close = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2) === b; closeModal('m-ncr');
      DB.docs = [{ id: 'd1', n: 'x' }]; askDel('docs', 'd1'); await wait(50);
      const m = document.getElementById('m-del-confirm').getBoundingClientRect();
      o.del = [Math.round(m.left + m.width / 2 - innerWidth / 2), Math.round(m.top + m.height / 2 - innerHeight / 2)]; cancelDel();
      empReport('round'); await wait(150); o.items = document.getElementById('round-items-list').children.length; closeModal('m-round');
      const T = _thzToday(), day = (n) => new Date(Date.parse(T + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
      o.thz = [0, 1, 2, 90].map((n) => { DB.tour_hazards = [{ id: 'a', n: 1, d: day(n), tour_no: 4, dept: _THZ_DEPTS[0] }]; thzNew(); const v = [document.getElementById('thz-d').value === day(n < 2 ? n : 0), document.getElementById('thz-tour').value]; closeModal('m-thz'); return v; });
      DB.drl = [{ id: 'r', ty: 't', d: '2026-01-01', p: null, dur: null }]; rDrl(); o.drl = [].map.call(document.querySelectorAll('#tb-drl td'), (x) => x.textContent).slice(2, 4);
      DB.rounds = [{ id: 'ro', d: '2026-01-01', theme: 'morning' }]; showView('rounds', 'ro'); o.theme = /morning/.test(document.getElementById('view-body').textContent);
      DB.tasks = [{ id: 'tt', title: 'x', source_table: 'ncr', source_id: 'zz' }]; showView('tasks', 'tt'); o.src = /ncr/.test(document.getElementById('view-body').textContent);
      o.label = ['locations', 'projects', 'inspection_types'].every((k) => /[\u05d0-\u05ea]/.test(_delDescribe(k, 'x').label));
      o.years = [].every.call(document.querySelectorAll('.cy'), (e) => e.textContent === _ilToday().slice(0, 4)) && document.querySelectorAll('.cy').length;
      o.net = typeof _netMsg === 'function' ? [_netMsg(new TypeError('Failed to fetch')), _netMsg(new TypeError('Load failed')), _netMsg(new Error('XLSX CDN failed')), _netMsg(new Error('HTTP 500')), _netMsg('forbidden')] : [];
      return o;
    });
    check('the close button is on top of the title', r.close, r);
    check('the delete dialog is in the middle of the screen', Math.abs(r.del[0]) < 3 && Math.abs(r.del[1]) < 3, r.del);
    check('the worker round opens with its checklist', r.items > 3, r.items);
    check('a new hazard keeps the tour of today or yesterday only', JSON.stringify(r.thz) === '[[true,"4"],[true,"4"],[true,""],[true,""]]', r.thz);
    check('a drill with no participants and no duration shows -', r.drl.join() === '-,-', r.drl);
    check('no table or theme key on the record page and in the delete dialog', !r.theme && !r.src && r.label, r);
    check('the copyright year is this year', r.years >= 20, r.years);
    check('a network error in Hebrew, other errors as they are', r.net.slice(0, 3).every((x) => x === 'אין חיבור לשרת, נסה שוב') && r.net[3] === 'HTTP 500' && r.net[4] === 'forbidden', r.net);
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
