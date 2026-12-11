// The shared voice player (talk.js PLAYER, window.tapSay). 11/12/2026, Michael in the agents' meeting:
// "everyone talks together". The meeting gives the player its own sound context with a close that does
// nothing, so stop() only aborted the download, and the parts already queued kept playing under the
// next voice. stop() now stops every queued part itself.
import { PLAYER } from './_build/talk.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const started = [], stopped = [];
class Src { constructor() { this.id = started.length; } connect() {} start(t) { started.push(this.id); } stop() { stopped.push(this.id); } }
const ac = { currentTime: 0, resume() {}, close() {}, destination: {},
  createBuffer: (c, n, r) => ({ duration: n / r, getChannelData: () => new Float32Array(n) }), createBufferSource: () => new Src() };
const pcm = Buffer.alloc(4800).toString('base64');
const body = JSON.stringify({ parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm } }, { inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm } }] });
globalThis.window = globalThis; globalThis.AudioContext = function () { return ac; };
globalThis.fetch = async () => ({ ok: true, headers: { get: () => 'application/json' }, text: async () => body });
new Function(PLAYER)();
let ended = 0;
const p = window.tapSay({ ac, req: () => ({ url: 'x', init: {} }), onEnd: () => { ended++; } });
await new Promise((r) => setTimeout(r, 20));
check('two parts queued on the given sound context', started.length === 2, started);
p.stop();
check('stop() stops every queued part, even when the context is shared and its close does nothing', stopped.length === 2, stopped);
check('a stopped voice does not report an end (the meeting round does not go on by itself)', ended === 0);
console.log('player-stop-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
