// Gemini Live (spoken conversation) for the agents' meeting (11/12/2026, Michael in the questionnaire: "do it: a live-talk trial (recommended)").
// The browser never sees GEMINI_API_KEY: the server mints an ephemeral token (POST /v1beta/auth_tokens) that starts ONE session,
// within NEW_MIN minutes, lives at most LIFE_MIN minutes, and is locked to the model and the setup the server chose
// (bidiGenerateContentSetup), so a holder of the token cannot change the instructions or the model.
// Created direct at Google, not through the AI Gateway: the gateway does not carry Live websockets.
export const LIVE_MODEL_DEFAULT = 'gemini-3.8-live';
export const LIVE_WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const MODEL_RE = /^gemini-[a-z0-9.-]{1,60}$/;
export const LIFE_MIN = 10, NEW_MIN = 1;

export function liveModel(env) {
  const m = String((env && env.GEMINI_LIVE_MODEL) || '').trim();
  return MODEL_RE.test(m) ? m : LIVE_MODEL_DEFAULT;
}

// system: the system instruction text. lifeMin: how long the session may run (capped at LIFE_MIN).
export function liveSetup(model, system) {
  return {
    model: 'models/' + model,
    generationConfig: { responseModalities: ['AUDIO'] },
    systemInstruction: { parts: [{ text: String(system || '').slice(0, 20000) }] },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };
}

export async function liveToken(env, system, lifeMin, fetchFn) {
  if (!env || !env.GEMINI_API_KEY) return { error: 'GEMINI_API_KEY not set' };
  const f = fetchFn || fetch;
  const model = liveModel(env);
  const now = Date.now();
  const life = Math.max(1, Math.min(LIFE_MIN, Number(lifeMin) || LIFE_MIN));
  const body = {
    uses: 1,
    expireTime: new Date(now + life * 60000).toISOString(),
    newSessionExpireTime: new Date(now + NEW_MIN * 60000).toISOString(),
    bidiGenerateContentSetup: liveSetup(model, system),
  };
  let r;
  try {
    r = await f('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000) });
  } catch (e) { return { error: 'token request failed' }; }
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || typeof j.name !== 'string') return { error: 'token refused ' + r.status, detail: j && j.error ? String(j.error.message || '').slice(0, 300) : '' };
  return { token: j.name, model, ws: LIVE_WS, expires: body.expireTime, life_min: life };
}

// ---- the server-side trial (11/12/2026): the cloud session's proxy carries no websockets, so the Hebrew trial runs in the Worker.
// items: [{text}] (the model hears a typed turn) or [{audio: base64 PCM, rate}] (the model hears speech). Per item we collect what the
// model heard (inputTranscription), what it said (outputTranscription) and its audio (base64 PCM 24kHz), one turn at a time.
const b64ToBytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const bytesToB64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
export async function liveRun(tok, items, opt) {
  const o = opt || {};
  const f = o.fetchFn || fetch;
  const res = await f(tok.ws.replace(/^wss:/, 'https:') + '?access_token=' + encodeURIComponent(tok.token), { headers: { Upgrade: 'websocket' } });
  const ws = res && res.webSocket;
  if (!ws) return { error: 'no websocket ' + (res && res.status), detail: res && res.text ? (await res.text().catch(() => '')).slice(0, 300) : '' };
  ws.accept();
  const out = [], log = [];
  let cur = null, wake = null, closed = null;
  const parse = async (d) => { try { return JSON.parse(typeof d === 'string' ? d : new TextDecoder().decode(d instanceof ArrayBuffer ? d : await d.arrayBuffer())); } catch (e) { return null; } };
  ws.addEventListener('message', async (ev) => {
    const m = await parse(ev.data);
    if (!m) return;
    if (log.length < 6) log.push(Object.keys(m).join(','));
    if (m.setupComplete && wake) wake('setup');
    const sc = m.serverContent;
    if (sc && cur) {
      if (sc.inputTranscription && sc.inputTranscription.text) cur.heard += sc.inputTranscription.text;
      if (sc.outputTranscription && sc.outputTranscription.text) cur.said += sc.outputTranscription.text;
      const parts = (sc.modelTurn && sc.modelTurn.parts) || [];
      for (const p of parts) { if (p.inlineData && p.inlineData.data) { if (!cur.first) cur.first = Date.now(); } if (p.inlineData && p.inlineData.data) cur.pcm.push(b64ToBytes(p.inlineData.data)); if (p.text) cur.text += p.text; }
      if (sc.interrupted) cur.interrupted = true;
      if (sc.turnComplete && wake) wake('turn');
    }
    if (m.goAway) cur && (cur.goAway = true);
  });
  ws.addEventListener('close', (ev) => { closed = (ev.code || '') + ' ' + String(ev.reason || '').slice(0, 200); if (wake) wake('close'); });
  const wait = (ms) => new Promise((r) => { const t = setTimeout(() => { wake = null; r('timeout'); }, ms); wake = (why) => { clearTimeout(t); wake = null; r(why); }; });
  const t0 = Date.now();
  ws.send(JSON.stringify({ setup: { model: 'models/' + tok.model } }));
  const s = await wait(10000);
  if (s !== 'setup') { try { ws.close(); } catch (e) {} return { error: 'setup ' + s, closed, log }; }
  for (const it of items) {
    cur = { heard: '', said: '', text: '', pcm: [], first: 0 };
    const t1 = Date.now();
    if (it.text) ws.send(JSON.stringify({ realtimeInput: { text: String(it.text).slice(0, 2000) } }));
    else if (it.audio) {
      const pcm = b64ToBytes(it.audio), rate = Number(it.rate) || 16000, chunk = Math.floor(rate / 5) * 2;
      for (let i = 0; i < pcm.length; i += chunk) ws.send(JSON.stringify({ realtimeInput: { audio: { data: bytesToB64(pcm.subarray(i, i + chunk)), mimeType: 'audio/pcm;rate=' + rate } } }));
      ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    }
    const why = await wait(o.turnMs || 30000);
    const first = cur.first ? cur.first - t1 : -1, whole = Date.now() - t1;
    const n = cur.pcm.reduce((a, u) => a + u.length, 0), all = new Uint8Array(n);
    let k = 0; for (const u of cur.pcm) { all.set(u, k); k += u.length; }
    out.push({ heard: cur.heard, said: cur.said, text: cur.text, end: why, first_audio_ms: first, turn_ms: whole, audio_sec: +(n / 48000).toFixed(1), audio: o.keepAudio ? bytesToB64(all) : undefined, interrupted: !!cur.interrupted });
    if (why === 'close') break;
  }
  try { ws.close(1000, 'done'); } catch (e) {}
  return { ok: true, items: out, total_ms: Date.now() - t0, closed, log };
}
