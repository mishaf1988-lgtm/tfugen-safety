// 01/01/2027: "saved views" and "my tasks" follow the signed-in user (the address inside the session token),
// not the site's admin. Views saved before the fix stay listed; the alert settings stay one shared row.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ locale: 'he-IL' })).newPage();
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  const r = await page.evaluate(() => {
    window.sdb = function () {}; window.toast = function () {}; window.closeModal = function () {};
    window.__w = []; window.sbIns = (t, x) => window.__w.push([t, x]); window.sbUpd = (t, x) => window.__w.push([t, x]);
    const tok = (email) => 'x.' + btoa(JSON.stringify({ email })).replace(/=+$/, '') + '.y';
    _sbToken = tok('dana@example.com');
    _currentUser = { username: 'dana', full_name: 'דנה לוי', role: 'מנהל' };
    DB.saved_views = [{ id: 'old', user_email: SITE.adminEmail, page_slug: 'ncr', name: 'ישנה', filters: {} },
      { id: 'other', user_email: 'someone@example.com', page_slug: 'ncr', name: 'של אחר', filters: {} }];
    _svSave('ncr', 'חדשה', {});
    DB.notification_prefs = [{ id: SITE.adminEmail, prefs: { trustee_hazard: { inapp: true } } }];
    const out = { who: _svUser(), saved: window.__w[0][1].user_email, list: _svListForPage('ncr').map((v) => v.name),
      names: _meNames(), adminName: SITE.adminEmail.split('@')[0], notif: _notifEnabled('trustee_hazard', 'inapp') };
    window._notifEnableRecommended(); saveNotifSettings();
    out.asOther = window.__w.filter((x) => x[0] === 'notification_prefs').length;
    _sbToken = tok(SITE.adminEmail);
    window._notifEnableRecommended();
    _sbToken = tok('dana@example.com');
    out.prefsIds = window.__w.filter((x) => x[0] === 'notification_prefs').map((x) => x[1].id === SITE.adminEmail);
    out.ownerAsDana = _osigIsOwner();
    _sbToken = tok(SITE.adminEmail);
    out.ownerAsAdmin = _osigIsOwner();
    _sbToken = '';
    out.noTokenUser = _svUser();
    _currentUser = { username: 'admin', role: 'אדמין' };
    out.noTokenAdmin = _svUser() === SITE.adminEmail;
    return out;
  });
  check('the signed-in user, from the token', r.who === 'dana@example.com' && r.saved === 'dana@example.com', r);
  check('a new view and an old one are listed, not a third person\'s', r.list.length === 2 && r.list.includes('ישנה') && r.list.includes('חדשה'), r.list);
  check('"my tasks" names are hers, not the admin\'s', r.names.includes('דנה לוי') && r.names.includes('dana') && !r.names.includes(r.adminName), r.names);
  check('alert settings stay on the shared row, and only the owner writes it', r.notif === true && r.asOther === 0 && r.prefsIds.length === 1 && r.prefsIds[0] === true, r);
  check('the owner signature card follows the signed-in account', r.ownerAsDana === false && r.ownerAsAdmin === true, r);
  check('without a session token a named user is not taken for the admin', r.noTokenUser === '' && r.noTokenAdmin, r);
  check('no page errors', !errs.length, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
