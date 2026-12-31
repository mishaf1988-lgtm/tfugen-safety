// The day count on the home screen. 31/12/2026 at 10:21 the "coming week" list said "tomorrow" next to
// today's date: a YYYY-MM-DD date is read as UTC midnight (02:00 in Israel) and the difference was rounded up.
// Also: closing the search window must not ask about unsaved changes, and a real form still must.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Jerusalem' });
  const page = await context.newPage();
  await page.route(/^https?:/, (r) => r.abort());
  await page.clock.install({ time: new Date('2026-12-31T08:00:00Z') });
  await page.goto(HTML);
  await page.clock.runFor(1000);
  for (const hour of ['00:30', '01:30', '02:30', '10:21', '23:30']) {
    await page.clock.setFixedTime(new Date('2026-12-31T' + hour + ':00+02:00'));
    const r = await page.evaluate(() => ({
      today: du('2026-12-31'), next: du('2027-01-01'), in3: du('2027-01-03'), past: du('2026-12-30'),
      review: _easpReviewMeta({ review_date: '2026-12-31' }).label,
    }));
    check(hour + ': today 0, tomorrow 1, 03/01 is 3, yesterday -1', r.today === 0 && r.next === 1 && r.in3 === 3 && r.past === -1, r);
    check(hour + ': a review due today reads "today", not "in 0 days"', r.review === 'היום', r.review);
  }
  const asks = await page.evaluate(() => {
    let n = 0; window.confirm = () => { n++; return false; };
    const type = (modal, id) => { openModal(modal); const el = document.getElementById(id); el.focus(); el.dispatchEvent(new Event('pointerdown', { bubbles: true })); el.value = 'x'; };
    type('m-gsearch', 'gsearch-q'); const searchClosed = closeAsk('m-gsearch'); const afterSearch = n;
    openModal('m-ncr'); const f = document.querySelector('#m-ncr textarea, #m-ncr input[type="text"], #m-ncr input:not([type])');
    f.focus(); f.dispatchEvent(new Event('pointerdown', { bubbles: true })); f.value = 'x'; const formClosed = closeAsk('m-ncr');
    return { searchClosed, afterSearch, formClosed, afterForm: n, box: !!document.getElementById('yn-close') };
  });
  check('the search window closes without asking', asks.searchClosed === true && asks.afterSearch === 0, asks);
  check('a changed form still asks, and stays open on "no"', asks.formClosed === false && asks.afterForm === 0 && asks.box === true, asks);
  console.log(pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
