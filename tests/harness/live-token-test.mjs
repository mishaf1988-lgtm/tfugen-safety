// functions/_live.js: the ephemeral token for Gemini Live (11/12/2026). The key goes only to Google, the token is single-use,
// short, and locked to the model and the setup; a bad GEMINI_LIVE_MODEL never reaches Google.
import { liveToken, liveModel, liveRun, LIVE_MODEL_DEFAULT, LIFE_MIN } from '../../functions/_live.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
let seen = null;
const fake = (status, j) => async (u, o) => { seen = { u, o, b: JSON.parse(o.body) }; return { ok: status === 200, status, json: async () => j }; };
ok((await liveToken({}, 'x')).error, 'no key = error, no call');
let t = await liveToken({ GEMINI_API_KEY: 'K' }, 'SYS', 3, fake(200, { name: 'auth_tokens/abc' }));
ok(t.token === 'auth_tokens/abc', 'token returned');
ok(seen.u === 'https://generativelanguage.googleapis.com/v1beta/auth_tokens', 'direct Google endpoint');
ok(seen.o.headers['x-goog-api-key'] === 'K', 'key in header only');
ok(!JSON.stringify(t).includes('"K"') && !JSON.stringify(seen.b).includes('"K"'), 'key not in body or result');
ok(seen.b.uses === 1, 'single use');
ok(seen.b.bidiGenerateContentSetup.model === 'models/' + LIVE_MODEL_DEFAULT, 'locked model');
ok(seen.b.bidiGenerateContentSetup.systemInstruction.parts[0].text === 'SYS', 'locked system text');
const life = (Date.parse(seen.b.expireTime) - Date.now()) / 60000;
ok(life > 2.5 && life <= 3.01, 'life 3 min');
await liveToken({ GEMINI_API_KEY: 'K' }, 'S', 999, fake(200, { name: 'a' }));
ok((Date.parse(seen.b.expireTime) - Date.now()) / 60000 <= LIFE_MIN + 0.01, 'life capped');
ok((Date.parse(seen.b.newSessionExpireTime) - Date.now()) / 60000 <= 1.01, 'start within 1 min');
ok(liveModel({ GEMINI_LIVE_MODEL: 'evil/../x' }) === LIVE_MODEL_DEFAULT, 'bad model name ignored');
for (const m of ['gemini-4-live', 'gemini-3.8-live', 'gemini-2.5-flash-native-audio-preview-12-2025']) ok(liveModel({ GEMINI_LIVE_MODEL: m }) === m, 'model from env ' + m);
for (const m of ['models/gemini-4-live', 'gpt-4o', 'gemini-4-live?key=x']) ok(liveModel({ GEMINI_LIVE_MODEL: m }) === LIVE_MODEL_DEFAULT, 'refused ' + m);
t = await liveToken({ GEMINI_API_KEY: 'K' }, 'S', 3, fake(400, { error: { message: 'bad' } }));
ok(t.error && !t.token, 'refusal = error');

// liveRun with a fake Worker websocket: setup first, one turn per item, transcripts and audio collected, the token only in the URL
{
  const sent = []; let lis = {}; let gotUrl = '';
  const ws = { accept() {}, addEventListener(t, fn) { lis[t] = fn; }, close() {},
    send(x) { const m = JSON.parse(x); sent.push(m);
      const emit = (o) => setTimeout(() => lis.message({ data: JSON.stringify(o) }), 1);
      if (m.setup) emit({ setupComplete: {} });
      if (m.realtimeInput && (m.realtimeInput.text || m.realtimeInput.audioStreamEnd)) {
        emit({ serverContent: { inputTranscription: { text: 'heard' } } });
        emit({ serverContent: { modelTurn: { parts: [{ inlineData: { data: btoa('\x00\x01\x02\x03') } }] }, outputTranscription: { text: 'said' } } });
        setTimeout(() => lis.message({ data: JSON.stringify({ serverContent: { turnComplete: true } }) }), 5);
      } } };
  const r = await liveRun({ ws: 'wss://x/ws', token: 'auth_tokens/t', model: 'gemini-3.8-live' }, [{ text: 'a' }, { audio: btoa('\x00'.repeat(20000)), rate: 16000 }],
    { keepAudio: true, turnMs: 2000, fetchFn: async (u) => { gotUrl = u; return { webSocket: ws }; } });
  ok(gotUrl === 'https://x/ws?access_token=auth_tokens%2Ft', 'token in the url');
  ok(sent[0].setup && sent[0].setup.model === 'models/gemini-3.8-live', 'setup first');
  ok(r.ok && r.items.length === 2, 'two turns');
  ok(r.items[0].heard === 'heard' && r.items[0].said === 'said' && r.items[0].end === 'turn', 'transcripts');
  ok(r.items[0].audio === btoa('\x00\x01\x02\x03') && r.items[0].first_audio_ms >= 0, 'audio and first-audio time');
  ok(sent.some((m) => m.realtimeInput && m.realtimeInput.audio && m.realtimeInput.audio.mimeType === 'audio/pcm;rate=16000'), 'audio chunks');
  const nr = await liveRun({ ws: 'wss://x', token: 't', model: 'm' }, [], { fetchFn: async () => ({ status: 401, text: async () => 'no' }) });
  ok(nr.error && /401/.test(nr.error), 'no websocket = error');
}
console.log(`live-token-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
