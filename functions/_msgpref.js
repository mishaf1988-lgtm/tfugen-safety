// 21/12/2026 (Michael in the questionnaire, main chat, after Meta's Muse summary, section 21 proactivity.settings:
// "do it: my own control of the proactive messages"). Michael writes the assistant a sentence like "this week no list
// for tomorrow", "expiries only once a week" or "no morning update until 31/01"; the assistant turns it into ONE exact
// setting and asks with msg_pref_ask (routine-db). Only Michael's own tap "do it" on that very question writes it
// (wa-hook fastMsgPref), never the assistant. The server keeps it in server_state msg_prefs and every proactive
// message reads it: the morning update and its expiries (wa-morning run), the list for tomorrow and the weekly
// summary (eveningAdd), the reminders (promiseRemind, devRemind). Urgent and safety never go quiet: an expired item
// still comes alone on a morning that is off, and an incident, a hazard, a watchdog and a reply are not in any topic.
// Pure, except nothing: every read and write is in the callers.
export const MSG_PREF_KEY = 'msg_prefs', MSG_PREF_ASK_KEY = 'msg_pref_ask', MSG_PREF_ASK_MS = 24 * 3600e3;
export const MSG_TOPICS = ['morning', 'evening', 'week', 'expiry', 'reminder'];
export const MSG_TOPIC_NAMES = { morning: '\u05e2\u05d3\u05db\u05d5\u05df \u05d1\u05d5\u05e7\u05e8', evening: '\u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05d7\u05e8', week: '\u05e1\u05d9\u05db\u05d5\u05dd \u05e9\u05d1\u05d5\u05e2', expiry: '\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea', reminder: '\u05ea\u05d6\u05db\u05d5\u05e8\u05d5\u05ea' };
export const MSG_MODES = ['on', 'off', 'weekly'];
export const MSG_DOW = ['\u05e8\u05d0\u05e9\u05d5\u05df', '\u05e9\u05e0\u05d9', '\u05e9\u05dc\u05d9\u05e9\u05d9', '\u05e8\u05d1\u05d9\u05e2\u05d9', '\u05d7\u05de\u05d9\u05e9\u05d9'];
export const MSG_PREF_MAX_DAYS = 366;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dmy = (d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4);
export function prefsOf(raw) {
  let p = raw;
  if (typeof raw === 'string') { try { p = JSON.parse(raw); } catch (e) { p = null; } }
  return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
}
// The setting of a topic that holds today: none, or one whose until has passed = null (the topic is on as always).
export function prefOf(prefs, topic, dayIL) {
  const x = prefsOf(prefs)[topic];
  if (!x || MSG_MODES.indexOf(x.mode) < 0 || x.mode === 'on') return null;
  // a broken stored value never keeps a topic quiet for good (security review 21/12/2026): until not a day, dow off the work week
  if (x.until !== undefined && x.until !== null && !DAY.test(String(x.until))) return null;
  if (x.mode === 'weekly' && x.dow !== undefined && x.dow !== null && !(Number.isInteger(x.dow) && x.dow >= 0 && x.dow <= 4)) return null;
  if (x.until && DAY.test(String(dayIL || '')) && String(dayIL) > x.until) return null;
  return x;
}
// May this topic go out today? off = no; weekly = only on its day (dow, 0 = Sunday). A broken setting = yes (never stuck quiet).
export function prefAllows(prefs, topic, dayIL, dow) {
  const x = prefOf(prefs, topic, dayIL);
  if (!x) return true;
  if (x.mode === 'off') return false;
  if (x.mode === 'weekly') return Number(dow) === (Number.isInteger(x.dow) ? x.dow : 0);
  return true;
}
// The request of msg_pref_ask: topics (1-5 of MSG_TOPICS), mode, until (YYYY-MM-DD, optional), dow (0-4, weekly only),
// words (Michael's own sentence, as he wrote it). Returns the clean change or { error }.
export function msgPrefCheck(b, todayIL) {
  const topics = Array.isArray(b && b.topics) ? b.topics : (b && b.topic ? [b.topic] : []);
  if (!topics.length || topics.length > MSG_TOPICS.length || topics.some((t) => MSG_TOPICS.indexOf(t) < 0)) return { error: 'topics: 1-5 of ' + MSG_TOPICS.join(' | ') };
  const uniq = topics.filter((t, i) => topics.indexOf(t) === i);
  const mode = b.mode;
  if (MSG_MODES.indexOf(mode) < 0) return { error: 'mode: ' + MSG_MODES.join(' | ') };
  if (mode === 'weekly' && uniq.indexOf('week') >= 0) return { error: 'week is already once a week: on or off only' };
  let until = null;
  if (b.until !== undefined && b.until !== null && b.until !== '') {
    if (mode === 'on') return { error: 'until is for off or weekly' };
    if (!DAY.test(String(b.until)) || isNaN(Date.parse(b.until + 'T00:00:00Z'))) return { error: 'until: YYYY-MM-DD' };
    if (String(b.until) < String(todayIL)) return { error: 'until is in the past' };
    if ((Date.parse(b.until + 'T00:00:00Z') - Date.parse(todayIL + 'T00:00:00Z')) / 86400000 > MSG_PREF_MAX_DAYS) return { error: 'until: at most a year ahead' };
    until = String(b.until);
  }
  let dow = null;
  if (mode === 'weekly') {
    dow = b.dow === undefined || b.dow === null ? 0 : b.dow;
    if (!Number.isInteger(dow) || dow < 0 || dow > 4) return { error: 'dow: 0-4 (Sunday to Thursday)' };
  } else if (b.dow !== undefined && b.dow !== null) return { error: 'dow is for weekly' };
  const words = String((b && b.words) || '').replace(/\s+/g, ' ').trim();
  if (words.length < 3 || words.length > 300) return { error: 'words: Michael\'s own sentence, 3-300 characters' };
  return { topics: uniq, mode, until, dow, words };
}
// One setting in words: "off until 31/01/2026", "once a week, on Sunday", "on as always".
export function msgPrefWhat(x) {
  if (!x || x.mode === 'on') return '\u05e4\u05e2\u05d9\u05dc \u05db\u05e8\u05d2\u05d9\u05dc';
  const tail = x.until ? ' \u05e2\u05d3 ' + dmy(x.until) + ' (\u05db\u05d5\u05dc\u05dc)' : ' \u05e2\u05d3 \u05e9\u05ea\u05d2\u05d9\u05d3 \u05d0\u05d7\u05e8\u05ea';
  if (x.mode === 'off') return '\u05de\u05d5\u05e9\u05d4\u05d4' + tail;
  return '\u05e4\u05e2\u05dd \u05d1\u05e9\u05d1\u05d5\u05e2, \u05d1\u05d9\u05d5\u05dd ' + MSG_DOW[Number.isInteger(x.dow) ? x.dow : 0] + tail;
}
export const MSG_PREF_URGENT = '\u05d3\u05d7\u05d5\u05e3 \u05d5\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea (\u05d0\u05d9\u05e8\u05d5\u05e2, \u05de\u05e4\u05d2\u05e2, \u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3) \u05de\u05de\u05e9\u05d9\u05db\u05d9\u05dd \u05dc\u05e6\u05d0\u05ea \u05ea\u05de\u05d9\u05d3.';
export function msgPrefAskText(c) {
  return '\u05dc\u05e9\u05e0\u05d5\u05ea \u05d0\u05ea \u05d4\u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05d4\u05d9\u05d6\u05d5\u05de\u05d5\u05ea?\n' + c.topics.map((t) => MSG_TOPIC_NAMES[t] + ': ' + msgPrefWhat(c)).join('\n')
    + '\n' + MSG_PREF_URGENT + '\n\u05db\u05ea\u05d1\u05ea: "' + c.words.slice(0, 200) + '"';
}
export function msgPrefApply(raw, c, nowIso) {
  const p = Object.assign({}, prefsOf(raw));
  c.topics.forEach((t) => {
    if (c.mode === 'on') delete p[t];
    else p[t] = { mode: c.mode, until: c.until || null, dow: c.mode === 'weekly' ? c.dow : null, words: c.words, at: nowIso };
  });
  return p;
}
// What the settings are now, every topic in its own line (the command "message settings").
export function msgPrefsText(raw, dayIL) {
  const p = prefsOf(raw);
  return '\u05d4\u05d4\u05d2\u05d3\u05e8\u05d5\u05ea \u05e9\u05dc \u05d4\u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05d4\u05d9\u05d6\u05d5\u05de\u05d5\u05ea:\n' + MSG_TOPICS.map((t) => '- ' + MSG_TOPIC_NAMES[t] + ': ' + msgPrefWhat(prefOf(p, t, dayIL))).join('\n')
    + '\n' + MSG_PREF_URGENT + '\n\u05dc\u05e9\u05d9\u05e0\u05d5\u05d9: \u05dc\u05db\u05ea\u05d5\u05d1 \u05dc\u05d9 \u05d1\u05de\u05e9\u05e4\u05d8, \u05dc\u05de\u05e9\u05dc "\u05d1\u05dc\u05d9 \u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05d7\u05e8 \u05e2\u05d3 31/01".';
}
// The note for the assistant's evening or weekly check when expiries are quiet today (it builds those lists itself).
export function msgPrefCheckNote(prefs, dayIL, dow) {
  return prefAllows(prefs, 'expiry', dayIL, dow) ? '' : ' Michael\'s setting (msg_prefs): no expiry lines today, except an item that already expired.';
}
// The ref of the question: "msgpref:<k>".
export function msgPrefRefOf(about, prev) {
  const a = String(about || '');
  if (a) { const m = /\| ref msgpref:([a-z0-9]{8}) \| [^|]*$/.exec(a); return m ? m[1] : null; }
  const r = /^msgpref:([a-z0-9]{8})$/.exec(String((prev && prev.ref) || ''));
  return r ? r[1] : null;
}
export const MSG_PREF_NO = '\u05dc\u05d0 \u05e9\u05d5\u05e0\u05d4. \u05d4\u05d4\u05d2\u05d3\u05e8\u05d5\u05ea \u05e0\u05e9\u05d0\u05e8\u05d5 \u05db\u05de\u05d5 \u05e9\u05d4\u05d9\u05d5.', MSG_PREF_GONE = '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05db\u05d1\u05e8 \u05dc\u05d0 \u05d1\u05ea\u05d5\u05e7\u05e3 (\u05e2\u05d1\u05e8 \u05d9\u05d5\u05ea\u05e8 \u05de\u05d9\u05d5\u05dd, \u05d0\u05d5 \u05e9\u05db\u05d1\u05e8 \u05e0\u05e2\u05e0\u05ea\u05d4). \u05d0\u05dd \u05e2\u05d3\u05d9\u05d9\u05df \u05e6\u05e8\u05d9\u05da, \u05dc\u05db\u05ea\u05d5\u05d1 \u05dc\u05d9 \u05e9\u05d5\u05d1.';
export function msgPrefDoneText(raw, dayIL) { return '\u05e0\u05e9\u05de\u05e8.\n' + msgPrefsText(raw, dayIL); }
