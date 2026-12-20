// tools/live-shot.mjs (20/12/2026): the assistant's side of the live view, against a mock of /api/live-view and a local site.
// Proves: a picture is a real JPEG and carries the key header; a page with a password field is NEVER photographed (a
// "pause" request instead); a password field is not filled; "stop" from the server closes the browser; the 15-minute limit
// closes it too; the end request is sent when it closes.
import http from 'http';
import { spawn } from 'child_process';
import { isJpeg } from './_build/_liveview.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const log = { frames: [], pauses: 0, ends: 0, keys: new Set(), badJpeg: 0 };
let stopNow = false;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/live-view' && req.method === 'POST') {
    const chunks = []; req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      log.keys.add(req.headers['x-live-key']);
      const body = Buffer.concat(chunks);
      if (u.searchParams.get('end') === '1') log.ends++;
      else if (u.searchParams.get('pause') === '1') log.pauses++;
      else { log.frames.push(body.length); if (!isJpeg(new Uint8Array(body))) log.badJpeg++; }
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, stop: stopNow }));
    });
    return;
  }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  if (u.pathname === '/login') return res.end('<h1>login</h1><input id="u" type="text"><input id="p" type="password">');
  res.end('<h1>plain page</h1><input id="q" type="text"><p>hello world</p>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;

function run(startUrl, extra = {}) {
  const child = spawn('node', ['../../tools/live-shot.mjs', startUrl], { env: { ...process.env, LIVE_SERVER: base, LIVE_EVERY_MS: '300', LIVE_KEY: 'k-test', ...extra }, stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = []; let buf = '';
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { lines.push(JSON.parse(buf.slice(0, i))); } catch (e) { /* not json */ } buf = buf.slice(i + 1); } });
  const exited = new Promise((r) => child.on('exit', (c) => r(c)));
  const cmd = (o) => child.stdin.write(JSON.stringify(o) + '\n');
  const waitLine = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const x = lines.find(f); if (x) return x; await sleep(50); } return null; };
  return { child, lines, cmd, waitLine, exited };
}

// 1. a plain page: real JPEGs with the key header; then a password page: pause, no picture
let a = run(base + '/plain');
check('starts and gives a session id', !!(await a.waitLine((l) => l.sid)));
await sleep(1500);
check('pictures arrive, each a real JPEG', log.frames.length >= 2 && log.badJpeg === 0, log);
check('the key goes in the x-live-key header', log.keys.has('k-test'), [...log.keys]);
a.cmd({ op: 'text' });
const tx = await a.waitLine((l) => 'text' in l);
check('"text" reads the visible text of a normal page', tx && /hello world/.test(tx.text), tx);
await sleep(400); // let a tick that already started with the plain page finish before the password page
a.cmd({ op: 'goto', url: base + '/login' });
await a.waitLine((l) => l.ok === true && !l.sid && !('text' in l));
await sleep(700);
const before = log.frames.length, pBefore = log.pauses;
await sleep(1500);
check('a password page: pause requests, and NO new picture', log.pauses > pBefore && log.frames.length === before, { pauses: log.pauses - pBefore, frames: log.frames.length - before });
a.cmd({ op: 'text' });
const t2 = await a.waitLine((l) => 'text' in l && l.paused === true);
check('and the assistant is not given the text of a password page', t2 && t2.text === '', t2);
a.cmd({ op: 'fill', sel: '#p', value: 'secret' });
const f1 = await a.waitLine((l) => l.ok === false && /password/.test(l.error || ''));
check('a password field is not filled', !!f1, a.lines.slice(-3));
a.cmd({ op: 'fill', sel: '#u', value: 'x' });
check('a normal field on the same page is filled', !!(await a.waitLine((l, i) => l.ok === true && a.lines.indexOf(l) > a.lines.indexOf(f1))));
// 2. the owner's stop
stopNow = true;
const closed = await a.waitLine((l) => l.closed);
check('stop from the server closes the browser and the tool exits 0', closed && /stopped/.test(closed.closed) && (await a.exited) === 0, closed);
check('the end request was sent', log.ends >= 1, log.ends);
stopNow = false;

// 3. the 15-minute limit (shortened for the test)
const endsBefore = log.ends;
let b = run(base + '/plain', { LIVE_MAX_MS: '1500' });
const c2 = await b.waitLine((l) => l.closed, 20000);
check('the time limit closes it and sends the end request', c2 && /15 minutes/.test(c2.closed) && log.ends === endsBefore + 1, c2);

// the key goes only to the factory's site or to this machine: another LIVE_SERVER is refused before anything is sent
const keys0 = log.keys.size, fr0 = log.frames.length;
let ev = run('about:blank', { LIVE_SERVER: 'https://evil.example.com', ROUTINE_KEY: 'r-secret' });
const evCode = await ev.exited;
check('LIVE_SERVER pointing at a stranger: the tool exits 2 and says the key is not sent', evCode === 2 && ev.lines.some((l) => /not the factory site/.test(l.error || '')), { evCode, lines: ev.lines });
check('...and nothing reached the mock', log.keys.size === keys0 && log.frames.length === fr0);
ev = run('about:blank', { LIVE_SERVER: 'http://127.0.0.1.evil.example.com:80' });
check('a look-alike host (127.0.0.1.evil.example.com) is refused too', (await ev.exited) === 2);

server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
