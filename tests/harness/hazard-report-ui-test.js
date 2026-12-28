// The department report screen (stage 4, 28/09): what the manager sees before
// sending, and what is sent. _truApi stubbed with the server's shape.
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
  page.on('dialog', (d) => { page._dlg = d.message(); d.accept().catch(() => {}); });
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.addLog = function () {}; window._calls = [];
    const rep = (dept, count, to, old) => ({ dept, title: 't', to, cc: ['sviva@tapugan.co.il'], count, old: old || 0, overdue: count ? 1 : 0, rows: Array.from({ length: count }, (_, i) => ({ n: i + 1, descr: 'מפגע ' + i, resp: 'אחזקה', status: i < (old || 0) ? 'פתוח - מסיור קודם!' : 'פתוח', due: '01/10/2026', old: i < (old || 0), overdue: i === 0 })) });
    window._truApi = function (p, b) {
      window._calls.push([p, b]);
      if (b.op === 'preview') return Promise.resolve({ ok: true, canSend: true, reports: [rep('מעצבים', 2, ['Worker8@tapugan.co.il'], 1), rep('תוצג', 0, ['Worker10@tapugan.co.il']), rep('מעבדות', 1, [])] });
      return Promise.resolve({ ok: true, sent: [{ dept: 'מעצבים', to: ['Worker8@tapugan.co.il'], cc: [], count: 2 }], skipped: [], failed: [] });
    };
    goPage('thz');
  });
  const btn = await page.$('#pg-thz [onclick="hzrOpen()"]');
  check('a "דוח למחלקות" button on the tours screen', !!btn);
  await page.evaluate(() => hzrOpen());
  await page.waitForTimeout(100);
  const v = await page.evaluate(() => {
    const picks = Array.from(document.querySelectorAll('#hzr .hz-pick')).map((x) => ({ d: x.dataset.d, on: x.checked, dis: x.disabled }));
    return { picks, text: document.getElementById('hzr').textContent, calls: window._calls.slice(), wide: document.getElementById('hzr').scrollWidth };
  });
  check('asks the server for the preview', v.calls[0][0] === '/api/hazard-report' && v.calls[0][1].op === 'preview', v.calls);
  check('a department with open hazards and a recipient: ticked', v.picks[0].d === 'מעצבים' && v.picks[0].on && !v.picks[0].dis, v.picks);
  check('nothing open, or no recipient: cannot be ticked', v.picks[1].dis && v.picks[2].dis && !v.picks[1].on, v.picks);
  check('shows אל / עותק, the count and "מסיור קודם"', /אל: Worker8@tapugan\.co\.il/.test(v.text) && /עותק: sviva@tapugan\.co\.il/.test(v.text) && /2 פתוחים \(1 מסיור קודם\), 1 עברו את היעד/.test(v.text) && /עבר היעד/.test(v.text) && /אין נמען בגיליון נמענים/.test(v.text), v.text.slice(0, 300));
  check('fits a phone', v.wide <= 375, v.wide);
  const ask = await page.evaluate(() => { hzrSend(); const a = document.getElementById('hzr-ask'); return { text: a ? a.textContent : '', calls: window._calls.length }; });
  check('asks inside the page (no browser dialog), nothing sent yet', /לשלוח את הדוח ל-1 מחלקות: מעצבים/.test(ask.text) && ask.calls === 1 && !page._dlg, ask);
  await page.evaluate(() => hzrAskYes());
  await page.waitForTimeout(100);
  const s = await page.evaluate(() => ({ calls: window._calls.slice(), text: document.getElementById('hzr').textContent }));
  check('sends only the ticked departments', s.calls[1] && s.calls[1][1].op === 'send' && s.calls[1][1].depts.join() === 'מעצבים', s.calls);
  check('shows what was sent', /מעצבים: נשלח ל-1 נמענים \(2 מפגעים\)/.test(s.text), s.text.slice(0, 200));
  await page.evaluate(() => { hzrOpen(); });
  await page.waitForTimeout(100);
  const t = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#hzr button')).find((x) => /שלח לי לבדיקה/.test(x.textContent)); hzrSend(true); const a = document.getElementById('hzr-ask'); const txt = a ? a.textContent : ''; hzrAskYes(); return { has: !!b, txt }; });
  await page.waitForTimeout(100);
  const tc = await page.evaluate(() => window._calls.slice(-1)[0]);
  check('a "שלח לי לבדיקה" button: asks, then sends with test:true', t.has && tc[1].op === 'send' && tc[1].test === true && /לבדיקה, רק אליך/.test(t.txt), [tc, t.txt]);

  console.log('\n  BACKLOG 14.8: a retry after a lost answer repeats the key');
  const rk = await page.evaluate(async () => {
    const real = window._truApi, keys = [], wait = () => new Promise((r) => setTimeout(r, 50));
    let mode = 'lost';
    window._truApi = function (p, b) {
      if (b.op === 'preview') return real(p, b);
      keys.push(b.key);
      if (mode === 'lost') return Promise.reject(new Error('timeout'));
      return Promise.resolve({ ok: true, sent: [{ dept: 'מעצבים', to: ['Worker8@tapugan.co.il'], cc: [], count: 2, again: mode === 'again' }], skipped: [], failed: [] });
    };
    const press = async () => { hzrSend(); hzrAskYes(); await wait(); };
    await press(); await press();
    mode = 'again'; await press();
    const text = document.getElementById('hzr').textContent;
    mode = 'ok'; await press();
    // 28/12/2026: a lost send, then "send me a test", then send again.
    const from = keys.length;
    mode = 'lost'; await press();
    hzrSend(true); hzrAskYes(); await wait();
    await press();
    mode = 'ok'; await press();
    window._truApi = real;
    return { keys, text, after: keys.slice(from) };
  });
  check('a key on the send; the same key after a lost answer and on the retry that succeeds', !!rk.keys[0] && rk.keys[0] === rk.keys[1] && rk.keys[1] === rk.keys[2], rk.keys);
  check('after a full success: a new key for the next press', rk.keys[3] && rk.keys[3] !== rk.keys[2], rk.keys);
  check('a test send in the middle keeps the real send\'s key', !!rk.after[0] && rk.after[2] === rk.after[0] && rk.after[1] !== rk.after[0], rk.after);
  check('a department the server skipped as already sent says so', /מעצבים: נשלח ל-1 נמענים \(2 מפגעים\) \(כבר נשלח קודם, לא נשלח שוב\)/.test(rk.text), rk.text.slice(0, 200));

  console.log('\n  upgrade review 16: a save in Excel not taken yet');
  const un = await page.evaluate(async () => {
    const rep = (dept, count, to) => ({ dept, title: 't', to, cc: [], count, old: 0, overdue: 0, rows: [] });
    let pulled = false; window._calls = [];
    window._truApi = function (p, b) {
      window._calls.push([p, b]);
      if (p === '/api/hazard-file') { pulled = true; return Promise.resolve({ ok: true, pushed: true, pulled: { hazards: 1 } }); }
      if (b.op === 'preview') return Promise.resolve({ ok: true, canSend: true, unsynced: !pulled, reports: [rep('מעצבים', 2, ['Worker8@tapugan.co.il']), rep('תוצג', 1, ['Worker10@tapugan.co.il'])] });
      return Promise.resolve({ ok: true, sent: [], skipped: [], failed: [] });
    };
    hzrOpen(); await new Promise((r) => setTimeout(r, 60));
    const res = { banner: (document.getElementById('hzr-unsynced') || {}).textContent || '' };
    document.querySelector('#hzr .hz-pick[data-d="תוצג"]').checked = false;   // the manager unticks one
    hzrSend(); res.askWarn = (document.getElementById('hzr-ask') || {}).textContent || '';
    hzrAskNo();
    document.querySelector('#hzr .hz-pick[data-d="תוצג"]').checked = false;
    hzrPullNow(); await new Promise((r) => setTimeout(r, 80));
    res.calls = window._calls.map((c) => [c[0], c[1].op || '']);
    res.bannerAfter = !!document.getElementById('hzr-unsynced');
    res.ask = (document.getElementById('hzr-ask') || {}).textContent || '';
    hzrAskYes(); await new Promise((r) => setTimeout(r, 50));
    res.send = window._calls.slice(-1)[0][1];
    return res;
  });
  check('a banner "קלוט עכשיו ואז שלח" when the file has a save not taken yet', /עוד לא נקלטה/.test(un.banner) && /קלוט עכשיו ואז שלח/.test(un.banner), un.banner);
  check('sending anyway: the confirmation says the report goes by what is in the app', /הדוח ייצא לפי מה שבאפליקציה/.test(un.askWarn), un.askWarn);
  check('"קלוט עכשיו": runs the file sync, reloads the preview, the banner is gone', JSON.stringify(un.calls.slice(-2)) === JSON.stringify([['/api/hazard-file', ''], ['/api/hazard-report', 'preview']]) && !un.bannerAfter, un.calls);
  check('"... ואז שלח": goes straight to the confirmation, with the departments that were ticked', /מעצבים/.test(un.ask) && !/תוצג/.test(un.ask), un.ask);
  check('after taking it, the send is a normal one (no "anyway")', un.send && un.send.op === 'send' && un.send.anyway === false && un.send.depts.join() === 'מעצבים', un.send);
  // 14/10/2026: the status mail card, his text kept across re-renders, sent as op statusSend.
  const stt = await page.evaluate(async () => {
    window._hzr = null; hzrOpen(); await new Promise((r) => setTimeout(r, 50));
    const card = document.getElementById('hzr-status'), ta = document.getElementById('hzr-note');
    if (!card || !ta) return { card: !!card };
    ta.value = 'היום נסגרו המעקות'; ta.dispatchEvent(new Event('input'));
    hzrStatus(); const ask = (document.getElementById('hzr-ask') || {}).textContent || '';
    const kept = (document.getElementById('hzr-note') || {}).value;
    hzrAskYes(); await new Promise((r) => setTimeout(r, 50));
    return { card: true, ask, kept, send: window._calls.slice(-1)[0], sent: !!document.querySelector('#hzr .hz-card') && /נשלח/.test(document.getElementById('hzr').textContent) };
  });
  check('status card on the report screen, with a text box', stt.card, stt);
  check('status: asks inside the page, names it and the departments, keeps the text', /מייל סטטוס/.test(stt.ask) && /מעצבים/.test(stt.ask) && stt.kept === 'היום נסגרו המעקות', stt);
  check('status: sends op statusSend with the ticked departments and his text', stt.send && stt.send[1].op === 'statusSend' && stt.send[1].depts.indexOf('מעצבים') >= 0 && stt.send[1].note === 'היום נסגרו המעקות' && stt.send[1].test === false && stt.sent, stt.send);
  const su = await page.evaluate(async () => {
    const orig = window._truApi, sent = [];
    window._truApi = function (p, b) {
      if (b.op === 'statusSend') { sent.push(b); return Promise.resolve(b.anyway ? { ok: true, at: '2026-12-24T10:00:00Z', sent: [], skipped: [], failed: [] } : { ok: false, unsynced: true, error: 'UNSYNCED-MSG' }); }
      return orig(p, b).then((j) => (b.op === 'preview' ? Object.assign({}, j, { unsynced: false }) : j));
    };
    window._hzr = null; hzrOpen(); await new Promise((r) => setTimeout(r, 50));
    hzrStatus(); hzrAskYes(); await new Promise((r) => setTimeout(r, 50));
    const text = document.getElementById('hzr').textContent, banner = !!document.getElementById('hzr-unsynced');
    hzrStatus(); const ask = (document.getElementById('hzr-ask') || {}).textContent || ''; hzrAskYes(); await new Promise((r) => setTimeout(r, 50));
    window._truApi = orig;
    return { sent: sent.map((b) => b.anyway), text, banner, ask };
  });
  check('status refused for a save in Excel: the reason and the banner show, the next press warns and sends "anyway"', /UNSYNCED-MSG/.test(su.text) && su.banner && /עוד לא נקלטה/.test(su.ask) && JSON.stringify(su.sent) === '[false,true]', su);
  check('the screen no longer says the mail is kept in Sent Items', await page.evaluate(() => !/ונשמר בפריטים שנשלחו/.test(document.getElementById('hzr').textContent) && /לא נשמר בפריטים שנשלחו/.test(document.getElementById('hzr').textContent)));
  const sl = await page.evaluate(async () => {
    const orig = window._truApi;
    window._truApi = function (p, b) { if (b.op === 'preview') return orig(p, b).then((j) => Object.assign({}, j, { statusLast: { 'מעצבים': '2026-10-01T08:00:00Z' } })); return orig(p, b); };
    window._hzr = null; hzrOpen(); await new Promise((r) => setTimeout(r, 50));
    const t = (d) => ((document.querySelector('#hzr [data-st="' + d + '"]') || {}).textContent || '');
    const out = { m: t('מעצבים'), x: t('תוצג'), all: Array.from(document.querySelectorAll('#hzr [data-st]')).map((e) => e.dataset.st) };
    window._truApi = orig; return out;
  });
  check('each department card says when it last got a status (DD/MM/YYYY), or that it never did', /סטטוס אחרון: 01\/10\/2026/.test(sl.m) && /עוד לא נשלח/.test(sl.x), sl);
  // 14/10/2026 (Michael: "change the routing before sending, across the system"): a select per row.
  const rr = await page.evaluate(async () => {
    const orig = window._truApi, calls = [];
    DB.tour_hazards = [{ id: 'th-1', n: 1, resp: 'מנהל המחלקה' }];
    let respNow = 'מנהל המחלקה';
    window._truApi = function (p, b) {
      calls.push(b.op);
      if (b.op === 'setResp') { respNow = b.resp; return Promise.resolve({ ok: true, saved: true, resp: b.resp }); }
      if (b.op === 'preview') return Promise.resolve({ ok: true, canSend: true, reports: [
        { dept: 'מעצבים', title: 't', to: ['Worker8@tapugan.co.il'], cc: [], count: 1, old: 0, overdue: 0, rows: [{ id: 'h:th-1', n: 1, descr: 'מפגע א', resp: respNow, status: 'פתוח', due: '' }] },
        { dept: 'מעבדות', title: 't', to: ['lab@t'], cc: [], count: 1, old: 0, overdue: 0, rows: [{ id: 't:tr1', n: 'נ-1', descr: 'נאמן', resp: 'מנהל המחלקה + חשמל', status: 'פתוח', due: '' }] }] });
      return orig(p, b);
    };
    window._hzr = null; hzrOpen(); await new Promise((r) => setTimeout(r, 50));
    const sels = Array.from(document.querySelectorAll('#hzr select.hzr-resp'));
    const out = { n: sels.length, opts: sels[0] && Array.from(sels[0].options).map((o) => o.value), cur: sels[0] && sels[0].value, odd: sels[1] && sels[1].value };
    document.querySelector('#hzr .hz-pick[data-d="מעצבים"]').checked = false;
    sels[0].value = 'אחזקה'; const res = await hzrSetResp(sels[0]);
    out.res = res; out.calls = calls.slice();
    out.after = (document.querySelector('#hzr select.hzr-resp') || {}).value;
    out.open = !!document.querySelector('#hzr details[open]');
    out.local = DB.tour_hazards[0].resp;
    out.pickKept = document.querySelector('#hzr .hz-pick[data-d="מעצבים"]').checked === false;
    window._truApi = orig; return out;
  });
  check('a routing select on each row, the form\'s five choices, current value selected', rr.n === 2 && rr.opts.join() === 'מנהל המחלקה,אחזקה,חשמל,הנדסה,בטיחות' && rr.cur === 'מנהל המחלקה', rr);
  check('a computed value not in the list (מנהל המחלקה + חשמל) shows as the current one', rr.odd === 'מנהל המחלקה + חשמל', rr.odd);
  check('changing it: saved (setResp), the preview reloads, the row shows the new value, its list stays open', rr.res === 'ok' && rr.calls.join() === 'preview,setResp,preview' && rr.after === 'אחזקה' && rr.open, rr);
  check('...the local copy updated, and the ticks the manager set are kept', rr.local === 'אחזקה' && rr.pickKept, rr);
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
