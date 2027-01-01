// Cloudflare Pages Function — AI proxy for every provider, not only Claude
// (the name is historical). Routes "@cf/..." to Cloudflare Workers AI (free),
// "gemini" to Google Gemini (env.GEMINI_API_KEY, falls back to Workers AI),
// and claude-* to Anthropic (env.ANTHROPIC_KEY).
//
// Why two providers: Anthropic's Claude is higher quality but costs money.
// Workers AI is free up to 10K neurons/day and binds natively to this Pages
// project. The client doesn't care — we translate Workers AI's response
// shape into Anthropic's {content:[{text}]} shape so all 14 client call
// sites keep working unchanged.

import { aiUrl, aiHeaders } from '../_aigw.js';
import { defaultAllowedOrigins, originPasses, corsHeaders, jsonResp, isAllowedCaller, requireRole, sbFrom, SB_TIMEOUT_MS as SB_MS, tmo, SB_LIVE, sbKey, sbHdr } from '../_shared.js';

// Allowed models. Cloudflare Workers AI models start with "@cf/". Anthropic
// models are kept for backward-compat — switch the client back any time by
// re-pointing the model string.
const ALLOWED_MODELS = [
  // Cloudflare Workers AI (free tier, default). TEXT_MODEL answers the app's text buttons; llama stays
  // as its fallback and for a page that was loaded before the change.
  '@cf/deepseek-ai/deepseek-v4.1-flash-1214',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.2-11b-vision-instruct', // OCR / image analysis
  // Anthropic (paid — only if ANTHROPIC_KEY env var is set)
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'claude-haiku-4-5-20251001',
  // Google Gemini (paid, prepaid AI Studio credit). The client asks for the
  // alias; the real model is env.GEMINI_MODEL, so upgrading is a dashboard
  // change. Any Gemini failure (no key, no credit, timeout) falls back to
  // GEMINI_FALLBACK, so the assistant keeps answering. Michael, 2026-09-27.
  'gemini'
];
const GEMINI_DEFAULT_MODEL = 'gemini-flash-latest';
const GEMINI_FALLBACK = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const TEXT_MODEL = '@cf/deepseek-ai/deepseek-v4.1-flash-1214';
// A Workers AI answer as one string: llama and the vision model put it in `response`, DeepSeek in
// choices[0].message.content. Workers AI parses a pure-JSON answer into an object (02/10/2026).
export function cfText(r) {
  const ch = r && r.choices && r.choices[0];
  let t = (r && (r.response || (r.result && r.result.response))) || (ch && ch.message && ch.message.content) || '';
  if (typeof t !== 'string') t = JSON.stringify(t);
  return t;
}
// DeepSeek (01/01/2027): thinking off, or it eats the small token budgets of the buttons. Now and then one
// letter of a long Hebrew answer arrives broken (U+FFFD), so the call is made once more. Long dashes
// become a plain one: nothing the app writes carries them. An empty or failed answer throws.
async function runTextModel(env, messages, maxTokens) {
  const input = { messages, max_tokens: maxTokens, reasoning_effort: 'none' };
  let r = await env.AI.run(TEXT_MODEL, input);
  if (cfText(r).indexOf('\ufffd') >= 0) r = await env.AI.run(TEXT_MODEL, input);
  const text = cfText(r).replace(/[\u2013\u2014]/g, '-').replace(/\ufffd/g, '');
  if (!text.trim()) throw new Error('empty answer');
  const ch = r && r.choices && r.choices[0];
  return { text, cut: !!(ch && ch.finish_reason === 'length') };
}
// Thinking tokens count against maxOutputTokens: a 600-token budget can be
// spent entirely on thinking and return an empty answer.
const GEMINI_MIN_OUT = 2048;
const GEMINI_TIMEOUT_MS = 25000;

