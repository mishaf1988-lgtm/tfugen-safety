// Does every scene of a training video fit its frame? (30/11/2026, the wide copy for a computer; DECISIONS 30/11/2026)
// Opens the composition in Chromium, shows one scene at a time at its last moment (every line and the warning in), and
// measures: no text or picture past the frame's sides, none in the bottom strip kept for the captions and the author
// line, no line of a list wider than its column, and the logo whole on the cover. Prints the scenes that do not fit.
//   node tools/deck-video-fit.mjs <project dir with index.html, gsap.min.js, logo.jpg and the images> [index file]
// Exit 0 = all fit, 1 = some scene does not (tools/deck-video-run.py does not build the wide copy then), 2 = usage.
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import { join } from 'path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const [dir, file = 'index.html'] = process.argv.slice(2);
if (!dir) { console.error('usage: node tools/deck-video-fit.mjs <project dir> [index file]'); process.exit(2); }
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1920 } });
await p.addInitScript(() => { window.__timelines = window.__timelines || {}; });
await p.goto(pathToFileURL(join(dir, file)).href);
// !!: a GSAP timeline has then(), and a returned thenable would be awaited until it ends (never, it is paused)
await p.waitForFunction(() => !!(window.__timelines && window.__timelines.main), null, { timeout: 15000 });
await p.evaluate(() => Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
const bad = await p.evaluate(() => {
  const root = document.getElementById('root'), W = +root.dataset.width, H = +root.dataset.height;
  const o = root.getBoundingClientRect(), wide = W > H, floor = H - (wide ? 190 : 120) + 4;   // the bottom strip: the captions and the author line
  const secs = [...document.querySelectorAll('section.scene')], out = [];
  for (const s of secs) {
    secs.forEach((x) => { x.style.visibility = x === s ? 'visible' : 'hidden'; x.style.opacity = x === s ? '1' : '0'; });
    window.__timelines.main.seek(+s.dataset.start + +s.dataset.duration - 0.05);
    const why = [];
    for (const el of s.querySelectorAll('.h,li,.warn,.photo,.credit,.anim,.big,.sub,.foot2,.logo,.tag')) {
      const q = el.getBoundingClientRect(), r = { left: q.left - o.left, right: q.right - o.left, top: q.top - o.top, bottom: q.bottom - o.top };
      if (r.left < -1 || r.right > W + 1) why.push((el.getAttribute('class') || el.tagName.toLowerCase()) + ' past the side');
      if (r.top < 20) why.push((el.getAttribute('class') || el.tagName.toLowerCase()) + ' top ' + Math.round(r.top));
      if (r.bottom > floor) why.push((el.getAttribute('class') || el.tagName.toLowerCase()) + ' bottom ' + Math.round(r.bottom) + ' > ' + floor);
      if (el.tagName === 'LI' && el.scrollWidth > el.clientWidth + 1) why.push('li wider than its column');
    }
    const logo = s.querySelector('.logo');
    if (logo && !(logo.complete && logo.naturalWidth > 0)) why.push('logo not loaded');
    if (why.length) out.push(s.id + ': ' + [...new Set(why)].join('; '));
  }
  return { n: secs.length, out };
});
await b.close();
for (const l of bad.out) console.log('  does not fit: ' + l);
console.log(bad.n + ' scenes, ' + bad.out.length + ' do not fit');
process.exit(bad.out.length ? 1 : 0);
