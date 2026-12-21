// "Did I understand right?" once a week (14/12/2026, Michael in the questionnaire via the main chat: "do it: 'did I
// understand right?' once a week"; method.md 8). The assistant's inferred lines in the learning notebook ([\u05d4\u05d5\u05e1\u05e7]) do not
// act until Michael confirms, and until now only the assistant itself could confirm them (learn_confirm, by the
// instruction). Here the server asks: after the Thursday weekly summary, up to LC_SHOW open inferred lines, numbered, and
// Michael's own answer ("1 3" = these are right, "all", "none") is applied in wa-hook, like the suggested open items:
// right = origin said (acts from now, with when and that it was this check), wrong = folded as dropped. Pure functions.
import { openSugPick } from './_open.js';

export const LC_KEY = 'learn_check_ask', LC_MS = 72 * 3600e3, LC_EVERY_MS = 6 * 86400000, LC_SHOW = 3;

const parse = (raw) => { let l = []; try { l = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []); } catch (e) { l = []; } return Array.isArray(l) ? l : []; };
const dmy = (iso) => { const d = String(iso || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
const one = (t, n) => String(t || '').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().slice(0, n);

// The lines to ask about: open (status new), inferred, not asked before; oldest first. None = null. Pure.
// skip(text) (18/12/2026): true = a line written before the inferred gate (routine-db learnInferredGate) that fails it; it is
// not sent to Michael and stays open for the retro.
export function learnCheckBatch(raw, nowIso, skip) {
  const s = parse(raw).filter((x) => x && x.status === 'new' && x.origin === 'inferred' && x.text && !x.checked_at && !(skip && skip(String(x.text))))
    .sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(0, LC_SHOW);
  if (!s.length) return null;
  const lines = s.map((x, i) => (i + 1) + '. ' + one(x.text, 200).replace(/^\d{1,2}[.)]\s*/, '').replace(/(\s)\d{1,2}[.)](?=\s)/g, '$1') + (x.topic ? ' (' + one(x.topic, 30) + ')' : ''));
  const text = '\u05d4\u05d1\u05e0\u05ea\u05d9 \u05e0\u05db\u05d5\u05df? ' + (s.length === 1 ? '\u05d0\u05ea \u05d6\u05d4 \u05d4\u05e1\u05e7\u05ea\u05d9' : '\u05d0\u05ea \u05d0\u05dc\u05d4 \u05d4\u05e1\u05e7\u05ea\u05d9') + ' \u05de\u05d4\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d0\u05d9\u05ea\u05da, \u05d5\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e4\u05d5\u05e2\u05dc \u05dc\u05e4\u05d9' + (s.length === 1 ? '\u05d5' : '\u05d4\u05dd') + ':\n' + lines.join('\n')
    + '\n\u05db\u05ea\u05d5\u05d1 \u05d0\u05ea \u05d4\u05de\u05e1\u05e4\u05e8\u05d9\u05dd \u05e9\u05dc \u05de\u05d4 \u05e9\u05e0\u05db\u05d5\u05df (\u05dc\u05de\u05e9\u05dc 1 3), "\u05d4\u05db\u05dc" \u05d0\u05d5 "\u05d0\u05e3 \u05d0\u05d7\u05d3". \u05e0\u05db\u05d5\u05df = \u05d0\u05e4\u05e2\u05dc \u05dc\u05e4\u05d9\u05d5 \u05de\u05e2\u05db\u05e9\u05d9\u05d5; \u05dc\u05d0 \u05e0\u05db\u05d5\u05df = \u05e0\u05de\u05d7\u05e7.';
  return { ids: s.map((x) => x.id), text };
}

// When it may ask again: LC_EVERY_MS after the last ask (st = the stored request, answered or not). Pure.
export function learnCheckDue(st, nowMs) {
  return !st || !st.at || isNaN(Date.parse(st.at)) || nowMs - Date.parse(st.at) >= LC_EVERY_MS;
}

export const learnCheckPick = (text, size) => openSugPick(text, size);

// Applies Michael's answer: picked = said (confirmed by this check), the rest of the batch = folded as dropped. A line
// that is no longer open and inferred is skipped. Every line of the batch gets checked_at, so it is not asked again. Pure.
export function learnCheckApply(raw, ids, pick, nowIso) {
  const list = parse(raw), out = { list, right: [], wrong: 0, skipped: 0 };
  const how = '\u05d1\u05d3\u05d9\u05e7\u05d4 \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea ' + dmy(nowIso);
  (ids || []).forEach((id, i) => {
    const x = list.find((y) => y && y.id === id);
    if (!x || x.status !== 'new' || x.origin !== 'inferred') { out.skipped++; return; }
    x.checked_at = nowIso;
    if (pick.all || (pick.nums || []).indexOf(i + 1) >= 0) {
      x.origin = 'said'; x.confirmed_at = nowIso; x.confirmed = how + ': \u05e0\u05db\u05d5\u05df';
      out.right.push(String(x.text || '').slice(0, 60));
    } else {
      x.status = 'folded'; x.folded_at = nowIso; x.where = 'dropped: ' + how + ', \u05de\u05d9\u05db\u05d0\u05dc: \u05dc\u05d0 \u05e0\u05db\u05d5\u05df';
      out.wrong++;
    }
  });
  return out;
}

// Which numbered message Michael answers (a reply to it, or the newest message the server sent). Pure.
export function learnCheckRefOf(about, prev) {
  const a = String(about || '');
  if (a) { const m = /\| ref learnchk:(lc[0-9a-z]{4,20}) \| [^|]*$/.exec(a); return m ? m[1] : null; }
  const r = /^learnchk:(lc[0-9a-z]{4,20})$/.exec(String((prev && prev.ref) || ''));
  return r ? r[1] : null;
}
export const LC_GONE = '\u05d4\u05e9\u05d0\u05dc\u05d4 \u05d4\u05d6\u05d5 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3 (\u05e2\u05d1\u05e8\u05d5 72 \u05e9\u05e2\u05d5\u05ea \u05d0\u05d5 \u05e9\u05db\u05d1\u05e8 \u05e2\u05e0\u05d9\u05ea). \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05dc\u05d0 \u05d4\u05e9\u05ea\u05e0\u05d4.';
export function learnCheckDoneText(r) {
  const a = r.right.length ? '\u05e8\u05e9\u05de\u05ea\u05d9 \u05e9\u05e0\u05db\u05d5\u05df, \u05d5\u05d0\u05e4\u05e2\u05dc \u05dc\u05e4\u05d9' + (r.right.length === 1 ? '\u05d5' : '\u05d4\u05dd') + ' \u05de\u05e2\u05db\u05e9\u05d9\u05d5: ' + r.right.join('; ') + '.' : '';
  const b = r.wrong ? (r.wrong === 1 ? '\u05d4\u05e9\u05d5\u05e8\u05d4 \u05d4\u05e9\u05e0\u05d9\u05d9\u05d4 \u05e0\u05de\u05d7\u05e7\u05d4.' : r.wrong + ' \u05e9\u05d5\u05e8\u05d5\u05ea \u05e0\u05de\u05d7\u05e7\u05d5.') : '';
  return (a + (a && b ? ' ' : '') + b) || '\u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05dc\u05d0 \u05d4\u05e9\u05ea\u05e0\u05d4.';
}
