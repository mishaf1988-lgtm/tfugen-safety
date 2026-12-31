// How useful the proactive messages are (25/12/2026, functions/_proactive.js): a monthly line per kind (sent / answered or
// tapped), and ONE offer "make it weekly?" for a kind nobody answered for 4 weeks. The server never changes the setting:
// the offer is a msg_pref_ask question, and only Michael's tap saves it (wa-hook fastMsgPref).
import { PRO_KEY, PRO_DAYS, PRO_MIN_SENT, PRO_REOFFER_DAYS, PRO_QUICK_MIN, PRO_HOUR, PRO_TYPES, PRO_EVENING_REF, PRO_WORDS,
  proTypeOf, proCount, proLines, proState, proOfferDue, proOfferPick, proOffer, proMonthLines, proOfferStep } from './_build/_proactive.mjs';
import { MSG_PREF_KEY, MSG_PREF_ASK_KEY, MSG_TOPICS, msgPrefCheck, msgPrefApply, prefAllows, msgPrefRefOf } from './_build/_msgpref.mjs';
import { ownerInPayload, fastMsgPref } from './_build/wa-hook.mjs';
import { usageText } from './_build/wa-morning.mjs';
import { stateMock } from './lib/state-mock.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { internalPath } from './lib/internal.mjs'; // INTERNAL_DIR (25/12/2026)
import { pinClock } from './lib/pin-clock.mjs';
pinClock('2027-01-27T08:30:00Z'); // the day the fixtures were written for
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DAY = 864e5;
// Wednesday 27/01/2027 08:30 UTC = 10:30 in Israel (winter, UTC+2): a workday, the hour of the check
const NOW = Date.parse('2027-01-27T08:30:00Z');
const iso = (ms) => new Date(ms).toISOString();
// a morning update d days ago at 05:45 UTC (07:45 Israel)
const morningAt = (d) => Date.parse('2027-01-27T05:45:00Z') - d * DAY;
const out = (ms, payload, channel) => ({ ts: iso(ms), channel: channel || 'whatsapp', payload });
const morning = (d, id) => out(morningAt(d), { kind: 'morning', wamid: id || 'wamid.M' + d, title: 'x' });
const evening = (d, id) => { const ms = Date.parse('2027-01-27T13:02:00Z') - d * DAY; return out(ms, { ref: 'promise:p-evening-' + iso(ms).slice(0, 10).replace(/-/g, ''), wamid: id || 'wamid.E' + d, answers: null }); };
const inMsg = (ms, p) => ({ ts: iso(ms), payload: Object.assign({ text: 'ok', title: 'ok', wamid: 'in' + ms, choice: null }, p || {}) });

console.log('\n1. the kind of a message');
check('the morning update by its kind', proTypeOf(morning(1)) === 'morning');
check('the list for tomorrow by its ref; on Thursday it is the weekly summary', proTypeOf(evening(1)) === 'evening' && proTypeOf(evening(6)) === 'week', [proTypeOf(evening(1)), proTypeOf(evening(6)), new Date(Date.parse(evening(6).ts)).getUTCDay()]);
check('the mail scan and the additions log by their refs', proTypeOf(out(NOW, { ref: 'mail-triage' })) === 'mail' && proTypeOf(out(NOW, { ref: 'additions' })) === 'additions');
check('pairs: 3 real refs that are the evening list', ['promise:p-evening-20261224', 'promise:p-evening-20270103', 'promise:p-evening-20261201'].every((r) => PRO_EVENING_REF.test(r)));
check('pairs: 3 real refs that are not', !['promise:p-iso-20261220', 'promise:p-20261224101500-ab12', 'promise:p-evening-2026122'].some((r) => PRO_EVENING_REF.test(r)));
check('an answer to his own message is not proactive', proTypeOf(out(NOW, { kind: 'morning', answers: 'wamid.X' })) === null);
check('a held or failed message did not go out', proTypeOf(morning(1, 'a').payload && out(NOW, { kind: 'morning' }, 'held')) === null && proTypeOf(out(NOW, { kind: 'morning' }, 'whatsapp_error')) === null);
check('urgent and safety messages are in no kind (never counted, never offered)', ['near_miss nm-1', 'tour_hazard th-1', 'sign:abc12345', 'ctr-board', 'del:abc12345', 'dev dev-2026', 'none', ''].every((r) => proTypeOf(out(NOW, { ref: r })) === null));
check('only the morning update and the list for tomorrow can be offered, and both are topics of msg_prefs', JSON.stringify(PRO_TYPES.filter((t) => t.topic).map((t) => t.topic)) === '["morning","evening"]' && PRO_TYPES.filter((t) => t.topic).every((t) => MSG_TOPICS.indexOf(t.topic) >= 0));

