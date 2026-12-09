// A server mail that failed in silence (09/12/2026, handoff 09/12/2026 09.10, "five sends that fail with no record"; Michael
// in the questionnaire: "do it: a failure record for the five silent sends (recommended)"). Five mails were sent in a try
// whose catch did nothing: a lock alert after guesses (talk.js lockMail, trustee-gate.js lockMail), a password change
// (codes.js), a trustee told of a closed hazard (close-hazard.js) and the receipt of a closure by mail (mail-inbox.js).
// Now a failure is one line in Michael's morning update (agent_log for_michael, ok:true as talk.js morningLine: ok:false
// would open a fault for the developer, more than the line chosen). Fixed words only, no name, address or text typed by
// anyone, since agent_log is also read by the assistant. The same kind once in 20 hours. A failed write is dropped:
// the action itself (the lock, the password, the closure) already happened.
import { agentEntry, trimLog } from './api/routine-db.js';
import { stateCas } from './_cas.js';
import { sbFrom, tmo, SB_TIMEOUT_MS } from './_shared.js';

export const SEND_FAIL_AGENT = 'server-mail', SEND_FAIL_GAP_MS = 20 * 3600e3;
export const SEND_FAIL_TEXT = {
  'talk-lock': '\u05d4\u05ea\u05e8\u05d0\u05d4 \u05e2\u05dc \u05e0\u05e2\u05d9\u05dc\u05ea \u05e7\u05d5\u05d3 \u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d0\u05d7\u05e8\u05d9 \u05e0\u05d9\u05d7\u05d5\u05e9\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7\u05d4 \u05d0\u05dc\u05d9\u05da \u05d1\u05de\u05d9\u05d9\u05dc. \u05d4\u05e0\u05e2\u05d9\u05dc\u05d4 \u05e2\u05e6\u05de\u05d4 \u05e4\u05e2\u05d9\u05dc\u05d4.',
  'trustee-lock': '\u05d4\u05ea\u05e8\u05d0\u05d4 \u05e2\u05dc \u05e0\u05e2\u05d9\u05dc\u05ea \u05e1\u05d9\u05e1\u05de\u05ea \u05d3\u05e3 \u05d4\u05e0\u05d0\u05de\u05e0\u05d9\u05dd \u05d0\u05d7\u05e8\u05d9 \u05e0\u05d9\u05d7\u05d5\u05e9\u05d9\u05dd \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7\u05d4 \u05d0\u05dc\u05d9\u05da \u05d1\u05de\u05d9\u05d9\u05dc. \u05d4\u05e0\u05e2\u05d9\u05dc\u05d4 \u05e2\u05e6\u05de\u05d4 \u05e4\u05e2\u05d9\u05dc\u05d4.',
  'code-change': '\u05d4\u05de\u05d9\u05d9\u05dc \u05e2\u05dc \u05d4\u05d7\u05dc\u05e4\u05ea \u05e1\u05d9\u05e1\u05de\u05d4 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05d0\u05dc\u05d9\u05da. \u05d4\u05e1\u05d9\u05e1\u05de\u05d4 \u05e2\u05e6\u05de\u05d4 \u05d4\u05d5\u05d7\u05dc\u05e4\u05d4.',
  'close-hazard': '\u05d4\u05de\u05d9\u05d9\u05dc \u05dc\u05e0\u05d0\u05de\u05df \u05e2\u05dc \u05e1\u05d2\u05d9\u05e8\u05ea \u05de\u05e4\u05d2\u05e2 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7. \u05d4\u05de\u05e4\u05d2\u05e2 \u05e2\u05e6\u05de\u05d5 \u05e1\u05d5\u05de\u05df \u05db\u05e1\u05d2\u05d5\u05e8.',
  'close-reply': '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05e7\u05d1\u05dc\u05d4 \u05dc\u05e0\u05d0\u05de\u05df \u05e2\u05dc \u05e1\u05d2\u05d9\u05e8\u05ea \u05de\u05e4\u05d2\u05e2 \u05d1\u05de\u05d9\u05d9\u05dc \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7. \u05d4\u05de\u05e4\u05d2\u05e2 \u05e2\u05e6\u05de\u05d5 \u05e1\u05d5\u05de\u05df \u05db\u05e1\u05d2\u05d5\u05e8.',
  // 09/12/2026 (Michael: "find a mechanism so this does not recur"): an earlier server draft that mail_draft could not move
  // to Deleted Items after a newer one to the same recipient on the same topic (routine-db autoSupersedeHits)
  'draft-left': '\u05d8\u05d9\u05d5\u05d8\u05d4 \u05d9\u05e9\u05e0\u05d4 \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8 \u05dc\u05d0 \u05d4\u05d5\u05e2\u05d1\u05e8\u05d4 \u05dc\u05e1\u05dc \u05d0\u05d7\u05e8\u05d9 \u05e9\u05e0\u05d5\u05e6\u05e8\u05d4 \u05d2\u05e8\u05e1\u05d4 \u05d7\u05d3\u05e9\u05d4 \u05dc\u05d0\u05d5\u05ea\u05d5 \u05e0\u05de\u05e2\u05df. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d0\u05ea \u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea.',
};
// Pure: the log with the line added, or null when the same kind is already there within the gap (or the kind is unknown).
export function sendFailAdd(log, kind, nowIso) {
  if (!Object.prototype.hasOwnProperty.call(SEND_FAIL_TEXT, kind)) return null;
  const line = 'mail failed: ' + kind, now = Date.parse(nowIso);
  const arr = Array.isArray(log) ? log.slice() : [];
  if (arr.some((e) => e && e.agent === SEND_FAIL_AGENT && e.line === line && now - Date.parse(e.at || '') < SEND_FAIL_GAP_MS)) return null;
  const ent = agentEntry({ agent: SEND_FAIL_AGENT, ok: true, line, for_michael: SEND_FAIL_TEXT[kind] }, nowIso);
  if (!ent) return null;
  arr.push(ent);
  return trimLog(arr);
}
export async function sendFailLine(env, kind, nowIso) {
  try {
    const k = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!k) return false;
    const h = { 'Content-Type': 'application/json', apikey: k, Authorization: 'Bearer ' + k };
    const r = await stateCas(sbFrom(env), h, 'agent_log', (cur) => {
      let log = []; try { log = JSON.parse(cur || '[]'); } catch (x) { log = []; }
      const next = sendFailAdd(log, kind, nowIso || new Date().toISOString());
      if (!next) return null;
      return { value: JSON.stringify(next) };
    }, () => tmo(SB_TIMEOUT_MS));  // a slow database must not hold the lock answer (security review 09/12/2026)
    return !!(r && r.written);
  } catch (e) { return false; }
}