const GEMINI_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export function geminiImagePart(b) {
  const src = b && b.source;
  if (!src || src.type !== 'base64' || GEMINI_IMAGE_MIMES.indexOf(src.media_type) < 0) return null;
  const data = String(src.data || '');
  if (!data || data.length > 14000000 || !/^[A-Za-z0-9+/=\r\n]+$/.test(data)) return null;
  return { inlineData: { mimeType: src.media_type, data: data.replace(/\s+/g, '') } };
}
async function runGemini(parsed, model, key, env) {
  const contents = [];
  for (const m of parsed.messages || []) {
    let c = m && m.content;
    let parts;
    if (Array.isArray(c)) {
      // 29/10/2026 (Michael: move the app's photo reading from Claude to Gemini; the Claude API credit ran out 22/10): a base64 photo
      // goes as an inlineData part. A PDF or any other block is still refused, and the Llama fallback then answers 400 for it (text-only).
      // each photo is checked once (review 29/10/2026: it was built twice, two copies of a string of up to 14 MB)
      const conv = c.map((b) => (b && b.type === 'image' ? geminiImagePart(b) : null));
      if (c.find((b, i) => b && b.type && b.type !== 'text' && !(b.type === 'image' && conv[i]))) throw new Error('file block not supported on the Gemini route');
      parts = c.map((b, i) => (b && b.type === 'image' ? conv[i] : b && b.type === 'text' ? { text: b.text || '' } : null)).filter(Boolean);
      if (!parts.length) parts = [{ text: '' }];
    } else {
      parts = [{ text: typeof c === 'string' ? c : String(c == null ? '' : c) }];
    }
    contents.push({ role: m && m.role === 'assistant' ? 'model' : 'user', parts });
  }
  const reqBody = { contents, generationConfig: { maxOutputTokens: Math.max(parsed.max_tokens || 0, GEMINI_MIN_OUT) } };
  if (typeof parsed.system === 'string' && parsed.system.trim()) reqBody.systemInstruction = { parts: [{ text: parsed.system }] };
  const r = await fetch(aiUrl(env, 'google', '/v1beta/models/' + encodeURIComponent(model) + ':generateContent'), {
    method: 'POST',
    headers: aiHeaders(env, { 'Content-Type': 'application/json', 'x-goog-api-key': key }),
    body: JSON.stringify(reqBody),
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS)
  });
  const t = await r.text();
  // the status and Google's own error class only: the body can echo the request, and the reason reaches the client in fallback_from (review 29/10/2026)
  if (!r.ok) { let st = ''; try { st = String(JSON.parse(t).error.status || '').replace(/[^A-Z_]/g, '').substring(0, 40); } catch (e) { st = ''; } throw new Error('Gemini ' + r.status + (st ? ' ' + st : '')); }
  const j = JSON.parse(t);
  const cand = j && j.candidates && j.candidates[0];
  const parts = (cand && cand.content && cand.content.parts) || [];
  const text = parts.filter((p) => p && typeof p.text === 'string' && !p.thought).map((p) => p.text).join('');
  if (!text.trim()) throw new Error('Gemini empty answer (' + ((cand && cand.finishReason) || 'no candidate') + ')');
  // A text cut at the length limit is reported, not passed off as complete
  // (checker 03/10/2026: a long Amharic talk could reach workers half translated).
  return { text, cut: !!(cand && cand.finishReason === 'MAX_TOKENS') };
}

// One text answer in the Anthropic shape the client parses, as JSON or as the
// SSE event sequence for a client that asked for a stream.
function textResponse(text, model, stream, cors, extra) {
  const out = {
    id: 'cf_' + Date.now().toString(36),
    type: 'message',
    role: 'assistant',
    model: model,
    content: [{ type: 'text', text: text }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 0, output_tokens: 0 },
    ...(extra || {})
  };
  if (!stream) return jsonResp(out, 200, cors);
  const enc = new TextEncoder();
  const ev = (name, obj) => enc.encode('event: ' + name + '\ndata: ' + JSON.stringify(obj) + '\n\n');
  const sse = new ReadableStream({
    start(c) {
      c.enqueue(ev('message_start', { type: 'message_start', message: { ...out, content: [] } }));
      c.enqueue(ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text } }));
      c.enqueue(ev('content_block_stop', { type: 'content_block_stop', index: 0 }));
      c.enqueue(ev('message_delta', { type: 'message_delta', delta: { stop_reason: out.stop_reason }, usage: { output_tokens: 0 } }));
      c.enqueue(ev('message_stop', { type: 'message_stop' }));
      c.close();
    }
  });
  return new Response(sse, {
    status: 200,
    headers: { ...cors, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }
  });
}
const MAX_TOKENS_CAP = 16000;
const MAX_BODY_BYTES = 25000000;