console.log('\n2. sent and answered');
const outs = Array.from({ length: 10 }, (_, i) => morning(i + 1)).concat(Array.from({ length: 10 }, (_, i) => evening(i + 1)));
let c = proCount(outs, [], [], NOW, PRO_DAYS);
check('nothing answered', c.morning.sent === 10 && c.morning.answered === 0 && c.evening.sent + c.week.sent === 10 && c.evening.answered === 0, c);
c = proCount(outs, [inMsg(morningAt(3) + 5 * 3600e3, { ctx: 'wamid.M3', choice: 1 })], [], NOW, PRO_DAYS);
check('a tap on its button (ctx) within a day counts, hours later', c.morning.answered === 1, c);
c = proCount(outs, [inMsg(morningAt(3) + 25 * 3600e3, { ctx: 'wamid.M3' })], [], NOW, PRO_DAYS);
check('a tap after more than a day does not', c.morning.answered === 0, c);
c = proCount(outs, [], [{ ts: iso(morningAt(2) + 3600e3), payload: { emoji: '\ud83d\udc4d', to: 'wamid.M2' } }, { ts: iso(morningAt(4) + 3600e3), payload: { emoji: '', to: 'wamid.M4' } }], NOW, PRO_DAYS);
check('a reaction counts; a removed reaction does not', c.morning.answered === 1, c);
c = proCount(outs, [inMsg(morningAt(5) + (PRO_QUICK_MIN - 1) * 60000), inMsg(morningAt(6) + (PRO_QUICK_MIN + 5) * 60000)], [], NOW, PRO_DAYS);
check('anything he wrote within ' + PRO_QUICK_MIN + ' minutes counts; later, without a quote, does not', c.morning.answered === 1, c);
c = proCount(outs, [inMsg(morningAt(5) + 60000, { text: '[drill] x', title: '[drill] x' }), inMsg(morningAt(5) - 60000)], [], NOW, PRO_DAYS);
check('a drill line and a message from before do not count', c.morning.answered === 0, c);
c = proCount([morning(40), morning(1)], [], [], NOW, PRO_DAYS);
check('a message older than the window is not counted', c.morning.sent === 1, c);
c = proCount([morning(1, '')], [inMsg(morningAt(1) + 3600e3, { ctx: '' })], [], NOW, PRO_DAYS);
check('a message with no id is not matched to a tap with no id', c.morning.sent === 1 && c.morning.answered === 0, c);

console.log('\n3. the monthly lines');
const stats = proCount(outs, [inMsg(morningAt(3) + 60000, { ctx: 'wamid.M3' })], [], NOW, 30);
let L = proLines(stats, iso(NOW - 60 * DAY), NOW, 30);
check('one line, the kinds that went out, sent / answered', L.length === 1 && /\u05e2\u05d3\u05db\u05d5\u05df \u05d1\u05d5\u05e7\u05e8 10 \/ 1/.test(L[0]) && !/\u05de\u05d9\u05d9\u05dc\u05d9\u05dd/.test(L[0]), L);
L = proLines(stats, iso(NOW - 5 * DAY), NOW, 30);
check('taps kept for less than the window = the day they began is said (DD/MM/YYYY)', /22\/01\/2027/.test(L[0]), L);
check('nothing went out = no line', proLines(proCount([], [], [], NOW, 30), null, NOW, 30).length === 0);
const c0 = { msgs: 3, voice: 0, files: 0, taps: 0, cmds: {}, app: {}, cmdsOff: [], appOff: [] };
const ut = usageText(c0, null, [{ t: 'check one' }], '2027-01', L);
check('usageText carries the line before the checks; without it the text is as it was', ut.indexOf(L[0]) > 0 && ut.indexOf(L[0]) < ut.indexOf('check one') && usageText(c0, null, [], '2027-01') === usageText(c0, null, [], '2027-01', []));
check('keyboard characters only', !/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u200b-\u200f\u202a-\u202e]/.test(L[0]));

