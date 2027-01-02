// Cloudflare Pages Function: the morning update on WhatsApp, sent by the server (20/10/2026, Michael
// in the assistant's questionnaire: "do it: hand the server update to development"). The assistant's own run could
// not send it: routine-db wa_me from a scheduled run was refused by the permission classifier on
// 19/10 and 20/10, so no update went out.
//
// pg_cron calls POST /api/wa-morning at 04:47 and 05:47 UTC, Sunday to Thursday, with the Vault
// secret (x-notify-secret), like /api/weather. Only the call that lands on 07:xx in Israel sends,
// so daylight saving needs no second job; server_state.wa_morning_last stops a second send that day.
// The text (routine-wa-assistant.md step 3, at most 700 characters): what workers left for Michael
// (agent_report for_michael, since the last update), agents that failed in the last
// 24 hours (agent_log) and up to 3 urgent expiries (docs, equip_inspections: expired or within 7
// days). No employee names: docs.n and equip_inspections.n are document and equipment names.
// 25/12/2026: trainings, hearing tests and contractors are among the expiries too, grouped and with no worker name (moreExpiryRows).
// What waits for Michael in the office (ArtifactData) is not on the server; the line points to the
// assistant ("what's up?") for it.
//   body {}             the scheduled call
//   body {dry: true}    returns the text, sends nothing
//   body {force: true}  sends now, any hour or day (a manual retry)
//   body {calendar: true} only the calendar requests, now; no WhatsApp (a check after the flow is built)
//   body {watch: true}  the watchdog for a stuck run, every 5 minutes (watchVerdict)
// The same run writes calendar requests for upcoming expiries (calendarStep, below).
import { emergencyStep } from '../_emergency.js';
import { meetPrepare } from '../_meet.js';
import { MSG_PREF_KEY, prefsOf, prefAllows } from '../_msgpref.js';
import { OPEN_KEY, openLists } from '../_open.js';
import { CLAUDE_LOG_Q, logDay, logBriefLine } from '../_claudelog.js';
import { jsonResp, sbFrom, SB_TIMEOUT_MS, tmo, SITE, secretOk, sbKey, sbHdr } from '../_shared.js';
import { GOALS_KEY, goalLine, goalShort } from '../_goals.js';
import { chagIL, initiativeAdd, ownerWa, sendToOwner, ownerWindowOpen, noteLastOut, stripInternalIds, WEEKEND_KEY, WEEKEND_LAST_KEY, weekendList, PROMISE_KEY, promiseDue, promiseRemindText, promiseToCheck, promiseRetryCand, promiseRunAlive, promiseRetrySet, eveningAdd, isoWeekAdd, promiseCheckDue, promiseCheckFireText, assistantFire, assistantFireNow } from '../_wa.js';
import { DECLINE_KEY, filterDeclined, declinedCheckNote, hiddenLine } from '../_lesson.js';
import { odConfigured, accessToken, putFile, sendMailTo } from '../_onedrive.js';
import { worksTick, ptwOverdue, ptwOverdueLine, PTW_OVERDUE_Q, daysHe } from './works.js';
import { stateCas } from '../_cas.js';
import { ctrMorning, ctrSay } from '../_ctrok.js';
import { eventBoard, remindTick } from './ctr-req.js';
import { formProbe } from '../_formprobe.js';
import { digital0801MailStep, talkCloseJobStep, talkCloseTookCall, inductionArrivalStep, equipAlert } from './talk.js';
import { incArrivalStep } from '../_incarrive.js';
import { mailWakeStep } from '../_mailwake.js';
import { standingStep } from '../_standing.js';
import { peopleMsgStep } from '../_peoplemsg.js';
import { draftLateStep, draftTrashCheckStep } from '../_draftlate.js';
import { draftUnsentRead, draftUnsentMark } from '../_draftunsent.js';
import { proMonthLines, proOfferStep } from '../_proactive.js';
import { notifyWhenStep } from '../_notifywhen.js';
import { liveScrub } from '../_liveview.js';
import { meetingDate, checkAndFixDeck, deckGapText } from './hazard-deck.js';
import { buildRegister } from './hazard-file.js';
import { dataGaps } from './routine-db.js';
import { OCR_ROOT, OCR_INBOX, OCR_AUTO_KEY, OCR_AUTO_GAP_MS, OCR_DONE_MAX, OCR_MAX_PAGES, OCR_MODELS, ocrAutoPick, ocrOne } from '../_ocr.js';

export const LAST_KEY = 'wa_morning_last';
export const MAX_CHARS = 700;
const TZ = 'Asia/Jerusalem';

export function ilDay(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
export function ilHour(d) { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(d)); }
export function ilDow(d) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(d)); }
export function dueNow(d) { const w = ilDow(d); return w >= 0 && w <= 4 && ilHour(d) === 7 && !chagIL(d.getTime()); } // no update on a holiday; what was held comes the next workday
const dmy = (ymd) => { const p = String(ymd || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; };
// Names come from the database: their long dashes, curly quotes and ellipses become keyboard characters
// (CLAUDE.md, text sent to people).
export const keyboard = (s) => String(s || '').replace(/[\u2013\u2014\u05be]/g, '-').replace(/[\u201c\u201d\u05f4]/g, '"').replace(/[\u2018\u2019\u05f3]/g, "'").replace(/\u2026/g, '...');
// 28/10/2026 (review of Michael's chat): "<name> - <name> ..." printed the name twice and then cut it mid-word,
// and a workers' note stopped mid-word. The repeated head goes, and a cut ends on a whole word with "...".
export const clip = (s, n) => {
  s = keyboard(s).replace(/\s+/g, ' ').trim().replace(/^(.{3,80}?) - (?=\1)/, '');
  if (s.length <= n) return s;
  // 12/11/2026 (the assistant chat: the 05:47 update cut the quality checker's note mid-sentence, inside a quote): end on a
  // whole sentence when one fits in the first part; only a first sentence longer than that is cut on a word, with "..."
  const head = s.slice(0, n + 1); let end = -1;
  head.replace(/[.!?;](?=\s|$)/g, (m, i) => { if (i < n) end = i; return m; });
  if (end >= n * 0.4) return s.slice(0, end + (s[end] === ';' ? 0 : 1)).replace(/[\s,;:\-]+$/, '') + (s[end] === ';' ? '.' : '');
  let c = s.slice(0, n - 3); const sp = c.lastIndexOf(' ');
  if (sp > n * 0.5) c = c.slice(0, sp);
  return c.replace(/[\s,;:.\-]+$/, '') + '...';
};

// 15/11/2026 (the assistant chat: ".;" and ".." in the compact update): a list item loses its own end mark before "; ",
// and the list gets one "." unless it already ends with "...". Pure.
export const unDot = (s) => (/\.\.\.$/.test(s) ? s : String(s).replace(/[.;\s]+$/, ''));
export const listEnd = (arr) => { const j = arr.map(unDot).join('; '); return /\.\.\.$/.test(j) ? j : j + '.'; };
// 18/12/2026 (research on the assistant's messages, Michael: "do it"): a note that cleaning left with no letter or digit would
// print the "from the workers" heading over an empty line; and the hard cut to MAX_CHARS stopped mid-sentence. Pure.
// 18/12/2026 (two blind reviews of PR 3635): a note that is only a sign (a warning emoji, a thumbs up, "?") says something
// and stays; only a note with no letter, digit, emoji, "?" or "!" is dropped.
export const hasWord = (t) => /[\p{L}\p{N}\p{Extended_Pictographic}?!]/u.test(String(t || ''));
// 18/12/2026 (two blind reviews of PR 3635, run on real text: a 420-character first line and then "- crane 3, report expired"
// came back as 429 characters with no crane and no "..."): a cut always ends in "...", so a dropped line is never silent;
// the result is never longer than n (also when n < 4); it steps back off half a surrogate pair, an emoji joiner or a mark;
// "No." or "19.12." (up to 3 letters, or digit.digit, before the dot) is not a sentence end; a link that crosses the cut
// keeps its head; and a cut on a boundary never drops more than half. Pure.
const abbrev = (w) => /^\p{L}{1,3}$/u.test(w) || /\d\.\d/.test(w);
const MARK_RE = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0300-\u036f\u20e3\ufe0f\u200d]/;
const safeEnd = (t, c) => {
  while (c > 0) {
    const x = t.charCodeAt(c), nx = t.charCodeAt(c + 1);
    const low = x >= 0xdc00 && x <= 0xdfff, tone = x === 0xd83c && nx >= 0xdffb && nx <= 0xdfff;
    if (low || tone || MARK_RE.test(t[c] || '') || t.charCodeAt(c - 1) === 0x200d) c--; else break;
  }
  return c;
};
export const cutText = (t, n) => {
  t = String(t == null ? '' : t);
  n = Math.max(0, Math.floor(Number(n) || 0));
  if (t.length <= n) return t;
  if (n < 4) return '...'.slice(0, n);
  const room = n - 3, half = n * 0.5;
  let end = -1;
  t.slice(0, room + 1).replace(/[.!?](?=\s|$)|\n| \| /g, (m, i) => {
    if (m === '.' && abbrev(t.slice(0, i).split(/\s/).pop())) return m;
    const c = m === '\n' || m === ' | ' ? i : i + 1;
    if (c <= room) end = c;
    return m;
  });
  const ws = Math.max(t.lastIndexOf(' ', room - 1), t.lastIndexOf('\n', room - 1)) + 1;
  const we = t.slice(ws).search(/\s/);
  const link = (we < 0 || ws + we > room) && /^(https?:\/\/|www\.)/i.test(t.slice(ws));
  let c;
  if (link) c = room;
  else if (end >= half) c = end;
  else { const sp = t.lastIndexOf(' ', room); c = sp > half ? sp : room; }
  return t.slice(0, safeEnd(t, c)).replace(/[\s,;:.\-|]+$/, '') + '...';
};
// The parts of the compact update are set apart by " | " (one line in the template, 20/10/2026).
export const SEP = ' | ';
// Agent names in agent_log are technical (routine-*); the update shows the office name.
export const AGENT_NAMES = { 'routine-coach': '\u05d4\u05de\u05d0\u05de\u05df \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8', 'routine-coa': '\u05e1\u05d9\u05d3\u05d5\u05e8 \u05ea\u05e2\u05d5\u05d3\u05d5\u05ea COA', 'routine-compliance': '\u05d3\u05d5\u05d7 \u05d4\u05e6\u05d9\u05d5\u05ea', 'routine-factory-trends': '\u05de\u05d2\u05de\u05d5\u05ea \u05d4\u05de\u05e4\u05e2\u05dc',
  'routine-inspector': '\u05d4\u05de\u05e4\u05e7\u05d7 \u05d4\u05de\u05d3\u05d5\u05de\u05d4', 'routine-inventor': '\u05d7\u05d5\u05e7\u05e8 \u05d4\u05d4\u05de\u05e6\u05d0\u05d5\u05ea', 'routine-mail-filing': '\u05ea\u05d9\u05d5\u05e7 \u05de\u05d4\u05de\u05d9\u05d9\u05dc', 'routine-nevo-versions': '\u05de\u05e2\u05e7\u05d1 \u05e0\u05d1\u05d5',
  'routine-stop-goal': '\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e2\u05dc \u05d4\u05e2\u05e6\u05d9\u05e8\u05d4', 'routine-chat-quality': '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05e9\u05d9\u05d7\u05d5\u05ea', 'routine-anthropic-news': '\u05d7\u05d9\u05d3\u05d5\u05e9\u05d9 \u05d0\u05e0\u05ea\u05e8\u05d5\u05e4\u05d9\u05e7', 'routine-od-scan': '\u05e1\u05e8\u05d9\u05e7\u05ea \u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', 'routine-preferences': '\u05de\u05d5\u05d3\u05dc \u05d4\u05d4\u05e2\u05d3\u05e4\u05d5\u05ea', 'routine-quality': '\u05d1\u05d5\u05d3\u05e7 \u05d4\u05d0\u05d9\u05db\u05d5\u05ea', 'routine-quotes': '\u05de\u05e2\u05e7\u05d1 \u05d4\u05e6\u05e2\u05d5\u05ea \u05de\u05d7\u05d9\u05e8', 'routine-radar-learn': '\u05d4\u05e8\u05d3\u05d0\u05e8',
  'routine-researcher': '\u05d7\u05d5\u05e7\u05e8 \u05d4\u05e2\u05d5\u05d6\u05e8', 'routine-talk-field': '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9\u05ea', 'routine-validity': '\u05d1\u05d5\u05d3\u05e7 \u05d4\u05ea\u05d5\u05e7\u05e3', 'routine-wa-assistant': '\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4',
  'routine-wa-core': '\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4', 'wa-core': '\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4', 'wa-assistant': '\u05d4\u05e2\u05d5\u05d6\u05e8 \u05d1\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4', 'dev': '\u05e4\u05d9\u05ea\u05d5\u05d7',
  'retro': '\u05d4\u05e8\u05d8\u05e8\u05d5 \u05d4\u05d9\u05d5\u05de\u05d9',
  'deep-review': '\u05e1\u05e7\u05d9\u05e8\u05ea \u05d4\u05e7\u05d5\u05d3 \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9\u05ea',
  'staging-e2e': '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05e0\u05d9\u05e1\u05d5\u05d9 \u05d4\u05e9\u05d1\u05d5\u05e2\u05d9\u05ea',
  'mail-triage': '\u05e1\u05e8\u05d9\u05e7\u05ea \u05d4\u05de\u05d9\u05d9\u05dc\u05d9\u05dd',
  'supplier-followup': '\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea \u05e9\u05e0\u05ea\u05e7\u05e2\u05d5 \u05d0\u05e6\u05dc \u05e1\u05e4\u05e7',
  'talk-publish': '\u05ea\u05d6\u05db\u05d5\u05e8\u05ea \u05e4\u05e8\u05e1\u05d5\u05dd \u05d4\u05d4\u05d3\u05e8\u05db\u05d4',
  'cowork-check': '\u05d4\u05d1\u05d5\u05d3\u05e7 \u05dc\u05ea\u05d5\u05e8 \u05d4\u05de\u05e9\u05d9\u05de\u05d5\u05ea',
  'additions-log': '\u05d9\u05d5\u05de\u05df \u05d4\u05ea\u05d5\u05e1\u05e4\u05d5\u05ea',
  'map-lights': '\u05e0\u05d5\u05e8\u05d5\u05ea \u05d4\u05de\u05e4\u05d4',
  'savings-assistant': '\u05e2\u05d5\u05d6\u05e8 \u05d4\u05d7\u05d9\u05e1\u05db\u05d5\u05df',
  'induction': '\u05e7\u05dc\u05d9\u05d8\u05ea \u05e2\u05d5\u05d1\u05d3 \u05d7\u05d3\u05e9',
  'radar': '\u05e8\u05d3\u05d0\u05e8 \u05d4\u05e8\u05d2\u05d5\u05dc\u05e6\u05d9\u05d4', 'prompt-audit': '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05d4\u05d7\u05d5\u05d3\u05e9\u05d9\u05ea', 'dev-fire': '\u05e4\u05d9\u05ea\u05d5\u05d7 \u05de\u05d9\u05d9\u05d3\u05d9', 'dev-runner': '\u05d4\u05de\u05e4\u05ea\u05d7 \u05d4\u05ea\u05d5\u05e8\u05df', 'dev-safety': '\u05d4\u05de\u05e4\u05ea\u05d7 \u05d4\u05ea\u05d5\u05e8\u05df', 'worker-now': '\u05e2\u05d5\u05d1\u05d3 \u05dc\u05e4\u05d9 \u05d3\u05e8\u05d9\u05e9\u05d4', 'office': '\u05de\u05e9\u05e8\u05d3 \u05d4\u05e1\u05d5\u05db\u05e0\u05d9\u05dd', 'recruiter': '\u05d4\u05de\u05d2\u05d9\u05d9\u05e1', 'rotation': '\u05d4\u05de\u05d2\u05d9\u05d9\u05e1', 'deck-video': '\u05e1\u05e8\u05d8\u05d5\u05df \u05d4\u05de\u05e6\u05d2\u05ea', 'main-chat': '\u05d4\u05e6\'\u05d0\u05d8 \u05d4\u05e8\u05d0\u05e9\u05d9', 'duet': 'Claude Duet', 'ocr-second': '\u05e7\u05e8\u05d9\u05d0\u05ea \u05de\u05e1\u05de\u05db\u05d9\u05dd \u05e9\u05e0\u05d9\u05d9\u05d4', 'permission-denials': '\u05d9\u05d5\u05de\u05df \u05d4\u05d7\u05e1\u05d9\u05de\u05d5\u05ea' };
// 29/12/2026: the log writes an agent with and without "routine-", so both forms are looked up ("radar" reached Michael as is).
export const agentName = (a) => { const k = String(a || '').replace(/^routine-/, ''); return AGENT_NAMES[a] || AGENT_NAMES['routine-' + k] || AGENT_NAMES[k] || k; };

// Equipment of another area (equip_inspections.resp_area, 20/10/2026): the update names the role, not the
// person (Michael: "do it: no calendar entry, just a mark"); who holds the role sits in SITE.equipAreas.
export const AREA_ROLE = { '\u05ea\u05e9\u05ea\u05d9\u05d5\u05ea': '\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d4\u05ea\u05e9\u05ea\u05d9\u05d5\u05ea', '\u05e7\u05d9\u05e8\u05d5\u05e8 \u05d5\u05d0\u05de\u05d5\u05e0\u05d9\u05d4': '\u05d0\u05d7\u05e8\u05d0\u05d9 \u05d4\u05e7\u05d9\u05e8\u05d5\u05e8' };
export const areaRole = (a) => { a = String(a || '').trim(); return a ? (AREA_ROLE[a] || '\u05d0\u05d7\u05e8\u05d0\u05d9 ' + a) : ''; };
const due = (x, today) => (x.e < today ? ' (\u05e4\u05d2 ' : ' (\u05e2\u05d3 ') + dmy(x.e) + (x.area ? ', ' + areaRole(x.area) : '') + ')';

