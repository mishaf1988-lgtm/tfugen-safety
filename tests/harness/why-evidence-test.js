// Evidence per cause and which cause an action breaks (01/01/2027): a hint, never a block.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
(async () => {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.abort());
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const out = await page.evaluate(() => {
    const fw = '1. למה נפל?\n   רצפה רטובה\n   ראיה: צילום מהשטח\n2. למה רטובה?\n   נזילה\n   ראיה: לבדוק - יומן אחזקה\n3) למה לא תוקנה?\n   אין בעלים';
    const r = {
      none: _whyCheck('טקסט חופשי בלי מספור', 'פעולה'),
      base: _whyCheck(fw, 'לתקן את הצינור'),
      linked: _whyCheck(fw, 'למנות בעלים (סיבה 3)'),
      unknown: _whyCheck(fw, 'סיבה מס\' 7'),
      empty: _whyCheck('1. למה?\n ראיה: \n2. למה?\n ראיה: [ ]', ''),
    };
    const ta = document.getElementById('ncr-five-why'), c = document.getElementById('ncr-c');
    ta.value = fw; c.value = 'לתקן'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    r.hint = document.getElementById('ncr-why-hint').textContent;
    ta.value = '1. למה?\n ראיה: צילום'; c.value = 'תיקון (סיבה 1)'; c.dispatchEvent(new Event('input', { bubbles: true }));
    r.ok = document.getElementById('ncr-why-hint').textContent;
    // pairs: three real lines that must match and three that must not
    const refs = (a) => { const c = _whyCheck('9. why', a); return !c.unlinked; };
    r.yes = ['למנות בעלים (סיבה 2)', 'סיבה מס\' 3: להוסיף בדיקה', 'שוברת את סיבה מספר 4'].map(refs);
    r.no = ['לתקן 2 צינורות', 'הסיבה לא ידועה, לבדוק', 'לסגור עד 3 ימים'].map(refs);
    r.lines = ['1. למה?', '  2) למה?', '10. למה?', 'תאריך 01/01/2027', '3 עובדים נפגעו', '- למה?'].map((l) => _whyCheck(l, '').causes);
    r.rule = _AI_FW_RULE;
    return r;
  });
  check('free text without numbers gets no hint', out.none.causes === 0 && !out.none.unlinked, out.none);
  check('a cause without evidence, or "to check", is missing', out.base.missing.join() === '2,3', out.base);
  check('an action naming no cause is flagged', out.base.unlinked);
  check('an action naming a cause passes', !out.linked.unlinked && !out.linked.unknown.length, out.linked);
  check('a cause number that is not in the analysis', out.unknown.unknown.join() === '7', out.unknown);
  check('an empty or bracketed evidence line is not evidence', out.empty.missing.join() === '1,2', out.empty);
  check('the NCR form shows both hints while typing', /2, 3/.test(out.hint) && /איזו סיבה/.test(out.hint), out.hint);
  check('and says so when all is covered', /לכל סיבה יש ראיה/.test(out.ok), out.ok);
  check('the AI is told to write evidence and never invent it', /ראיה: לבדוק/.test(out.rule) && /אל תמציא ראיה/.test(out.rule));
  check('three action lines that name a cause', out.yes.every(Boolean), out.yes);
  check('three action lines with numbers that name no cause', !out.no.some(Boolean), out.no);
  check('three numbered cause lines count, three other lines do not', out.lines.join() === '1,1,1,0,0,0', out.lines);
  check('no page errors', errs.length === 0, errs.slice(0, 3));
  await browser.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
