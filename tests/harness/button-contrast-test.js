// A button whose words cannot be read. 31/12/2026: a filled button became outlined (PR 3977) and kept
// its inline white text, so "submit template" in the notification settings showed an icon and nothing else.
// Every page and every dialog, at phone width.
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = 'file://' + path.resolve(__dirname, '../../index.html');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

(async () => {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.route(/^https?:/, (r) => r.abort());
  await page.goto(HTML);
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    window._currentUser = { username: 'admin' }; _isAdmin = true;
    const rgba = (s) => { const n = (s.match(/[\d.]+/g) || []).map(Number); return n.length ? [n[0], n[1], n[2], n.length > 3 ? n[3] : 1] : [0, 0, 0, 0]; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c[3] > 0.5) return c; } return [255, 255, 255, 1]; };
    const bad = []; let seen = 0;
    const roots = Array.from(document.querySelectorAll('.page, .overlay, .modal'));
    roots.forEach((root) => {
      const was = root.getAttribute('style'); root.style.display = 'block'; const fold = Array.from(root.querySelectorAll('details')); fold.forEach((d) => d.open = true);
      root.querySelectorAll('button, a.btn').forEach((b) => {
        const words = b.textContent.replace(/[^\p{L}\p{N}]/gu, '');
        if (!words || !b.getClientRects().length) return;
        const bg = bgOf(b); if (!bg) return;
        seen++;
        const a = lum(rgba(getComputedStyle(b).color)), z = lum(bg);
        const ratio = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
        if (ratio < 1.5) bad.push((root.id || '?') + ':' + (b.id || b.getAttribute('onclick') || '').slice(0, 40) + ' ' + ratio.toFixed(2));
      });
      if (was === null) root.removeAttribute('style'); else root.setAttribute('style', was);
    });
    return { seen, bad };
  });
  check('the scan reaches the buttons of the pages and dialogs', r.seen > 200, r.seen);
  check('no button has words in (almost) the colour of its background', r.bad.length === 0, r.bad);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