// One weather line from server_state.weather_tomorrow (/api/weather writes it at 17:07 for the next day),
// only when it is for today and has the summary (20/10/2026, Michael on WhatsApp: "add the weather").
const WX_KIND = { heat: '\u05e2\u05d5\u05de\u05e1 \u05d7\u05d5\u05dd', gust: '\u05de\u05e9\u05d1\u05d9\u05dd \u05d7\u05d6\u05e7\u05d9\u05dd', rain: '\u05d2\u05e9\u05dd' };
export function weatherLine(w, today) {
  const s = w && w.ok && w.day === today && w.sum;
  if (!s) return '';
  const parts = [];
  if (s.tmin !== null && s.tmax !== null) parts.push(s.tmin + '-' + s.tmax + ' \u05de\u05e2\u05dc\u05d5\u05ea');
  if (s.rain !== null && s.rain > 0) parts.push('\u05e1\u05d9\u05db\u05d5\u05d9 \u05dc\u05d2\u05e9\u05dd \u05e2\u05d3 ' + s.rain + '%');
  if (s.gust !== null) parts.push('\u05de\u05e9\u05d1\u05d9\u05dd \u05e2\u05d3 ' + s.gust + ' \u05e7\u05de"\u05e9');
  if (!parts.length) return '';
  const al = (w.alerts || []).map((a) => WX_KIND[a.kind]).filter(Boolean);
  return '\u05de\u05d6\u05d2 \u05d4\u05d0\u05d5\u05d5\u05d9\u05e8: ' + parts.join(', ') + '.' + (al.length ? ' \u05d6\u05d4\u05d9\u05e8\u05d5\u05ea \u05d1\u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d7\u05d5\u05e5: ' + al.join(', ') + '.' : '');
}

// Pure: the text. items = [{n, e}] already sorted by e, today = 'YYYY-MM-DD',
// failed = agent names that reported ok:false in the last 24 hours.
// notes = [{agent, text}]: agent_report for_michael lines since the last update (20/10/2026).
// weather = the weather_tomorrow record (weatherLine), first in the text.
// devDone = development requests closed yesterday (devClosedYesterday), the last line; null = not read, no line.
export const LEARN_ALERT = 30;
// A PR number in a worker's note ("(#1965)") means nothing to Michael (25/10/2026, the test session on that morning's update).
export const stripPrRefs = (t) => String(t || '').replace(/\s*\(#\d{3,5}\)/g, '').replace(/#\d{3,5}\b/g, '').replace(/\s*[,;]\s*(?=[.;]|$)/g, '').replace(/\s{2,}/g, ' ').trim();
// urgent (25/10/2026, the test session: the "what is urgent" button gave back the whole morning update word for word):
// only what is urgent, the expiries and an agent that failed; no weather, no workers' notes, no development line.
// 27/10/2026 (Michael: "you know the inspection was done, so why urgent?", and in the questionnaire "do it: a mark and
// a line of its own"): equipment inspected in the last WAIT_DAYS (d) whose e was not moved yet waits for its report, and
// equipment marked disqualified (s) waits for a replacement. Both leave "urgent expiries" for a line of their own;
// after WAIT_DAYS with no report the item is urgent again. Pure.
export const WAIT_DAYS = 14;
export const DISQ_RE = /^(\u05dc\u05d0 \u05ea\u05e7\u05d9\u05df|\u05dc\u05d0 \u05db\u05e9\u05d9\u05e8|\u05dc\u05ea\u05e7\u05df|\u05d0\u05e1\u05d5\u05e8|\u05e4\u05e1\u05d5\u05dc)/;
// 03/11/2026 (FORKEXT-1650 closed as not relevant with e left on 29/10, read as an urgent expiry; Michael:
// "they were disqualified and are not tracked any more"): as _expOff in index.html, a row whose s starts
// "\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9" is out of tracking, whatever its e.
export const EXP_OFF = /^\s*\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9/;
export const expOff = (x) => EXP_OFF.test(String((x && x.s) || ''));
export function splitUrgent(items, today) {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - WAIT_DAYS * 86400000).toISOString().slice(0, 10);
  const out = { items: [], waiting: [], disq: [] };
  (items || []).forEach((x) => {
    if (expOff(x)) return;
    if (x.s && DISQ_RE.test(String(x.s))) out.disq.push(x);
    else if (x.d && /^\d{4}-\d{2}-\d{2}/.test(String(x.d)) && String(x.d).slice(0, 10) >= from && String(x.d).slice(0, 10) <= today) out.waiting.push(x);
    else out.items.push(x);
  });
  return out;
}
// 27/10/2026 (the extenders: the note said "disqualified" while s and deficiencies said "fit for work"; Michael: "do it"):
// an equipment row whose state passes while its latest note or its deficiencies say it failed. Pure.
export const PASS_RE = /^(\u05ea\u05e7\u05d9\u05df|\u05db\u05e9\u05d9\u05e8|\u05de\u05d5\u05ea\u05e8)/, FAIL_WORD = /(^|[^\u05d0-\u05ea])(?<!(?:\u05dc\u05d0|\u05d0\u05d9\u05e0\u05d5|\u05d8\u05e8\u05dd|\u05d0\u05d9\u05df)[\s-]+)(\u05e0\u05e4\u05e1\u05dc|\u05e4\u05e1\u05d5\u05dc(?!\u05ea)|\u05dc\u05d0 \u05db\u05e9\u05d9\u05e8|\u05dc\u05d0 \u05ea\u05e7\u05d9\u05df)/;
export function rowContradictions(rows) {
  return (rows || []).filter((r) => {
    if (!r || !PASS_RE.test(String(r.s || ''))) return false;
    // only an agent's own line (expiry_set writes "DD/MM/YYYY Claude (agent): ..."): older free-text notes tell history
    // ("found faulty, rechecked and fine"), and reading them gave 3 false alarms on the live rows of 27/10/2026
    const last = String(r.notes || '').split(' | ').pop();
    return (/Claude \(/.test(last) && FAIL_WORD.test(last)) || FAIL_WORD.test(String(r.deficiencies || ''));
  }).map((r) => r.n);
}
// 02/11/2026 (the assistant's chat, Michael: "do it: fix it in the server"): the update of 02/11/2026 07:47 showed the
// assistant's "the .doc form cannot go, the developer will fix it" under the developer's newer "fixed: the assistant can
// now send .doc". A note is left out when a newer one on the same subject (2+ shared words of 4+ letters) says it is
// done. notes: newest first, each with at. Pure.
export const NOTE_DONE_RE = /(^|[^\u05d0-\u05ea])(?<!(?:\u05dc\u05d0|\u05d0\u05d9\u05e0\u05d5|\u05d8\u05e8\u05dd|\u05d0\u05d9\u05df)[\s-]+)(\u05ea\u05d5\u05e7\u05df|\u05d1\u05d5\u05e6\u05e2|\u05e0\u05e9\u05dc\u05d7|\u05e0\u05e1\u05d2\u05e8|\u05d4\u05d5\u05e9\u05dc\u05dd)/;
const noteWords = (t) => new Set(String(t || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length >= 4));
export function notesOpen(notes) {
  const list = (notes || []).filter((x) => x && x.text);
  return list.filter((x, i) => {
    const w = noteWords(x.text);
    return !list.slice(0, i).some((y) => NOTE_DONE_RE.test(String(y.text)) && !NOTE_DONE_RE.test(String(x.text))
      && Array.from(noteWords(y.text)).filter((v) => w.has(v)).length >= 2);
  });
}
// The expiry name as the database holds it ended with "same as above" (it was copied from a list): alone in the update
// it points at the line before, which is another item. Pure.
export const itemName = (n) => String(n == null ? '' : n).replace(/[,\s]*\u05db\u05e0["\u05f4\u201d]\u05dc\s*$/, '');
// 27/11/2026 (idea 49, Michael in the questionnaire: "do it: one line in the morning update, to me only"): open tour hazards and
// open tasks whose due date has passed, counted, with the oldest in days. No message to anyone else. Pure.
// 25/12/2026 (integration matrix, gap 5): trustee = trusteeLate below; r counts them, and the line names them only when there are any.
// 25/12/2026 (review of the gaps PR). validDay: a real day of the calendar ("0000-00-00" gave "NaN days", "2026-13-45" was
// never late). ilOf: the day in Israel of a time the database keeps in UTC (an accident at 22:30 UTC is of the next day);
// only YYYY-MM-DD... is read, anything else is null. CLOSED_S: a closed row however it was written (an import wrote
// "closed" in other words, or with a space). cnt: one is said in words.
export const validDay = (d) => { d = String(d || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false; const t = Date.parse(d + 'T00:00:00Z'); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };
const ilOf = (x) => { const v = String(x == null ? '' : x); if (validDay(v)) return v; if (!/^\d{4}-\d{2}-\d{2}./.test(v)) return null; const t = Date.parse(v); return Number.isFinite(t) ? ilDay(new Date(t)) : null; };
export const CLOSED_S = ['\u05e1\u05d2\u05d5\u05e8', '\u05e1\u05d2\u05d5\u05e8\u05d4', '\u05e0\u05e1\u05d2\u05e8', '\u05e0\u05e1\u05d2\u05e8\u05d4', '\u05d8\u05d5\u05e4\u05dc', '\u05d8\u05d5\u05e4\u05dc\u05d4', '\u05d4\u05d5\u05e9\u05dc\u05dd'];
const isClosed = (st) => CLOSED_S.indexOf(String(st == null ? '' : st).trim()) >= 0;
const cnt = (n, one, many) => (n === 1 ? one : n + ' ' + many);
export function overdueSummary(hazards, tasks, today, trustee) {
  const od = (x) => x && validDay(String(x.due || '').slice(0, 10)) && String(x.due).slice(0, 10) < today;
  const h = (hazards || []).filter(od), t = (tasks || []).filter(od), r = (trustee || []).filter(od);
  if (!h.length && !t.length && !r.length) return null;
  const oldest = h.concat(t, r).map((x) => Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(String(x.due).slice(0, 10) + 'T00:00:00Z')) / 86400000)).reduce((a, b) => Math.max(a, b), 0);
  return r.length ? { h: h.length, t: t.length, r: r.length, oldest } : { h: h.length, t: t.length, oldest };
}
// 25/12/2026 (integration matrix, gap 5; Michael in the questionnaire: "do it: close the 15 gaps between the modules"): the
// "overdue" line counted tour hazards and tasks only, so its number was smaller than the deck's and the hazard file's. An open
// trustee finding has no due column: its day is the one the hazard file gives it (buildRegister: the task it was routed to,
// the day in the routing note, or the report + 3 days), so the three places agree. Only the count reaches the update, never
// the text of the report or the trustee's name (the read does not ask for them). Pure: reports = open findings (null = the
// read failed, and the answer is null: unknown, not zero), tasks = rows with source_table and source_id.
export function trusteeLate(reports, tasks, today) {
  if (!Array.isArray(reports)) return null;
  // 25/12/2026 (review): a routing note or a task with a day that is no day falls back to the report day + 3 (the hazard
  // file's TRUSTEE_DUE_DAYS); a report whose own day is not a day takes the day it was written, and never throws.
  const day0 = {};
  const reps = reports.filter(Boolean).map((r) => { const d = ilOf(r.d) || ilOf(r.ts); day0[String(r.id)] = d; return Object.assign({}, r, { d }); });
  const reg = buildRegister([], reps, tasks || []);
  return reg.rows.map((r, i) => {
    const id = String(reg.ids[i] || '').replace(/^t:/, '');
    let due = r[9] && r[9].date ? String(r[9].date).slice(0, 10) : '';
    if (!validDay(due)) due = day0[id] ? addDays(day0[id], 3) : '';
    return { id, due, open: r[10] !== '\u05e1\u05d2\u05d5\u05e8' };
  }).filter((x) => x.open && x.due && x.due < today).map((x) => ({ id: x.id, due: x.due }));
}
export const overdueLine = (o) => o && (o.h || o.t || o.r) ? '\u05e2\u05d1\u05e8 \u05de\u05d5\u05e2\u05d3: ' + cnt(o.h, '\u05de\u05e4\u05d2\u05e2 \u05e1\u05d9\u05d5\u05e8 \u05d0\u05d7\u05d3', '\u05de\u05e4\u05d2\u05e2\u05d9 \u05e1\u05d9\u05d5\u05e8') + ', ' + (o.r ? cnt(o.r, '\u05dc\u05d9\u05e7\u05d5\u05d9 \u05e0\u05d0\u05de\u05df \u05d0\u05d7\u05d3', '\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd') + ', ' : '') + cnt(o.t, '\u05de\u05e9\u05d9\u05de\u05d4 \u05d0\u05d7\u05ea', '\u05de\u05e9\u05d9\u05de\u05d5\u05ea') + '.' + (Number.isFinite(o.oldest) ? ' \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: ' + daysHe(o.oldest) + '.' : '') : '';
// 25/12/2026 (integration matrix, gap 3; Michael in the questionnaire: "do it: close the 15 gaps between the modules"): an
// accident whose investigation stays open was said only when someone asked (routine-db data_gaps, the weekly validity
// check). Now the 07:00 update and the Sunday mail say it by themselves, as a count and the age of the oldest; never the
// description or a name (the read asks for id, time and state only). The rule is dataGaps' own (open, GAP_INC_DAYS after
// the accident, the day it was written when it has no time), with one difference on purpose: dataGaps looks for missing
// absence days (dy), so an accident whose days were filled in drops out of it while its investigation is still open. Here
// it stays until the accident is closed. Pure; rows null (the read failed) or nothing open = null, and no line.
// 25/12/2026 (review): the day is the day in Israel (ilOf), and a row closed in other words is closed (CLOSED_S).
export function incOpen(rows, today) {
  if (!Array.isArray(rows)) return null;
  const g = dataGaps([], rows.filter((r) => r && !isClosed(r.s)).map((r) => Object.assign({}, r, { dy: null, dt: ilOf(r.dt), created_at: ilOf(r.created_at) })), today);
  if (!g.inc_n) return null;
  const since = g.inc.map((x) => x.dt).sort()[0];
  return { n: g.inc_n, since, oldest: Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(since + 'T00:00:00Z')) / 86400000) };
}
export const incOpenLine = (o) => (!o || !o.n ? '' : o.n === 1 ? '\u05ea\u05d7\u05e7\u05d9\u05e8 \u05ea\u05d0\u05d5\u05e0\u05d4 \u05e4\u05ea\u05d5\u05d7 \u05db\u05d1\u05e8 ' + daysHe(o.oldest) + '.' : '\u05ea\u05d7\u05e7\u05d9\u05e8\u05d9 \u05ea\u05d0\u05d5\u05e0\u05d4 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05de\u05e2\u05dc 3 \u05d9\u05de\u05d9\u05dd: ' + o.n + '. \u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: ' + daysHe(o.oldest) + '.');
export const INC_OPEN_Q = 'inc?select=id,dt,created_at,s&or=(s.is.null,s.neq.' + encodeURIComponent('\u05e1\u05d2\u05d5\u05e8') + ')&limit=500';
// 25/12/2026 (integration matrix, gap 4): a near-miss report (near_miss) that is still open was seen only in the meeting
// deck. Open = every state but closed, as the deck counts it (in work is still open; a row with no state too). The update
// and the Sunday mail give the count and the age of the oldest, by the event day (the day it arrived when it has none);
// never the text of the report or who reported (the read does not ask for them). Pure; not read or nothing open = null.
// 25/12/2026 (Michael in the questionnaire, with 5 open reports in the database, the oldest from 27/10/2025: "do it: in the
// morning only new ones, in the weekly mail all of them"): recent = NM_RECENT_DAYS counts only a report whose day is in the
// last 14 days (that day included), so an old open report is not repeated every morning; the Sunday mail calls without it.
export const NM_RECENT_DAYS = 14;
export function nmOpen(rows, today, recent) {
  if (!Array.isArray(rows)) return null;
  const from = recent ? addDays(today, -recent) : '';
  const days = rows.filter((r) => r && r.id != null && !isClosed(r.s))
    .map((r) => ilOf(r.d) || ilOf(r.received_at)).map((d) => (d && d <= today ? d : today)).filter((d) => d >= from);
  if (!days.length) return null;
  const since = days.slice().sort()[0];
  return { n: days.length, since, oldest: Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(since + 'T00:00:00Z')) / 86400000), recent: recent || 0 };
}
export const nmOpenLine = (o) => (!o || !o.n ? '' : o.n > 1 ? '\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd' + (o.recent ? ' \u05de\u05d4\u05e9\u05d1\u05d5\u05e2\u05d9\u05d9\u05dd \u05d4\u05d0\u05d7\u05e8\u05d5\u05e0\u05d9\u05dd' : '') + ': ' + o.n + '. ' + (o.oldest > 0 ? '\u05d4\u05d9\u05e9\u05df \u05d1\u05d9\u05d5\u05ea\u05e8: ' + daysHe(o.oldest) + '.' : '\u05db\u05d5\u05dc\u05dd \u05de\u05d4\u05d9\u05d5\u05dd.')
  : '\u05d3\u05d9\u05d5\u05d5\u05d7 \u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2 \u05e4\u05ea\u05d5\u05d7 ' + (o.oldest > 1 ? '\u05db\u05d1\u05e8 ' + daysHe(o.oldest) + '.' : o.oldest === 1 ? '\u05de\u05d0\u05ea\u05de\u05d5\u05dc.' : '\u05de\u05d4\u05d9\u05d5\u05dd.'));
