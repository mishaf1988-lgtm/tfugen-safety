#!/usr/bin/env node
// Live view of the assistant's browser (20/12/2026, DECISIONS 20/12/2026 "live view"). Runs in the cloud session's own
// Chromium (Playwright is installed there). One picture every 2-3 seconds goes to /api/live-view, where only the owner
// sees it in the "view" tab of /chat. Nothing is kept on the server beyond the newest picture (functions/_liveview.js).
//
// Limits the assistant works under (the owner's, 20/12/2026): open, scroll, read, photograph and FILL fields on an outside
// site. NOT without his "do it" in the same step: send a form, press a final send or confirm, sign in, pay, download or
// upload a file. This tool enforces what a browser can: downloads and file pickers are refused, and a page with a visible
// password field is NEVER photographed (the owner is told "paused" and the assistant asks him). It cannot stop a click on
// "send": that is the assistant's own rule (project-files/wa-topics), and the owner's "stop" button, which closes this browser.
//
// Use (a long-running process; commands arrive as JSON lines on stdin, answers leave as JSON lines on stdout):
//   node tools/live-shot.mjs https://example.com        # prints {"ok":true,"sid":"..."}; then, per line on stdin:
//   {"op":"goto","url":"https://..."}   {"op":"click","sel":"text=Next"}   {"op":"fill","sel":"#q","value":"x"}
//   {"op":"scroll","dy":600}   {"op":"text"}  (the visible text, 4000 characters)   {"op":"end"}
// The key: LIVE_KEY in the environment, else ROUTINE_KEY (every cloud session of the assistant has it; the server accepts it when there
// is no LIVE_KEY). Without a key the server answers 404/403 and this tool says so.
import readline from 'readline';
import { createRequire } from 'module';
// Playwright is installed globally in the cloud session; an ES import ignores NODE_PATH, so it is loaded the CommonJS way
const { chromium } = createRequire(import.meta.url)('playwright');

const SERVER = process.env.LIVE_SERVER || 'https://tapugan-safety.pages.dev';
// The key (LIVE_KEY or the assistant's ROUTINE_KEY) goes only to the factory's own site, or to this machine for the test: a LIVE_SERVER pointing
// anywhere else would send it to a stranger.
if (!/^(https:\/\/tapugan-safety\.pages\.dev|http:\/\/127\.0\.0\.1:\d+)$/.test(SERVER)) { process.stdout.write(JSON.stringify({ ok: false, error: 'LIVE_SERVER is not the factory site: the key is not sent' }) + '\n'); process.exit(2); }
const KEY = process.env.LIVE_KEY || process.env.ROUTINE_KEY || 'placeholder';
const EVERY_MS = Number(process.env.LIVE_EVERY_MS || 2500);
const FRAME_MAX = 300000;
const MAX_MS = Math.min(15 * 60 * 1000, Number(process.env.LIVE_MAX_MS) || 15 * 60 * 1000);   // a viewing is closed after 15 minutes at most (the env only shortens it, for the test); start a new one if still needed
const sid = Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

async function post(qs, body) {
  const r = await fetch(SERVER + '/api/live-view?s=' + sid + qs, { method: 'POST', headers: { 'x-live-key': KEY, 'content-type': 'image/jpeg' }, body });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j };
}

// A visible password field in the page or in any frame: the picture is not taken (DECISIONS 20/12/2026, risk 2).
export async function hasPassword(page) {
  for (const f of page.frames()) {
    try { if (await f.locator('input[type="password"]:visible').count()) return true; } catch (e) { /* a frame that is gone */ }
  }
  return false;
}

export async function shot(page) {
  let q = 60;
  for (;;) {
    const b = await page.screenshot({ type: 'jpeg', quality: q });
    if (b.length <= FRAME_MAX || q <= 20) return b.length <= FRAME_MAX ? b : null;
    q -= 15;
  }
}

async function main() {
  const start = process.argv[2];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, acceptDownloads: false });
  const page = await ctx.newPage();
  page.on('filechooser', (fc) => fc.setFiles([]).catch(() => {}));          // no upload
  page.on('download', (d) => d.cancel().catch(() => {}));                    // no download
  const t0 = Date.now();
  let closing = false, paused = false;
  const close = async (why) => {
    if (closing) return; closing = true; clearInterval(timer);
    try { await post('&end=1'); } catch (e) { /* the 5-minute watch deletes it */ }
    await browser.close().catch(() => {});
    out({ ok: true, closed: why }); process.exit(0);
  };
  const tick = async () => {
    if (closing) return;
    try {
      if (Date.now() - t0 > MAX_MS) return close('15 minutes');
      if (await hasPassword(page)) {
        const r = await post('&pause=1'); paused = true;
        if (r.stop) return close('stopped by the owner');
        // the server could not record the pause: the owner would go on seeing the last picture from before the password page. Fail closed.
        if (!(r.status >= 200 && r.status < 300)) return close('pause not recorded');
        return;
      }
      paused = false;
      const b = await shot(page);
      if (!b) return;
      const r = await post('', b);
      if (r.status === 404 || r.status === 403) { out({ ok: false, error: 'the server refused the picture (' + r.status + '): no key, or the key is wrong' }); return close('no key'); }
      if (r.stop) return close('stopped by the owner');
      if (process.env.LIVE_DEBUG) out({ ok: true, frame: r.status, bytes: b.length });
      if (!(r.status >= 200 && r.status < 300)) out({ ok: false, error: 'the server answered ' + r.status + (r.error ? ' (' + r.error + ')' : '') });
    } catch (e) { out({ ok: false, error: 'frame failed: ' + String(e.message).slice(0, 120) }); }
  };
  const timer = setInterval(tick, EVERY_MS);
  if (start) await page.goto(start, { timeout: 30000 }).catch((e) => out({ ok: false, error: 'goto: ' + String(e.message).split('\n')[0] }));
  out({ ok: true, sid });
  const rl = readline.createInterface({ input: process.stdin });
  for await (const line of rl) {
    let c; try { c = JSON.parse(line); } catch (e) { out({ ok: false, error: 'not json' }); continue; }
    try {
      if (c.op === 'goto') await page.goto(String(c.url), { timeout: 30000 });
      else if (c.op === 'click') await page.click(String(c.sel), { timeout: 10000 });
      else if (c.op === 'fill') {
        if (await page.locator(String(c.sel)).first().getAttribute('type') === 'password') { out({ ok: false, error: 'password field: do not fill, ask the owner' }); continue; }
        await page.fill(String(c.sel), String(c.value), { timeout: 10000 });
      }
      else if (c.op === 'scroll') await page.mouse.wheel(0, Number(c.dy) || 600);
      else if (c.op === 'text') { out({ ok: true, paused, text: paused ? '' : (await page.innerText('body')).slice(0, 4000) }); continue; }
      else if (c.op === 'end') return close('ended');
      else { out({ ok: false, error: 'unknown op' }); continue; }
      out({ ok: true });
    } catch (e) { out({ ok: false, error: String(e.message).split('\n')[0].slice(0, 160) }); }
  }
  await close('stdin closed');
}
if (import.meta.url === 'file://' + process.argv[1]) main();
