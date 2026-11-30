// Training pages on a computer (29/11/2026, Michael on WhatsApp: "on the computer it looks like a phone; split it:
// full screen on the computer, phone screen on the phone"). The workers' talk page (talk.js page()) is measured in
// Chromium at desktop and phone width: wide card on the computer, the same 560px card on the phone. The draft editor
// opened from the sign link (#m-tbt in index.html) gets a desktop-only max-width.
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { page, videoTags, wideOf, VID_PICK, hdOf, pickVideo } from './_build/talk.mjs';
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
// The video fills a computer screen (30/11/2026, Michael: "full screen, not half a screen"); the phone keeps the card width.
const vHtml = html.replace('<p>תוכן</p>', '<video class="tk-vid" controls style="display:block;width:100%"></video><p>תוכן</p>');
const vid = async (w, h) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(vHtml); const x = await p.evaluate(() => { const r = document.querySelector('.tk-vid').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }); await p.close(); return x; };
const vd = await vid(1366, 768), vp = await vid(390, 800);
check('computer: the video spans most of the screen width (over 1150 of 1366)', vd[0] > 1150, vd);
check('computer: the video takes most of the screen height (over 550 of 768)', vd[1] > 550, vd);
check('phone: the video stays inside the phone card (under 390 wide)', vp[0] < 390, vp);
// The wide copy (30/11/2026, Michael in the questionnaire: "do it: a lying version for the computer, a standing one for the
// phone"): two players, the computer shows the 16:9 one across the card, the phone the standing one; the hidden one loads nothing.
const SB = 'https://x.supabase.co/storage/v1/object/public/incidents-photos/';
check('wideOf: the same Storage file with -wide before .mp4', wideOf(SB + 'talkvid-1764400000000-annual.mp4') === SB + 'talkvid-1764400000000-annual-wide.mp4', wideOf(SB + 'talkvid-1764400000000-annual.mp4'));
check('wideOf: nothing for YouTube, another bucket, another name or a query string', !wideOf('https://youtu.be/abc') && !wideOf('https://x.supabase.co/storage/v1/object/public/backups/talkvid-1-a.mp4') && !wideOf(SB + 'other.mp4') && !wideOf(SB + 'talkvid-1.mp4?x=1') && !wideOf(SB + 'a/../talkvid-1.mp4') && !wideOf(''));
// HD copies (30/11/2026, Michael: "the quality of the video is not so good"): -hd beside each file, played when there.
check('hdOf: the standing file gets -hd, the wide one -wide-hd', hdOf(SB + 'talkvid-1-annual.mp4') === SB + 'talkvid-1-annual-hd.mp4' && hdOf(wideOf(SB + 'talkvid-1-annual.mp4')) === SB + 'talkvid-1-annual-wide-hd.mp4', hdOf(SB + 'talkvid-1-annual.mp4'));
check('hdOf: nothing for an empty or non-mp4 value', hdOf('') === '' && hdOf(null) === '' && hdOf('https://youtu.be/abc') === '');
check('pickVideo: both HD copies there, both HD are played', JSON.stringify(pickVideo('t', 'th', 'w', 'wh')) === '["th","wh"]');
check('pickVideo: no HD copies, the old files as before', JSON.stringify(pickVideo('t', undefined, 'w', undefined)) === '["t","w"]');
check('pickVideo: only the standing HD, the wide stays the old one', JSON.stringify(pickVideo('t', 'th', 'w', undefined)) === '["th","w"]');
check('pickVideo: only the wide HD, the standing stays the old one', JSON.stringify(pickVideo('t', undefined, 'w', 'wh')) === '["t","wh"]');
check('pickVideo: no wide at all, one player', JSON.stringify(pickVideo('t', 'th', undefined, undefined)) === '["th",""]');
check('no wide copy: one player as before', videoTags('t.mp4', undefined) === '<video class="tk-vid" controls playsinline preload="metadata" src="t.mp4" style="display:block;width:100%;border-radius:8px;background:#000;margin-bottom:12px"></video>');
check('a wide copy: two players, both preload none until one is shown', (videoTags('t.mp4', 'w.mp4').match(/preload="none"/g) || []).length === 2);
const wHtml = html.replace('<p>תוכן</p>', videoTags('t.mp4', 'w.mp4') + '<p>תוכן</p>').replace('</body>', '<script>' + VID_PICK + '</script></body>');
const two = async (w, h) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(wHtml); const x = await p.evaluate(() => [...document.querySelectorAll('video')].map((v) => { const r = v.getBoundingClientRect(); return { src: v.getAttribute('src'), w: Math.round(r.width), h: Math.round(r.height), pre: v.preload, shown: v.offsetWidth > 0 }; })); await p.close(); return x; };
const wd = await two(1366, 768), wp = await two(390, 800);
const shown = (a) => a.filter((v) => v.shown);
check('computer: only the wide video is shown', shown(wd).length === 1 && shown(wd)[0].src === 'w.mp4', wd);
check('computer: the wide video spans the card (over 1150 of 1366)', shown(wd)[0] && shown(wd)[0].w > 1150, wd);
check('computer: the wide video takes most of the screen height (over 550 of 768)', shown(wd)[0] && shown(wd)[0].h > 550, wd);
check('computer: the wide one loads its metadata, the standing one nothing', wd.find((v) => v.src === 'w.mp4').pre === 'metadata' && wd.find((v) => v.src === 't.mp4').pre === 'none', wd);
check('phone: only the standing video is shown', shown(wp).length === 1 && shown(wp)[0].src === 't.mp4', wp);
check('phone: the standing video stays inside the card and is tall before it loads (9:16)', shown(wp)[0] && shown(wp)[0].w < 390 && shown(wp)[0].h > shown(wp)[0].w * 1.5, wp);
check('phone: the wide copy loads nothing', wp.find((v) => v.src === 'w.mp4').pre === 'none', wp);
if (process.env.TK_SHOT) { const p = await b.newPage({ viewport: { width: 1366, height: 700 } }); await p.setContent(html); await p.screenshot({ path: process.env.TK_SHOT }); }
await b.close();
const ix = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
check('index.html: the training editor is wide on a computer only', /@media\(min-width:1000px\)\{#m-tbt\{max-width:960px\}\}/.test(ix));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
