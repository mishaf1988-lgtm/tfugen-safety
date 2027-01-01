// How useful the proactive messages are (25/12/2026, Michael in the questionnaire on the assistants market review: "the
// assistant initiates and closes loops", "run, and ask only on what is sensitive"; assistant-market-2026-12.md, capability
// 3; the lesson of OpenAI's Pulse: a daily message nobody answers is noise). Two things, both read only until Michael taps:
// 1. Once a month, inside "what is really in use" (wa-morning usageStep): one line per kind of proactive message, how many
//    went out and how many Michael answered or tapped.
// 2. A kind that has a setting (the morning update, the list for tomorrow) and got no answer at all for PRO_DAYS days gets
//    ONE offer, "make it weekly?", with "do it" / "no". The offer is a msg_pref_ask question like the assistant's
//    (_msgpref.js): only Michael's tap on that very message changes the setting (wa-hook fastMsgPref). Nothing is turned
//    off by the server, and a "no" is not asked again for PRO_REOFFER_DAYS days.
// What counts: only the kinds of PRO_TYPES. Urgent and safety messages (an incident, a hazard, an expired item, a
// watchdog, a signature request, an answer to him) are in no kind, so they are never counted and never offered.
// "Answered" = within a day he tapped a button of that message or replied to it (owner_in ctx, kept from 25/12/2026 by
// wa-hook ownerInPayload), or put a reaction on it; or wrote anything within PRO_QUICK_MIN minutes after it (a reply
// typed without quoting). The last rule can count a message about something else: it only makes an offer rarer.
import { MSG_PREF_KEY, MSG_PREF_ASK_KEY, MSG_PREF_ASK_MS, MSG_DOW, MSG_PREF_URGENT, prefsOf, prefOf, msgPrefCheck } from './_msgpref.js';
import { stateCas } from './_cas.js';
import { sbFrom, sbHdr, sbKey } from './_shared.js';