// Rate limit per signed-in user (BACKLOG 13.11, 13/10/2026). A stolen or
// scripted session could loop on this endpoint, spend ANTHROPIC_KEY and the
// Gemini credit, and burn the free Workers AI quota for everyone. The same
// counter as the guessing lock (guess_hit, migration 2026-10-10_guess_lock.sql):
// one atomic upsert per call, a one-hour window, the key a hash of the user id.
// Scope "ai" so codes.js does not count it as a locked address; its "unlock"
// button resets these counters too, which is harmless. The limit is far above
// real use (a batch of photo readings is two calls per photo). If the count
// cannot be read the call goes on: the AI must not stop when the database blinks.
export const AI_RATE_LIMIT = 200;
let RATE_SB = SB_LIVE; // set from env in onRequest (sbFrom)
export async function aiRateKey(userId) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ai|' + String(userId || 'none'))));
  return 'guess:ai:' + Array.from(d.slice(0, 8)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function aiRateHit(env, user) {
  if (!sbKey(env) || !user || !user.id) return 0;
  try {
    const k = sbKey(env);
    const r = await fetch(RATE_SB + '/rest/v1/rpc/guess_hit', { method: 'POST', headers: { ...sbHdr(k), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: await aiRateKey(user.id) }), signal: tmo(SB_MS) });
    if (!r.ok) return 0;
    const n = await r.json();
    return typeof n === 'number' ? n : 0;
  } catch (e) { return 0; }
}

