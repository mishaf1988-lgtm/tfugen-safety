// 11/12/2026 (DECISIONS "נעילה במסד"): a works-link permit (id wk-...) opens only through the approval in
// works.js (decideCore, ctrGate of the plant stop). The database refuses any other path (trigger ptw_open_gate,
// migrations/2026-12-11_ptw_open_gate.sql); svPtw stops the manual save first, so it does not sit red in the outbox.
// Checks: the app refuses a manual "open" on a wk- permit that was not open, and still saves every allowed case;
// the migration file keeps the server path (service_role) and the conditions the live trigger was verified with.
const fs = require('fs');
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const sql = fs.readFileSync(path.resolve(__dirname, '../../migrations/2026-12-11_ptw_open_gate.sql'), 'utf8');
  check('migration: trigger on ptw before insert or update', /create trigger ptw_open_gate before insert or update on public\.ptw/i.test(sql));
  check('migration: the server role passes', /current_user not in \('service_role', 'postgres', 'supabase_admin'\)/.test(sql));
  check('migration: only wk- permits moving to open', /NEW\.id like 'wk-%' and NEW\.s = 'פתוח'/.test(sql));
  check('migration: an update counts a status or id change', /OLD\.s is distinct from NEW\.s or OLD\.id is distinct from NEW\.id/.test(sql));
  check('migration: an upsert over an already open row passes', /not exists \(select 1 from public\.ptw p where p\.id = NEW\.id and p\.s = 'פתוח'\)/.test(sql));
  check('migration: errcode P0001 (400, not 403 that the outbox reads as arrived)', /errcode = 'P0001'/.test(sql));

  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'he-IL' })).newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window._currentUser = { username: 'michael' }; _isAdmin = true; _applyRoleGates();
    window.sdb = function () {}; window.addLog = function () {};
    const sent = []; window.sbIns = function (t, row) { sent.push(['ins', row.id, row.s]); }; window.sbUpd = function (t, row) { sent.push(['upd', row.id, row.s]); };
    window.__alerts = []; window.alert = function (m) { window.__alerts.push(String(m)); };
    window.toast = function () {};
    const OPEN = 'פתוח', PEND = 'ממתין לאישור', CLOSED = 'סגור';
    DB.ptw = [
      { id: 'wk-2026-12-18-1', con: 'קבלן א', s: PEND },
      { id: 'wk-2026-12-18-2', con: 'קבלן ב', s: OPEN },
      { id: 'p-local-1', con: 'קבלן ג', s: PEND },
    ];
    const save = (id, s) => {
      const before = sent.length, alerts = window.__alerts.length;
      if (id) _svEditing.ptw = id; else delete _svEditing.ptw;
      g('ptw-con').value = 'קבלן'; g('ptw-st').value = s;
      svPtw();
      delete _svEditing.ptw;
      return { sent: sent.slice(before), alert: window.__alerts.slice(alerts)[0] || '' };
    };
    return {
      pendToOpen: save('wk-2026-12-18-1', OPEN),
      rowAfter: DB.ptw.filter((x) => x.id === 'wk-2026-12-18-1')[0].s,
      openEdit: save('wk-2026-12-18-2', OPEN),
      openClose: save('wk-2026-12-18-2', CLOSED),
      ordinaryOpen: save('p-local-1', OPEN),
      newOrdinary: save(null, OPEN),
    };
  });
  check('a wk- permit pending -> open by hand: nothing sent', r.pendToOpen.sent.length === 0, r.pendToOpen);
  check('...the manager is told it opens only through the approval', /רק באישור דרך הרשימה/.test(r.pendToOpen.alert), r.pendToOpen.alert);
  check('...the local row keeps its status', r.rowAfter === 'ממתין לאישור', r.rowAfter);
  check('editing a wk- permit that is already open still saves', r.openEdit.sent.length === 1 && r.openEdit.sent[0][2] === 'פתוח', r.openEdit);
  check('closing an open wk- permit still saves', r.openClose.sent.length === 1 && r.openClose.sent[0][2] === 'סגור', r.openClose);
  check('an ordinary (not wk-) permit can still be opened by hand', r.ordinaryOpen.sent.length === 1 && !r.ordinaryOpen.alert, r.ordinaryOpen);
  check('a new permit typed in the app can still be open', r.newOrdinary.sent.length === 1 && !r.newOrdinary.alert, r.newOrdinary);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