export const NM_OPEN_Q = 'near_miss?select=id,d,s,received_at&or=(s.is.null,s.neq.' + encodeURIComponent('\u05e1\u05d2\u05d5\u05e8') + ')&limit=500';
// 14/12/2026 (Fable report, the main chat: a completion of what Michael approved; method.md 9 "an item that went quiet and
// matters now: raise it with a draft to push"): "waiting for another" items (_open.js) that did not move for 7 days, up to 3,
// numbered, in one line; "<n> \u05d1\u05e6\u05e2" makes the assistant prepare a DRAFT to push (never a send, CLAUDE.md rule 9). Pure.
export function staleLine(list) {
  const st = (list || []).filter((x) => x && x.stale && x.what).slice(0, 3);
  if (!st.length) return '';
  const dm = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] : ''; };
  return '\u05de\u05d7\u05db\u05d4 \u05dc\u05d0\u05d7\u05e8 \u05de\u05e2\u05dc 7 \u05d9\u05de\u05d9\u05dd: ' + st.map((x, i) => (i + 1) + '. ' + clip(x.what, 60) + (x.who ? ' (' + clip(x.who, 30) + (dm(x.since) ? ', \u05de-' + dm(x.since) : '') + ')' : '')).join('; ')
    + '. \u05d8\u05d9\u05d5\u05d8\u05ea \u05d3\u05d7\u05d9\u05e4\u05d4? \u05e2\u05e0\u05d4 "<\u05de\u05e1\u05e4\u05e8> \u05d1\u05e6\u05e2".';
}
export function buildBrief(items, failed, today, compact, notes, weather, devDone, learnOpen, urgent, waiting, disq, contra, overdue, silent, stale, actlog, readFail, open) {
  // 24/12/2026: readFail = the expiries were not read (gather): said first, never "nothing is waiting for you"
  const rfLine = readFail ? '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05d4\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea \u05d5\u05d4\u05e6\u05d9\u05d5\u05d3 \u05de\u05d4\u05de\u05e1\u05d3. \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05de\u05e1\u05da \u05d4\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea.' : '';
  // 23/12/2026 (deep-review): urgent = 'off' is the morning update turned off (run): the urgent form, but a contradiction stays.
  contra = urgent && urgent !== 'off' ? [] : (contra || []);
  const contraLine = contra.length ? '\u05e9\u05d5\u05e8\u05d4 \u05e1\u05d5\u05ea\u05e8\u05ea \u05d1\u05de\u05e1\u05d3 (\u05d4\u05de\u05e6\u05d1 \u05ea\u05e7\u05d9\u05df \u05d5\u05d4\u05d4\u05e2\u05e8\u05d4 \u05d0\u05d5\u05de\u05e8\u05ea \u05e9\u05e0\u05e4\u05e1\u05dc): ' + contra.slice(0, 3).map((n) => clip(n, 40)).join('; ') + (contra.length > 3 ? '; \u05d5\u05e2\u05d5\u05d3 ' + (contra.length - 3) : '') + '. \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d5\u05dc\u05ea\u05e7\u05df.' : '';
  waiting = waiting || []; disq = disq || [];
  const waitLine = waiting.length ? '\u05de\u05d7\u05db\u05d4 \u05dc\u05ea\u05e1\u05e7\u05d9\u05e8: ' + waiting.slice(0, 3).map((x) => clip(x.n, 40) + ' (\u05e0\u05d1\u05d3\u05e7 ' + dmy(String(x.d).slice(0, 10)) + ')').join('; ') + (waiting.length > 3 ? '; \u05d5\u05e2\u05d5\u05d3 ' + (waiting.length - 3) : '') + '.' : '';
  const disqLine = disq.length ? '\u05e4\u05e1\u05d5\u05dc, \u05de\u05d7\u05db\u05d4 \u05dc\u05d4\u05d7\u05dc\u05e4\u05d4: ' + disq.slice(0, 3).map((x) => clip(x.n, 40)).join('; ') + (disq.length > 3 ? '; \u05d5\u05e2\u05d5\u05d3 ' + (disq.length - 3) : '') + '.' : '';
  if (urgent) { notes = []; weather = null; devDone = null; learnOpen = null; }
  const quietLine = urgent ? '' : silentLine(silent);
  const staleL = urgent ? '' : staleLine(stale);
  const wx = weatherLine(weather, today);
  failed = failed.map(agentName);
  // A worker's note goes out as written, so an internal id is cut out here (21/10/2026, hasInternalId).
  notes = notesOpen(notes).map((x) => ({ agent: x.agent, text: stripPrRefs(stripInternalIds(x.text)) })).filter((x) => hasWord(clip(x.text, 160)));
  // compact (20/10/2026, Michael's screenshot): outside the 24 hour window the template carries one
  // line between its own "update from the assistant:" and "to answer, write here", so no heading, no
  // closing line, and items joined by "; " instead of new lines that would turn into " | ".
  // 21/10/2026 (Michael on WhatsApp: "add at the end a line with the number of development requests closed yesterday")
  const devLine = Number.isInteger(devDone) ? '\u05d1\u05e7\u05e9\u05d5\u05ea \u05e4\u05d9\u05ea\u05d5\u05d7 \u05e9\u05e0\u05e1\u05d2\u05e8\u05d5 \u05d0\u05ea\u05de\u05d5\u05dc: ' + devDone + '.' : '';
  // 22/10/2026 (Michael: "approve the upgrade"): the assistant's notebook is folded into its rules by the daily retro
  // (retro-prompt.md 7b). More than LEARN_ALERT open entries = the retro is not folding them; one line says so.
  const nb = Number.isInteger(learnOpen) && learnOpen > LEARN_ALERT ? '\u05d4\u05de\u05d7\u05d1\u05e8\u05ea \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8: ' + learnOpen + ' \u05d3\u05d1\u05e8\u05d9\u05dd \u05e9\u05dc\u05de\u05d3 \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05db\u05e0\u05e1\u05d5 \u05dc\u05d4\u05d5\u05e8\u05d0\u05d5\u05ea \u05e9\u05dc\u05d5.' : '';
  // 14/12/2026 (Michael through the main chat: "a daily action log"): yesterday's writes, counted (_claudelog.js logDay)
  // 25/12/2026 (gaps 3, 4, 13): open = {inc, nm, ptw, fail}, what stays open with nobody asking; one short line each, none
  // when there is nothing. fail = the counts that could not be read, named in one short line (review, finding 4).
  const op = urgent || !open ? {} : open;
  const unread = op.fail && op.fail.length ? '\u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0\u05d5 \u05de\u05d4\u05de\u05e1\u05d3: ' + op.fail.join(', ') + '.' : '';
  // review, finding 2: trainings, hearing tests and contractors (k is set by gather) have a line of their own. In the one
  // list, 8 documents that had already expired took the 3 places and these were only "and N more".
  items = items || [];
  const main = items.filter((x) => !x.k), extra = items.filter((x) => x.k);
  const moreL = extra.length ? '\u05ea\u05d5\u05e7\u05e3 \u05d4\u05d3\u05e8\u05db\u05d5\u05ea, \u05e9\u05de\u05d9\u05e2\u05d4 \u05d5\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd: ' + extra.slice(0, 3).map((x) => clip(itemName(x.n), 40) + due(x, today)).join('; ') + (extra.length > 3 ? '; \u05d5\u05e2\u05d5\u05d3 ' + (extra.length - 3) : '') + '.' : '';
  // 18/12/2026 (two blind reviews of PR 3635): the workers' notes came before the urgent expiries, and the loop that dropped
  // lines from the end dropped the failed agent and then the expiries. Now the safety items come first (urgent expiries,
  // disqualified, waiting for the report), then the failed agent and the rest, the notes last; when the text is too long
  // the notes are shortened, then dropped with "and N more", and only then is the text cut, with "...".
  // 25/12/2026 (review, finding 1): the counts at the end were never given up, so on a busy day the safety lines were cut
  // to make room for them. After the notes, the counts go one by one in the order of DROP (the least needed first: the
  // action log, the notebook, the development count, then the open permits, near-miss reports and investigations, what
  // was not read, the trainings line, the overdue line), and only when none is left is a safety line cut, from the end.
  const DROP = ['act', 'nb', 'dev', 'ptw', 'nm', 'inc', 'unread', 'more', 'overdue'];
  const PART = { act: urgent ? '' : logBriefLine(actlog), nb, dev: devLine, ptw: ptwOverdueLine(op.ptw), nm: nmOpenLine(op.nm), inc: incOpenLine(op.inc), unread, more: moreL, overdue: urgent ? '' : overdueLine(overdue) };
  let lead = ''; // the goal step (_goals.js), added by fit only where it costs no safety line
  const keep = (lvl) => { const p = {}; DROP.forEach((k, i) => { p[k] = i >= lvl ? PART[k] : ''; }); return p; };
  const tailOf = (p) => [p.overdue, p.inc, p.nm, p.ptw, p.unread, p.dev, p.nb, p.act].filter(Boolean).join(' ');
  const WORKERS = '\u05de\u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd:', MORE = '\u05d5\u05e2\u05d5\u05d3 ', NOTHING = '\u05d0\u05d9\u05df \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05e9\u05de\u05d7\u05db\u05d4 \u05dc\u05da \u05d4\u05d9\u05d5\u05dd.';
  // make(lvl, k, L, tight) = the whole text with the first lvl counts given up and k notes of L characters.
  // 29/12/2026: "from the workers: and 6 more." with no line at all reached Michael. Before that, one note stays: the
  // expiry names are shortened (tight) and only the three counts that are not safety (act, nb, dev) are given up.
  const fit = (make) => {
    const base = (() => {
    for (let k = Math.min(3, notes.length); k >= 0; k--) {
      for (const L of (k ? [160, 100, 60] : [])) { const a = [0, k, L]; if (make(...a).length <= MAX_CHARS) return a; }
    }
    if (notes.length) for (let lvl = 0; lvl <= DROP.indexOf('dev') + 1; lvl++) { const a = [lvl, 1, 40, true]; if (make(...a).length <= MAX_CHARS) return a; }
    { const a = [0, 0, 0]; if (make(...a).length <= MAX_CHARS) return a; }
    for (let lvl = 1; lvl <= DROP.length; lvl++) { if (!PART[DROP[lvl - 1]]) continue; const a = [lvl, 0, 0]; if (make(...a).length <= MAX_CHARS) return a; }
    return null;
    })();
    if (!base) return null;
    // 01/01/2027 (security review): the goal step may cost only the action log, the notebook and the development count;
    // the whole line, else its first sentence, else the update goes without it
    const [lvl, ...rest] = base;
    for (const cand of [op.goal, goalShort(op.goal)]) {
      if (!cand) continue;
      lead = cand;
      for (let l = lvl; l <= Math.max(lvl, DROP.indexOf('dev') + 1); l++) { const t = make(l, ...rest); if (t.length <= MAX_CHARS) return t; }
    }
    lead = '';
    return make(...base);
  };
  const failedLine = (lbl) => failed.length ? lbl + failed.slice(0, 5).join(', ') + '.' : '';
  if (compact) {
    const safeOf = (p, tight) => {
      const safe = [];
      if (wx) safe.push(wx);
      if (lead) safe.push(lead);
      if (rfLine) safe.push(rfLine);
      if (main.length) safe.push('\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea \u05d3\u05d7\u05d5\u05e4\u05d5\u05ea: ' + main.slice(0, 3).map((x) => clip(itemName(x.n), tight ? 30 : 50) + due(x, today)).join('; ')
        + (main.length > 3 ? '; \u05d5\u05e2\u05d5\u05d3 ' + (main.length - 3) : '') + '.');
      [p.more, disqLine, waitLine, contraLine, failedLine('\u05e1\u05d5\u05db\u05df \u05e9\u05e0\u05db\u05e9\u05dc: '), quietLine, staleL].forEach((x) => { if (x) safe.push(x); });
      return safe;
    };
    const notesPart = (k, L) => !notes.length ? [] : k ? [WORKERS + ' ' + listEnd(notes.slice(0, k).map((x) => agentName(x.agent) + ': ' + clip(x.text, L)).concat(k < notes.length ? [MORE + (notes.length - k)] : []))] : [WORKERS + ' ' + MORE + notes.length + '.'];
    const make = (lvl, k, L, tight) => {
      const p = keep(lvl), dev = tailOf(p), parts = safeOf(p, tight).concat(notesPart(k, L));
      if (wx && parts.length === 1) parts.push(NOTHING);
      const body = parts.length ? parts.join(SEP) : NOTHING;
      return dev ? body + SEP + dev : body;
    };
    return fit(make) || cutText(make(DROP.length, 0, 0), MAX_CHARS);
  }
  const safeOf = (p, tight) => {
    const safe = [];
    if (wx) safe.push(wx);
    if (lead) safe.push(lead);
    if (rfLine) safe.push(rfLine);
    if (main.length) {
      safe.push('\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea \u05d3\u05d7\u05d5\u05e4\u05d5\u05ea:');
      main.slice(0, 3).forEach((x) => safe.push('- ' + clip(itemName(x.n), tight ? 30 : 60) + due(x, today)));
      if (main.length > 3) safe.push('\u05d5\u05e2\u05d5\u05d3 ' + (main.length - 3) + ' \u05d1\u05de\u05e1\u05da \u05d4\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea.');
    }
    [p.more, disqLine, waitLine, contraLine, failedLine('\u05e1\u05d5\u05db\u05df \u05e9\u05e0\u05db\u05e9\u05dc \u05d1-24 \u05d4\u05e9\u05e2\u05d5\u05ea \u05d4\u05d0\u05d7\u05e8\u05d5\u05e0\u05d5\u05ea: '), quietLine, staleL].forEach((x) => { if (x) safe.push(x); });
    return safe;
  };
  const noteLines = (k, L) => !notes.length ? [] : k ? [WORKERS].concat(notes.slice(0, k).map((x) => '- ' + agentName(x.agent) + ': ' + clip(x.text, L)), k < notes.length ? ['- ' + MORE + (notes.length - k) + '.'] : []) : [WORKERS + ' ' + MORE + notes.length + '.'];
  const safe0 = safeOf(keep(0));
  if (urgent && !safe0.length) return '\u05d0\u05d9\u05df \u05e2\u05db\u05e9\u05d9\u05d5 \u05e9\u05d5\u05dd \u05d3\u05d1\u05e8 \u05d3\u05d7\u05d5\u05e3.';
  if (urgent) return cutText(['\u05de\u05d4 \u05d3\u05d7\u05d5\u05e3:'].concat(safe0).join('\n'), MAX_CHARS);
  const head = '\u05d1\u05d5\u05e7\u05e8 \u05d8\u05d5\u05d1. \u05e2\u05d3\u05db\u05d5\u05df ' + dmy(today) + ':';
  const tail = '\u05de\u05d4 \u05de\u05d7\u05db\u05d4 \u05dc\u05da \u05d1\u05de\u05e9\u05e8\u05d3: \u05db\u05ea\u05d5\u05d1 \u05dc\u05d9 "\u05de\u05d4 \u05d4\u05de\u05e6\u05d1?".';
  const make = (lvl, k, L, tight) => {
    const p = keep(lvl), dev = tailOf(p), safe = safeOf(p, tight);
    if (!safe.length && !notes.length) return '\u05d1\u05d5\u05e7\u05e8 \u05d8\u05d5\u05d1, ' + NOTHING + (dev ? '\n' + dev : '');
    return head + '\n' + safe.concat(noteLines(k, L)).join('\n') + '\n' + (dev ? [tail, dev] : [tail]).join('\n');
  };
  return fit(make) || head + '\n' + cutText(safeOf(keep(DROP.length)).concat(noteLines(0, 0)).join('\n'), MAX_CHARS - head.length - tail.length - 2) + '\n' + tail;
}

async function sb(env, path, init) {
  const k = sbKey(env);
  const r = await fetch(sbFrom(env) + '/rest/v1/' + path, Object.assign({ signal: tmo(SB_TIMEOUT_MS) }, init || {},
    { headers: Object.assign({ ...sbHdr(k), 'Content-Type': 'application/json' }, (init && init.headers) || {}) }));
  if (!r.ok) throw new Error('sb ' + r.status);
  return r.status === 204 || r.status === 201 ? null : r.json().catch(() => null);
}
async function stateGet(env, key) {
  const rows = await sb(env, 'server_state?key=eq.' + key + '&select=value');
  return rows && rows[0] ? rows[0].value : null;
}
// cas-ok below: what is left on stateSet are keys only this cron writes (its own marks: the last morning, the calendar
// reminders, the watch, the monthly counts, the OCR queue), so nothing another writer saved can be lost.
async function stateSet(env, key, value) {
  await sb(env, 'server_state?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, // cas-ok: keys with one writer, this cron
    body: JSON.stringify([{ key, value, updated_at: new Date().toISOString() }]) });
}
// 20/11/2026 (data-overwrite protection, DECISIONS 11/11/2026): the promises have two writers, the assistant through
// routine-db (already on stateCas) and this cron. A promise the assistant saved between this cron's read and its write
// was lost. change(raw) gets the list as it is now and returns the new list, or null to write nothing.
async function promiseCas(env, change) {
  const k = sbKey(env);
  const r = await stateCas(sbFrom(env), { ...sbHdr(k), 'Content-Type': 'application/json' }, PROMISE_KEY, (cur) => {
    const next = change(cur === undefined ? null : cur);
    return next ? { value: JSON.stringify(next) } : { write: false };
  }, () => tmo(SB_TIMEOUT_MS));
  return !!(r && r.written);
}
const promiseList = (raw) => { let l = []; try { l = JSON.parse(raw || '[]'); } catch (e) { l = []; } return Array.isArray(l) ? l : []; };

