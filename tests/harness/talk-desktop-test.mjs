// Training pages on a computer (29/11/2026, Michael on WhatsApp: "on the computer it looks like a phone; split it:
// full screen on the computer, phone screen on the phone"). The workers' talk page (talk.js page()) is measured in
// Chromium at desktop and phone width: wide card on the computer, the same 560px card on the phone. The draft editor
// opened from the sign link (#m-tbt in index.html) gets a desktop-only max-width.
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { page } from './_build/talk.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const r = page('הדרכה', '<p>תוכן</p>', null, 200, null, 'he');
const html = await r.text();
check('CSP still allows the inline style block', /style-src 'unsafe-inline'/.test(r.headers.get('Content-Security-Policy') || ''));
const b = await pw.chromium.launch();
const width = async (w) => { const p = await b.newPage({ viewport: { width: w, height: 800 } }); await p.setContent(html); const x = await p.evaluate(() => document.querySelector('.tk-card').getBoundingClientRect().width); await p.close(); return Math.round(x); };
const desk = await width(1366), phone = await width(390), tab = await width(800);
check('computer: the card spreads wide (over 900px)', desk > 900, desk);
check('phone: the card fills the phone as before (366px)', phone === 366, phone);
check('narrow window under 900px: the old 560px card', tab === 560, tab);
if (process.env.TK_SHOT) { const p = await b.newPage({ viewport: { width: 1366, height: 700 } }); await p.setContent(html); await p.screenshot({ path: process.env.TK_SHOT }); }
await b.close();
const ix = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
check('index.html: the training editor is wide on a computer only', /@media\(min-width:1000px\)\{#m-tbt\{max-width:960px\}\}/.test(ix));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
