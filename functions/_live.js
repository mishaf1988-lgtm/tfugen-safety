// Gemini Live (spoken conversation) for the agents' meeting (11/12/2026, Michael in the questionnaire: "do it: a live-talk trial (recommended)").
// The browser never sees GEMINI_API_KEY: the server mints an ephemeral token (POST /v1beta/auth_tokens) that starts ONE session,
// within NEW_MIN minutes, lives at most LIFE_MIN minutes, and is locked to the model and the setup the server chose
// (bidiGenerateContentSetup), so a holder of the token cannot change the instructions or the model.
// Created direct at Google, not through the AI Gateway: the gateway does not carry Live websockets. The browser then opens LIVE_WS itself.
// The cloud session cannot test it (its proxy carries no websockets): the Hebrew trial of PR 3459 ran inside the Worker (liveRun, removed after).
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

