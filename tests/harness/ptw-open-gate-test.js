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
  const sql1 = fs.readFileSync(path.resolve(__dirname, '../../migrations/2026-12-11_ptw_open_gate.sql'), 'utf8');
  const sql = fs.readFileSync(path.resolve(__dirname, '../../migrations/2026-12-11_ptw_open_gate_v2.sql'), 'utf8');
  const sql3 = fs.readFileSync(path.resolve(__dirname, '../../migrations/2026-12-11_ptw_open_gate_v3.sql'), 'utf8');
  check('migration v3: a substantive change to an approved wk- permit sets it back to pending (cancel stays cancel)', /elsif changed and NEW\.s is distinct from 'מבוטל' then\s+NEW\.s := 'ממתין לאישור'/.test(sql3) && ['con', 'area', 'location_id', 'dep', '"desc"', 'ds', 'de', 'ts', 'te', 'wkr', 'num'].every((k) => sql3.indexOf('OLD.' + k) >= 0 && sql3.indexOf('NEW.' + k + ' := OLD.' + k) >= 0) && /o_types <> n_types/.test(sql3));
  check('migration v3: a closed wk- permit keeps what was approved', /if changed and OLD\.s = 'סגור' then\s+NEW\.con := OLD\.con/.test(sql3));
  check('migration v3: keeps the v2 rules', /NEW\.safety := OLD\.safety/.test(sql3) && (sql3.match(/errcode = 'P0001'/g) || []).length === 3);
  check('migration v1: trigger on ptw before insert or update', /create trigger ptw_open_gate before insert or update on public\.ptw/i.test(sql1));
  check('migration v2: the server role passes first', /if current_user in \('service_role', 'postgres', 'supabase_admin'\) then\s+return NEW/.test(sql));
  check('migration v2: approved = outside the server NOT_APPROVED list', /na text\[\] := array\['ממתין לאישור', 'נדחה', 'מבוטל', 'סגור'\]/.test(sql));
  check('migration v2: from not approved (or empty) to approved (or empty) is refused', /\(NEW\.s is null or not \(NEW\.s = any\(na\)\)\) and \(OLD\.s is null or OLD\.s = any\(na\)\)/.test(sql));
  check('migration v2: safety of a wk- permit is kept (only the server writes the gates)', /NEW\.safety := OLD\.safety/.test(sql));
  check('migration v2: a new wk- row only from the server, and its id cannot change', /created only by the server/.test(sql) && /id cannot change/.test(sql));
  check('migration v2: errcode P0001 (400, not 403 that the outbox reads as arrived)', (sql.match(/errcode = 'P0001'/g) || []).length === 3);

  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'he-IL' })).newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const r = await page.evaluate(async () => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window._currentUser = { username: 'michael' }; _isAdmin = true; _applyRoleGates();
    window.sdb = function () {}; window.addLog = function () {};
    const sent = []; window.sbIns = function (t, row) { sent.push(['ins', row.id, row.s, row.safety]); }; window.sbUpd = function (t, row) { sent.push(['upd', row.id, row.s, row.safety, row.con, row.ds]); };
    window.__alerts = []; window.alert = function (m) { window.__alerts.push(String(m)); };
    window.toast = function () {};
    const reasks = []; window._obDrain = function () { reasks.push(['drain']); return Promise.resolve(); }; window._ptwApi = function (b) { reasks.push([b.op, b.id]); return Promise.resolve({ ok: true, j: {} }); };
    const OPEN = 'פתוח', PEND = 'ממתין לאישור', CLOSED = 'סגור';
    DB.ptw = [
      { id: 'wk-2026-12-18-1', con: 'קבלן א', s: PEND },
      { id: 'wk-2026-12-18-2', con: 'קבלן ב', s: OPEN, safety: '[הרשאה] x', ds: '2026-12-18' },
      { id: 'wk-2026-12-18-4', con: 'קבלן ו', s: OPEN, types: 'עבודות חמות, עבודה בגובה' },
      { id: 'wk-2026-12-18-5', con: 'קבלן ז', s: OPEN },
      { id: 'wk-2026-12-18-3', con: 'קבלן ד', s: PEND, safety: '[חסר לאישור] בדיקת גז' },
      { id: 'p-local-1', con: 'קבלן ג', s: PEND },
      { id: 'x-wk-2026-12-18-1', con: 'קבלן ה', s: PEND },
    ];
    const save = (id, s, f) => {
      const before = sent.length, alerts = window.__alerts.length;
      if (id) _svEditing.ptw = id; else delete _svEditing.ptw;
      g('ptw-num').value = '';
      g('ptw-con').value = (f && f.con) || 'קבלן'; g('ptw-st').value = s; g('ptw-ds').value = (f && f.ds) || '';
      ['ptw-hot', 'ptw-hgt'].forEach((k) => { const el = g(k); if (el) el.checked = !!(f && f[k.slice(4)]); });
      svPtw();
      delete _svEditing.ptw;
      return { sent: sent.slice(before), alert: window.__alerts.slice(alerts)[0] || '' };
    };
    const out = {
      pendToOpen: save('wk-2026-12-18-1', OPEN),
      rowAfter: DB.ptw.filter((x) => x.id === 'wk-2026-12-18-1')[0].s,
      pendToRun: save('wk-2026-12-18-3', 'בביצוע'),
      pendEdit: save('wk-2026-12-18-3', PEND),
      gateKept: DB.ptw.filter((x) => x.id === 'wk-2026-12-18-3')[0].safety,
      openEdit: save('wk-2026-12-18-2', OPEN, { con: 'קבלן ב', ds: '2026-12-18' }),
      openToRun: save('wk-2026-12-18-2', 'בביצוע', { con: 'קבלן ב', ds: '2026-12-18' }),
      openClose: save('wk-2026-12-18-2', CLOSED, { con: 'קבלן ב', ds: '2026-12-18' }),
      closedEdit: save('wk-2026-12-18-2', CLOSED, { con: 'קבלן אחר', ds: '2027-01-12' }),
      cancelEdit: save('wk-2026-12-18-5', 'מבוטל', { con: 'קבלן אחר' }),
      sameCon: (function () { const x = save('wk-2026-12-18-4', OPEN, { con: 'קבלן ו', hgt: true, hot: true }); return x; })(),
      moveDate: save('wk-2026-12-18-4', OPEN, { con: 'קבלן ו', hgt: true, hot: true, ds: '2027-01-12' }),
      ordinaryOpen: save('p-local-1', OPEN),
      newOrdinary: save(null, OPEN),
      wkInside: save('x-wk-2026-12-18-1', OPEN),
    };
    await new Promise((res) => setTimeout(res, 50));
    out.reasks = reasks;
    return out;
  });
  check('a wk- permit pending -> open by hand: nothing sent', r.pendToOpen.sent.length === 0, r.pendToOpen);
  check('...the manager is told it opens only through the approval', /רק באישור דרך הרשימה/.test(r.pendToOpen.alert), r.pendToOpen.alert);
  check('...the local row keeps its status', r.rowAfter === 'ממתין לאישור', r.rowAfter);
  check('a wk- permit pending -> "in progress" by hand (approved to the server): nothing sent', r.pendToRun.sent.length === 0 && /רק באישור/.test(r.pendToRun.alert), r.pendToRun);
  check('editing a pending wk- permit saves, without safety (the gates stay)', r.pendEdit.sent.length === 1 && r.pendEdit.sent[0][3] === '[חסר לאישור] בדיקת גז' && r.gateKept === '[חסר לאישור] בדיקת גז', r);
  check('approved wk- permit, a date moved into the plant stop: saved, back to pending, the manager is told', r.moveDate.sent.length === 1 && r.moveDate.sent[0][2] === 'ממתין לאישור' && r.moveDate.sent[0][5] === '2027-01-12' && /חזר לאישור/.test(r.moveDate.alert), r.moveDate);
  check('...and the approval mail is asked for that permit, after the outbox drained', JSON.stringify(r.reasks) === JSON.stringify([['drain'], ['reask', 'wk-2026-12-18-4']]), r.reasks);
  check('a closed wk- permit: a new contractor and date are not sent, the manager is told', r.closedEdit.sent.length === 1 && r.closedEdit.sent[0][4] === 'קבלן ב' && r.closedEdit.sent[0][5] === '2026-12-18' && r.closedEdit.sent[0][2] === 'סגור' && /היתר סגור לא משתנה/.test(r.closedEdit.alert), r.closedEdit);
  check('cancelling an approved wk- permit with a change stays a cancel (no approval asked)', r.cancelEdit.sent.length === 1 && r.cancelEdit.sent[0][2] === 'מבוטל' && !r.cancelEdit.alert, r.cancelEdit);
  check('approved wk- permit: the same values (work types in another order) save with no note', r.sameCon.sent.length === 1 && !r.sameCon.alert, r.sameCon);
  check('an open wk- permit can move to "in progress"', r.openToRun.sent.length === 1 && !r.openToRun.alert, r.openToRun);
  check('editing an open wk- permit with no substantive change saves as open, with no note', r.openEdit.sent.length === 1 && r.openEdit.sent[0][2] === 'פתוח' && !r.openEdit.alert, r.openEdit);
  check('closing an open wk- permit still saves', r.openClose.sent.length === 1 && r.openClose.sent[0][2] === 'סגור', r.openClose);
  check('an ordinary (not wk-) permit can still be opened by hand', r.ordinaryOpen.sent.length === 1 && !r.ordinaryOpen.alert, r.ordinaryOpen);
  check('a new permit typed in the app can still be open', r.newOrdinary.sent.length === 1 && !r.newOrdinary.alert, r.newOrdinary);
  check('wk- only at the start of the id: "x-wk-..." is an ordinary permit', r.wkInside.sent.length === 1 && !r.wkInside.alert, r.wkInside);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