console.log('\n4. when an offer is made');
const full = { since: iso(NOW - 40 * DAY), day: null, offered: {} };
const none = proCount(outs, [], [], NOW, PRO_DAYS);
check('the check is due on a workday at ' + PRO_HOUR + ':xx Israel, once a day', proOfferDue(NOW, full) && !proOfferDue(NOW, { day: '2027-01-27' }) && !proOfferDue(NOW + 2 * 3600e3, full));
check('not on Friday and not on Saturday (Israel)', !proOfferDue(Date.parse('2027-01-29T08:30:00Z'), full) && !proOfferDue(Date.parse('2027-01-30T08:30:00Z'), full) && proOfferDue(Date.parse('2027-01-31T08:30:00Z'), full));
check('summer time: 10:xx Israel is 07:xx UTC', proOfferDue(Date.parse('2027-06-16T07:30:00Z'), full) && !proOfferDue(Date.parse('2027-06-16T08:30:00Z'), full));
check('4 weeks, enough messages, not one answer = the morning update first', proOfferPick(none, full, {}, NOW) === 'morning', none);
check('one answer in 4 weeks = no offer', proOfferPick(proCount(outs.filter((o) => o.payload.kind === 'morning'), [inMsg(morningAt(9) + 60000)], [], NOW, PRO_DAYS), full, {}, NOW) === null);
check('fewer than ' + PRO_MIN_SENT + ' messages = no offer', proOfferPick(proCount(outs.slice(0, PRO_MIN_SENT - 1), [], [], NOW, PRO_DAYS), full, {}, NOW) === null);
check('taps kept for less than 4 weeks = no offer yet', proOfferPick(none, { since: iso(NOW - 27 * DAY), offered: {} }, {}, NOW) === null && proOfferPick(none, { offered: {} }, {}, NOW) === null);
check('already weekly or off by his own setting = not offered', proOfferPick(none, full, { morning: { mode: 'weekly', dow: 0 }, evening: { mode: 'off' } }, NOW) === null);
check('offered and refused: not again for ' + PRO_REOFFER_DAYS + ' days, and the other kind only a week later', proOfferPick(none, { since: full.since, offered: { morning: iso(NOW - 3 * DAY) } }, {}, NOW) === null
  && proOfferPick(none, { since: full.since, offered: { morning: iso(NOW - 10 * DAY) } }, {}, NOW) === 'evening' && proOfferPick(none, { since: full.since, offered: { morning: iso(NOW - 91 * DAY), evening: iso(NOW - 20 * DAY) } }, {}, NOW) === 'morning');
check('the weekly summary, the mail scan and the additions log are never offered', proOfferPick({ morning: { sent: 0, answered: 0 }, evening: { sent: 0, answered: 0 }, week: { sent: 20, answered: 0 }, mail: { sent: 20, answered: 0 }, additions: { sent: 20, answered: 0 } }, full, {}, NOW) === null);
check('a broken state never offers', proOfferPick(none, 'not json', {}, NOW) === null && proState('[1]').since === null);

