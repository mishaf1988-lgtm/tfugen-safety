// One risk scale, the one of the matrix (Michael, 24/12/2026): 12-16 high, 4-9 medium, 1-3 acceptable. The list and the
// home page used 15 and 9, so score 12 was red in the matrix and orange in the list, and score 4 was "low" in the list and
// "not acceptable" in the text under the matrix.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 600) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' })).newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => {
    document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
    window.sdb = window.addLog = function () {}; window._currentUser = { username: 'admin' }; _isAdmin = true;
    DB.rsk = []; for (let p = 1; p <= 4; p++) for (let s = 1; s <= 4; s++) DB.rsk.push({ id: p + 'x' + s, d: 'ד', a: 'א', p, sv: s });
    goPage('rsk'); rskTab('mat');
    const list = {}, mat = {};
    [...document.querySelectorAll('#tb-rsk tr')].forEach((t, i) => { const x = DB.rsk[i], b = t.cells[5].querySelector('.b'); list[x.p + 'x' + x.sv] = [t.cells[4].textContent, b.textContent, b.className]; });
    const rows = [...document.querySelectorAll('#rsk-matrix-host table tbody tr')];
    rows.forEach((t) => { const c = [...t.cells].slice(-4); c.forEach((e, i) => { const n = parseInt(e.firstElementChild.textContent, 10); mat[n] = getComputedStyle(e).backgroundColor; }); });
    let cap = null; const k0 = window._renderDashKpis; window._renderDashKpis = function (c) { cap = c.critRisks; return k0.apply(this, arguments); };
    goPage('dash'); rDash();
    const dash = document.getElementById('dash-risk-top').textContent;
    DB.rsk = [{ id: 'a', d: 'x', p: 3, sv: 4 }, { id: 'b', d: 'x', p: 2, sv: 2 }, { id: 'c', d: 'x', p: 1, sv: 3 }]; rDash();
    const top = document.getElementById('dash-risk-top').textContent, kpi = cap;
    DB.rsk = [{ id: 'z', d: 'x', a: 'y' }]; rRsk(); const none = [...document.querySelector('#tb-rsk tr').cells].slice(4, 6).map((x) => x.textContent);
    return { list, mat, dash, top, kpi, none, legend: document.getElementById('rsk-matrix-host').textContent };
  });
  const want = (n) => n >= 12 ? ['גבוה', 'bR', 'rgb(204, 31, 31)'] : n >= 4 ? ['בינוני', 'bY', 'rgb(249, 168, 0)'] : ['קביל', 'bG', 'rgb(22, 163, 74)'];
  check('the list: all 16 combinations by the scale', Object.keys(r.list).length === 16 && Object.keys(r.list).every((k) => { const n = k[0] * k[2], w = want(n), l = r.list[k]; return +l[0] === n && l[1] === w[0] && l[2].includes(w[1]); }), r.list);
  check('the matrix has the same colours', [1, 2, 3, 4, 6, 8, 9, 12, 16].every((n) => r.mat[n] === want(n)[2]), r.mat);
  check('the text under the matrix says the same limits', /1-3/.test(r.legend) && /4-9/.test(r.legend) && /12-16/.test(r.legend));
  check('home page: 12 red, 4 orange, 3 green', (r.top.match(/🔴|🟠|🟢/gu) || []).join('') === '🔴🟠🟢', r.top);
  check('home page: the number counts from 12', r.kpi === 1, r.kpi);
  check('a risk with no score has no level', r.none.join() === '-,-', r.none);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
