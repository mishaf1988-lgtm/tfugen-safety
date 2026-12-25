// Induction mail arrival check (09/12/2026). Called from talk.js (fileInduction queues, wa-morning's watch checks).
import { stateCas } from './_cas.js';
import { accessToken } from './_onedrive.js';
import { SB_TIMEOUT_MS, sbFrom, tmo } from './_shared.js';
import { keyboardText, waOneLine } from './_wa.js';
const sbH = (env, extra) => { const k = env.SUPABASE_SERVICE_ROLE_KEY; return { apikey: k, Authorization: 'Bearer ' + k, ...(extra || {}) }; };
// 09/12/2026 (Michael in the questionnaire: "do it: an automatic check after 10 minutes"): on 09/12/2026 04:48 UTC an
// induction mail got 202 from Graph, mailed_at was written, and the mail never reached Michael's inbox (not Junk, no NDR;
// as the swallowed mails of 08/12/2026, DECISIONS "mail_probe"). Each induction mail that went out is queued here
// ({id, subject, at, name, url}, server_state IND_ARRIVE_KEY); the five-minute watch (wa-morning part 2, indArrivalStep)
// looks for it 10 minutes later. Found = dropped. Not found = one WhatsApp to Michael with the worker's name and the link
// to the filed form (no ID number, no phone), and dropped. Older than a day = dropped without a word. Never a mail again.
// How it is found: Graph /me/messages by the exact subject, when the token can read mail (it cannot today: Mail.Read needs
// an admin, DECISIONS 27/09/2026); otherwise a marker file that flow 13 in Power Automate writes for each induction mail
// that reaches the inbox (power-automate-mail.md, flow 13): its content is the subject. No answer from either = unknown:
// the entry waits, and after a day one WhatsApp says the check never ran (10/12/2026: flow 13 is built, so silence is a fault).
export const IND_ARRIVE_KEY = 'induction_mail_arrival';
export const IND_ARRIVE_WAIT_MS = 10 * 60000, IND_ARRIVE_DROP_MS = 86400000, IND_ARRIVE_MAX = 30, IND_ARRIVE_PER_TICK = 3;
export const IND_ARRIVE_TICK_MS = 5 * 60000; // the watch's clock (wa-morning part 2)
export const IND_ARRIVE_DIR = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/_\u05d0\u05d5\u05d8\u05d5\u05de\u05e6\u05d9\u05d4/_\u05d4\u05d2\u05e2\u05ea \u05de\u05d9\u05d9\u05dc\u05d9\u05dd';
// alerts share one window (a holder of the code filing many forms while the mail is down raises one message, not many)
export const IND_ARRIVE_ALERT_KEY = 'induction_mail_arrival_alert', IND_ARRIVE_ALERT_MS = 30 * 60000;
// markers listed per tick, and marker files read per tick (each read once; a tick checks at most IND_ARRIVE_PER_TICK forms)
export const IND_ARRIVE_LIST_TOP = 100, IND_ARRIVE_MARKER_READS = 30;
const parseList = (raw) => { let v = null; try { v = JSON.parse(raw || '[]'); } catch (e) { v = null; } return Array.isArray(v) ? v.filter((x) => x && x.id && x.subject && Date.parse(x.at)) : []; };
// Pure: the list with one entry added (the same form again replaces its entry), the old ones out, at most IND_ARRIVE_MAX.
export function indArriveAdd(raw, e, nowMs) {
  const keep = parseList(raw).filter((x) => x.id !== e.id && nowMs - Date.parse(x.at) < IND_ARRIVE_DROP_MS);
  const ent = { id: String(e.id).substring(0, 80), subject: String(e.subject).substring(0, 250), at: e.at, name: String(e.name || '').substring(0, 80), url: e.url ? String(e.url).substring(0, 500) : null };
  return JSON.stringify(keep.concat([ent]).slice(-IND_ARRIVE_MAX));
}
// Pure: what to look for now (10 minutes old, IND_ARRIVE_PER_TICK a tick, the oldest first while they fit in one tick) and what is a day old.
export function indArriveDue(raw, nowMs) {
  const all = parseList(raw);
  const stale = all.filter((x) => nowMs - Date.parse(x.at) >= IND_ARRIVE_DROP_MS).map((x) => x.id);
  const wait = all.filter((x) => { const a = nowMs - Date.parse(x.at); return a >= IND_ARRIVE_WAIT_MS && a < IND_ARRIVE_DROP_MS; })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  // 25/12/2026 (run: three old forms with no answer, a marker file that could not be read, were checked on every tick for a
  // day, and a fourth form whose mail was missing was never looked at): more waiting than one tick checks = each tick takes
  // the next IND_ARRIVE_PER_TICK in turn, by the clock, so every form gets its check within a few ticks.
  const n = wait.length, from = n > IND_ARRIVE_PER_TICK ? (Math.floor(nowMs / IND_ARRIVE_TICK_MS) * IND_ARRIVE_PER_TICK) % n : 0;
  const due = wait.slice(from).concat(wait.slice(0, from)).slice(0, IND_ARRIVE_PER_TICK);
  return { due, stale };
}
// Pure: the WhatsApp text for the mails not found. The name through keyboardText and one line; the link as it was filed.
export function indArriveText(miss) {
  if (!Array.isArray(miss) || !miss.length) return null;
  const lines = miss.slice(0, 5).map((x) => '- ' + waOneLine(keyboardText(x.name || ''), 80) + (x.url ? ': ' + x.url : ''));
  if (miss.length > 5) lines.push('- \u05d5\u05e2\u05d5\u05d3 ' + (miss.length - 5));
  return '\u05de\u05d9\u05d9\u05dc \u05d8\u05d5\u05e4\u05e1 \u05d4\u05e7\u05dc\u05d9\u05d8\u05d4 \u05dc\u05d0 \u05e0\u05de\u05e6\u05d0 \u05d1\u05ea\u05d9\u05d1\u05d4 \u05e9\u05dc\u05da 10 \u05d3\u05e7\u05d5\u05ea \u05d0\u05d7\u05e8\u05d9 \u05e9\u05e0\u05e9\u05dc\u05d7:\n' + lines.join('\n') + '\n\u05d4\u05d8\u05d5\u05e4\u05e1 \u05d4\u05d7\u05ea\u05d5\u05dd \u05e9\u05de\u05d5\u05e8 \u05d1\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8. \u05de\u05d9\u05d9\u05dc \u05d7\u05d5\u05d6\u05e8 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7 \u05dc\u05d1\u05d3: \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05d3\u05d5\u05d0\u05e8 \u05d6\u05d1\u05dc, \u05d5\u05d0\u05dd \u05dc\u05d0 \u05e9\u05dd, \u05dc\u05d1\u05e7\u05e9 \u05de\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e9\u05dc\u05d9\u05d7\u05d4 \u05d7\u05d5\u05d6\u05e8\u05ea.';
}
// Pure: the WhatsApp text for forms whose check never got an answer for a whole day (flow 13 built, #3380, so silence is a fault now).
export function indArriveStaleText(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const lines = list.slice(0, 5).map((x) => '- ' + waOneLine(keyboardText(x.name || ''), 80) + (x.url ? ': ' + x.url : ''));
  if (list.length > 5) lines.push('- \u05d5\u05e2\u05d5\u05d3 ' + (list.length - 5));
  return '\u05d1\u05d3\u05d9\u05e7\u05ea \u05d4\u05d2\u05e2\u05ea \u05de\u05d9\u05d9\u05dc \u05d4\u05e7\u05dc\u05d9\u05d8\u05d4 \u05dc\u05d0 \u05d4\u05e6\u05dc\u05d9\u05d7\u05d4 \u05dc\u05e8\u05d5\u05e5 \u05d9\u05d5\u05dd \u05e9\u05dc\u05dd \u05e2\u05d1\u05d5\u05e8:\n' + lines.join('\n') + '\n\u05db\u05e0\u05e8\u05d0\u05d4 \u05d6\u05e8\u05d9\u05de\u05d4 13 \u05dc\u05d0 \u05db\u05d5\u05ea\u05d1\u05ea \u05e1\u05d9\u05de\u05d5\u05df. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d1\u05ea\u05d9\u05d1\u05d4 \u05e9\u05d4\u05de\u05d9\u05d9\u05dc \u05d4\u05d2\u05d9\u05e2, \u05d5\u05d1\u05d6\u05e8\u05d9\u05de\u05d4 \u05d1-Power Automate.';
}
export const IND_ARRIVE_STALE_ALERT_KEY = 'induction_mail_arrival_stale_alert';
// Pure: a marker file counts when written after the mail left (a minute's slack for clocks) and its text is the subject.
export const indArriveMarkerHit = (text, e) => String(text || '').trim() === String(e.subject).trim();
const odSeg = (p) => p.split('/').filter(Boolean).map(encodeURIComponent).join('/');
export async function indArriveQueue(env, e) {
  const SB = sbFrom(env);
  if (!e || !e.id || !e.subject) return null;
  const now = Date.parse(e.at) || Date.now();
  const w = await stateCas(SB, sbH(env, { 'Content-Type': 'application/json' }), IND_ARRIVE_KEY, (cur) => ({ value: indArriveAdd(cur, e, now) }));
  return w.written;
}
// The check of one tick. deps: {alert} (talk.js equipAlert, given by the caller: no import cycle), {accessToken} in tests.
export async function indArrivalStep(env, nowMs, deps) {
  const SB = sbFrom(env);
  const now = nowMs || Date.now();
  const d = Object.assign({ accessToken }, deps || {});
  if (typeof d.alert !== 'function') return { error: 'no alert' };
  const H = sbH(env, { 'Content-Type': 'application/json' });
  const r = await fetch(SB + '/rest/v1/server_state?select=value&key=eq.' + IND_ARRIVE_KEY, { headers: sbH(env), signal: tmo(SB_TIMEOUT_MS) });
  if (!r.ok) return { error: 'read ' + r.status };
  const raw = ((await r.json())[0] || {}).value;
  const { due, stale } = indArriveDue(raw, now);
  if (!due.length && !stale.length) return null;
  const found = [], miss = [], unknown = [];
  let how = null;
  if (due.length) {
    const od = await d.accessToken(env);
    const G = { Authorization: 'Bearer ' + od.token };
    // flow 13's markers: listed once a tick, each file read at most once, and read lazily for the form being checked
    // (deep review 09/12/2026: a cut to the 5 oldest since the oldest due form lost the 6th form's marker when 8 forms were
    // signed within two minutes, and Michael got a false "not found"). A form whose markers were not all read = unknown, never missing.
    let canRead = true, listing;
    const texts = new Map();
    let reads = 0;
    const listMarkers = async () => {
      if (listing !== undefined) return listing;
      listing = null;
      // newest first (security review 09/12/2026): markers are never removed, so past 100 files the new one must be on the first page
      const l = await fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + odSeg(IND_ARRIVE_DIR) + ':/children?$select=name,createdDateTime,lastModifiedDateTime,file&$orderby=lastModifiedDateTime desc&$top=' + IND_ARRIVE_LIST_TOP, { headers: G, signal: AbortSignal.timeout(15000) }).catch(() => null);
      if (!l || !l.ok) return listing; // 404 = flow 13 not built yet: unknown
      const since = Math.min(...due.map((x) => Date.parse(x.at))) - 60000;
      const page = ((await l.json()).value || []).filter((x) => x && x.name);
      const ats = page.map((x) => Date.parse(x.lastModifiedDateTime || x.createdDateTime)).filter((t) => t);
      // a full page whose oldest file is still inside the window may have left out a marker that belongs to it
      const cut = page.length >= IND_ARRIVE_LIST_TOP && (!ats.length || Math.min(...ats) >= since);
      const items = page.filter((x) => x.file && Date.parse(x.createdDateTime) >= since)
        .map((x) => ({ name: x.name, at: Date.parse(x.createdDateTime) })).sort((a, b) => a.at - b.at);
      listing = { items, cut };
      return listing;
    };
    // true = a marker with this subject after the send; false = every marker after the send was read, none matches; null = unknown
    const markerHit = async (e) => {
      const L = await listMarkers();
      if (!L) return null;
      const from = Date.parse(e.at) - 60000;
      let all = !L.cut;
      for (const it of L.items) {
        if (it.at < from) continue;
        if (!texts.has(it.name)) {
          if (reads >= IND_ARRIVE_MARKER_READS) { all = false; continue; }
          reads++;
          const c = await fetch('https://graph.microsoft.com/v1.0/me/drive/root:/' + odSeg(IND_ARRIVE_DIR + '/' + it.name) + ':/content', { headers: G, signal: AbortSignal.timeout(15000) }).catch(() => null);
          texts.set(it.name, c && c.ok ? (await c.text()).substring(0, 400) : null);
        }
        const t = texts.get(it.name);
        if (t === null) { all = false; continue; }
        if (indArriveMarkerHit(t, e)) return true;
      }
      return all ? false : null;
    };
    for (const e of due) {
      let hit = null;
      if (canRead) {
        const f = "receivedDateTime ge " + new Date(Date.parse(e.at) - 60000).toISOString() + " and subject eq '" + String(e.subject).replace(/'/g, "''") + "'";
        const m = await fetch('https://graph.microsoft.com/v1.0/me/messages?$select=id&$top=1&$filter=' + encodeURIComponent(f), { headers: G, signal: AbortSignal.timeout(15000) }).catch(() => null);
        if (m && m.ok) { hit = ((await m.json()).value || []).length > 0; how = 'mail'; }
        else if (m && (m.status === 401 || m.status === 403)) canRead = false; // no Mail.Read: the flow's markers
      }
      if (hit === null) {
        const mh = await markerHit(e);
        if (listing) how = how || 'flow';
        hit = mh;
      }
      (hit === true ? found : hit === false ? miss : unknown).push(e);
    }
  }
  let sent = null;
  if (miss.length) sent = await d.alert(env, indArriveText(miss), 'induction-mail ' + miss.map((x) => x.id).join(' ').substring(0, 120), now, { key: IND_ARRIVE_ALERT_KEY, ms: IND_ARRIVE_ALERT_MS });
  // a missing mail leaves the list only once Michael was told (or the message was kept for Sunday); otherwise the next tick tries again
  // a form unchecked for a whole day: one alert (own window key), dropped once Michael was told, else the next tick tries again
  let staleSent = null;
  const staleList = parseList(raw).filter((x) => stale.indexOf(x.id) >= 0);
  if (staleList.length) staleSent = await d.alert(env, indArriveStaleText(staleList), 'induction-mail-stale ' + staleList.map((x) => x.id).join(' ').substring(0, 120), now, { key: IND_ARRIVE_STALE_ALERT_KEY, ms: IND_ARRIVE_ALERT_MS });
  const drop = (staleSent && staleSent.ok ? stale : []).concat(found.map((x) => x.id), sent && sent.ok ? miss.map((x) => x.id) : []);
  if (drop.length) await stateCas(SB, H, IND_ARRIVE_KEY, (cur) => ({ value: JSON.stringify(parseList(cur).filter((x) => drop.indexOf(x.id) < 0)) }));
  return { found: found.length, missing: miss.length, unknown: unknown.length, stale: stale.length, how, alerted: !!(sent && sent.ok) };
}