// 04/12/2026 (Michael, the n8n pages "failures go unnoticed", questionnaire: "do it: an alert for an agent that goes quiet"):
// an agent that did not report for longer than its schedule allows is named in the morning update, like one that failed.
// SILENT_DAYS = the longest quiet time (days) of each scheduled agent that writes agent_report, about two missed runs:
// Sunday-Thursday agents 4.5 (covers the weekend), weekly 10, monthly 36. The key is the agent name without "routine-".
// SILENT_ON_DEMAND = agents the server fires only for a request (no schedule): never "quiet" just because nobody asked.
// An agent switched off on purpose is removed from the table (the sync test checks the table against the system map).
export const SILENT_DAYS = { 'anthropic-news': 3, 'chat-quality': 4.5, 'stop-goal': 4.5, 'dev-safety': 3, 'main-chat': 3, 'mail-filing': 4.5, 'researcher': 4.5, 'retro': 4.5, 'mail-triage': 4.5, 'quality': 4.5, 'additions-log': 4.5, 'map-lights': 4.5, 'validity': 10, 'quotes': 10, 'deep-review': 10, 'radar-learn': 10, 'radar': 10, 'inventor': 10, 'supplier-followup': 10, 'cowork-check': 10, 'staging-e2e': 10, 'coach': 10, 'savings-assistant': 10, 'compliance': 36, 'coa': 36, 'od-scan': 36, 'nevo-versions': 36, 'factory-trends': 36, 'inspector': 36, 'preferences': 36, 'prompt-audit': 36 };
// 29/12/2026: switched off at Michael's request (DECISIONS 19/12/2026), so never "quiet". Switched on again = move to SILENT_DAYS.
export const SILENT_OFF = ['talk-field', 'talk-publish'];
// An agent with no row yet is counted only from the day its first report can arrive: prompt-audit first runs on
// 02/01/2027, radar was told to report on 29/12/2026 and next runs on 03/01/2027.
export const SILENT_FROM = { 'radar': '2027-01-03', 'prompt-audit': '2027-01-02' };
export const SILENT_ON_DEMAND = ['dev-fire', 'worker-now', 'wa-assistant', 'wa-core'];
const agentKey = (a) => String(a || '').replace(/^routine-/, '');
// Pure: log = agent_log rows {agent, at}; returns [{agent, since}] oldest first. An agent with no row at all counts only when
// the log itself reaches back further than its allowed quiet time (the log is capped, so a short log proves nothing).
export function silentAgents(log, now) {
  const rows = (Array.isArray(log) ? log : []).filter((x) => x && x.agent && Number.isFinite(Date.parse(x.at)));
  const last = {};
  rows.forEach((x) => { const k = agentKey(x.agent), t = Date.parse(x.at); if (!(k in last) || t > last[k]) last[k] = t; });
  const oldest = rows.length ? Math.min.apply(null, rows.map((x) => Date.parse(x.at))) : null;
  const out = [];
  Object.keys(SILENT_DAYS).forEach((k) => {
    const limit = SILENT_DAYS[k] * 86400000;
    const t = k in last ? last[k] : oldest === null ? null : Math.max(oldest, Date.parse(SILENT_FROM[k] || '') || 0);
    if (t !== null && now.getTime() - t > limit) out.push({ agent: k, since: new Date(t).toISOString() });
  });
  return out.sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
}
// "Agents that went quiet: name (since DD/MM/YYYY), ...". At most 3 names; empty list = no line.
export function silentLine(list) {
  if (!Array.isArray(list) || !list.length) return '';
  const part = list.slice(0, 3).map((x) => agentName(x.agent) + ' (\u05de\u05d0\u05d6 ' + dmy(ilDay(new Date(x.since))) + ')').join(', ');
  return (list.length > 1 ? '\u05e1\u05d5\u05db\u05e0\u05d9\u05dd \u05e9\u05e9\u05d5\u05ea\u05e7\u05d9\u05dd: ' : '\u05e1\u05d5\u05db\u05df \u05e9\u05e9\u05d5\u05ea\u05e7: ') + part + (list.length > 3 ? ' \u05d5\u05e2\u05d5\u05d3 ' + (list.length - 3) : '') + '.';
}
// 25/12/2026 (integration matrix, gap 1; Michael in the questionnaire: "do it: close the 15 gaps between the modules"):
// trainings (tr), hearing tests and contractors (ctr) were said in the Sunday mail only, so one that lapsed on Tuesday waited
// for the next Sunday. They join the urgent expiries of 07:00 and the calendar requests, under these rules:
//  - no worker name (as the header says): a training comes once per name and day, with how many workers hold it;
//  - hearing tests are a number, never a name (medical privacy; the read asks for the day only), one group a month;
//  - work at height stays out (Michael, 22/11/2026: managed apart, in a mail of its own), and so does a contractor marked
//    "not active" (21/11/2026, the trial row).
// One read of the three tables serves the update and the calendar (CAL_DAYS ahead): one read instead of three (written when a run had 50 requests; Workers Paid since 07/12/2026, the cap is 10,000).
export const TR_HEIGHT = /\u05d2\u05d5\u05d1\u05d4/, CTR_OFF = /^\s*\u05dc\u05d0 \u05e4\u05e2\u05d9\u05dc/;
const nameKey = (s) => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
// Pure. src = {tr: [{n, e}], hear: [{e}], ctr: [{n, e, s}]}, until = 'YYYY-MM-DD'. Returns [{t, id, key, n, e}] by e: n is the
// line of the update and of the calendar event, key is the calendar's (it never holds the count, so a group that shrinks
// or grows is not a new event).
export function moreExpiryRows(src, until) {
  const day = (r) => String((r && r.e) || '').slice(0, 10);
  const ok = (r) => r && validDay(day(r)) && day(r) <= until; // validDay: "0000-00-00" is not a day (25/12/2026)
  const out = [], s = src || {};
  const group = (rows, keyOf) => { const m = new Map(); rows.forEach((r) => { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return Array.from(m.values()); };
  const many = (k) => (k > 1 ? k + ' \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd' : '\u05e2\u05d5\u05d1\u05d3 \u05d0\u05d7\u05d3');
  group((s.tr || []).filter((r) => ok(r) && String(r.n || '').trim() && !TR_HEIGHT.test(String(r.n))), (r) => String(r.n).trim() + '|' + day(r))
    .forEach((g) => { const n = String(g[0].n).trim(), e = day(g[0]); out.push({ t: 'tr', id: nameKey(n), key: 'tr:' + nameKey(n) + ':' + e, n: '\u05d4\u05d3\u05e8\u05db\u05d4: ' + n + ', ' + many(g.length), e }); });
  group((s.hear || []).filter(ok), (r) => day(r).slice(0, 7))
    .forEach((g) => { const e = g.map(day).sort()[0]; out.push({ t: 'hear', id: e.slice(0, 7), key: 'hear:' + e.slice(0, 7), n: (g.length > 1 ? '\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: ' : '\u05d1\u05d3\u05d9\u05e7\u05ea \u05e9\u05de\u05d9\u05e2\u05d4: ') + many(g.length), e }); });
  group((s.ctr || []).filter((r) => ok(r) && String(r.n || '').trim() && !CTR_OFF.test(String(r.s || ''))), day)
    .forEach((g) => { const e = day(g[0]), names = g.map((r) => String(r.n).trim());
      out.push({ t: 'ctr', id: 'day', key: 'ctr:day:' + e, n: g.length > 1 ? g.length + ' \u05e7\u05d1\u05dc\u05e0\u05d9\u05dd: ' + names.slice(0, 2).join(', ') + (g.length > 2 ? ' \u05d5\u05e2\u05d5\u05d3 ' + (g.length - 2) : '') : '\u05e7\u05d1\u05dc\u05df: ' + names[0], e }); });
  return out.sort((a, b) => a.e.localeCompare(b.e));
}
// The read. A table that could not be read is named in fail, so the update says so and the calendar keeps that table's keys.
export async function moreExpiryRead(env, now) {
  const until = ilDay(new Date(now.getTime() + CAL_DAYS * 86400000)), fail = [];
  const q = (t, key, cols, more) => sb(env, t + '?select=' + cols + '&e=not.is.null&e=lte.' + until + (more || '') + '&order=e.asc&limit=1000')
    // 25/12/2026 (review, finding 3): a 200 that is not rows (null, an object) looked like "nothing", the calendar forgot its keys, and an object threw
    .then((v) => { if (!Array.isArray(v)) throw new Error('not rows'); return v; }).catch(() => { fail.push(key); return []; });
  const [tr, hear, ctr] = await Promise.all([
    q('tr', 'tr', 'n,e', '&n=not.ilike.*' + encodeURIComponent('\u05d2\u05d5\u05d1\u05d4') + '*'), q('hearing_tests', 'hear', 'e'), q('ctr', 'ctr', 'n,e,s')]);
  return { tr: tr || [], hear: hear || [], ctr: ctr || [], fail };
}
export const GATHER_KEYS = [DECLINE_KEY, GOALS_KEY, 'agent_log', 'weather_tomorrow', 'dev_inbox', 'assistant_learned', OPEN_KEY, CLAUDE_LOG_Q, MSG_PREF_KEY, LAST_KEY];
export async function gather(env, now, moreIn, brief) {
  const today = ilDay(now);
  const week = ilDay(new Date(now.getTime() + 7 * 86400000));
  // 24/12/2026 (deep-review): a failed read gave an empty list, and the update said nothing is waiting; and limit=20 ran before
  // splitUrgent, so 20 old "not relevant" or disqualified rows pushed out what expires tomorrow
  let readFail = false;
  const lost = () => { readFail = true; return []; };
  const rowsOf = (v) => (Array.isArray(v) ? v : lost()); // 25/12/2026 (review, finding 3): a 200 that is not rows is a failed read
  const q = (t, cols) => sb(env, t + '?select=' + cols + '&e=not.is.null&e=lte.' + week + '&order=e.asc&limit=500').then(rowsOf, lost);
  // 01/01/2027 (Michael: the assistant's answers are slow): the fire snapshot (brief) waited for six reads one after
  // another, about 3-4 seconds before the assistant was even started. brief = the same buildBrief input, its reads
  // side by side, and none of the reads buildBrief does not take (contradictions, late findings, open events).
  const stateRead = () => sb(env, 'server_state?key=in.(' + GATHER_KEYS.join(',') + ')&select=key,value').then((v) => v, () => null);
  const early = brief ? stateRead() : null;
  const [[docs, equip], more] = await Promise.all([
    Promise.all([q('docs', 'n,e,s'), q('equip_inspections', 'n,loc,e,resp_area,d,s')]),
    moreIn || moreExpiryRead(env, now)]);
  if (more.fail && more.fail.length) readFail = true;
  const all = [].concat((docs || []).map((x) => ({ n: x.n, e: x.e, s: x.s || '' })),
    (equip || []).map((x) => ({ n: x.loc ? x.n + ', ' + x.loc : x.n, e: x.e, area: x.resp_area || '', d: x.d || null, s: x.s || '' })),
    moreExpiryRows(more, week).map((x) => ({ n: x.n, e: x.e, k: x.t }))) // k: a line of its own in buildBrief
    .filter((x) => x.n && /^\d{4}-\d{2}-\d{2}/.test(String(x.e))).sort((a, b) => String(a.e).localeCompare(String(b.e)));
  const { items, waiting, disq } = splitUrgent(all, today);
  const contra = brief ? [] : rowContradictions(await sb(env, 'equip_inspections?select=n,s,notes,deficiencies&limit=500').then(rowsOf, lost));
  // 25/12/2026: the state keys of the update in one read instead of eight (three tables joined the run, and it has only 50
  // requests); run takes Michael's settings and the day of the last update from the same read (st).
  // A read that fails is as before: no workers' notes, no weather, and no line for what could not be counted.
  let st = null;
  // 25/12/2026 (review, finding 9): an answer that is not rows is a failed read too (st = null), never "no key was kept"
  try { const rs = await (early || stateRead()); if (!Array.isArray(rs)) throw new Error('not rows'); st = {}; rs.forEach((r) => { st[r.key] = r.value; }); } catch (e) { st = null; }
  const sv = (k) => (st && st[k] != null ? st[k] : null);
  let log = [];
  try { log = JSON.parse(sv('agent_log') || '[]'); } catch (e) { log = []; }
  // 01/01/2027 (holiday review): a holiday has no update, so both windows reach back over it
  const pastChag = (days) => { while (days < 8 && chagIL(now.getTime() - days * 86400000)) days++; return days * 86400000; };
  const since = now.getTime() - pastChag(1);
  // 20/10/2026 (Michael: "do it: the assistant does not report itself as failed"): an agent counts as
  // failed only when its latest report in the 24 hours failed. A failure followed by a good run is over.
  const latest = {};
  (Array.isArray(log) ? log : []).filter((x) => x && x.agent && Date.parse(x.at) >= since)
    .forEach((x) => { const a = String(x.agent); if (!latest[a] || Date.parse(x.at) >= Date.parse(latest[a].at)) latest[a] = x; });
  const failed = Object.keys(latest).filter((a) => latest[a].ok === false);
  // for_michael since the previous update: 24 hours, and on Sunday since Thursday's update (72 hours).
  const nsince = now.getTime() - pastChag(ilDow(now) === 0 ? 3 : 1);
  const notes = (Array.isArray(log) ? log : []).filter((x) => x && x.agent && x.for_michael && Date.parse(x.at) >= nsince)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map((x) => ({ agent: x.agent, text: x.for_michael, at: x.at }));
  let weather = null;
  try { weather = JSON.parse(sv('weather_tomorrow') || 'null'); } catch (e) { weather = null; }
  let devDone = null;
  try { devDone = st ? devClosedYesterday(JSON.parse(sv('dev_inbox') || '[]'), today) : null; } catch (e) { devDone = null; }
  let learnOpen = null;
  try { learnOpen = st ? JSON.parse(sv('assistant_learned') || '[]').filter((x) => x && x.status === 'new').length : null; } catch (e) { learnOpen = null; }
  // 25/12/2026 (review, finding 4): a count that could not be read (a failure, or a 200 that is not rows) is named in the update
  const UNREAD = { od: '\u05de\u05e4\u05d2\u05e2\u05d9\u05dd \u05d5\u05de\u05e9\u05d9\u05de\u05d5\u05ea', tr: '\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd', inc: '\u05ea\u05d0\u05d5\u05e0\u05d5\u05ea', nm: '\u05db\u05de\u05e2\u05d8 \u05d5\u05e0\u05e4\u05d2\u05e2', ptw: '\u05d4\u05d9\u05ea\u05e8\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4' }, miss = {};
  const soft = (key, p) => p.then((v) => { if (!Array.isArray(v)) { miss[key] = 1; return null; } return v; }, () => { miss[key] = 1; return null; });
  let overdue = null;
  if (!brief) try {
    // 25/12/2026 (gap 5): the open trustee findings too. One read of tasks serves both (the late ones, and the tasks findings
    // were routed to, whatever their state), so the status is checked here; a task of a finding that is counted is not
    // counted again. The reports not read = the line as before, without them.
    const TASK_OPEN = ['\u05e4\u05ea\u05d5\u05d7', '\u05d1\u05d4\u05ea\u05e7\u05d3\u05de\u05d5\u05ea'];
    const [hz, tk, tr] = await Promise.all([
      soft('od', sb(env, 'tour_hazards?select=due&s=eq.' + encodeURIComponent('\u05e4\u05ea\u05d5\u05d7') + '&due=lt.' + today + '&limit=500')),
      soft('od', sb(env, 'tasks?select=due,status,source_table,source_id,ts&or=(and(status.in.(' + TASK_OPEN.map(encodeURIComponent).join(',') + '),due.lt.' + today + '),source_table.eq.trustee_reports)&limit=1000')),
      soft('tr', sb(env, 'trustee_reports?select=id,num,t,d,ts,ok,s,mgr_note,loc,resp&ok=is.false&s=neq.' + encodeURIComponent('\u05e0\u05e1\u05d2\u05e8') + '&limit=500'))]);
    if (miss.od) throw new Error('not read'); // no line for what could not be counted, as before; named in the update now
    let late = [];
    try { late = trusteeLate(tr, tk, today) || []; } catch (e) { late = []; miss.tr = 1; }
    const counted = new Set(late.map((x) => x.id));
    overdue = overdueSummary(hz, (tk || []).filter((x) => x && TASK_OPEN.indexOf(x.status) >= 0 && !(x.source_table === 'trustee_reports' && counted.has(String(x.source_id)))), today, late);
  } catch (e) { overdue = null; }
  const open = {};
  const [incR, nmR, ptwR] = brief ? [] : await Promise.all([['inc', INC_OPEN_Q], ['nm', NM_OPEN_Q], ['ptw', PTW_OVERDUE_Q]].map(([key, q]) => soft(key, sb(env, q))));
  // the morning counts only near-miss reports of the last NM_RECENT_DAYS days (Michael, 25/12/2026); the Sunday mail counts all
  open.inc = incOpen(incR, today); open.nm = nmOpen(nmR, today, NM_RECENT_DAYS); open.ptw = ptwOverdue(ptwR, today);
  open.fail = brief ? [] : ['inc', 'nm', 'ptw', 'od', 'tr'].filter((k) => miss[k] && !(k === 'tr' && miss.od)).map((k) => UNREAD[k]);
  let silent = [];
  try { silent = silentAgents(log, now); } catch (e) { silent = []; }
  let stale = [];
  try { stale = openLists(sv(OPEN_KEY) || '[]', now.getTime(), today).other.filter((x) => x.stale); } catch (e) { stale = []; }
  let actlog = null;
  try { actlog = st ? logDay(sv(CLAUDE_LOG_Q) || '[]', ilDay(new Date(now.getTime() - 86400000))) : null; } catch (e) { actlog = null; }
  // 01/01/2027: the step of a big goal that matters most today (_goals.js); on Sunday, where the goals stand
  try { open.goal = goalLine(sv(GOALS_KEY) || '[]', today, ilDow(now)); } catch (e) { open.goal = ''; }
  return { today, items, waiting, disq, contra, failed, silent, notes, weather, devDone, learnOpen, overdue, stale, actlog, readFail, st, open };
}
// Pure: requests in dev_inbox closed (done_at) on the Israel day before today. A Sunday counts Saturday only.
export function devClosedYesterday(list, today) {
  if (!Array.isArray(list)) return null;
  const y = ilDay(new Date(Date.parse(today + 'T12:00:00Z') - 86400000));
  return list.filter((x) => x && x.status === 'done' && x.done_at && ilDay(new Date(x.done_at)) === y).length;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, {});
  const want = env.TRUSTEE_NOTIFY_SECRET;
  if (!want || !(await secretOk(request.headers.get('x-notify-secret'), want))) return jsonResp({ error: 'forbidden' }, 403, {});
  if (!sbKey(env)) return jsonResp({ error: 'server misconfigured' }, 500, {});
  let body = {}; try { body = await request.json(); } catch (e) { body = {}; }
  return jsonResp(await run(env, new Date(), body), 200, {});
}

// ---- calendar requests (20/10/2026, Michael: "do it: calendar slots for expiries") ----
// The server token has no Calendars scope and the 365 connector is read only, so like mail_request the
// server writes one JSON file per expiry into the safety folder, and the Power Automate flow
// "\u05ea\u05d5\u05e8\u05d9\u05dd \u05dc\u05d9\u05d5\u05de\u05df" (power-automate-mail.md, flow 4) turns it into an event in Michael's calendar.
// Which: docs and equip_inspections with e up to CAL_DAYS ahead (expired ones too), at most CAL_MAX new
// a day so the first run does not flood the calendar. When: LEAD_DAYS before e, at the earliest
// tomorrow, moved off Friday and Saturday, 09:00-09:30 Israel. server_state.cal_sent keeps
// "table:id:e" of what was written; a renewed item (new e) gets a new event when it comes close again.
export const OD_CAL = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/_\u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4/_\u05ea\u05d5\u05e8\u05d9\u05dd \u05dc\u05d9\u05d5\u05de\u05df'  // 26/10/2026: inside _\u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4 (OD_AUTO in routine-db.js);
export const CAL_KEY = 'cal_sent', CAL_DAYS = 45, LEAD_DAYS = 21, CAL_MAX = 5;
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export function eventDay(e, today) {
  let d = addDays(e, -LEAD_DAYS);
  const first = addDays(today, 1);
  if (d < first) d = first;
  const w = new Date(d + 'T00:00:00Z').getUTCDay();
  return w === 5 ? addDays(d, 2) : w === 6 ? addDays(d, 1) : d;
}
// Pure. rows = [{t, id, n, e, vendor, loc, resp_area}] (a row with resp_area is another area's, no calendar entry), sent = {key: 1}. Returns the files to write, in e order,
// and the sent map pruned to what is still in the window (a renewed or deleted item leaves it).
export function calendarPlan(rows, sent, today, room) {
  const ok = rows.filter((r) => r && !r.resp_area && !expOff(r) && r.id != null && r.n && /^\d{4}-\d{2}-\d{2}$/.test(String(r.e || '').slice(0, 10)))
    .map((r) => Object.assign({}, r, { e: String(r.e).slice(0, 10), key: r.key || r.t + ':' + r.id + ':' + String(r.e).slice(0, 10) }))
    .sort((a, b) => a.e.localeCompare(b.e));
  const keep = {};
  ok.forEach((r) => { if (sent && sent[r.key]) keep[r.key] = 1; });
  const todo = ok.filter((r) => !keep[r.key]).slice(0, room == null ? CAL_MAX : Math.max(0, Math.min(CAL_MAX, Number(room) || 0))).map((r) => {
    const day = eventDay(r.e, today);
    const what = r.loc ? clip(r.n, 70) + ', ' + clip(r.loc, 40) : clip(r.n, 90);
    const lines = ['\u05ea\u05e4\u05d5\u05d2\u05d4: ' + dmy(r.e) + (r.e < today ? ' (\u05db\u05d1\u05e8 \u05e4\u05d2)' : '')];
    if (r.vendor) lines.push('\u05e1\u05e4\u05e7: ' + clip(r.vendor, 60));
    lines.push('\u05e0\u05d5\u05e6\u05e8 \u05d0\u05d5\u05d8\u05d5\u05de\u05d8\u05d9\u05ea \u05de\u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4 \u05db\u05d3\u05d9 \u05dc\u05ea\u05d0\u05dd \u05d1\u05d6\u05de\u05df. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05d6\u05d9\u05d6 \u05d0\u05d5 \u05dc\u05de\u05d7\u05d5\u05e7 \u05d1\u05d9\u05d5\u05de\u05df.');
    const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return { key: r.key, day, file: JSON.stringify({
      subject: '\u05dc\u05ea\u05d0\u05dd: ' + what + (r.e < today ? ' (\u05e4\u05d2 ' : ' (\u05e2\u05d3 ') + dmy(r.e) + ')',
      start: day + 'T09:00:00', end: day + 'T09:30:00', tz: 'Israel Standard Time',
      html: '<div dir="rtl">' + lines.map(esc).join('<br>') + '</div>' }) };
  });
  return { todo, keep };
}
export async function calendarStep(env, now, dry, moreIn) {
  if (!odConfigured(env)) return { skipped: 'onedrive not configured' };
  const today = ilDay(now), until = addDays(today, CAL_DAYS);
  const q = (t, cols) => sb(env, t + '?select=' + cols + '&e=not.is.null&e=lte.' + until + (t === 'equip_inspections' ? '&resp_area=is.null' : '') + '&order=e.asc&limit=100');
  const [docs, equip] = await Promise.all([q('docs', 'id,n,e,s'), q('equip_inspections', 'id,n,loc,vendor,resp_area,e,s')]);
  // 25/12/2026 (gap 1): trainings, hearing tests and contractors too (moreExpiryRows: grouped, no worker name)
  const more = moreIn || await moreExpiryRead(env, now);
  const rows = [].concat((docs || []).map((x) => Object.assign({ t: 'docs' }, x)), (equip || []).map((x) => Object.assign({ t: 'equip' }, x)), moreExpiryRows(more, until));
  let sent = {};
  try { sent = JSON.parse((await stateGet(env, CAL_KEY)) || '{}') || {}; } catch (e) { sent = {}; }
  // 25/12/2026 (three ticks a morning): this step runs on every tick, before "already sent today", so CAL_MAX was a tick's
  // cap and not a day's (12 waiting = 12 events in one morning). The day's count is kept in the same map, under '#<day>'
  // (never a row's key, which is "table:id:e"); a file that failed at :47 is tried again at :52 inside the same count.
  const dayKey = '#' + today, used = Math.max(0, Number(sent[dayKey]) || 0);
  const p = calendarPlan(rows, sent, today, CAL_MAX - used);
  // a table that was not read keeps its keys: left out, every event of it would be written again tomorrow
  (more.fail || []).forEach((t) => Object.keys(sent).forEach((k) => { if (k.indexOf(t + ':') === 0) p.keep[k] = 1; }));
  if (dry) return { would: p.todo.map((x) => ({ day: x.day, subject: JSON.parse(x.file).subject })) };
  const keep = p.keep;
  let written = 0, error = null;
  if (p.todo.length) {
    try {
      const at = await accessToken(env);
      for (const x of p.todo) {
        await putFile(at.token, OD_CAL, x.key.replace(/:/g, '_') + '.txt', x.file, 'text/plain');
        keep[x.key] = 1; written++;
      }
    } catch (e) { error = String(e.message || e).slice(0, 200); }
  }
  if (used + written) keep[dayKey] = used + written;
  await stateSet(env, CAL_KEY, JSON.stringify(keep));
  return { written, error };
}

// The watchdog (20/10/2026, Michael in the questionnaire: "do it: a guard for a run that got stuck"; the
// same evening a message got "got it" and then 13 minutes of nothing). pg_cron calls {watch: true} every
// 5 minutes. Michael's latest message (owner_in) with no answer after it: after WATCH_MIN minutes one
// line goes to him, once per message. An answer that only says it started ("מתחיל") counts after
// WATCH_START_MIN. Pure: last = the latest owner_in row, outs = assistant rows after it.
export const WATCH_RAN_KEY = 'wa_watch_ran';
export const WATCH_KEY = 'wa_watch_last', WATCH_MIN = 10, WATCH_START_MIN = 20, WATCH_MAX_MIN = 60;
const STARTED = /^\s*\u05de\u05ea\u05d7\u05d9\u05dc/;
export function watchVerdict(last, outs, nowMs, warned) {
  if (!last || !last.ts) return null;
  const wamid = (last.payload && last.payload.wamid) || last.ts;
  if (warned === wamid) return null;
  const age = (nowMs - Date.parse(last.ts)) / 60000;
  if (!(age >= WATCH_MIN) || age > WATCH_MAX_MIN) return null;
  const real = (outs || []).filter((x) => !STARTED.test(String((x.payload && (x.payload.text || x.payload.title)) || '')));
  if (real.length) return null;
  if ((outs || []).length && age < WATCH_START_MIN) return null;
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(last.ts));
  return { wamid, text: '\u05e2\u05d3\u05d9\u05d9\u05df \u05d0\u05d9\u05df \u05ea\u05e9\u05d5\u05d1\u05d4 \u05dc\u05d4\u05d5\u05d3\u05e2\u05d4 \u05de-' + hm
    + '. \u05d9\u05d9\u05ea\u05db\u05df \u05e9\u05d4\u05e8\u05d9\u05e6\u05d4 \u05e0\u05ea\u05e7\u05e2\u05d4. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e9\u05dc\u05d5\u05d7 \u05e9\u05d5\u05d1, \u05d0\u05d5 \u05dc\u05d7\u05db\u05d5\u05ea \u05e2\u05d5\u05d3 \u05db\u05de\u05d4 \u05d3\u05e7\u05d5\u05ea.' };
}
// 21/10/2026: a promise to Michael still open after a day: one reminder (_wa.js promiseDue).
// 25/10/2026 (Michael in the questionnaire: "do it: build it", after a calendar request sat in dev_inbox and he heard
// nothing): an open dev request older than DEV_STUCK_MS that nobody told him about (no told_at, set by a wa_me with
// ref "dev <id>") gets one line, once, between 07:00 and 21:00 Israel. The ref goes along, so his answer goes to dev.
export const DEV_STUCK_PROJECT_MS = 72 * 60 * 60 * 1000;
export const DEV_STUCK_MS = 2 * 60 * 60 * 1000, DEV_WARN_KEY = 'dev_warned', DEV_WARN_MAX = 50;
export function devStuck(raw, warnedRaw, nowMs, hour) {
  if (!(hour >= 7 && hour < 21)) return [];
  let list = [], warned = [];
  try { list = JSON.parse(raw || '[]'); } catch (e) { list = []; }
  try { warned = JSON.parse(warnedRaw || '[]'); } catch (e) { warned = []; }
  if (!Array.isArray(list)) return [];
  if (!Array.isArray(warned)) warned = [];
  // to:'project' (29/12/2026) waits for the project's check, Sun-Thu: Thursday 17:07 to Sunday 09:07 is 64 hours
  return list.filter((x) => x && x.status === 'open' && !x.told_at && warned.indexOf(x.id) < 0 && nowMs - (Date.parse(x.at) || nowMs) >= (x.to === 'project' ? DEV_STUCK_PROJECT_MS : DEV_STUCK_MS));
}
export function devStuckText(x) {
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(x.at));
  return '\u05d1\u05e7\u05e9\u05ea \u05e4\u05d9\u05ea\u05d5\u05d7 \u05de-' + hm + ' \u05e2\u05d3\u05d9\u05d9\u05df \u05e4\u05ea\u05d5\u05d7\u05d4, \u05d5\u05dc\u05d0 \u05e7\u05d9\u05d1\u05dc\u05ea \u05e2\u05dc\u05d9\u05d4 \u05e2\u05d3\u05db\u05d5\u05df: "'
    + clip(stripInternalIds(x.text), 160) + '". \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e2\u05e0\u05d5\u05ea \u05db\u05d0\u05df, \u05d5\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e2\u05d5\u05d1\u05e8\u05ea \u05dc\u05e4\u05d9\u05ea\u05d5\u05d7.';
}
export async function devRemind(env, now) {
  const [raw, warnedRaw] = await Promise.all([stateGet(env, 'dev_inbox'), stateGet(env, DEV_WARN_KEY)]);
  const due = devStuck(raw, warnedRaw, now.getTime(), ilHour(now));
  if (!due.length) return null;
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return null;
  const to = await ownerWa(env, sbFrom(env));
  if (!to) return null;
  const x = due[0]; // one a tick: each line carries its own ref for the answer
  let warned = []; try { warned = JSON.parse(warnedRaw || '[]'); } catch (e) { warned = []; }
  const text = devStuckText(x);
  const r = await sendToOwner(env, to, text, { kind: 'reminder', ref: 'dev ' + x.id, windowOpen: await ownerWindowOpen(env, sbFrom(env)) });
  // marked warned only when it went out (26/10/2026 retro): a failed send is tried again on the next tick
  if (r.ok) await stateSet(env, DEV_WARN_KEY, JSON.stringify([x.id].concat(Array.isArray(warned) ? warned : []).slice(0, DEV_WARN_MAX)));
  if (r.ok && !r.held) await noteLastOut(env, sbFrom(env), text, 'dev ' + x.id);
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'watch', channel: r.ok ? 'whatsapp' : 'whatsapp_error', payload: { title: clip(text, 120), kind: 'dev_stuck', detail: r.error || null } }]) }).catch(() => {});
  return { warned: 1, sent: r.ok };
}
async function promiseRemind(env, now) {
  const raw = await stateGet(env, PROMISE_KEY);
  const due = promiseDue(raw, now.getTime(), ilHour(now));
  if (!due.length) return null;
  // the assistant checks first (promiseToCheck); the plain reminder only when it cannot be woken
  if (assistantFire(env)) {
    // only what is still due in the list as it is now: a promise the assistant closed or re-timed meanwhile is left alone
    await promiseCas(env, (cur) => { const ids = promiseDue(cur, now.getTime(), ilHour(now)).map((x) => x.id); return ids.length ? promiseToCheck(cur, ids, now.toISOString()) : null; });
    return { checks: due.length };
  }
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return null;
  const to = await ownerWa(env, sbFrom(env));
  if (!to) return null;
  const ids = due.map((x) => x.id);
  const text = promiseRemindText(due);
  const r = await sendToOwner(env, to, text, { kind: 'reminder', ref: ids.join(' '), windowOpen: await ownerWindowOpen(env, sbFrom(env)) });
  // marked reminded only after it went out (26/10/2026 retro)
  if (r.ok) await promiseCas(env, (cur) => { const list = promiseList(cur); list.forEach((x) => { if (x && ids.indexOf(x.id) >= 0) x.reminded_at = now.toISOString(); }); return list; });
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'promise', channel: r.ok ? 'whatsapp' : 'whatsapp_error', payload: { title: clip(text, 120), kind: 'promise', detail: r.error || null } }]) }).catch(() => {});
  return { reminded: ids.length, sent: r.ok };
}
// 21/11/2026: a fired check whose run left no report (it died, e.g. on the usage limit) is fired once more (_wa.js
// promiseRetryCand). One read of the log per promise: the verdict is written on it, alive or not. It runs from
// promiseCheck on a tick with nothing due, on the list that tick already read (no extra call to the database).
export async function promiseRetryStep(env, now, raw) {
  const c = promiseRetryCand(raw, now.getTime());
  if (!c) return null;
  const rows = await sb(env, 'notifications_log?select=payload&event_type=eq.agent_report&ts=gte.' + encodeURIComponent(c.checked_at) + '&order=ts.desc&limit=40');
  const alive = promiseRunAlive((Array.isArray(rows) ? rows : []).map((r) => r && r.payload));
  const set = await promiseCas(env, (cur) => promiseRetrySet(cur, c.id, c.checked_at, now.toISOString(), alive));
  if (set && !alive) await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wy' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'promise_retry', channel: 'routine', payload: { title: clip(c.text, 120), kind: 'promise_retry', ref: c.id, fired_at: c.checked_at } }]) }).catch(() => {});
  return { id: c.id, alive, retry: !!set && !alive };
}
// 21/10/2026: a check the assistant scheduled (promise check_in_min): wake it now, one per call. The mark is
// written before the fire, so a slow fire is never fired twice; a failed fire is logged and not retried.
export async function promiseCheck(env, now) {
  const raw = await stateGet(env, PROMISE_KEY);
  const p = promiseCheckDue(raw, now.getTime(), ilHour(now));
  if (!p) { await promiseRetryStep(env, now, raw).catch(() => null); return null; }
  const af = p && await assistantFireNow(env);
  if (!af) return null;
  // the mark goes on the list as it is now (stateCas); a promise that was closed or already checked meanwhile is not fired
  let e = null;
  const marked = await promiseCas(env, (cur) => {
    const list = promiseList(cur);
    e = list.find((x) => x && x.id === p.id && x.status === 'open' && x.check_at && Date.parse(x.check_at) <= now.getTime()) || null; // a check the assistant moved ahead meanwhile waits for its time
    if (!e) return null;
    // 02/11/2026 (security review): a check counts as the day-old reminder too, or promiseDue woke the assistant again minutes later
    e.checks = (e.checks || 0) + 1; e.checked_at = now.toISOString(); delete e.check_at;
    // a task with steps keeps its day-old check: runs that died (a usage limit) must not leave it asleep for good (review 01/01/2027)
    if (!e.reminded_at && !e.steps) e.reminded_at = now.toISOString();
    return list;
  });
  if (!marked || !e) return null;
  const fr = await fetch(af.url, { method: 'POST', signal: tmo(20000),
    headers: { Authorization: 'Bearer ' + af.token, 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: promiseCheckFireText(e, now.toISOString()) + (/^p-(evening|init)-/.test(String(e.id)) ? declinedCheckNote(await stateGet(env, DECLINE_KEY).catch(() => null), now.getTime()) : '') }) }).catch(() => null);
  const fj = fr && fr.ok ? await fr.json().catch(() => null) : null;
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'promise_check', channel: fr && fr.ok ? 'routine' : 'routine_error',
      payload: { title: clip(e.text, 120), kind: 'promise_check', ref: e.id, check_no: e.checks, status: fr ? fr.status : 'network', session: (fj && fj.claude_code_session_id) || null } }]) }).catch(() => {});
  return { id: e.id, fired: !!(fr && fr.ok) };
}
// Each new scanned PDF in the mail inbox gets its text in _\u05d8\u05e7\u05e1\u05d8 \u05e1\u05e8\u05d9\u05e7\u05d5\u05ea (24/10/2026, Michael in the questionnaire: "do it:
// automatic"), so the assistant reads a scan without asking. One PDF a tick, every OCR_AUTO_GAP_MS at most; a PDF that
// failed is marked done too, so it is not retried every tick (the assistant can still run ocr_txt on it).
async function ocrAuto(env, now) {
  if (!odConfigured(env) || !(env.AI && typeof env.AI.run === 'function')) return null;
  let st = null; try { st = JSON.parse((await stateGet(env, OCR_AUTO_KEY)) || 'null'); } catch (e) { st = null; }
  st = st && typeof st === 'object' ? st : { at: null, done: [] };
  if (st.at && now.getTime() - Date.parse(st.at) < OCR_AUTO_GAP_MS) return null;
  const at = await accessToken(env);
  const enc = (p) => p.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const lr = await fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + enc(OCR_ROOT + OCR_INBOX) + ':/children?$top=200&$select=name,createdDateTime,file',
    { headers: { Authorization: 'Bearer ' + at.token }, signal: AbortSignal.timeout(20000) });
  if (!lr.ok) return { error: 'list ' + lr.status };
  const lj = await lr.json().catch(() => null);
  // 27/10/2026: a scan longer than OCR_PAGES goes on next tick from st.cont, before any new PDF.
  const cont = st.cont && st.cont.name ? st.cont : null;
  const next = cont ? { name: cont.name } : ocrAutoPick((lj && lj.value) || [], st.done, now.getTime());
  st.at = now.toISOString();
  let res = null;
  if (next) {
    // 27/10/2026 review: the state is saved before the read, so a PDF that kills the isolate is not picked again on
    // every tick (it is already in done, and its cont is gone).
    if (!cont) st.done = (st.done || []).concat([next.name]).slice(-OCR_DONE_MAX);
    st.cont = null;
    await stateSet(env, OCR_AUTO_KEY, JSON.stringify(st));
    const model = env.OCR_MODEL && OCR_MODELS.indexOf(env.OCR_MODEL) >= 0 ? env.OCR_MODEL : OCR_MODELS[0];
    res = await ocrOne(env, at.token, OCR_INBOX + '/' + next.name, next.name, model, cont ? cont.from : 1, undefined, true).catch((e) => ({ name: next.name, ok: false, error: 'ocr' }));
    const tries = res && res.retry ? ((cont && cont.tries) || 0) + 1 : 0; // a read that keeps failing is dropped after 3 tries (28/10/2026 security review)
    st.cont = res && (res.ok || (res.retry && tries < 3)) && res.next && res.next <= OCR_MAX_PAGES ? { name: next.name, from: res.next, tries } : null; // retry: the earlier txt could not be read, the same pages again (28/10/2026 retro)
  }
  await stateSet(env, OCR_AUTO_KEY, JSON.stringify(st));
  return res ? { name: res.name, ok: res.ok, chars: res.chars || 0, skipped: !!res.skipped, error: res.error || null } : { idle: true }; // skipped (03/11/2026 review): a PDF with its own text is not a 0-char read
}
// 07/12/2026 (Michael: "there is a sync problem, check the mail"): from 06/12/2026 21:00 UTC every 5-minute watch died on the
// 10ms CPU of Cloudflare's free plan (1102, measured in a live tail: exceededCpu at 11ms), and the sync mails said so. All the
// steps in one request had grown past it. pg_cron now calls three parts (private.wa_watch_tick, migrations/2026-12-07_wa_watch_parts.sql),
// each a request of its own with its own budget; part 0 (no part: the tests, an old cron) still runs everything.
export const WATCH_PARTS = [1, 2, 3];
async function emSay(env, text) {
  const to = await ownerWa(env, sbFrom(env));
  return to ? sendToOwner(env, to, text, { kind: 'incident' }) : null;
}
export const watchPart = (x) => (WATCH_PARTS.indexOf(Number(x)) >= 0 ? Number(x) : 0);
const inPart = (part, n) => !part || part === n;
const skip = () => Promise.resolve(null);
export async function watch(env, now, partIn) {
  let part = watchPart(partIn);
  // part 1: the promises (the list is read and parsed several times) and the "no answer" alert
  const prefs = part === 3 ? {} : prefsOf(await stateGet(env, MSG_PREF_KEY).catch(() => null)); // 21/12/2026 _msgpref.js; failed read = none
  const remindOn = prefAllows(prefs, 'reminder', ilDay(now), ilDow(now));
  if (inPart(part, 1)) {
    try {
      await promiseCas(env, (cur) => eveningAdd(cur, ilDay(now), ilDow(now), ilHour(now), now.toISOString(), prefs));
    } catch (e) { /* no list tonight; the next tick tries again within the hour */ }
    try {
      await promiseCas(env, (cur) => isoWeekAdd(cur, ilDay(now), ilDow(now), ilHour(now), now.toISOString()));
    } catch (e) { /* the next tick tries again within the hour */ }
    try {
      await promiseCas(env, (cur) => initiativeAdd(cur, ilDay(now), ilDow(now), ilHour(now), now.toISOString(), prefs, env));
    } catch (e) { /* the next tick tries again within the hour */ }
  }
  // each step below runs in one part only: 1 = promises and the no-answer alert; 2 = OCR of a new scan, stuck dev requests,
  // the deck on the meeting day, the deferred mail of a digital form 08.01; 3 = the monthly steps, works, the form check, staging
  // 30/12/2026: a training Michael closed on request: its forms filed, mailed and told (talk.js talkCloseJobStep). First, with the whole time of the call.
  const tcStart = Date.now();
  const tc = await (inPart(part, 2) ? talkCloseJobStep(env, now.getTime()) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  if (part === 2 && talkCloseTookCall(tc, Date.now() - tcStart)) part = 9; // the forms took this call's time: the other steps of part 2 run on the next tick
  const oc = await (inPart(part, 2) ? ocrAuto(env, now) : skip()).catch(() => null);
  const pc = await (inPart(part, 1) ? promiseCheck(env, now) : skip()).catch(() => null);
  // On purpose the day-old check waits too while reminders are paused (DECISIONS 21/12/2026); the promise is not marked, so
  // it comes back after the pause. One with a check_at is woken by promiseCheck above anyway (24/12/2026).
  const pr = await (inPart(part, 1) && remindOn ? promiseRemind(env, now) : skip()).catch(() => null);
  const dv = await (inPart(part, 2) && remindOn ? devRemind(env, now) : skip()).catch(() => null);
  const dk = await (inPart(part, 2) ? deckWatch(env, now) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  const im = await (inPart(part, 3) ? invMonthStep(env, now) : skip()).catch((e) => ({ ok: false, error: String(e.message || e).slice(0, 120) }));
  const um = await (inPart(part, 3) ? usageStep(env, now) : skip()).catch((e) => ({ ok: false, error: String(e.message || e).slice(0, 120) }));
  // 05/11/2026: the weekly works link (works.js): Wednesday 18:00 the mail (only when works_mail_on), Thursday 12:00 the reminder
  const wk = await (inPart(part, 3) ? worksTick(env, now, { accessToken, sendMailTo }) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 16/11/2026 (Michael: "בצע: בדיקה שבועית לטופס"): Sunday from 06:00, form 146.03 through Microsoft's PDF (_formprobe.js)
  const fp = await (inPart(part, 3) ? formProbe(env, { dow: ilDow(now), hour: ilHour(now), day: ilDay(now) }) : skip()).catch((e) => ({ ran: false, error: String(e.message || e).slice(0, 120) }));
  // 02/12/2026 (Michael: "there is no way the training mail should arrive twice"): form 08.01 of a digital training,
  // mailed once nobody signed for ten minutes (talk.js digital0801MailStep), not after every signer.
  const tm = await (inPart(part, 2) ? digital0801MailStep(env, now.getTime()) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 09/12/2026 (Michael: "do it: an automatic check after 10 minutes"): an induction mail Graph accepted but that never
  // reached the inbox; one WhatsApp with the worker's name and the filed form's link (functions/_indarrive.js)
  const ia = await (inPart(part, 2) ? inductionArrivalStep(env, now.getTime()) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 13/12/2026 (Michael: "do it: an alert for a new incident only"): a new row in inc = one WhatsApp (functions/_incarrive.js)
  const ni = await (inPart(part, 2) ? incArrivalStep(env, now.getTime()) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 21/12/2026 (Michael: "do it: a watch that wakes when a mail arrives"): a new file from flow 1 while something waits for
  // another (a contractor link, waiting for another, a quote) wakes the assistant now to check it (functions/_mailwake.js)
  const mw = await (inPart(part, 2) && odConfigured(env) ? mailWakeStep(env, now.getTime(), { token: async (e) => (await accessToken(e)).token }) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 02/01/2027 (Michael: "do it: build", emergency mode): while it is on, a check every 2 hours and on a new file, day and
  // night (functions/_emergency.js); off = one state read
  const em = await (inPart(part, 2) ? emergencyStep(env, now.getTime(), { token: odConfigured(env) ? async (e) => (await accessToken(e)).token : null, say: emSay }) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 25/12/2026 ("tell me when..."): a watch Michael asked for (a hazard closed, a contractor's documents in, a valid-until date
  // changed) = one WhatsApp when it happened, no model; waits while his "reminders" setting is off (functions/_notifywhen.js)
  const nw = await (inPart(part, 2) ? notifyWhenStep(env, now.getTime(), { allow: remindOn }) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 25/12/2026 (Michael: "do it: up to 10"): a standing order that is due wakes the assistant, one per tick (functions/_standing.js)
  const so = await (inPart(part, 2) ? standingStep(env, now.getTime()) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 26/12/2026: a scheduled WhatsApp to a person Michael approved (wording, recipient, date), one per tick (functions/_peoplemsg.js)
  const pm = await (inPart(part, 2) ? peopleMsgStep(env, now.getTime()) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 14/12/2026 (Michael in the questionnaire via the main chat: "do it: build it with tests"): a draft request flow 3 did not report
  // in 15 minutes = one WhatsApp, and one more when the report arrives; quiet at night and on the weekend (functions/_draftlate.js)
  const dl = await (inPart(part, 3) ? draftLateStep(env, now.getTime(), { alert: equipAlert }) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 18/12/2026 (two draft_trash requests recorded as done and still in Drafts): a request flow 8 did not carry out in 15 minutes
  // = one WhatsApp, and the line is marked so the assistant may ask again (functions/_draftlate.js draftTrashCheckStep)
  const dt = await (inPart(part, 3) ? draftTrashCheckStep(env, now.getTime(), { alert: equipAlert }) : skip()).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 25/12/2026 (Michael: "the assistant initiates and closes loops"): a kind of proactive message nobody answered for 4 weeks
  // gets ONE offer "make it weekly?"; only his tap changes the setting (functions/_proactive.js). Workdays at 10:00.
  await (inPart(part, 3) ? proOfferStep(env, now.getTime(), { say: ctrSay }) : skip()).catch(() => null);
  // 20/12/2026 (live view): a frame of the assistant's browser nobody replaced is deleted (functions/_liveview.js); never longer than 15 minutes
  await (inPart(part, 3) ? liveScrub(env, now.getTime()) : skip()).catch(() => null);
  const st = inPart(part, 3) && stagingDue(now) ? await stagingPing().catch((e) => ({ error: String(e.message || e).slice(0, 120) })) : null;
  const r = inPart(part, 1) ? await watchReply(env, now) : { ok: true, part };
  // 14/12/2026 (Michael in the questionnaire via the main chat: "do it: an outside guard as a backup"): part 1 stamps that the
  // watch ran, so /api/watch-health (and the tapugan-clock Worker outside the server) can tell when pg_cron stopped calling it.
  if (inPart(part, 1)) await stateSet(env, WATCH_RAN_KEY, now.toISOString()).catch(() => null);
  return Object.assign({}, r, pr ? { promises: pr } : {}, dv ? { dev: dv } : {}, pc ? { check: pc } : {}, oc ? { ocr: oc } : {}, st ? { staging: st } : {}, dk ? { deck: dk } : {}, im ? { invMonth: im } : {}, um ? { usage: um } : {}, wk ? { works: wk } : {}, fp && (fp.ran || fp.error) ? { formProbe: fp } : {}, tm ? { talk0801: tm } : {}, tc ? { talkClose: tc } : {}, ia ? { indMail: ia } : {}, ni ? { incNew: ni } : {}, em ? { emergency: em } : {}, mw ? { mailWake: mw } : {}, dl ? { draftLate: dl } : {}, dt ? { draftTrash: dt } : {}, nw ? { notifyWhen: nw } : {}, so ? { standing: so } : {}, pm ? { people: pm } : {});
}
async function watchReply(env, now) {
  const rows = await sb(env, 'notifications_log?select=ts,payload&event_type=eq.owner_in&order=ts.desc&limit=1').catch(() => []);
  const last = Array.isArray(rows) && rows[0];
  if (!last) return { ok: true, sent: false, reason: 'no message' };
  // 21/10/2026: a failed read is "unknown", not "no answer": the first alert ever (13:30 UTC) told Michael
  // a message from 16:19 had no answer, when the answer was logged at 16:20.
  // channel neq held: a line kept for Sunday is not an answer (weekend quiet, review 06/11/2026)
  const outs = await sb(env, 'notifications_log?select=ts,payload&event_type=eq.assistant&channel=neq.held&ts=gt.' + encodeURIComponent(last.ts) + '&limit=20').catch(() => null);
  if (!Array.isArray(outs)) return { ok: false, sent: false, error: 'could not read the answers' };
  const v = watchVerdict(last, outs, now.getTime(), await stateGet(env, WATCH_KEY).catch(() => null));
  if (!v) return { ok: true, sent: false };
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { ok: false, error: 'whatsapp not configured' };
  const to = await ownerWa(env, sbFrom(env));
  if (!to) return { ok: false, error: 'no owner number in notification_prefs' };
  const r = await sendToOwner(env, to, v.text, { kind: 'watchdog', windowOpen: true, noTemplate: true });
  // marked only after it went out (26/10/2026 retro): a failed alert is tried again on the next tick
  if (r.ok) await stateSet(env, WATCH_KEY, v.wamid);
  // Its own event_type, not 'assistant': the weekly retro (retro-prompt.md 7a) counts these, and an
  // alert is not an answer to Michael's message.
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'ww' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'watch', channel: r.ok ? 'whatsapp' : 'whatsapp_error', payload: { title: clip(v.text, 120), kind: 'watch', wamid: v.wamid, detail: r.error || null } }]) }).catch(() => {});
  return { ok: r.ok, sent: r.ok, error: r.error || null };
}

// 03/11/2026 (Michael in the questionnaire: "do it: cross-check on the meeting morning"): on the day of the weekly
// meeting, once, from 06:00 Israel, the deck in OneDrive is compared with the database (checkAndFixDeck in
// hazard-deck.js). A gap is fixed by one run and checked again; Michael gets a WhatsApp only when there was a gap.
// The day is marked before the check, so a slow check is never run twice; the result stays in server_state.
export const DECK_CHECK_KEY = 'deck_check';
export function deckCheckDue(now, meeting, last) {
  const h = ilHour(now);
  return ilDay(now) === meeting && h >= 6 && h < 12 && String(last || '').slice(0, 10) !== meeting;
}
export async function deckWatch(env, now) {
  if (!odConfigured(env)) return null;
  const meeting = meetingDate(ilDay(now), await stateGet(env, 'deck_meeting_date').catch(() => null));
  let last = null; try { last = (JSON.parse((await stateGet(env, DECK_CHECK_KEY)) || 'null') || {}).day; } catch (e) { last = null; }
  if (!deckCheckDue(now, meeting, last)) return null;
  await stateSet(env, DECK_CHECK_KEY, JSON.stringify({ day: meeting, at: now.toISOString(), state: 'running' }));
  // an exception (OneDrive not connected, a Graph error) is a gap to tell Michael, not silence: the day is marked 'running' already
  let c; try { c = await checkAndFixDeck(env); } catch (e) { const g = ['\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05de\u05e6\u05d2\u05ea \u05e0\u05db\u05e9\u05dc\u05d4: ' + clip(String((e && e.message) || e), 80)]; c = { ok: false, fixed: false, gaps: g, first: g }; }
  const out = { day: meeting, at: now.toISOString(), ok: !!c.ok && !(c.first && c.first.length), fixed: !!c.fixed, gaps: (c.first || c.gaps || []).slice(0, 6), left: c.ok ? [] : (c.gaps || []).slice(0, 6), run: c.run || null };
  let sent = null;
  if (!out.ok) {
    const text = deckGapText(meeting, out.gaps, out.fixed);
    const to = env.META_PHONE_NUMBER_ID && env.META_ACCESS_TOKEN ? await ownerWa(env, sbFrom(env)) : null;
    const open = to ? await ownerWindowOpen(env, sbFrom(env), now.getTime()) : false;
    sent = to ? await sendToOwner(env, to, text, { kind: 'deck', windowOpen: open }) : { ok: false, error: 'whatsapp not configured' };
    if (sent.ok && !sent.held) await noteLastOut(env, sbFrom(env), text, 'deck_check').catch(() => {});
    out.sent = !!sent.ok;
  }
  await stateSet(env, DECK_CHECK_KEY, JSON.stringify(out));
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'deck_check', channel: !sent ? 'none' : sent.ok ? 'whatsapp' : 'whatsapp_error',
      payload: { title: out.ok ? 'deck matches the database' : clip(out.gaps.join('; '), 120), kind: 'deck_check', day: meeting, ok: out.ok, fixed: out.fixed, detail: (sent && sent.error) || null } }]) }).catch(() => {});
  return out;
}

// 14/11/2026 (Michael in the questionnaire 13/11/2026: "do it: monthly invoice summary (recommended)"; DECISIONS
// 13/11/2026 "50 agents"): on the first workday of the month (Sunday-Thursday, day 1-7), from 08:00 Israel, once,
// the invoices received last month (received_at, else inv_date): how many, the total per currency, forwarded to
// accounting, approved, not forwarded yet (by supplier), "to check", no report, and the top suppliers. Kind 'agent'.
// The month is marked only after the message went out; a failed read or send is tried again on the next tick until 12:00.
export const INV_MONTH_KEY = 'inv_month';
// 20/11/2026 (retro 15/11): the read had limit=2000 and no month filter, and PostgREST stops at 1000 rows without a word, so
// a full table would give a partial summary. Only the month's rows are read: received in it (a day wider on both sides for
// the Israel offset; invMonthText keeps the exact month), or no received_at and dated in it. Pure.
export function invMonthRead(ym) {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  const d = (yy, mm, dd) => new Date(Date.UTC(yy, mm - 1, dd)).toISOString().slice(0, 10);
  const first = d(y, m, 1), next = d(y, m + 1, 1);
  return 'invoices?select=supplier,num,amount,currency,inv_date,received_at,forwarded_at,approved_at,has_report,chk'
    + '&or=(and(received_at.gte.' + d(y, m, 0) + ',received_at.lt.' + d(y, m + 1, 2) + '),and(received_at.is.null,inv_date.gte.' + first + ',inv_date.lt.' + next + '))&order=received_at.asc&limit=1000';
}
const HE_MONTHS = ['\u05d9\u05e0\u05d5\u05d0\u05e8', '\u05e4\u05d1\u05e8\u05d5\u05d0\u05e8', '\u05de\u05e8\u05e5', '\u05d0\u05e4\u05e8\u05d9\u05dc', '\u05de\u05d0\u05d9', '\u05d9\u05d5\u05e0\u05d9', '\u05d9\u05d5\u05dc\u05d9', '\u05d0\u05d5\u05d2\u05d5\u05e1\u05d8', '\u05e1\u05e4\u05d8\u05de\u05d1\u05e8', '\u05d0\u05d5\u05e7\u05d8\u05d5\u05d1\u05e8', '\u05e0\u05d5\u05d1\u05de\u05d1\u05e8', '\u05d3\u05e6\u05de\u05d1\u05e8'];
const CUR_NAME = { ILS: '\u05e9"\u05d7', EUR: '\u05d0\u05d9\u05e8\u05d5', USD: '\u05d3\u05d5\u05dc\u05e8', GBP: '\u05dc\u05d9\u05e9"\u05d8' };
// Pure: the month to summarise ('YYYY-MM'), or null when it is not time (or it was sent already).
export function invMonthDue(now, last) {
  const day = ilDay(now), w = ilDow(now), h = ilHour(now);
  if (w < 0 || w > 4 || h < 8 || h >= 12 || Number(day.slice(8, 10)) > 7) return null;
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7));
  const prev = m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0');
  return String(last || '') === prev ? null : prev;
}
const invMonthOf = (r) => r.received_at ? ilDay(new Date(r.received_at)).slice(0, 7) : (r.inv_date ? String(r.inv_date).slice(0, 7) : '');
const money = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
// Pure: the message for month ym from all the rows. Keyboard characters only, at most MAX_CHARS.
export function invMonthText(rows, ym) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && invMonthOf(r) === ym);
  const name = HE_MONTHS[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);
  const head = '\u05e1\u05d9\u05db\u05d5\u05dd \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea ' + name;
  if (!list.length) return head + ': \u05dc\u05d0 \u05e0\u05e8\u05e9\u05de\u05d5 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea \u05e9\u05d4\u05ea\u05e7\u05d1\u05dc\u05d5 \u05d4\u05d7\u05d5\u05d3\u05e9.';
  const sum = {}, bySup = {};
  list.forEach((r) => {
    if (r.amount == null) return;
    const c = CUR_NAME[r.currency] ? r.currency : 'ILS';
    sum[c] = (sum[c] || 0) + Number(r.amount);
    if (c === 'ILS') bySup[r.supplier] = (bySup[r.supplier] || 0) + Number(r.amount);
  });
  const noAmt = list.filter((r) => r.amount == null).length;
  const tot = ['ILS', 'EUR', 'USD', 'GBP'].filter((c) => sum[c]).map((c) => money(sum[c]) + ' ' + CUR_NAME[c]).join(', ');
  const notFwd = list.filter((r) => !r.forwarded_at);
  const sups = Array.from(new Set(notFwd.map((r) => r.supplier))).slice(0, 3);
  const lines = [
    '- ' + list.length + ' \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea' + (tot ? ', \u05e1\u05da \u05d4\u05db\u05d5\u05dc ' + tot : '') + (noAmt ? ' (' + noAmt + ' \u05d1\u05dc\u05d9 \u05e1\u05db\u05d5\u05dd)' : ''),
    '- \u05d4\u05d5\u05e2\u05d1\u05e8\u05d5 \u05dc\u05d4\u05e0\u05d4\u05dc\u05ea \u05d7\u05e9\u05d1\u05d5\u05e0\u05d5\u05ea: ' + (list.length - notFwd.length) + ', \u05d0\u05d5\u05e9\u05e8\u05d5: ' + list.filter((r) => r.approved_at).length,
  ];
  if (notFwd.length) lines.push('- \u05e2\u05d5\u05d3 \u05dc\u05d0 \u05d4\u05d5\u05e2\u05d1\u05e8\u05d5: ' + notFwd.length + ' (' + sups.join(', ') + (notFwd.length > sups.length && new Set(notFwd.map((r) => r.supplier)).size > sups.length ? ' \u05d5\u05e2\u05d5\u05d3' : '') + ')');
  const chk = list.filter((r) => r.chk).length, noRep = list.filter((r) => r.has_report === false).length;
  if (chk) lines.push('- \u05dc\u05d1\u05d3\u05d5\u05e7: ' + chk);
  if (noRep) lines.push('- \u05d1\u05dc\u05d9 \u05ea\u05e1\u05e7\u05d9\u05e8: ' + noRep);
  const top = Object.keys(bySup).sort((a, b) => bySup[b] - bySup[a]).slice(0, 3);
  if (top.length) lines.push('- \u05d4\u05e1\u05e4\u05e7\u05d9\u05dd \u05d4\u05d2\u05d3\u05d5\u05dc\u05d9\u05dd: ' + top.map((s) => s + ' ' + money(bySup[s])).join(', '));
  const end = '\u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05d4\u05de\u05dc\u05d0\u05d4: 00_\u05d3\u05d5\u05d7\u05d5\u05ea \u05d5\u05de\u05e2\u05e7\u05d1/\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05d5\u05ea.xlsx';
  let text = keyboard([head + ':'].concat(lines, end).join('\n'));
  while (text.length > MAX_CHARS && lines.length > 2) { lines.pop(); text = keyboard([head + ':'].concat(lines, end).join('\n')); }
  return text.slice(0, MAX_CHARS);
}
export async function invMonthStep(env, now) {
  let last = null; try { last = (JSON.parse((await stateGet(env, INV_MONTH_KEY)) || 'null') || {}).month; } catch (e) { last = null; }
  const ym = invMonthDue(now, last);
  if (!ym) return null;
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { month: ym, ok: false, error: 'whatsapp not configured' };
  const rows = await sb(env, invMonthRead(ym));
  const text = invMonthText(rows, ym);
  const to = await ownerWa(env, sbFrom(env));
  if (!to) return { month: ym, ok: false, error: 'no owner number in notification_prefs' };
  const open = await ownerWindowOpen(env, sbFrom(env), now.getTime());
  const r = await sendToOwner(env, to, text, { kind: 'agent', windowOpen: open });
  if (r.ok && !r.held) await noteLastOut(env, sbFrom(env), text, 'inv_month').catch(() => {});
  if (r.ok) await stateSet(env, INV_MONTH_KEY, JSON.stringify({ month: ym, at: now.toISOString(), rows: Array.isArray(rows) ? rows.length : 0 }));
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wi' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'inv_month', channel: r.ok ? (r.held ? 'held' : 'whatsapp') : 'whatsapp_error',
      payload: { title: clip(text, 120), kind: 'inv_month', month: ym, detail: r.error || null } }]) }).catch(() => {});
  return { month: ym, ok: !!r.ok, sent: !!r.ok, error: r.error || null };
}