console.log('\n5. the offer is a msg_pref_ask question: only his tap saves');
const o = proOffer('morning', none, 'abcd1234', iso(NOW));
check('the text: the kind, the count, weekly on Sunday, urgent stays, what each button does', o && /\u05e2\u05d3\u05db\u05d5\u05df \u05d1\u05d5\u05e7\u05e8/.test(o.text) && /10 /.test(o.text) && /\u05e8\u05d0\u05e9\u05d5\u05df/.test(o.text) && /\u05d3\u05d7\u05d5\u05e3/.test(o.text) && /"\u05d1\u05e6\u05e2"/.test(o.text) && /"\u05dc\u05d0"/.test(o.text), o && o.text);
check('buttons "do it" / "no" and the ref the tap is found by', o && JSON.stringify(o.choices) === JSON.stringify(['\u05d1\u05e6\u05e2', '\u05dc\u05d0']) && msgPrefRefOf('', { ref: o.ref }) === 'abcd1234');
const chk = msgPrefCheck(o.pending, '2027-01-27');
check('the pending setting is one msgPrefCheck accepts: weekly, Sunday, until he says otherwise', !chk.error && chk.mode === 'weekly' && chk.dow === 0 && chk.until === null && JSON.stringify(chk.topics) === '["morning"]', chk);
const applied = msgPrefApply({}, chk, iso(NOW));
check('applied: the morning update goes out on Sunday only; the words say it was the assistant\'s offer', prefAllows(applied, 'morning', '2027-01-31', 0) && !prefAllows(applied, 'morning', '2027-02-01', 1) && applied.morning.words === PRO_WORDS, applied);
check('no offer for a kind without a setting, and none with a broken id', proOffer('week', none, 'abcd1234', iso(NOW)) === null && proOffer('morning', none, 'x', iso(NOW)) === null);
check('keyboard characters only, no op name, within one message', !/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u200b-\u200f]/.test(o.text) && !/[a-z]+_[a-z]+/.test(o.text) && o.text.length < 500, o.text.length);

