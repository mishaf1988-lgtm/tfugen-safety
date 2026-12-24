// "Today" is Israel's day everywhere (24/12/2026): between midnight and 02:00-03:00 the UTC date is still yesterday, so the
// morning round of today was "not done", forms opened with yesterday's date and a closed task got the wrong day. Also: an
// expired contractor insurance was in no list, the meeting-data caption did not fit the "closed" column, and a hazard mail
// the server refused was still written in the log as sent.
const fs = require('fs');
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
(async () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
  const left = src.split('\n').map((l, i) => [i + 1, l]).filter((x) => /new Date\(\)\.toISOString\(\)\.(split\('T'\)\[0\]|(substring|slice|substr)\(0, ?10\))/.test(x[1])).map((x) => x[0]);
  check('no "today" from the UTC clock is left in the page', left.length === 0, left);
  // A print window has none of the app's functions: a helper of the app inside its script stops the whole script.
  check('print windows do not call the app\'s _ilToday', !/__rptName=[^;]*_ilToday/.test(src));
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL', timezoneId: 'Asia/Jerusalem' })).newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.clock.setFixedTime(new Date('2026-12-24T23:30:00Z')); // 25/12/2026 01:30 in Israel
  await page.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' });
  await page.evaluate(() => {
    document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
    window.sbIns = window.sbUpd = window.sdb = function () {}; window.__log = []; window.addLog = function (m) { __log.push(m); };
    window._currentUser = { username: 'admin' }; _isAdmin = true;
  });
  const r = await page.evaluate(() => {
    const st = () => { rRound(); return document.getElementById('round-today-status').textContent; };
    DB.rounds = [{ id: 'a', d: '2026-12-24', inspector: 'אתמול' }]; const before = st();
    DB.rounds.push({ id: 'b', d: '2026-12-25', inspector: 'דנה' }); return { today: _ilToday(), before, after: st() };
  });
  check('at 01:30 the round of yesterday is not the round of today', r.today === '2026-12-25' && r.before.includes('טרם'), r);
  check('the round of today is found', r.after.includes('דנה'), r);

  const c = await page.evaluate(() => {
    DB.ctr = [{ id: '1', n: 'א', e: '2027-12-01', ins: '2026-11-01', tr: 'הוכשר', s: 'פעיל' }, { id: '2', n: 'ב', e: '2027-12-01', ins: '2027-11-01', tr: 'הוכשר', s: 'פעיל' }]; goPage('ctr');
    const t = document.getElementById('tb-ctr').closest('table'), h = [...t.querySelectorAll('thead th')].map((x) => x.textContent), i = h.indexOf('ביטוח');
    const out = { i, n: h.length, cells: t.querySelector('tbody tr').cells.length, v: [...t.querySelectorAll('tbody tr')].map((x) => x.cells[i] ? x.cells[i].textContent : ''), agr: [...t.querySelectorAll('tbody tr')].map((x) => x.cells[3].textContent) };
    DB.ctr = []; rCtr(); out.empty = t.querySelector('tbody td').colSpan; return out;
  });
  check('contractors: an insurance column, expired is marked', c.i === 4 && c.v[0] === 'פג' && c.v[1] === '01/11/2027' && c.agr[0] === '01/12/2027', c);
  check('header, rows and the empty row have the same columns', c.n === c.cells && c.empty === c.n, c);

  const log = await page.evaluate(async () => {
    const out = {}; let ans; window._truApi = () => Promise.resolve(ans); window._hzrRender = function () {};
    const run = async (k, status, a) => { ans = a; __log.length = 0; _hzr = { ask: { ds: ['x'], test: false, status } }; hzrAskYes(); await new Promise((r) => setTimeout(r, 20)); out[k] = __log.slice(); };
    for (const st of [false, true]) {
      await run(st + ' refused', st, { ok: false, unsynced: true, error: 'e' });
      await run(st + ' failed', st, { ok: false, sent: [], failed: [{ dept: 'x', error: 'e' }] });
      await run(st + ' none', st, null);
      await run(st + ' sent', st, { ok: true, sent: [{ dept: 'מעבדות', to: ['a'] }] });
    }
    return out;
  });
  check('a mail that was not sent is not in the log', Object.keys(log).filter((k) => !/ sent$/.test(k)).every((k) => log[k].length === 0), log);
  check('a mail that was sent is', ['false sent', 'true sent'].every((k) => log[k].length === 1 && log[k][0].includes('מעבדות')), log);

  const un = src.replace(/\\u([0-9a-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  check('meeting data: the caption says each week by its column', un.includes('(חדשים בשבוע: מיום הישיבה הקודמת עד יום לפני הישיבה. נסגרו בשבוע: 7 ימים, עד יום הישיבה וכולל אותו)'));
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