// 14/11/2026 (Michael: "\u05d1\u05e6\u05e2" on idea 42, from the chart "How to Set Up an Internal FDE Team": measure adoption, not what was
// built, and a ranked list instead of a pile of "to check"). Once a month, the first workday (day 1-7), 09:00-12:00 Israel:
// what was used in the last 30 days, what was not (a second month in a row is marked), and the first USAGE_CHECKS checks that
// only Michael can do, from server_state michael_checks (kept by the development chat at every handoff, ranked). Kind 'agent'.
// Sources: notifications_log owner_in (his messages; lines that start with "[" are drills and tests and do not count) and
// audit_log source=app (writes from the app). Marked only after it went out, like the invoice summary.
export const USAGE_KEY = 'usage_month', CHECKS_KEY = 'michael_checks', USAGE_CHECKS = 5;
export const USAGE_CMDS = ['\u05e1\u05db\u05dd', '\u05ea\u05d7\u05e7\u05d9\u05e8', '\u05e9\u05d9\u05d7\u05d4', '\u05de\u05d4 \u05d9\u05e9\u05d1\u05e8', '\u05e0\u05d2\u05d3', '\u05d4\u05d7\u05dc\u05d8', '\u05e9\u05d0\u05dc\u05d5\u05ea', '\u05e2\u05d3\u05d9\u05e4\u05d5\u05ea', '\u05e0\u05d5\u05d4\u05dc', '\u05d4\u05d3\u05e8\u05db\u05d4', '\u05d4\u05e9\u05d5\u05d5\u05d4'];
// app modules that should see writes in a normal month; inc and near_miss are rare on purpose and never listed as unused
export const USAGE_APP = { tour_hazards: '\u05dc\u05d9\u05e7\u05d5\u05d9\u05d9 \u05e1\u05d9\u05d5\u05e8', tasks: '\u05de\u05e9\u05d9\u05de\u05d5\u05ea', tr: '\u05d4\u05d3\u05e8\u05db\u05d5\u05ea', docs: '\u05de\u05e1\u05de\u05db\u05d9\u05dd', equip_inspections: '\u05e6\u05d9\u05d5\u05d3 \u05d5\u05ea\u05e1\u05e7\u05d9\u05e8\u05d9\u05dd', med: '\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e8\u05e4\u05d5\u05d0\u05d9\u05d5\u05ea', toolbox_talks: '\u05d4\u05d3\u05e8\u05db\u05d4 \u05e9\u05d1\u05d5\u05e2\u05d9\u05ea', trustee_reports: '\u05d3\u05d9\u05d5\u05d5\u05d7\u05d9 \u05e0\u05d0\u05de\u05e0\u05d9\u05dd' };
export function usageDue(now, last) {
  const h = ilHour(now);
  return h >= 9 ? invMonthDue(now, last) : null;
}
// Pure: the counts from the rows. msgs = owner_in payloads, app = audit_log table names.
export function usageCount(msgs, app) {
  const real = (Array.isArray(msgs) ? msgs : []).filter((p) => p && !/^\s*\[/.test(String(p.text || p.title || '')));
  const txt = (p) => String(p.text || p.title || '').trim();
  const c = { msgs: real.length, voice: real.filter((p) => p.voice).length, files: real.filter((p) => p.media_id || /^📎/.test(txt(p))).length,
    taps: real.filter((p) => p.choice).length, cmds: {}, app: {} };
  real.forEach((p) => { const t = txt(p); const k = USAGE_CMDS.find((w) => t === w || t.startsWith(w + ' ') || t.startsWith(w + ':') || t.startsWith(w + '\n')); if (k) c.cmds[k] = (c.cmds[k] || 0) + 1; });
  (Array.isArray(app) ? app : []).forEach((r) => { const t = r && r.table_name; if (USAGE_APP[t]) c.app[t] = (c.app[t] || 0) + 1; });
  c.cmdsOff = USAGE_CMDS.filter((w) => !c.cmds[w]);
  c.appOff = Object.keys(USAGE_APP).filter((t) => !c.app[t]);
  return c;
}
// Pure: the message. prev = last month's stored counts (or null), checks = the ranked list.
export function usageText(c, prev, checks, ym, extra) {
  const name = HE_MONTHS[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);
  const twice = (now, before) => now.filter((x) => (before || []).indexOf(x) >= 0);
  const pOff = prev || {};
  const used = Object.keys(c.cmds).sort((a, b) => c.cmds[b] - c.cmds[a]).map((w) => w + ' ' + c.cmds[w]);
  const appUsed = Object.keys(c.app).sort((a, b) => c.app[b] - c.app[a]).map((t) => USAGE_APP[t] + ' ' + c.app[t]);
  const cmd2 = twice(c.cmdsOff, pOff.cmdsOff), app2 = twice(c.appOff, pOff.appOff);
  const L = ['\u05de\u05d4 \u05d1\u05d0\u05de\u05ea \u05d1\u05e9\u05d9\u05de\u05d5\u05e9, ' + name + ' (30 \u05d9\u05d5\u05dd):',
    '- \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05e9\u05dc\u05da \u05dc\u05e2\u05d5\u05d6\u05e8: ' + c.msgs + ' (\u05e7\u05d5\u05dc\u05d9\u05d5\u05ea ' + c.voice + ', \u05db\u05e4\u05ea\u05d5\u05e8\u05d9\u05dd ' + c.taps + ', \u05e7\u05d1\u05e6\u05d9\u05dd ' + c.files + ')',
    '- \u05e4\u05e7\u05d5\u05d3\u05d5\u05ea \u05d1\u05de\u05d9\u05dc\u05d4 \u05d0\u05d7\u05ea: ' + (used.length ? used.join(', ') : '\u05d0\u05e3 \u05d0\u05d7\u05ea'),
    '- \u05db\u05ea\u05d9\u05d1\u05d5\u05ea \u05d1\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4: ' + (appUsed.length ? appUsed.join(', ') : '\u05d0\u05e3 \u05d0\u05d7\u05ea')];
  const off = c.cmdsOff.filter((x) => cmd2.indexOf(x) < 0).concat(c.appOff.filter((x) => app2.indexOf(x) < 0).map((t) => USAGE_APP[t]));
  if (off.length) L.push('- \u05dc\u05d0 \u05d1\u05e9\u05d9\u05de\u05d5\u05e9 \u05d4\u05d7\u05d5\u05d3\u05e9: ' + off.join(', '));
  const off2 = cmd2.concat(app2.map((t) => USAGE_APP[t]));
  if (off2.length) L.push('- \u05d7\u05d5\u05d3\u05e9\u05d9\u05d9\u05dd \u05d1\u05dc\u05d9 \u05e9\u05d9\u05de\u05d5\u05e9 (\u05d0\u05e4\u05e9\u05e8 \u05dc\u05e4\u05e9\u05d8 \u05d0\u05d5 \u05dc\u05db\u05d1\u05d5\u05ea): ' + off2.join(', '));
  // 25/12/2026 (_proactive.js): the proactive messages by kind, before the checks, so a long list of checks is cut first
  if (Array.isArray(extra)) extra.filter((x) => typeof x === 'string' && x).forEach((x) => L.push(x));
  const ck = (Array.isArray(checks) ? checks : []).filter((x) => x && !x.done && (x.t || typeof x === 'string')).slice(0, USAGE_CHECKS);
  if (ck.length) { L.push('', '\u05d1\u05d3\u05d9\u05e7\u05d5\u05ea \u05e9\u05e8\u05e7 \u05d0\u05ea\u05d4 \u05d9\u05db\u05d5\u05dc, \u05dc\u05e4\u05d9 \u05d7\u05e9\u05d9\u05d1\u05d5\u05ea:'); ck.forEach((x, i) => L.push((i + 1) + '. ' + clip(String(x.t || x), 140))); }
  let text = keyboard(L.join('\n'));
  while (text.length > USAGE_MAX && L.length > 4) { L.pop(); text = keyboard(L.join('\n')); }
  return text.slice(0, USAGE_MAX);
}
export const USAGE_MAX = 1000;
export async function usageStep(env, now) {
  let st = null; try { st = JSON.parse((await stateGet(env, USAGE_KEY)) || 'null'); } catch (e) { st = null; }
  const ym = usageDue(now, st && st.month);
  if (!ym) return null;
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { month: ym, ok: false, error: 'whatsapp not configured' };
  const since = encodeURIComponent(new Date(now.getTime() - 30 * 86400000).toISOString());
  const [msgs, app] = await Promise.all([
    sb(env, 'notifications_log?select=payload&event_type=eq.owner_in&ts=gte.' + since + '&limit=3000'),
    sb(env, 'audit_log?select=table_name&source=eq.app&ts=gte.' + since + '&limit=3000')]);
  let checks = []; try { checks = JSON.parse((await stateGet(env, CHECKS_KEY)) || '[]'); } catch (e) { checks = []; }
  const c = usageCount((msgs || []).map((r) => r && r.payload), app);
  // retro 15/11/2026: PostgREST caps a response at 1000 rows without an error; a full page means a partial count, so no 'unused' suggestion from it.
  if ((msgs || []).length >= 1000 || (app || []).length >= 1000) { c.cmdsOff = []; c.appOff = []; }
  const text = usageText(c, st, checks, ym, await proMonthLines(env, now.getTime()));
  const to = await ownerWa(env, sbFrom(env));
  if (!to) return { month: ym, ok: false, error: 'no owner number in notification_prefs' };
  const open = await ownerWindowOpen(env, sbFrom(env), now.getTime());
  const r = await sendToOwner(env, to, text, { kind: 'agent', windowOpen: open });
  if (r.ok && !r.held) await noteLastOut(env, sbFrom(env), text, 'usage_month').catch(() => {});
  if (r.ok) await stateSet(env, USAGE_KEY, JSON.stringify({ month: ym, at: now.toISOString(), msgs: c.msgs, cmds: c.cmds, app: c.app, cmdsOff: c.cmdsOff, appOff: c.appOff }));
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wu' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'usage_month', channel: r.ok ? (r.held ? 'held' : 'whatsapp') : 'whatsapp_error',
      payload: { title: clip(text, 120), kind: 'usage_month', month: ym, detail: r.error || null } }]) }).catch(() => {});
  return { month: ym, ok: !!r.ok, sent: !!r.ok, error: r.error || null };
}

