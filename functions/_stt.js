// Voice to text with Whisper on Workers AI (the AI binding the OCR already uses), 25/10/2026. It was the 🎤 of /chat;
// Michael tried it and asked to remove it ("it transcribes me and then writes it as text"), since the iPhone keyboard
// dictates already. What stays is this, for the server: routine-db op 'stt' (a voice note the assistant gets, or a
// cloud session checking the model on a real recording). Measured live 25/10/2026: Hebrew m4a and webm word for word.
export const STT_MODEL = '@cf/openai/whisper-large-v3-turbo';
export const STT_MAX = 6 * 1024 * 1024; // about 6 minutes of opus, 3 of aac
// 01/01/2027 (Michael on the card: "do it: the three small ones"): the words of the work, given to Whisper before it
// listens (initial_prompt). Generic safety terms only: no names of people, contractors or the factory. The made-up
// numbers at the end keep numbers written as digits (without them "23-585" came back as words). Measured on six
// synthetic noisy sentences: 50 to 54 words of 60 right.
export const STT_TERMS = '\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea \u05d5\u05d0\u05d9\u05db\u05d5\u05ea \u05e1\u05d1\u05d9\u05d1\u05d4 \u05d1\u05de\u05e4\u05e2\u05dc \u05de\u05d6\u05d5\u05df. \u05de\u05d9\u05dc\u05d9\u05dd \u05e0\u05e4\u05d5\u05e6\u05d5\u05ea: \u05d0\u05de\u05d5\u05e0\u05d9\u05d4, \u05de\u05e0"\u05e4, \u05de\u05d3\u05d7\u05e1, \u05d7\u05d3\u05e8 \u05de\u05db\u05d5\u05e0\u05d5\u05ea, \u05d4\u05d9\u05ea\u05e8 \u05e8\u05e2\u05dc\u05d9\u05dd, \u05d4\u05d9\u05ea\u05e8 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4, \u05ea\u05e1\u05e7\u05d9\u05e8 \u05d1\u05d5\u05d3\u05e7 \u05de\u05d5\u05e1\u05de\u05da, \u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, \u05e0\u05d0\u05de\u05df \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, \u05d5\u05e2\u05d3\u05ea \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea, \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2, \u05de\u05e4\u05d2\u05e2, \u05d0\u05d9-\u05d4\u05ea\u05d0\u05de\u05d4, NCR, CAPA, \u05e9\u05e4\u05db\u05d9\u05dd, \u05db\u05d9\u05d1\u05d5\u05d9 \u05d0\u05e9, \u05de\u05dc\u05d2\u05d6\u05d4, \u05d1\u05de\u05ea \u05d4\u05e8\u05de\u05d4, \u05e4\u05d9\u05d2\u05d5\u05dd, \u05e7\u05d1\u05dc\u05df, \u05d4\u05d3\u05e8\u05db\u05d4, ISO 45001, ISO 14001. \u05d8\u05d5\u05e4\u05e1 12.34, \u05ea\u05e1\u05e7\u05d9\u05e8 12-345, 250 \u05dc\u05d9\u05d8\u05e8.';

// by the bytes, never by the name or the header the phone sends
export function sttKind(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'webm';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'mp4';
  if (b[0] === 0x4F && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return 'ogg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x41) return 'wav';
  if ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0)) return 'mp3';
  return null;
}

export function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// { ok, text } or { ok: false, error }. Never throws.
export async function transcribe(env, bytes) {
  if (!sttKind(bytes)) return { ok: false, error: 'not audio (webm, mp4, ogg, wav, mp3)' };
  if (bytes.length > STT_MAX) return { ok: false, error: 'audio over ' + (STT_MAX >> 20) + 'MB' };
  if (!env || !env.AI || typeof env.AI.run !== 'function') return { ok: false, error: 'no Workers AI binding' };
  try {
    const r = await env.AI.run(STT_MODEL, { audio: b64(bytes), language: 'he', task: 'transcribe', vad_filter: true, initial_prompt: STT_TERMS });
    const text = String((r && r.text) || '').replace(/\s+/g, ' ').trim();
    // on noise Whisper may hand the prompt itself back: that is not something that was said
    return text && !(text.length > 20 && STT_TERMS.includes(text)) ? { ok: true, text } : { ok: false, error: 'nothing heard' };
  } catch (e) { return { ok: false, error: 'stt: ' + String(e && e.message || e).slice(0, 160) }; }
}