console.log('\n6. the step: one offer, written only after it went out; nothing is changed by the server');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
const mk = (state, logs) => {
  const st = Object.assign({}, state), writes = [], said = [];
  const f = async (u, init) => {
    u = String(u); const method = (init && init.method) || 'GET';
    const J = (v, s) => new Response(JSON.stringify(v), { status: s || 200, headers: { 'content-type': 'application/json' } });
    if (u.indexOf('/rest/v1/notifications_log') > 0) {
      if (logs.fail) return J({}, 500);
      return J(u.indexOf('event_type=eq.assistant') > 0 ? logs.outs : u.indexOf('event_type=eq.owner_in') > 0 ? (logs.ins || []) : (logs.reacts || []));
    }
    if (u.indexOf('/rest/v1/server_state') > 0) {
      if (method === 'GET') {
        const m = /key=in\.\(([^)]*)\)/.exec(u), one = /key=eq\.([a-z_]+)/.exec(u);
        const keys = m ? m[1].split(',') : one ? [one[1]] : [];
        return J(keys.filter((k) => st[k] !== undefined).map((k) => ({ key: k, value: st[k], updated_at: '2027-01-01T00:00:00.000Z' })));
      }
      if (method === 'DELETE') { const dk = (/key=eq\.([a-z_]+)/.exec(u) || [])[1]; delete st[dk]; writes.push([dk, method]); return J([]); }
      const b = JSON.parse(init.body); const row = Array.isArray(b) ? b[0] : b;
      const key = row.key || (/key=eq\.([a-z_]+)/.exec(u) || [])[1];
      st[key] = row.value; writes.push([key, method]);
      return J([{ key }]);
    }
    return J([]);
  };
  globalThis.fetch = f;
  return { st, writes, said, deps: { fetch: f, say: async (env, text, ref, choices) => { said.push({ text, ref, choices }); return logs.say || { ok: true }; } } };
};
let w = mk({}, { outs });
let r = await proOfferStep(ENV, NOW, w.deps);
check('the first run only notes since when taps are kept; nothing is sent', r && r.started && w.said.length === 0 && proState(w.st[PRO_KEY]).since === iso(NOW) && proState(w.st[PRO_KEY]).day === '2027-01-27', [r, w.st]);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs });
r = await proOfferStep(ENV, NOW, w.deps);
const pend = JSON.parse(w.st[MSG_PREF_ASK_KEY] || 'null');
check('4 quiet weeks: ONE offer goes out, for the morning update', r && r.sent && r.kind === 'morning' && w.said.length === 1 && /^msgpref:[a-z0-9]{8}$/.test(w.said[0].ref), [r, w.said.length]);
check('the question waits for his tap in msg_pref_ask, and msg_prefs is not touched', pend && 'msgpref:' + pend.k === w.said[0].ref && pend.mode === 'weekly' && w.st[MSG_PREF_KEY] === undefined && w.writes.every((x) => x[0] !== MSG_PREF_KEY), [pend, w.writes]);
check('the offer is remembered, so it is not made again', !!proState(w.st[PRO_KEY]).offered.morning);
r = await proOfferStep(ENV, NOW + 60000, w.deps);
check('the same day again = nothing', r === null && w.said.length === 1, r);
// his tap "do it" on that very question: the real handler of wa-hook saves the setting
let ans = await fastMsgPref(ENV, { id: pend.k, yes: true });
check('his "do it" (wa-hook fastMsgPref) saves weekly on Sunday', typeof ans === 'string' && JSON.parse(w.st[MSG_PREF_KEY]).morning.mode === 'weekly' && JSON.parse(w.st[MSG_PREF_KEY]).morning.dow === 0, [ans, w.st[MSG_PREF_KEY]]);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs });
await proOfferStep(ENV, NOW, w.deps);
ans = await fastMsgPref(ENV, { id: JSON.parse(w.st[MSG_PREF_ASK_KEY]).k, yes: false });
check('his "no" changes nothing', typeof ans === 'string' && w.st[MSG_PREF_KEY] === undefined, [ans, w.st[MSG_PREF_KEY]]);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs, ins: [inMsg(morningAt(2) + 60000)] });
r = await proOfferStep(ENV, NOW, w.deps);
const r2 = await (async () => { const x = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs: outs.filter((q) => q.payload.kind === 'morning'), ins: [inMsg(morningAt(2) + 60000)] }); return [await proOfferStep(ENV, NOW, x.deps), x.said.length]; })();
check('one answer in the window = no offer for that kind', r2[0] && r2[0].none && r2[1] === 0, r2);
w = mk({ [PRO_KEY]: JSON.stringify(full), [MSG_PREF_ASK_KEY]: JSON.stringify({ k: 'zzzz9999', at: iso(NOW - 3600e3), topics: ['evening'], mode: 'off', words: 'his own' }) }, { outs });
r = await proOfferStep(ENV, NOW, w.deps);
check('a setting question of his own still waiting is not replaced', r && r.busy && w.said.length === 0 && JSON.parse(w.st[MSG_PREF_ASK_KEY]).k === 'zzzz9999', r);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs });
{ const say0 = w.deps.say, st = w.st;
  w.deps.say = async (...a) => { const x = await say0(...a); st[MSG_PREF_ASK_KEY] = JSON.stringify({ k: 'mine0001', at: iso(NOW), topics: ['evening'], mode: 'off', words: 'his own' }); return x; };
  r = await proOfferStep(ENV, NOW, w.deps);
  check('a question of his own saved while the offer went out is not overwritten (compare-and-swap)', r && r.sent && r.pendingError === true && JSON.parse(w.st[MSG_PREF_ASK_KEY]).k === 'mine0001', [r, w.st[MSG_PREF_ASK_KEY]]); }
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs, say: { ok: false, error: 'meta 500' } });
r = await proOfferStep(ENV, NOW, w.deps);
check('a send that failed (or was held) leaves no question and no "offered" mark', r && r.sent === false && w.st[MSG_PREF_ASK_KEY] === undefined && !proState(w.st[PRO_KEY]).offered.morning, [r, w.st]);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs, fail: true });
r = await proOfferStep(ENV, NOW, w.deps);
check('the log could not be read = no offer (never "nobody answered")', r && r.error && w.said.length === 0, r);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs: outs.concat(Array.from({ length: 1000 }, () => out(NOW - DAY, { ref: 'none' }))) });
r = await proOfferStep(ENV, NOW, w.deps);
check('a full page (a partial count) = no offer', r && r.partial && w.said.length === 0, r);
w = mk({ [PRO_KEY]: JSON.stringify(full) }, { outs });
r = await proOfferStep(ENV, Date.parse('2027-01-29T08:30:00Z'), w.deps);
check('Friday = nothing is read and nothing is sent', r === null && w.said.length === 0 && w.writes.length === 0, r);
w = mk({ [PRO_KEY]: JSON.stringify({ since: iso(NOW - 60 * DAY) }) }, { outs: outs.slice(0, 3), ins: [inMsg(morningAt(1) + 60000, { ctx: 'wamid.M1' })] });
L = await proMonthLines(ENV, NOW, w.deps);
check('proMonthLines: the line from the log; a failed read = no line, never a throw', L.length === 1 && /3 \/ 1/.test(L[0]) && (await proMonthLines(ENV, NOW, mk({}, { outs, fail: true }).deps)).length === 0, L);