// 03/11/2026 (Supabase mail to Michael: the test project tfugen-staging is to be paused after 7 days with no activity;
// its only other user is the weekly preview test, every Wednesday, so a missed or late run crosses 7 days). Supabase's
// docs: "typically a few user requests to the database each day ... is enough", and API calls count. So the 5-minute
// tick reads the test database at 03, 09, 15 and 21 Israel time, every day (weekend too), with its public key. The read
// returns no rows (RLS) and touches nothing; a failure never stops the tick.
export function stagingDue(now) { return ilHour(now) % 6 === 3 && now.getUTCMinutes() < 5; }
export const STAGING_PING_PATH = '/rest/v1/locations?select=id&limit=1';
export async function stagingPing() {
  if (!SITE.stagingSupabaseUrl || !SITE.stagingSupabaseKey) return { skipped: 'no staging project' };
  const r = await fetch(SITE.stagingSupabaseUrl + STAGING_PING_PATH, { headers: { apikey: SITE.stagingSupabaseKey }, signal: tmo(SB_TIMEOUT_MS) });
  return { status: r.status };
}

// 06/11/2026 (Michael: "I don't work on Friday and Saturday"; in the questionnaire: "do it: collect for Sunday morning").
// The messages kept on Friday and Saturday (_wa.js weekendHold) come under the morning update as one list: at most
// WEEKEND_SHOW lines, a reminder already closed (a promise kept, a request done) is dropped, the rest "and N more".
// Any day the update goes out, not only Sunday: a list that missed Sunday comes on Monday. A read that fails = no list
// this time; nothing is cleared, so it comes next time.
// 25/12/2026 (review of the gaps PR, finding 9): also = one more key read in the same request (run asks for the day of
// the last update when its joined read failed; written when a run had 50 requests, so not a read of its own; Workers Paid since 07/12/2026, the cap is 10,000). x.also = its value
// and x.alsoRead = true when the read answered rows.
export async function weekendStep(env, also) {
  const at = new Date().toISOString();
  const x = also ? { also: null, alsoRead: false } : {};
  try {
    let raw;
    if (also) {
      const rows = await sb(env, 'server_state?key=in.(' + WEEKEND_KEY + ',' + also + ')&select=key,value');
      if (!Array.isArray(rows)) throw new Error('not rows');
      const of = (k) => { const r = rows.find((y) => y && y.key === k); return r ? r.value : null; };
      raw = of(WEEKEND_KEY); x.also = of(also); x.alsoRead = true;
    } else raw = await stateGet(env, WEEKEND_KEY);
    let list = []; try { list = JSON.parse(raw || '[]'); } catch (e) { list = []; }
    if (!Array.isArray(list) || !list.length) return Object.assign({ at, raw: [], lines: [], more: 0, total: 0 }, x);
    const [pr, dv] = await Promise.all([stateGet(env, PROMISE_KEY), stateGet(env, 'dev_inbox')]);
    return Object.assign({ at, raw: list }, weekendList(list, pr, dv), x);
  } catch (e) { return Object.assign({ at, raw: [], lines: [], more: 0, total: 0 }, x); }
}
export function weekendText(wk, compact, room) {
  if (!wk || !wk.lines || (!wk.lines.length && !wk.head)) return '';
  const head = (wk.night ? '\u05de\u05d4\u05dc\u05d9\u05dc\u05d4' : '\u05de\u05e1\u05d5\u05e3 \u05d4\u05e9\u05d1\u05d5\u05e2') + ' (' + wk.total + ')';
  // lines that do not fit in the room left are counted in "and N more" instead of being cut by WhatsApp
  if (room != null) {
    const all = wk.lines;
    // 24/12/2026 (retro): a "who finished the training" line comes whole, with its names, but never at the cost of another line:
    // when the whole form shows fewer lines than the short one, that line is cut like the others
    const fit = (whole) => {
      for (let n = all.length; n > 0; n--) {
        const t = weekendText({ lines: all.slice(0, n), whole, more: (wk.more || 0) + all.length - n, total: wk.total, night: wk.night }, compact);
        if (t.length <= room) return { n, t };
      }
      return { n: 0, t: weekendText({ lines: [], more: wk.total, total: wk.total, head: true, night: wk.night }, compact) };
    };
    const short = fit(null), long = (wk.whole || []).some(Boolean) ? fit(wk.whole) : short;
    return (long.n >= short.n ? long : short).t;
  }
  if (wk.head) return compact ? SEP + head + ': \u05dc\u05db\u05ea\u05d5\u05d1 "\u05de\u05d4 \u05e0\u05d3\u05d7\u05d4" \u05d5\u05d0\u05e9\u05dc\u05d7.' : '\n\n' + head + ': \u05dc\u05db\u05ea\u05d5\u05d1 "\u05de\u05d4 \u05e0\u05d3\u05d7\u05d4" \u05d5\u05d0\u05e9\u05dc\u05d7.';
  const more = wk.more ? '\u05d5\u05e2\u05d5\u05d3 ' + wk.more + ': \u05dc\u05db\u05ea\u05d5\u05d1 "\u05de\u05d4 \u05e0\u05d3\u05d7\u05d4" \u05d5\u05d0\u05e9\u05dc\u05d7.' : '';
  const full = (i) => (wk.whole && wk.whole[i]) || null;
  if (compact) return SEP + head + ': ' + listEnd(wk.lines.map((x, i) => full(i) || clip(x, 70))) + (more ? ' ' + more : '');
  return '\n\n' + head + ':\n' + wk.lines.map((x, i) => '- ' + (full(i) || x)).join('\n') + (more ? '\n' + more : '');
}