export async function onRequest({ request, env }) {
  RATE_SB = sbFrom(env);
  const allowed = defaultAllowedOrigins(env);
  const origin = request.headers.get('origin') || '';
  const cors = corsHeaders(origin, allowed, 'POST,OPTIONS');

  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, cors);
  if (!isAllowedCaller(request, allowed)) return jsonResp({ error: 'origin not allowed' }, 403, cors);

  // The origin gate stops another website's page. It does not stop curl, which
  // sets Origin freely — so until now this was an unauthenticated LLM proxy:
  // anyone could burn the Workers AI daily quota (taking every AI feature in
  // the app down with it) and, for claude-* models, spend ANTHROPIC_KEY on
  // arbitrary prompts. Security review 2026-09-20.
  // Anonymous sessions are refused: the trustee screen hides every AI control
  // (index.html: body.emp-mode .cap-fab, #ask-fab { display:none }), so no
  // legitimate anonymous caller exists.
  // 2026-09-24 review: a JWT alone still admitted a reporter, who could burn the
  // Workers AI quota (down for everyone) and spend ANTHROPIC_KEY on arbitrary
  // prompts. AI is a staff feature -- reporters reach no AI page. A viewer is
  // allowed (it "reads what a manager reads", incl. the AI summaries).
  const who = await requireRole(request, env, ['admin', 'manager', 'viewer']);
  if (!who.ok) return jsonResp({ error: who.error }, who.status, cors);

  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return jsonResp({ error: 'body too large' }, 413, cors);

  let parsed;
  try { parsed = JSON.parse(body); }
  catch (e) { return jsonResp({ error: 'invalid json' }, 400, cors); }

  if (!parsed || !ALLOWED_MODELS.includes(parsed.model)) {
    return jsonResp({ error: 'model not allowed: ' + (parsed && parsed.model) }, 400, cors);
  }
  if (typeof parsed.max_tokens !== 'number' || parsed.max_tokens > MAX_TOKENS_CAP) {
    parsed.max_tokens = Math.min(parsed.max_tokens || MAX_TOKENS_CAP, MAX_TOKENS_CAP);
  }
  if ((await aiRateHit(env, who.user)) > AI_RATE_LIMIT) {
    return new Response(JSON.stringify({ error: 'rate limited', detail: 'more than ' + AI_RATE_LIMIT + ' AI calls in an hour from this user', retry_after_seconds: 3600 }),
      { status: 429, headers: { ...cors, 'Content-Type': 'application/json', 'Retry-After': '3600' } });
  }

  // Gemini first; on any failure, answer from Workers AI and say so.
  let fallbackFrom = null;
  if (parsed.model === 'gemini') {
    const gm = env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;
    try {
      if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not set');
      const g = await runGemini(parsed, gm, env.GEMINI_API_KEY, env);
      return textResponse(g.text, 'gemini:' + gm, parsed.stream, cors, g.cut ? { stop_reason: 'max_tokens' } : null);
    } catch (e) {
      fallbackFrom = { model: 'gemini:' + gm, reason: String((e && e.message) || e).substring(0, 300) };
      parsed.model = GEMINI_FALLBACK;
    }
  }

  // Route to Workers AI (free) for "@cf/..." models.
  if (parsed.model.startsWith('@cf/')) {
    if (!env.AI || typeof env.AI.run !== 'function') {
      return jsonResp({
        error: 'Workers AI binding not configured',
        hint: 'In Cloudflare Pages dashboard: Settings > Functions > Bindings > Add Binding > Workers AI. Variable name must be exactly "AI". Then redeploy.'
      }, 500, cors);
    }
    // The client speaks Anthropic; Workers AI does not. Until 2026-09-20 the
    // translation here threw away everything it did not recognise, in silence:
    //
    //   * `system` was dropped. legAskAI's whole guardrail — "never invent an
    //     inspection interval, a threshold or a date" — lives in `system`, and
    //     the answer panel tells the safety manager in so many words that the
    //     AI is forbidden to invent numbers. It never reached the model.
    //   * an Anthropic content-block array was passed through as-is, so a
    //     {type:'document'} PDF reached a text-only model as "[object Object]".
    //   * `stream:true` was ignored, so a client reading SSE got one JSON blob
    //     and accumulated the empty string.
    //
    // Translate what can be translated, and refuse loudly for what cannot.
    const isVision = parsed.model.indexOf('vision') >= 0;
    let cfMessages = [];
    if (!isVision) {
      let fileBlock = null;
      cfMessages = (parsed.messages || []).map((m) => {
        let c = m && m.content;
        if (Array.isArray(c)) {
          const bad = c.find((b) => b && b.type && b.type !== 'text');
          if (bad) fileBlock = bad.type;
          c = c.filter((b) => b && b.type === 'text').map((b) => b.text || '').join('\n');
        }
        return { role: (m && m.role) || 'user', content: typeof c === 'string' ? c : String(c == null ? '' : c) };
      });
      if (fileBlock) {
        return jsonResp({
          error: 'model cannot read files',
          detail: parsed.model + ' is text-only and was sent a "' + fileBlock + '" block. Extract the text client-side, or call a vision model.'
        }, 400, cors);
      }
      if (typeof parsed.system === 'string' && parsed.system.trim()) {
        cfMessages = [{ role: 'system', content: parsed.system }].concat(cfMessages);
      }
    }

    // DeepSeek first; on any failure the same question goes to llama, and the answer says so.
    if (parsed.model === TEXT_MODEL) {
      try {
        const d = await runTextModel(env, cfMessages, parsed.max_tokens);
        return textResponse(d.text, TEXT_MODEL, parsed.stream, cors, d.cut ? { stop_reason: 'max_tokens' } : null);
      } catch (e) {
        fallbackFrom = { model: TEXT_MODEL, reason: String((e && e.message) || e).substring(0, 300) };
        parsed.model = GEMINI_FALLBACK;
      }
    }

    try {
      // Vision model takes a different request shape: {prompt, image} where
      // image is either an array of byte ints or base64. Client sends base64.
      const aiInput = isVision
        ? { prompt: parsed.prompt || '', image: parsed.image || '', max_tokens: parsed.max_tokens }
        : { messages: cfMessages, max_tokens: parsed.max_tokens };
      let aiResp;
      try {
        aiResp = await env.AI.run(parsed.model, aiInput);
      } catch (firstErr) {
        // Llama 3.2 Vision is gated behind a one-time TOS acknowledgement.
        // Cloudflare returns "5016: Prior to using this model, you must
        // submit the prompt 'agree'." Auto-accept and retry once. Once
        // accepted at the account level, future calls succeed without retry.
        const m = String((firstErr && firstErr.message) || firstErr);
        if (/5016|must submit the prompt 'agree'|Prior to using this model/i.test(m)) {
          try {
            await env.AI.run(parsed.model, { prompt: 'agree' });
          } catch (_) { /* the agree call itself can also error; ignore */ }
          aiResp = await env.AI.run(parsed.model, aiInput);
        } else {
          throw firstErr;
        }
      }
      // Translate Workers AI shape ({response: "..."} or {result: ...}) into
      // Anthropic shape ({content:[{type:"text",text:"..."}]}) so the 14
      // client-side handlers don't need to change.
      const text = cfText(aiResp);
      // A client that asked for a stream is reading SSE: textResponse emits
      // the one piece as the Anthropic event sequence it already parses.
      return textResponse(text, parsed.model, parsed.stream, cors, fallbackFrom ? { fallback_from: fallbackFrom } : null);
    } catch (err) {
      const m = String((err && err.message) || err);
      // Workers AI free tier = 10K neurons/day. When exceeded, the binding
      // throws with a "neuron" / "limit" / "rate" mention. Map to 429 so the
      // client can show a friendly "try again later" message and back off.
      const looksLikeRate = /neuron|rate.?limit|exceed|quota|too many/i.test(m);
      const status = looksLikeRate ? 429 : 500;
      const headers = { ...cors };
      if (looksLikeRate) headers['Retry-After'] = '3600'; // 1 hour
      return new Response(JSON.stringify({
        error: looksLikeRate ? 'Daily AI quota exceeded' : ('Workers AI error: ' + m),
        retry_after_seconds: looksLikeRate ? 3600 : null
      }), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
    }
  }

  // Anthropic flow (legacy / paid). Only the fields the app sends go upstream
  // (BACKLOG 13.11, 12/10/2026): the body used to pass as is, so a signed-in
  // caller could add `tools`, `mcp_servers` or anything else the API accepts and
  // spend ANTHROPIC_KEY on it. The one caller (photo reading) sends model,
  // max_tokens and messages.
  const ANTHROPIC_FIELDS = ['model', 'max_tokens', 'messages', 'system', 'stream', 'temperature'];
  const upBody = {};
  ANTHROPIC_FIELDS.forEach((k) => { if (parsed[k] !== undefined) upBody[k] = parsed[k]; });
  // no-timeout: the answer streams and a long one runs past any fixed limit; the page shows it as it comes (BACKLOG 14.12).
  const upstream = await fetch(aiUrl(env, 'anthropic', '/v1/messages'), {
    method: 'POST',
    headers: aiHeaders(env, {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'x-api-key': env.ANTHROPIC_KEY || ''
    }),
    body: JSON.stringify(upBody)
  });

  // Streaming path: pipe the SSE body straight through. Keeps the connection
  // alive for long PDF analyses (>100s) so Cloudflare doesn't 524.
  // We wrap upstream.body in a TransformStream that injects `: keepalive`
  // SSE comments while idle. Anthropic's first-token delay on 30-page PDFs
  // can exceed Cloudflare's 100-second silent-timeout — the heartbeat keeps
  // bytes flowing so the connection stays open until real tokens arrive.
  if (parsed.stream && upstream.body) {
    const enc = new TextEncoder();
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    let lastByteAt = Date.now();
    let closed = false;

    const ping = setInterval(() => {
      if (closed) return;
      if (Date.now() - lastByteAt > 14000) {
        // SSE comments start with ":" and are silently ignored by clients.
        writer.write(enc.encode(': keepalive\n\n')).catch(() => {});
      }
    }, 5000);

    (async () => {
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          lastByteAt = Date.now();
          await writer.write(value);
        }
      } catch (e) {
        // Surface upstream errors as a final SSE event for the client to log.
        try { await writer.write(enc.encode(`event: error\ndata: ${JSON.stringify({ message: String(e && e.message || e) })}\n\n`)); } catch (_) {}
      } finally {
        closed = true;
        clearInterval(ping);
        try { await writer.close(); } catch (_) {}
      }
    })();

    return new Response(readable, {
      status: upstream.status,
      headers: {
        ...cors,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no'
      }
    });
  }

  const data = await upstream.text();
  return new Response(data, {
    status: upstream.status,
    headers: { ...cors, 'Content-Type': 'application/json' }
  });
}
