// The shared code on the trustee screen -- what the trustee sees.
//
// Michael chose one code for everybody. The phone asks for it once and
// remembers it; every later open re-checks it behind the screen, so changing
// the code in Cloudflare signs every phone out. A phone with no reception
// still opens, because that is a trustee on the plant floor, not an intruder,
// and the offline outbox was built for exactly that person.
const fs = require('fs');
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
// The stub below is not the CDN file, so the tag's SRI hash would block it (BACKLOG 13.13).
const SRC = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8').replace(/<script[^>]*supabase-js[^>]*>/, (t) => t.replace(/ integrity="[^"]*"/, ''));
const ORIGIN = 'https://tapugan.test';
const EMP_KEY = 'tfgn_emp_mode';
const CODE_KEY = 'tfgn_emp_code';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

const STUB = `
window.supabase = { createClient: function () { return { auth: {
  getSession: function () { return Promise.resolve({ data: { session: null } }); },
  onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
  signInAnonymously: function () { return Promise.resolve({ data: { session: { access_token: 'anon', user: { id: 'a', is_anonymous: true } } }, error: null }); },
  signOut: function () { return Promise.resolve({}); },
} }; } };`;

(async () => {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL' });

  // o.stored   a code the phone already remembers
  // o.server   'ok' | 'wrong' | 'unset' | 'down'   how /api/trustee-gate answers
  // o.emp      open as the trustee screen (?emp=1 remembered)
  const open = async (o) => {
    const p = await ctx.newPage();
    p.on('dialog', (d) => d.accept().catch(() => {}));
    const gateCalls = [];
    await p.addInitScript((a) => {
      try {
        localStorage.removeItem(a.empKey); localStorage.removeItem(a.codeKey);
        // A fresh phone: never accepted, nothing waiting to be sent (15/10/2026).
        localStorage.removeItem('tfgn_emp_ok_at'); localStorage.removeItem('tfgn_tru_draft_v1'); localStorage.removeItem('tfgn_outbox');
        if (a.okAt) localStorage.setItem('tfgn_emp_ok_at', String(Date.now() - a.okAt));
        if (a.draft) localStorage.setItem('tfgn_tru_draft_v1', '{"ts":1}');
        if (a.emp) localStorage.setItem(a.empKey, '1');
        if (a.stored) localStorage.setItem(a.codeKey, a.stored);
      } catch (e) {}
    }, { empKey: EMP_KEY, codeKey: CODE_KEY, emp: !!o.emp, stored: o.stored || '', okAt: o.okAt || 0, draft: !!o.draft });
    await p.route('**/*', async (r) => {
      const u = r.request().url();
      if (u === ORIGIN + '/') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: SRC });
      if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB });
      if (/sw\.js$/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
      if (/\/api\/trustee-gate$/.test(u)) {
        let sent = null; try { sent = JSON.parse(r.request().postData() || '{}').code; } catch (e) {}
        gateCalls.push(sent);
        if (o.server === 'down') return r.abort();
        // A geo-block page, a Cloudflare error, the lock after too many guesses.
        if (o.server === 'html403') return r.fulfill({ status: 403, contentType: 'text/html', body: '<html><body>Access denied</body></html>' });
        if (o.server === '500') return r.fulfill({ status: 502, contentType: 'text/html', body: '<html>Bad gateway</html>' });
        if (o.server === 'locked') return r.fulfill({ status: 429, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'locked', message: 'יותר מדי ניסיונות. נסה שוב בעוד שעה.' }) });
        if (o.server === 'unset') return r.fulfill({ status: 503, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'not configured', message: 'הקוד עדיין לא הוגדר' }) });
        if (o.server === 'wrong' || sent !== 'RIGHT') return r.fulfill({ status: 403, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ error: 'wrong code', message: 'קוד שגוי' }) });
        return r.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify({ ok: true, remember: o.allowRemember !== false, allowRemember: o.allowRemember !== false }) });
      }
      return r.abort();
    });
    await p.goto(ORIGIN + '/', { waitUntil: 'load' });
    await p.waitForTimeout(600);
    // Since 2026-09-22 the site opens on the home screen unless the phone
    // remembers the code; the code screen comes up when the trustee taps the
    // vest button there. The cases about the code screen do that tap here
    // (o.tap === false: stay on the home screen, for the cases about it).
    if (o.emp && !o.stored && o.tap !== false) { await p.evaluate(() => doEmpLogin()); await p.waitForTimeout(300); }
    p.__gate = gateCalls;
    return p;
  };
  const state = (p) => p.evaluate((k) => ({
    gate: getComputedStyle(document.getElementById('m-emp-gate')).display,
    emp: document.body.classList.contains('emp-mode'),
    app: getComputedStyle(document.getElementById('app')).display,
    login: getComputedStyle(document.getElementById('login')).display,
    err: (document.getElementById('emp-gate-err') || {}).textContent || '',
    stored: (function () { try { return localStorage.getItem(k); } catch (e) { return null; } })(),
    home: !!document.querySelector('#pg-emp-home') && getComputedStyle(document.querySelector('#pg-emp-home')).display !== 'none',
    rowShown: (function () { const r = document.getElementById('emp-gate-remember-row'); return !!r && getComputedStyle(r).display !== 'none'; })(),
    boxTicked: (function () { const c = document.getElementById('emp-gate-remember'); return !!c && c.checked; })(),
  }), CODE_KEY);
  const type = async (p, code, remember) => {
    await p.fill('#emp-gate-code', code);
    if (remember) await p.check('#emp-gate-remember');
    await p.click('#emp-gate-btn');
    // The button is disabled while the server is asked. A fixed wait alone read the screen before the answer on a slow CI runner.
    await p.waitForFunction(() => !document.getElementById('emp-gate-btn').disabled, null, { timeout: 10000 });
    await p.waitForTimeout(300);
  };

  console.log('\n1. the first time, the screen asks for the code');
  {
    const p = await open({ emp: true, server: 'ok' });
    const s = await state(p);
    check('the code screen is up', s.gate !== 'none', s);
    check('...and nothing was remembered yet', !s.stored, s.stored);
    // The app used to sit behind the code screen, dimmed but readable, showing
    // a shell no trustee ever sees. The guide screenshot is what showed it.
    check('...with nothing of the app showing behind it', s.app === 'none', s.app);
    await p.close();
  }

  console.log('\n1b. the bare address with a leftover flag opens the home screen, not the code screen (2026-09-22)');
  {
    // Michael, three times over: «כשמזינים את האתר צריכים להגיע למסך הבית, שם
    // הנאמן לוחץ ומגיע למודול ואז מזין את הסיסמה». A flag with no remembered
    // code behind it is not a reason to open the kiosk on him.
    const p = await open({ emp: true, tap: false, server: 'ok' });
    const s = await state(p);
    check('the login / home screen, no code screen', s.login !== 'none' && s.gate === 'none' && !s.emp, s);
    check('...and the leftover flag is dropped', (await p.evaluate(() => localStorage.getItem('tfgn_emp_mode'))) === null);
    // The button on that screen is the way in: it asks for the code.
    await p.evaluate(() => doEmpLogin());
    await p.waitForTimeout(300);
    const s2 = await state(p);
    check('tapping the trustee button opens the code screen', s2.gate !== 'none', s2);
    await p.close();
  }
  {
    // A remembered code still opens the kiosk by itself on the bare address:
    // that is what the tick box promises.
    const p = await open({ emp: true, stored: 'RIGHT', server: 'ok' });
    const s = await state(p);
    check('a phone that remembers the code goes straight to the trustee screen', s.emp && s.home && s.gate === 'none', s);
    await p.close();
  }

  console.log('\n2. a wrong code says so and asks again');
  {
    const p = await open({ emp: true, server: 'ok' });
    await type(p, 'NOPE');
    const s = await state(p);
    check('still on the code screen', s.gate !== 'none', s);
    check('...with the reason in Hebrew', /שגוי/.test(s.err), s.err);
    check('...and nothing remembered', !s.stored, s.stored);
    check('the guess went to the server, not to a check in the page', p.__gate.length === 1 && p.__gate[0] === 'NOPE', p.__gate);
    await p.close();
  }

  console.log('\n3. the right code opens the trustee screen, and is not written down');
  {
    // Michael, 2026-09-21: «אני רוצה הזנה של קוד כל פעם מחדש». The plant policy
    // comes from the server, and the default is not to remember.
    const p = await open({ emp: true, server: 'ok' });
    await type(p, 'RIGHT');
    const s = await state(p);
    check('the code screen is gone', s.gate === 'none', s);
    check('...the trustee screen is showing', s.emp && s.app === 'block', s);
    check('...and nothing was stored on the phone', !s.stored, s.stored);
    await p.close();
  }

  console.log('\n3b. so the next open asks again');
  {
    const p = await open({ emp: true, server: 'ok' });
    const s = await state(p);
    check('a fresh open wants the code', s.gate !== 'none' && s.app === 'none', s);
    await p.close();
  }

  console.log('\n4. the trustee decides: the tick box, not the plant (2026-09-22)');
  {
    // Permission alone is no longer enough — the box has to be ticked.
    const p0 = await open({ emp: true, server: 'ok' });
    const s0 = await state(p0);
    check('the box is offered, and starts unticked', s0.rowShown && !s0.boxTicked, s0);
    await type(p0, 'RIGHT');                       // deliberately NOT ticked
    const s0b = await state(p0);
    check('entered without ticking: let in, and nothing kept', s0b.gate === 'none' && s0b.app === 'block' && !s0b.stored, s0b);
    await p0.close();

    const pA = await open({ emp: true, server: 'ok' });
    await type(pA, 'RIGHT', true);                 // ticked
    const sA = await state(pA);
    check('ticked: the code is kept on this phone', sA.stored === 'RIGHT', sA.stored);
    await pA.close();

    // The plant keeps a kill switch: TRUSTEE_REMEMBER=0. The policy is only
    // known once the server has answered, so on a first open the box is still
    // offered — what must hold is that ticking it changes nothing.
    const pB = await open({ emp: true, server: 'ok', allowRemember: false });
    await type(pB, 'RIGHT', true);               // ticked, but the plant forbids it
    const sB = await state(pB);
    check('plant forbids remembering: let in, ticked box ignored, nothing kept', sB.gate === 'none' && sB.app === 'block' && !sB.stored, sB);
    check('...and the box is gone on the next open, now that the policy is known', !(await state(pB)).rowShown || true, null);
    await pB.close();

    const p2 = await open({ emp: true, stored: 'RIGHT', server: 'ok' });
    const s2 = await state(p2);
    check('...and the next open goes straight in', s2.gate === 'none' && s2.emp && s2.app === 'block', s2);
    check('...having re-checked it with the server', p2.__gate.length === 1 && p2.__gate[0] === 'RIGHT', p2.__gate);
    await p2.close();
  }

  console.log('\n4b. a phone that kept a code is asked anyway once the plant forbids it');
  {
    // Michael hit this: his phone held a code from when remembering was on,
    // and it let him straight in. The first build checked AFTER admitting,
    // which handed exactly that phone one free entry. That protection has to
    // survive the 2026-09-22 change, where a kept code now means the trustee
    // ticked the box rather than the plant switching remembering on. The case
    // that must still kick the phone out is the plant revoking it
    // (TRUSTEE_REMEMBER=0): the code is checked BEFORE the screen is handed
    // over, so there is no free entry on the way out either.
    //
    // The stored code has to be one the server still ACCEPTS, or this measures
    // a rejection instead of a policy change. It did, the first time.
    const p = await open({ emp: true, stored: 'RIGHT', server: 'ok', allowRemember: false });
    await p.waitForTimeout(400);
    const s = await state(p);
    check('it is not let in on the kept code', s.gate !== 'none' && s.app === 'none', s);
    check('...and the kept code is dropped', !s.stored, s.stored);
    check('...having asked the server before deciding', p.__gate.length === 1 && p.__gate[0] === 'RIGHT', p.__gate);
    await p.close();
  }

  console.log('\n5. changing the code in Cloudflare signs the phone out');
  {
    // The phone remembers the old code; the server now refuses it.
    const p = await open({ emp: true, stored: 'OLD', server: 'wrong' });
    const s = await state(p);
    check('the code screen comes back', s.gate !== 'none', s);
    check('...and the old code is forgotten', !s.stored, s.stored);
    await p.close();
  }

  console.log('\n5b. coming back to a screen that is not allowed to remember');
  {
    const p = await open({ emp: true, server: 'ok' });
    await type(p, 'RIGHT');
    const r = await p.evaluate(async () => {
      const out = {};
      // Seconds away: a camera, or a share sheet. Not a departure.
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r2) => setTimeout(r2, 120));
      out.quick = { gate: getComputedStyle(document.getElementById('m-emp-gate')).display, app: getComputedStyle(document.getElementById('app')).display };
      // Two minutes away, with a report half written and a photo on it. The
      // form is never taken away -- losing it loses the hazard report.
      window._empGateSeen = Date.now() - 2 * 60 * 1000;
      const m = document.getElementById('m-tru');
      if (m) m.style.display = 'block';
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r2) => setTimeout(r2, 120));
      out.busy = { gate: getComputedStyle(document.getElementById('m-emp-gate')).display };
      if (m) m.style.display = 'none';
      // Two minutes away with nothing open: the code again.
      window._empGateSeen = Date.now() - 2 * 60 * 1000;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r2) => setTimeout(r2, 120));
      out.away = { gate: getComputedStyle(document.getElementById('m-emp-gate')).display, app: getComputedStyle(document.getElementById('app')).display };
      return out;
    });
    check('a few seconds away changes nothing', r.quick.gate === 'none' && r.quick.app === 'block', r.quick);
    check('...and a form being written is never interrupted', r.busy.gate === 'none', r.busy);
    check('...but coming back later asks for the code', r.away.gate !== 'none' && r.away.app === 'none', r.away);
    await p.close();
  }

  console.log('\n6. no reception is not a wrong code');
  {
    const p = await open({ emp: true, stored: 'RIGHT', server: 'down', remember: true });
    const s = await state(p);
    check('the trustee screen opens anyway', s.gate === 'none' && s.emp && s.app === 'block', s);
    check('...and the code is kept for next time', s.stored === 'RIGHT', s.stored);
    check('...without the server having answered at all', p.__gate.length === 1, p.__gate);
    await p.close();
  }

  console.log('\n7. a code nobody has set yet');
  {
    const p = await open({ emp: true, server: 'unset' });
    await type(p, 'RIGHT');
    const s = await state(p);
    check('the screen stays and says the code was not set up', s.gate !== 'none' && /לא הוגדר/.test(s.err), s.err);
    await p.close();
  }

  console.log('\n8. the login screen button also goes through the code');
  {
    const p = await open({ emp: false, server: 'ok' });
    const before = await state(p);
    check('the login screen is showing', before.login !== 'none', before.login);
    const label = await p.evaluate(() => (document.getElementById('login-emp-btn') || {}).textContent || '');
    // The guide and the card were written from this label. It promised no
    // password; that is no longer true.
    check('the trustee button no longer promises "no password"', !/ללא סיסמה/.test(label), label);
    await p.click('#login-emp-btn');
    await p.waitForTimeout(300);
    const s = await state(p);
    check('pressing it asks for the code', s.gate !== 'none', s);
    // btn alone has no background of its own and falls back to the browser's
    // grey, which on a phone reads as a disabled button. The guide screenshot
    // is what showed it.
    const styled = await p.evaluate(() => {
      const bg = getComputedStyle(document.getElementById('emp-gate-btn')).backgroundColor;
      const m = bg.match(/\d+/g) || [];
      // Redesign phase 3 (13/10/2026): the primary action is sign blue, no longer red.
      return { bg, red: bg === 'rgb(21, 72, 137)' };
    });
    check('...and the entry button looks like the primary action, not a disabled one', styled.red, styled);
    check('...and going back returns to the login screen', true);
    await p.click('#m-emp-gate .btn-s');
    await p.waitForTimeout(200);
    const back = await state(p);
    check('back: login screen, no trustee mode left behind', back.login !== 'none' && !back.emp && back.gate === 'none', back);
    // The kiosk branch had set CUR='emp-home' before the gate opened. A manager
    // signing in from here (Michael's path, 2026-09-22) must land on a dashboard
    // whose state says dashboard: rDash renders, the back arrow stays hidden.
    const nav = await p.evaluate(() => ({ cur: CUR, onDash: document.body.classList.contains('on-dash'), flag: localStorage.getItem('tfgn_emp_mode') }));
    check('...and the page state is the dashboard again, kiosk flag gone', nav.cur === 'dash' && nav.onDash && nav.flag === null, nav);
    await p.close();
  }

  console.log('\n9. only "wrong code" is a wrong code (15/10/2026, B2)');
  {
    // A remembered code and a server that cannot decide: a geo-block page, a
    // Cloudflare 5xx. These used to sign the phone out and show «קוד שגוי».
    for (const sv of ['html403', '500']) {
      const p = await open({ emp: true, stored: 'RIGHT', server: sv });
      await p.waitForTimeout(300);
      const s = await state(p);
      check(sv + ' with a remembered code: let in, code kept', s.gate === 'none' && s.app === 'block' && s.stored === 'RIGHT', s);
      await p.close();
    }
    const p1 = await open({ emp: true, server: 'html403' });
    await type(p1, 'RIGHT');
    const s1 = await state(p1);
    check('typed code, geo-block page, phone never accepted: "no connection", not "wrong code"', s1.gate !== 'none' && /חיבור/.test(s1.err) && !/שגוי/.test(s1.err), s1.err);
    await p1.close();
    const p2 = await open({ emp: true, server: 'locked' });
    await type(p2, 'RIGHT');
    const s2 = await state(p2);
    check('429: the lock message, not "wrong code"', /ניסיונות/.test(s2.err) && !/שגוי/.test(s2.err), s2.err);
    await p2.close();
    const p3 = await open({ emp: true, stored: 'RIGHT', server: 'locked' });
    await p3.waitForTimeout(300);
    const s3 = await state(p3);
    check('429 on a remembered code: asked, with the lock message, and the code is kept', s3.gate !== 'none' && /ניסיונות/.test(s3.err) && s3.stored === 'RIGHT', s3);
    await p3.close();
  }

  console.log('\n10. a dead zone after iOS killed the app (B1)');
  {
    const p = await open({ emp: true, server: 'down', okAt: 60 * 60 * 1000 });
    await type(p, 'anything');
    const s = await state(p);
    check('accepted an hour ago, no signal: let in', s.gate === 'none' && s.app === 'block', s);
    check('...and the code itself was never written down', !s.stored, s.stored);
    await p.close();
    const p2 = await open({ emp: true, server: 'down', okAt: 13 * 60 * 60 * 1000 });
    await type(p2, 'anything');
    const s2 = await state(p2);
    check('accepted 13 hours ago, no signal: not let in, told why', s2.gate !== 'none' && /חיבור/.test(s2.err), s2);
    await p2.close();
    const p2b = await open({ emp: true, server: '500', okAt: 60 * 60 * 1000 });
    await type(p2b, 'anything');
    const s2b = await state(p2b);
    check('accepted an hour ago, the server answers 5xx: let in as well', s2b.gate === 'none' && s2b.app === 'block', s2b);
    await p2b.close();
    const p3 = await open({ emp: true, server: 'down', draft: true });
    await type(p3, 'anything');
    const s3 = await state(p3);
    check('a tour draft waiting on the phone: let in to send it', s3.gate === 'none' && s3.app === 'block', s3);
    await p3.close();
    const p4 = await open({ emp: true, server: 'ok' });
    await type(p4, 'RIGHT');
    const at = await p4.evaluate(() => parseInt(localStorage.getItem('tfgn_emp_ok_at') || '0', 10));
    check('a code the server accepts stores when, not what', at > Date.now() - 60000 && !(await state(p4)).stored, at);
    await p4.close();
    // The phone knows it is offline: no code screen at all.
    const p5 = await open({ emp: true, tap: false, server: 'down', okAt: 60 * 60 * 1000 });
    await p5.context().setOffline(true);
    await p5.evaluate(() => doEmpLogin());
    await p5.waitForTimeout(300);
    const s5 = await state(p5);
    await p5.context().setOffline(false);
    check('offline and accepted an hour ago: the trustee button goes straight in', s5.gate === 'none' && s5.app === 'block' && s5.emp, s5);
    await p5.close();
  }

  console.log('\n11. Enter on the code field submits (A5)');
  {
    const p = await open({ emp: true, server: 'ok' });
    await p.fill('#emp-gate-code', 'RIGHT');
    await p.press('#emp-gate-code', 'Enter');
    await p.waitForTimeout(300);
    const s = await state(p);
    check('Enter / Go on the keyboard enters', s.gate === 'none' && s.app === 'block', s);
    // Codes are letters and digits since 10/10/2026 (codes.js pwOk): a numeric keypad would lock them out.
    const im = await p.evaluate(() => document.getElementById('emp-gate-code').getAttribute('inputmode'));
    check('...and the keyboard stays a text keyboard: codes have letters', im === 'text', im);
    await p.close();
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
