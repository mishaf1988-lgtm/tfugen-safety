// Layout defects on a phone (24/12/2026): labels of the morning-round history shifted under the wrong value (one cell spans
// four headers), the buttons of a long form floated 28px above the bottom, area names in the heat map were cut, the close
// button pushed the first field aside in five forms, and texts were cut with no sign.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL', isMobile: true, hasTouch: true })).newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    document.getElementById('login').style.display = 'none'; document.getElementById('app').style.display = 'block';
    window.sbIns = window.sbUpd = window.sdb = window.addLog = function () {}; window._currentUser = { username: 'admin' }; _isAdmin = true;
  });

  await page.evaluate(() => { DB.rounds = [{ id: 'r1', d: '2026-12-01', inspector: 'דנה', fire: true, s: 'הושלם' }]; goPage('round'); });
  await page.waitForTimeout(100);
  const l = await page.evaluate(() => [...document.querySelectorAll('#tb-round tr:first-child td')].map((t) => [t.getAttribute('data-label') || '', t.textContent.trim()]));
  check('morning round: each label fits its value', l[0][0] === 'תאריך' && l[1][0] === 'מפקח' && l[2][0] === 'תוצאות' && l[3][0] === 'סטטוס' && l[3][1] === 'הושלם' && l[4][0] === '', l);
  const span = await page.evaluate(() => [...document.querySelectorAll('#tb-round tr:first-child td')].reduce((s, t) => s + t.colSpan, 0) - [...document.getElementById('tb-round').closest('table').querySelectorAll('thead th')].reduce((s, t) => s + t.colSpan, 0));
  check('the header and the row have the same number of columns', span === 0, span);

  const foot = await page.evaluate(async () => {
    const o = {};
    for (const id of ['m-ncr', 'm-ptw', 'm-leg', 'm-thz']) {
      openModal(id); const m = document.getElementById(id), f = m.querySelector('.modal-footer');
      await new Promise((r) => setTimeout(r, 400)); m.scrollTop = 0;
      const a = m.getBoundingClientRect(), b = f.getBoundingClientRect(); m.scrollTop = 1e6; const c = f.getBoundingClientRect();
      const last = f.lastElementChild.getBoundingClientRect();
      o[id] = { long: m.scrollHeight > m.clientHeight, top: Math.round(a.bottom - b.bottom), end: Math.round(a.bottom - c.bottom), side: Math.round(b.left - a.left) + Math.round(a.right - b.right), room: Math.round(a.bottom - last.bottom) };
      closeModal(id);
    }
    return o;
  });
  check('long forms: the buttons sit on the bottom edge, at the start and at the end', Object.values(foot).every((x) => x.long && x.top === 0 && Math.abs(x.end) <= 1 && Math.abs(x.side) <= 2), foot);
  check('and keep room under them', Object.values(foot).every((x) => x.room >= 12), foot);

  const t = await page.evaluate(async () => {
    const o = {};
    for (const id of ['m-loc', 'm-itype', 'm-prj', 'm-itp', 'm-notif']) {
      openModal(id); await new Promise((r) => setTimeout(r, 350));
      const m = document.getElementById(id), x = m.querySelector('.close-btn').getBoundingClientRect(), h = m.querySelector('.modal-title');
      const next = h ? h.nextElementSibling : null; let n = next; while (n && !n.offsetHeight) n = n.nextElementSibling;
      const flds = [...m.querySelectorAll('.modal-body .field')].filter((e) => e.offsetParent);
      o[id] = { title: !!h, below: !!n && n.getBoundingClientRect().top >= x.bottom - 1, first: flds[0] ? Math.round(flds[0].getBoundingClientRect().top - x.bottom) : 0 };
      closeModal(id);
    }
    return o;
  });
  check('five forms: a form title, and nothing beside the close button', Object.values(t).every((x) => x.title && x.below && x.first >= 0), t);

  const h = await page.evaluate(() => {
    const names = ['מחלקת אחזקה וחדר מכונות', 'מחסן חומרי גלם ואריזה', 'רציף טעינה'], now = new Date().toISOString().slice(0, 7) + '-01';
    DB.near_miss = names.map((a, i) => ({ id: 'a' + i, d: now, area: a, descr: 'x', s: 'פתוח' })); goPage('dash'); rDash();
    const box = document.getElementById('dash-heat');
    return { cut: [...box.querySelectorAll('tr[data-heat-area]')].map((r) => { const c = r.cells[0]; return [c.textContent, c.scrollWidth > c.clientWidth + 1]; }), wide: box.scrollWidth - box.clientWidth, up: [...box.querySelectorAll('tr[data-heat-area]')].map((r) => r.lastElementChild.scrollWidth - r.lastElementChild.clientWidth) };
  });
  check('heat map: full area names, nothing wider than the card', h.cut.length === 3 && h.cut.every((x) => !x[1]) && h.wide <= 0 && h.up.every((x) => x <= 1), h);

  const c = await page.evaluate(() => {
    const long = 'מעקה רופף '.repeat(12);
    DB.near_miss = [{ id: 'l', d: '2026-12-01', descr: long, s: 'פתוח' }, { id: 'k', d: '2026-12-01', descr: 'קצר', s: 'פתוח' }];
    DB.inc = [{ id: 'l', d: long, dt: '2026-12-01', s: 'פתוח' }, { id: 'k', d: 'קצר', dt: '2026-11-01', s: 'פתוח' }]; DB.ins = [{ id: 'l', d: '2026-12-01', fn: long }, { id: 'k', d: '2026-12-01', fn: 'א & ב' }];
    rNm(); rInc(); rIns(); const q = (id, col) => [...document.querySelectorAll('#' + id + ' tr')].map((r) => r.cells[col].textContent.trim());
    return { nm: q('tb-nm', 2), inc: q('tb-inc', 1), ins: q('tb-ins', 4) };
  });
  check('a cut text ends with ..., a short one does not', ['nm', 'inc', 'ins'].every((k) => c[k].filter((x) => x.includes('...')).length === 1) && c.ins.includes('א & ב'), c);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