// security review 25/12/2026: taking out `c.day === today` (the guard inside the compare-and-swap) failed no test.
// Four runs of the clock in the same second, against the versioned mock of server_state: one question to Michael.
{
  const db = stateMock({ [PRO_KEY]: JSON.stringify(full) }), said = [];
  w = mk({}, { outs });
  const f = async (u, init) => (String(u).indexOf('/rest/v1/server_state') > 0 ? db.handle(u, init) : w.deps.fetch(u, init));
  globalThis.fetch = f;
  const say = async (env, text, ref) => { said.push(ref); await new Promise((res) => setTimeout(res, 5)); return { ok: true }; };
  const rs = await Promise.all([1, 2, 3, 4].map(() => proOfferStep(ENV, NOW, { fetch: f, say })));
  check('4 runs at the same moment = ONE offer', said.length === 1 && rs.filter((x) => x && x.sent).length === 1 && rs.filter((x) => x === null).length === 3, [said.length, rs]);
  check('...and the one question that waits is the one that went out', 'msgpref:' + JSON.parse(db.state[MSG_PREF_ASK_KEY]).k === said[0] && proState(db.state[PRO_KEY]).day === '2027-01-27');
}
// security review 25/12/2026: "you did not answer" can be untrue (an answer in /chat, or typed with no quote after
// PRO_QUICK_MIN, is not counted), so the texts say what the server saw
check('the offer says "I saw no answer", never "you did not answer"', /לא ראיתי תשובה או לחיצה על אף אחת/.test(proOffer('morning', { morning: { sent: 9, answered: 0 } }, 'abcd1234', iso(NOW)).text) && !/ענית/.test(proOffer('morning', { morning: { sent: 9, answered: 0 } }, 'abcd1234', iso(NOW)).text));
check('the monthly line says "I saw an answer or a tap", never "you answered"', /יצאו \/ ראיתי תשובה או לחיצה/.test(proLines({ morning: { sent: 3, answered: 1 } }, iso(NOW - 60 * DAY), NOW, 30)[0]) && !/ענית/.test(proLines({ morning: { sent: 3, answered: 1 } }, iso(NOW - 60 * DAY), NOW, 30)[0]));

console.log('\n7. the tap is kept, and the wiring');
check('owner_in keeps the id of the message a tap or a reply is on (ctx), and nothing when there is none', ownerInPayload({ id: 'w1', text: '1', choice: 1, context: 'wamid.M3' }).ctx === 'wamid.M3' && !('ctx' in ownerInPayload({ id: 'w2', text: 'hi', context: '' })));
const wm = fs.readFileSync(path.join(ROOT, 'functions/api/wa-morning.js'), 'utf8');
check('the watch runs the check in part 3 with ctrSay (buttons, and a log row with the ref)', /inPart\(part, 3\) \? proOfferStep\(env, now\.getTime\(\), \{ say: ctrSay \}\)/.test(wm));
check('the monthly message asks for the lines', /usageText\(c, st, checks, ym, await proMonthLines\(env, now\.getTime\(\)\)\)/.test(wm));
check('no raw Hebrew in the module (CLAUDE.md rule 1)', !/[\u0590-\u05ff]/.test(fs.readFileSync(path.join(ROOT, 'functions/_proactive.js'), 'utf8')));
const topic = fs.readFileSync(internalPath('project-files/wa-topics/msgprefs.md'), 'utf8');
check('the assistant\'s instructions tell it about the offer', /\u05dc\u05d4\u05e4\u05d5\u05da \u05dc\u05e4\u05e2\u05dd \u05d1\u05e9\u05d1\u05d5\u05e2/.test(topic) && /_proactive\.js/.test(topic));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