// The contractors' steps of the morning, once a day: after the update, or alone when Michael turned it off and nothing is urgent.
async function dailySteps(env, now) {
  // 16/11/2026 (contractor link stage 2, _ctrok.js): a contractor still waiting for approval is
  // asked again, a failed register write is written again, and a permanent contractor's year ending in 30 days gets a new link
  const ctr = await ctrMorning(env, now).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // 11/12/2026 (the plant shutdown, stage 2): the daily picture of an event's contractors, one message per event
  const board = await eventBoard(env, now.getTime(), ctrSay).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  // stage 3: the approved reminders to the shutdown's contractors (ctr_remind_mode)
  const remind = await remindTick(env, now.getTime(), null).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  return { ctr, board, remind };
}

// The call itself, with the clock as an argument (tested at 07:47 Israel).
// 20/10/2026 (Michael: "do it: buttons in WhatsApp"): three questions to tap under the update, inside
// the window. A tap reaches the assistant as "1. ...", like a typed message.
// Pure: may this run send today's update? cur = server_state wa_morning_last: "YYYY-MM-DD" = sent that day;
// "YYYY-MM-DD try <iso> <n>" = run number n took the day at <iso>; anything else (another day, "... failed") = free.
// { value } = the take to write; { why: 'sent' | 'busy' | 'tries' } = not this run.
export const MORNING_TRY_MS = 3 * 60000, MORNING_TRIES = 2;
export function morningTake(cur, today, nowMs) {
  const v = String(cur == null ? '' : cur);
  if (v === today) return { why: 'sent' };
  const m = /^(\d{4}-\d{2}-\d{2}) try (\S+) (\d+)$/.exec(v), n = m && m[1] === today ? Number(m[3]) : 0;
  if (n && nowMs - Date.parse(m[2]) < MORNING_TRY_MS) return { why: 'busy' };
  if (n >= MORNING_TRIES) return { why: 'tries' };
  return { value: today + ' try ' + new Date(nowMs).toISOString() + ' ' + (n + 1) };
}
export const MORNING_CHOICES = ['\u05de\u05d4 \u05d3\u05d7\u05d5\u05e3', '\u05de\u05d4 \u05de\u05d7\u05db\u05d4 \u05dc\u05d9', '\u05ea\u05e4\u05d5\u05d2\u05d5\u05ea'];
export async function run(env, now, body) {
  if (body.watch) return watch(env, now, body.part);
  if (body.calendar) return { ok: true, sent: false, cal: await calendarStep(env, now, false).catch((e) => ({ error: String(e.message || e).slice(0, 200) })) };
  if (!body.force && !body.dry && !dueNow(now)) return { ok: true, sent: false, reason: 'not 07:xx on a workday in Israel' };
  // Calendar first and on its own: a WhatsApp failure or "already sent today" does not stop it.
  const more = await moreExpiryRead(env, now);
  const cal = await calendarStep(env, now, !!body.dry, more).catch((e) => ({ error: String(e.message || e).slice(0, 200) }));
  const g = await gather(env, now, more);
  // 11/12/2026 (the agents' meeting in /chat, _meet.js): today's openings are built and kept once, so the meeting opens at once.
  // After gather and before the send (review 11/12/2026: not ahead of the update's own reads); a failure only skips it.
  const meet = body.dry ? null : await meetPrepare(env, now).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
  const open = await ownerWindowOpen(env, sbFrom(env), now.getTime());
  // 06/11/2026 (weekend quiet, _wa.js weekendHold): what was kept on Friday and Saturday comes with this update
  const wk = await weekendStep(env, g.st ? null : LAST_KEY); // the joined read failed: the day of the last update comes with this read
  // 21/12/2026 (_msgpref.js, Michael's own settings): expiries quiet today = only an item that expired (today included) stays;
  // the morning update off = the urgent form only (expired items, disqualified equipment, a note that contradicts the
  // database, a failed agent) and the list kept from the night and the weekend, so a held fault or work permit is never
  // stuck (security review 21/12/2026). Nothing of these = nothing at all.
  const prefs = prefsOf(g.st && g.st[MSG_PREF_KEY] != null ? g.st[MSG_PREF_KEY] : null); // a failed read = none, as before
  // 01/01/2027 (_lesson.js, Michael: "filter, except expired validity"): what he said no to leaves the update
  const dec = filterDeclined(g.items, g.notes, g.st && g.st[DECLINE_KEY], g.today, now.getTime());
  g.items = dec.items; g.notes = dec.notes;
  const expired = (x) => x && x.e && String(x.e) <= g.today;
  if (!prefAllows(prefs, 'expiry', g.today, ilDow(now))) g.items = (g.items || []).filter(expired);
  const morningOff = !body.force && !prefAllows(prefs, 'morning', g.today, ilDow(now));
  if (morningOff) {
    g.items = (g.items || []).filter(expired);
    if (!g.items.length && !(g.disq || []).length && !(g.contra || []).length && !(g.failed || []).length && !g.readFail && !wk.total) {
      // 23/12/2026 (deep-review): a quiet morning stops the message only, never the contractors' daily steps
      const steps = body.dry ? {} : await dailySteps(env, now);
      return { ok: true, sent: false, reason: 'msg_prefs: morning update off, nothing urgent', cal, meet, ...steps };
    }
  }
  let brief = morningOff ? buildBrief(g.items, g.failed, g.today, !open, [], null, null, null, 'off', [], g.disq, g.contra, [], [], [], null, g.readFail)
    : buildBrief(g.items, g.failed, g.today, !open, g.notes, g.weather, g.devDone, g.learnOpen, false, g.waiting, g.disq, g.contra, g.overdue, g.silent, g.stale, g.actlog, g.readFail, g.open);
  // 01/01/2027 (refute round): the goal line never takes room from the lines held over the weekend or the night, nor
  // from the unsent-draft line: when it would, the update goes without it
  const du = morningOff ? null : await draftUnsentRead(env, now.getTime());
  if (!morningOff && g.open && g.open.goal) {
    const bare = buildBrief(g.items, g.failed, g.today, !open, g.notes, g.weather, g.devDone, g.learnOpen, false, g.waiting, g.disq, g.contra, g.overdue, g.silent, g.stale, g.actlog, g.readFail, Object.assign({}, g.open, { goal: '' }));
    const tail = (b) => { const w = weekendText(wk, !open, (open ? 4096 : 1000) - b.length - 20); return w + '|' + (!!du && b.length + w.length + du.line.length + 3 <= (open ? 4096 : 1000) - 20); };
    if (tail(brief) !== tail(bare)) brief = bare;
  }
  // the room left: the template carries 1000 characters in one line, free text 4096 (review 06/11/2026: a cut list was cleared)
  const text0 = brief + weekendText(wk, !open, (open ? 4096 : 1000) - brief.length - 20);
  // 25/12/2026 (_draftunsent.js): a draft the server made 2 working days ago and the mail-triage agent still saw in Drafts:
  // one line at the end, once per draft, only when it fits whole; not on a morning Michael turned the update off
  const duFits = !!du && text0.length + du.line.length + 3 <= (open ? 4096 : 1000) - 20;
  const text1 = duFits ? text0 + (open ? '\n\n' : SEP) + du.line : text0;
  const hl = hiddenLine(dec.hidden);
  const text = hl && text1.length + hl.length + 3 <= (open ? 4096 : 1000) - 20 ? text1 + (open ? '\n' : SEP) + hl : text1;
  if (body.dry) return { ok: true, sent: false, dry: true, text, cal, weekend: wk.total, pref: morningOff ? 'morning off' : undefined };
  // 25/12/2026 (review, finding 9): when the joined read of the state failed (g.st = null) the day of the last update was
  // taken as "not sent", so a second call the same morning sent again. Now the day is read once more, with the weekend
  // list (weekendStep, no request added). Both reads failed = the run goes on all the same: the take below
  // (morningTake) reads the mark a third time, so a second message needs three failed reads after a first send, while
  // not sending would lose the morning with nobody knowing. lastUnknown in the answer says so.
  const last = g.st ? g.st[LAST_KEY] : wk.also, lastUnknown = !g.st && !wk.alsoRead;
  if (!body.force && last === g.today) return { ok: true, sent: false, reason: 'already sent today', cal, meet };
  if (!env.META_PHONE_NUMBER_ID || !env.META_ACCESS_TOKEN) return { ok: false, error: 'whatsapp not configured' };
  const to = await ownerWa(env, sbFrom(env));
  if (!to) return { ok: false, error: 'no owner number in notification_prefs' };
  // 25/12/2026 (run): the day was marked only after the send, so two runs at once both sent, and a mark that could not be
  // saved sent the update again on every call in that hour (with the contractors' steps each time). Now the run
  // takes the day first (morningTake, through stateCas: of two runs one gets it), sends, and then marks it sent. A send
  // that failed gives the day back, so the next tick that morning (:52, :57) tries again. A take nobody finished (the run died, or the
  // last mark failed) is free again after MORNING_TRY_MS, MORNING_TRIES times a day at most (morningTake).
  let mine = null;
  if (!body.force) {
    const k = sbKey(env); let why = null;
    const w = await stateCas(sbFrom(env), { ...sbHdr(k), 'Content-Type': 'application/json' }, LAST_KEY, (cur) => {
      const t = morningTake(cur === undefined ? null : cur, g.today, now.getTime());
      why = t.why || null; mine = t.value || null;
      return t.value ? { value: t.value } : { write: false };
    }, () => tmo(SB_TIMEOUT_MS)).catch(() => null);
    if (why === 'sent') return { ok: true, sent: false, reason: 'already sent today', cal, meet };
    if (why) return { ok: true, sent: false, reason: why === 'busy' ? 'another run is sending it now' : 'tried ' + MORNING_TRIES + ' times today with no end', cal, meet };
    // the take could not be made (the write failed, the read failed, or it was saved and the answer was lost): the update
    // goes anyway. With one tick a day, waiting for "the next tick" meant no update that day (security review, 25/12/2026);
    // a second update is the smaller harm. Kept with the three ticks ('47,52,57 4,5 * * 0-4', 25/12/2026, Michael: "do it:
    // two more tries"): the code must not lean on a later tick being there, and while the state cannot be written at all
    // Michael gets the update up to three times instead of not at all
    if (!w || !w.written) mine = null;
  }
  const r = await sendToOwner(env, to, text, { kind: 'morning', windowOpen: open, choices: open ? MORNING_CHOICES : null });
  if (r.ok) {
    // twice: the mark is what stops a second update
    await stateSet(env, LAST_KEY, g.today).catch(() => stateSet(env, LAST_KEY, g.today).catch(() => {}));
    await noteLastOut(env, sbFrom(env), text, 'morning');
  } else if (mine) {
    const k = sbKey(env);
    await stateCas(sbFrom(env), { ...sbHdr(k), 'Content-Type': 'application/json' }, LAST_KEY,
      (cur) => (cur === mine ? { value: g.today + ' failed' } : { write: false }), () => tmo(SB_TIMEOUT_MS)).catch(() => null);
  }
  if (r.ok && duFits) await draftUnsentMark(env, du.picks, now.getTime());
  const { ctr, board, remind } = r.ok ? await dailySteps(env, now) : { ctr: null, board: null, remind: null };
  // sent: the kept lines are done; one added while this ran (after wk.at) stays for the next update
  if (r.ok && wk.raw.length) {
    await stateSet(env, WEEKEND_LAST_KEY, JSON.stringify({ at: now.toISOString(), list: wk.raw })).catch(() => {});
    // compare-and-swap: a line held while this ran (after wk.at) stays for the next update
    const k = sbKey(env);
    await stateCas(sbFrom(env), { ...sbHdr(k), 'Content-Type': 'application/json' }, WEEKEND_KEY, (cur) => {
      let left = []; try { left = (JSON.parse(cur || '[]') || []).filter((x) => x && String(x.at) > wk.at); } catch (e) { left = []; }
      return { value: JSON.stringify(left) };
    }, () => tmo(SB_TIMEOUT_MS)).catch(() => {});
  }
  await sb(env, 'notifications_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([{ id: 'wm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user_email: 'server', ts: now.toISOString(),
      event_type: 'assistant', channel: r.ok ? 'whatsapp' : 'whatsapp_error',
      payload: { title: clip(text, 120), kind: 'morning', via: r.via || null, wamid: r.wamid || null, detail: r.error || null } }]) }).catch(() => {});
  return { ok: r.ok, sent: r.ok, via: r.via || null, error: r.error || null, chars: text.length, cal, ctr, board, remind, meet, lastUnknown: lastUnknown || undefined };
}