export const PRO_KEY = 'pro_offer', PRO_DAYS = 28, PRO_MIN_SENT = 8, PRO_REOFFER_DAYS = 90, PRO_GAP_DAYS = 7, PRO_QUICK_MIN = 10, PRO_HOUR = 10, PRO_PAGE = 1000;
const DAY_MS = 864e5, TZ = 'Asia/Jerusalem';
// topic = the msg_prefs topic that can be made weekly (null = counted only: no setting, or weekly already)
export const PRO_TYPES = [
  { id: 'morning', name: '\u05e2\u05d3\u05db\u05d5\u05df \u05d1\u05d5\u05e7\u05e8', topic: 'morning' },
  { id: 'evening', name: '\u05e8\u05e9\u05d9\u05de\u05ea \u05de\u05d7\u05e8', topic: 'evening' },
  { id: 'week', name: '\u05e1\u05d9\u05db\u05d5\u05dd \u05e9\u05d1\u05d5\u05e2', topic: null },
  { id: 'mail', name: '\u05de\u05d9\u05d9\u05dc\u05d9\u05dd \u05e9\u05de\u05d7\u05db\u05d9\u05dd \u05dc\u05da', topic: null },
  { id: 'additions', name: '\u05d9\u05d5\u05de\u05df \u05d4\u05ea\u05d5\u05e1\u05e4\u05d5\u05ea', topic: null },
  { id: 'initiative', name: '\u05d9\u05d5\u05d6\u05de\u05d4 \u05d9\u05d5\u05de\u05d9\u05ea', topic: null },
];
export const PRO_EVENING_REF = /^promise:p-evening-\d{8}$/;
export const PRO_INIT_REF = /^promise:p-init-\d{8}$/;
const ilDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const ilHour = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms)));
const ilDow = (ms) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date(ms)));
const dmy = (ms) => { const d = ilDay(ms); return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); };
// Pure: the kind of one notifications_log row (event_type assistant), or null. Only a message that really went out on
// WhatsApp (not held, not failed) and is not an answer to a message of his.
export function proTypeOf(row) {
  const p = row && row.payload;
  if (!p || typeof p !== 'object' || row.channel !== 'whatsapp' || p.answers) return null;
  if (p.kind === 'morning') return 'morning';
  const ref = String(p.ref || '');
  if (PRO_EVENING_REF.test(ref)) return ilDow(Date.parse(row.ts)) === 4 ? 'week' : 'evening';
  if (ref === 'mail-triage') return 'mail';
  if (ref === 'additions') return 'additions';
  if (PRO_INIT_REF.test(ref)) return 'initiative';
  return null;
}
// Pure. outs = assistant rows, ins = owner_in rows, reacts = owner_react rows ({ts, payload}); the last `days` days.
// Returns { morning: {sent, answered}, ... } for every kind of PRO_TYPES.
export function proCount(outs, ins, reacts, nowMs, days) {
  const from = nowMs - (days || PRO_DAYS) * DAY_MS;
  const out = {};
  PRO_TYPES.forEach((t) => { out[t.id] = { sent: 0, answered: 0 }; });
  const t = (r) => Date.parse((r && r.ts) || '');
  // a line that starts with "[" is a drill or a test, as in usageCount
  const real = (Array.isArray(ins) ? ins : []).filter((r) => r && r.payload && !/^\s*\[/.test(String(r.payload.text || r.payload.title || '')) && Number.isFinite(t(r)));
  const rx = (Array.isArray(reacts) ? reacts : []).filter((r) => r && r.payload && r.payload.emoji && Number.isFinite(t(r)));
  for (const m of (Array.isArray(outs) ? outs : [])) {
    const kind = proTypeOf(m), at = t(m);
    if (!kind || !(at >= from && at <= nowMs)) continue;
    const id = String((m.payload && m.payload.wamid) || '');
    const within = (r, ms) => t(r) - at > 0 && t(r) - at <= ms;
    const hit = (id && real.some((r) => r.payload.ctx === id && within(r, DAY_MS))) || (id && rx.some((r) => r.payload.to === id && within(r, DAY_MS)))
      || real.some((r) => within(r, PRO_QUICK_MIN * 60000));
    out[kind].sent++;
    if (hit) out[kind].answered++;
  }
  return out;
}
// Pure: the lines for the monthly "what is really in use". since = when taps and replies began to be kept (ISO); younger
// than the window = said, so a low number is not read as "ignored".
export function proLines(stats, sinceIso, nowMs, days) {
  const rows = PRO_TYPES.filter((t) => stats && stats[t.id] && stats[t.id].sent > 0);
  if (!rows.length) return [];
  const since = Date.parse(sinceIso || '');
  const young = !Number.isFinite(since) || nowMs - since < (days || 30) * DAY_MS;
  return ['- \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05d9\u05d6\u05d5\u05de\u05d5\u05ea (\u05d9\u05e6\u05d0\u05d5 / \u05e8\u05d0\u05d9\u05ea\u05d9 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05d0\u05d5 \u05dc\u05d7\u05d9\u05e6\u05d4): ' + rows.map((t) => t.name + ' ' + stats[t.id].sent + ' / ' + stats[t.id].answered).join(', ')
    + (young ? ' (\u05dc\u05d7\u05d9\u05e6\u05d5\u05ea \u05d5\u05ea\u05e9\u05d5\u05d1\u05d5\u05ea \u05d1\u05e6\u05d9\u05d8\u05d5\u05d8 \u05e0\u05e1\u05e4\u05e8\u05d5\u05ea \u05de-' + (Number.isFinite(since) ? dmy(since) : dmy(nowMs)) + ')' : '')];
}
export function proState(raw) {
  let s = raw;
  if (typeof raw === 'string') { try { s = JSON.parse(raw); } catch (e) { s = null; } }
  s = s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  return { since: typeof s.since === 'string' && Number.isFinite(Date.parse(s.since)) ? s.since : null, day: typeof s.day === 'string' ? s.day : null,
    offered: s.offered && typeof s.offered === 'object' && !Array.isArray(s.offered) ? s.offered : {} };
}
// Pure: is the daily check due? A workday in Israel (Sunday to Thursday) at PRO_HOUR, once a day.
export function proOfferDue(nowMs, st) {
  const w = ilDow(nowMs);
  return w >= 0 && w <= 4 && ilHour(nowMs) === PRO_HOUR && proState(st).day !== ilDay(nowMs);
}
// Pure: the kind to offer now, or null. A kind with a setting, enough messages, not one answer, on as always today, not
// offered in the last PRO_REOFFER_DAYS days, no other offer in the last PRO_GAP_DAYS days, and a full window of kept taps.
export function proOfferPick(stats, st, prefs, nowMs) {
  const s = proState(st);
  if (!s.since || nowMs - Date.parse(s.since) < PRO_DAYS * DAY_MS) return null;
  const ago = (iso) => nowMs - Date.parse(iso || '');
  if (Object.keys(s.offered).some((k) => ago(s.offered[k]) < PRO_GAP_DAYS * DAY_MS)) return null;
  const t = PRO_TYPES.find((x) => x.topic && stats && stats[x.id] && stats[x.id].sent >= PRO_MIN_SENT && stats[x.id].answered === 0
    && !prefOf(prefs, x.topic, ilDay(nowMs)) && !(ago(s.offered[x.id]) < PRO_REOFFER_DAYS * DAY_MS));
  return t ? t.id : null;
}
export const PRO_WORDS = '\u05d4\u05e6\u05e2\u05ea \u05d4\u05e2\u05d5\u05d6\u05e8: 4 \u05e9\u05d1\u05d5\u05e2\u05d5\u05ea \u05d1\u05dc\u05d9 \u05ea\u05d2\u05d5\u05d1\u05d4';
// Pure: the question, and the setting his "do it" saves (the shape msgPrefCheck accepts).
export function proOffer(kind, stats, k, nowIso) {
  const t = PRO_TYPES.find((x) => x.id === kind && x.topic);
  if (!t || !/^[a-z0-9]{8}$/.test(String(k || ''))) return null;
  const text = t.name + ': \u05d1-4 \u05d4\u05e9\u05d1\u05d5\u05e2\u05d5\u05ea \u05d4\u05d0\u05d7\u05e8\u05d5\u05e0\u05d9\u05dd \u05d9\u05e6\u05d0\u05d5 ' + stats[kind].sent + ' \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea, \u05d5\u05dc\u05d0 \u05e8\u05d0\u05d9\u05ea\u05d9 \u05ea\u05e9\u05d5\u05d1\u05d4 \u05d0\u05d5 \u05dc\u05d7\u05d9\u05e6\u05d4 \u05e2\u05dc \u05d0\u05e3 \u05d0\u05d7\u05ea.\n\u05dc\u05d4\u05e4\u05d5\u05da \u05dc\u05e4\u05e2\u05dd \u05d1\u05e9\u05d1\u05d5\u05e2, \u05d1\u05d9\u05d5\u05dd ' + MSG_DOW[0] + '?\n'
    + MSG_PREF_URGENT + '\n"\u05d1\u05e6\u05e2" = \u05e4\u05e2\u05dd \u05d1\u05e9\u05d1\u05d5\u05e2, \u05e2\u05d3 \u05e9\u05ea\u05d2\u05d9\u05d3 \u05d0\u05d7\u05e8\u05ea. "\u05dc\u05d0" = \u05e0\u05e9\u05d0\u05e8 \u05db\u05dc \u05d9\u05d5\u05dd, \u05d5\u05dc\u05d0 \u05d0\u05e9\u05d0\u05dc \u05e9\u05d5\u05d1 ' + PRO_REOFFER_DAYS + ' \u05d9\u05d5\u05dd.';
  return { text, ref: 'msgpref:' + k, choices: ['\u05d1\u05e6\u05e2', '\u05dc\u05d0'], pending: { k, at: nowIso, topics: [t.topic], mode: 'weekly', until: null, dow: 0, words: PRO_WORDS } };
}
const sbH = (env, extra) => { const k = sbKey(env); return sbHdr(k, extra); };
// The three reads of the last `days` days. null = a read failed; partial = a full page (PostgREST caps a response in
// silence), so the count is not the whole picture and nothing is offered from it.
export async function proRead(env, nowMs, days, deps) {
  const d = Object.assign({ fetch: (u, i) => fetch(u, i) }, deps || {});
  const SB = sbFrom(env), since = encodeURIComponent(new Date(nowMs - days * DAY_MS).toISOString());
  const get = async (q) => { const r = await d.fetch(SB + '/rest/v1/notifications_log?' + q + '&ts=gte.' + since + '&order=ts.desc&limit=' + PRO_PAGE, { headers: sbH(env), signal: AbortSignal.timeout(15000) }).catch(() => null); if (!r || !r.ok) return null; const j = await r.json().catch(() => null); return Array.isArray(j) ? j : null; };
  const [outs, ins, reacts] = await Promise.all([
    // every message that went out and answers no message of his (about 170 a month); the kind is picked here, by proTypeOf
    get('select=ts,channel,payload&event_type=eq.assistant&channel=eq.whatsapp&payload->>answers=is.null'),
    get('select=ts,payload&event_type=eq.owner_in'),
    get('select=ts,payload&event_type=eq.owner_react')]);
  if (!outs || !ins || !reacts) return null;
  return { outs, ins, reacts, partial: outs.length >= PRO_PAGE || ins.length >= PRO_PAGE || reacts.length >= PRO_PAGE };
}
// For the monthly message (wa-morning usageStep): the lines, or [] when nothing can be said. Never throws.
export async function proMonthLines(env, nowMs, deps) {
  try {
    const d = Object.assign({ fetch: (u, i) => fetch(u, i) }, deps || {});
    const got = await proRead(env, nowMs, 30, d);
    if (!got || got.partial) return [];
    const r = await d.fetch(sbFrom(env) + '/rest/v1/server_state?select=value&key=eq.' + PRO_KEY, { headers: sbH(env), signal: AbortSignal.timeout(15000) }).catch(() => null);
    const rows = r && r.ok ? await r.json().catch(() => null) : null;
    return proLines(proCount(got.outs, got.ins, got.reacts, nowMs, 30), proState(Array.isArray(rows) && rows[0] ? rows[0].value : null).since, nowMs, 30);
  } catch (e) { return []; }
}
// One tick (wa-morning watch, part 3). deps: { say } = _ctrok.js ctrSay (sends with buttons and logs the row with its ref,
// so his tap finds the question); { fetch } in tests. Sends at most one offer, and only after the whole check passed.
export async function proOfferStep(env, nowMs, deps) {
  const now = nowMs || Date.now();
  const d = Object.assign({ fetch: (u, i) => fetch(u, i) }, deps || {});
  if (typeof d.say !== 'function') return { error: 'no say' };
  const w = ilDow(now);
  if (!(w >= 0 && w <= 4) || ilHour(now) !== PRO_HOUR) return null;
  const SB = sbFrom(env), H = sbH(env, { 'Content-Type': 'application/json' });
  const r = await d.fetch(SB + '/rest/v1/server_state?select=key,value&key=in.(' + [PRO_KEY, MSG_PREF_KEY, MSG_PREF_ASK_KEY].join(',') + ')', { headers: sbH(env), signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r || !r.ok) return { error: 'read ' + (r && r.status) };
  const rows = await r.json().catch(() => null);
  if (!Array.isArray(rows)) return { error: 'read' };
  const v = (k) => (rows.find((x) => x && x.key === k) || {}).value;
  const st = proState(v(PRO_KEY));
  if (!proOfferDue(now, st)) return null;
  // the day is marked first (and "since" on the first run), so a failure below is not tried again every 5 minutes
  const nowIso = new Date(now).toISOString(), today = ilDay(now);
  let mine = false;
  const mark = await stateCas(SB, H, PRO_KEY, (cur) => { const c = proState(cur); if (c.day === today) return { write: false }; mine = true; return { value: JSON.stringify({ since: c.since || nowIso, day: today, offered: c.offered }) }; }, () => AbortSignal.timeout(15000)).catch(() => null);
  if (!mine || !mark || !mark.written) return null;
  if (!st.since) return { started: true };
  const got = await proRead(env, now, PRO_DAYS, d);
  if (!got) return { error: 'log read' };
  if (got.partial) return { partial: true };
  const stats = proCount(got.outs, got.ins, got.reacts, now, PRO_DAYS);
  const kind = proOfferPick(stats, st, prefsOf(v(MSG_PREF_KEY)), now);
  if (!kind) return { none: true };
  // one question at a time: a setting question of his own still waiting for his tap is not replaced
  let ask = null; try { ask = JSON.parse(v(MSG_PREF_ASK_KEY) || 'null'); } catch (e) { ask = null; }
  if (ask && now - Date.parse(ask.at || '') < MSG_PREF_ASK_MS) return { busy: true };
  const k = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
  const o = proOffer(kind, stats, k, nowIso);
  if (!o || msgPrefCheck(o.pending, today).error) return { error: 'offer' };
  const s = await d.say(env, o.text, o.ref, o.choices);
  if (!s || !s.ok || s.held) return { kind, sent: false, error: (s && s.error) || (s && s.held ? 'held' : 'send') };
  // written after the question went out, like msg_pref_ask in routine-db
  // compare-and-swap: a setting question of his own saved while this ran is not overwritten (then this offer has no
  // pending question, his tap on it answers "no longer waiting", and it is offered again only after PRO_REOFFER_DAYS)
  const pw = await stateCas(SB, H, MSG_PREF_ASK_KEY, (cur) => {
    let c = null; try { c = JSON.parse(cur || 'null'); } catch (e) { c = null; }
    if (c && c.k !== k && now - Date.parse(c.at || '') < MSG_PREF_ASK_MS) return { write: false };
    return { value: JSON.stringify(o.pending) };
  }, () => AbortSignal.timeout(15000)).catch(() => null);
  const ow = await stateCas(SB, H, PRO_KEY, (cur) => { const c = proState(cur); return { value: JSON.stringify({ since: c.since || nowIso, day: today, offered: Object.assign({}, c.offered, { [kind]: nowIso }) }) }; }, () => AbortSignal.timeout(15000)).catch(() => null);
  return Object.assign({ kind, sent: true }, pw && pw.written ? {} : { pendingError: true }, ow && ow.written ? {} : { offeredError: true });
}
