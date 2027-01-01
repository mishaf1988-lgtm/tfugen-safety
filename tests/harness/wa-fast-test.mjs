// The server's fast lane (20/10/2026, Michael in the questionnaire: "do it: a fast lane in the server").
// A number 1-4 that answers a hazard alert, and "what is urgent" / "expiries", are answered by wa-hook
// itself by rules; everything else, and anything unclear, still goes to the assistant.
import { talkPubAskText } from './_build/routine-db.mjs';
import { stateMock } from './lib/state-mock.mjs';
import * as WH from './_build/wa-hook.mjs';
import { fastWorksCond, WORKS_COND_GONE, CAL_INVITE_GONE, fastCalMove, fastTalkPub, askPassing, CAL_MOVE_GONE, CAL_MOVE_NO, TALK_PUB_GONE, TALK_PUB_NO, TALK_PUB_ALREADY, TALK_PUB_UNSURE, ASK_BUSY } from './_build/wa-hook.mjs';
import { fastHazard, failText, FAIL_TEXT, LIMIT_TEXT, ownerInPayload, recentLine, RECENT_MAX, accountCmdOf, fastRoute, hazardRef, fastHazardText, FAST_BRIEF, FAST_MEET, rateOf, ownAnswer, rateAdd, RATE_MAX, joinCandidates, joinedLine, hasNewer, JOIN_MS, fireText, runFast, fastTourClose, fastCtrInstr, CTR_INSTR_DONE, CTR_INSTR_NO, CTR_INSTR_GONE, CTR_INSTR_MOVED, TOUR_CLOSE_GONE, fastDel, DEL_NO, DEL_GONE, fastUndo, UNDO_NO, UNDO_GONE, fastDtrash, DTRASH_NO, DTRASH_GONE, DTRASH_ASKED, DTRASH_ALREADY, rateNote, calInviteManyText, calMovedManyText } from './_build/wa-hook.mjs';
import { HAZARD_OPTIONS, hazardAsk, assistantFire, pickFire, accountOf, fireUrlOf, fastModel, fastFire, ASSISTANT_FAST_TRIGGER } from './_build/_wa.mjs';
import { rateAgain } from './_build/chat.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const ALERT = 'trustee_hazard | X - leak | id r9 | 2026-10-20';
const alertText = hazardAsk('מפגע חדש', 'ליקוי', 'מחסן', 'נזילה', false);
const prevAlert = { text: alertText, ref: 'trustee_hazard r9' };
const m = (text, choice) => ({ text, choice: choice || null });

console.log('\n1. hazard choices');
check('"2" in reply to the alert = hazard choice 2', JSON.stringify(fastRoute(m('2'), ALERT, null)) === JSON.stringify({ kind: 'hazard', src: 'trustee_hazard', id: 'r9', choice: 2 }));
check('a tap on the list ("3. סודר במקום", choice 3) = choice 3', fastRoute(m('3. סודר במקום', 3), ALERT, null).choice === 3);
check('"2" with no reply, right after the alert = choice 2 on that hazard', fastRoute(m('2'), '', prevAlert).id === 'r9');
check('"2" after another question under a hazard ref (not the alert) = to the assistant', fastRoute(m('2'), '', { text: 'מה לעשות?\n1. רכז המסמכים\n2. רכז הדוחות', ref: 'trustee_hazard r9' }) === null);
check('"5" = to the assistant (no such option)', fastRoute(m('5'), ALERT, null) === null);
check('"2 אבל קודם תבדוק עם שלומי מה קרה שם אתמול בערב" (long) = to the assistant', fastRoute(m('2 אבל קודם תבדוק עם שלומי מה קרה שם אתמול בערב'), ALERT, null) === null);
check('"2" in reply to some other message = not a hazard', fastRoute(m('2'), 'assistant | something | 2026', prevAlert) === null);
check('near miss alerts too', hazardRef('near_miss | y | id n1 | t', null).src === 'near_miss');
check('the answer names the choice; choice 1 says Michael routes it', /אני מטפל\.$/.test(fastHazardText(2, true)) && /מנהל המחלקה אתה עושה/.test(fastHazardText(1, true)) && /כבר היה רשום/.test(fastHazardText(3, false)));

console.log('\n2. the brief');
['מה דחוף?', 'דחוף', 'תפוגות', '1. מה דחוף', '3. תפוגות', 'מה פג'].forEach((w) => check('"' + w + '" = the brief', fastRoute(m(w), '', null) && fastRoute(m(w), '', null).kind === 'brief'));
['מה המצב?', '2. מה מחכה לי', 'תעביר לרכז המסמכים', 'בצע', 'כן'].forEach((w) => check('"' + w + '" = to the assistant', fastRoute(m(w), '', null) === null));
check('the four hazard options are what the alert lists', HAZARD_OPTIONS.every((o) => alertText.indexOf(o) >= 0));
console.log('\n2b. the meeting (11/12/2026)');
['ישיבה', 'ישיבה?', 'פתח ישיבה', 'תפתח ישיבה', 'ישיבת סוכנים', 'ישיבת הסוכנים עכשיו'].forEach((w) => check('"' + w + '" = the meeting', (fastRoute(m(w), '', null) || {}).kind === 'meet'));
['בישיבה אמרת שיש 3 פגים', 'תזמן ישיבה עם רפי', 'ישיבה מחר ב-10', 'ישיבות'].forEach((w) => check('"' + w + '" goes to the assistant', fastRoute(m(w), '', null) === null || (fastRoute(m(w), '', null) || {}).kind !== 'meet'));
check('the meeting words are a closed list', FAST_MEET.test('ישיבה') && !FAST_MEET.test('לא ישיבה'));
check('the brief words are a closed list', FAST_BRIEF.test('דחוף') && !FAST_BRIEF.test('לא דחוף'));
check('the brief, in his words too (26/10/2026): "יש משהו דחוף", "מה דחוף היום", "מה פג עכשיו"; still not a longer or different question', FAST_BRIEF.test('יש משהו דחוף') && FAST_BRIEF.test('מה דחוף היום') && FAST_BRIEF.test('מה פג עכשיו') && !FAST_BRIEF.test('מה דחוף בנושא הגז') && !FAST_BRIEF.test('אילו תפוגות יש לנו בחודש הקרוב'));

console.log('\n3. which Routine the server wakes (the lean session, 20/10/2026)');
const O = { ASSISTANT_FIRE_URL: 'u1', ASSISTANT_FIRE_TOKEN: 't1' };
check('only the old pair: the old one', assistantFire(O).which === 'old' && assistantFire(O).url === 'u1');
check('the new URL alone (token not added yet): still the old one', assistantFire({ ...O, ASSISTANT2_FIRE_URL: 'u2' }).which === 'old');
const B = { ...O, ASSISTANT2_FIRE_URL: 'u2', ASSISTANT2_FIRE_TOKEN: 't2' };
check('both pairs, no flag (29/10/2026): the main one, so a Gmail pair left in Cloudflare never takes over by itself', assistantFire(B).which === 'old' && pickFire(B, 'main').url === 'u1');
check('both pairs, flag gmail: the Gmail pair, URL and token together', JSON.stringify(pickFire(B, 'gmail')) === JSON.stringify({ url: 'u2', token: 't2', which: 'new' }));
check('flag gmail but no Gmail pair: falls back to main, a message is never dropped', pickFire(O, 'gmail').which === 'old');
check('only the Gmail pair set: it is used even on the main flag', pickFire({ ASSISTANT2_FIRE_URL: 'u2', ASSISTANT2_FIRE_TOKEN: 't2' }, 'main').which === 'new');
check('the flag value: json, a bad value or nothing = main', accountOf('{"account":"gmail"}') === 'gmail' && accountOf('{"account":"x"}') === 'main' && accountOf('nope') === 'main' && accountOf(null) === 'main');
check('nothing set: none', assistantFire({}) === null);
check('a probe URL only from a trigger id (lesson 133)', fireUrlOf('trig_011XSXRjssx2uPNu1rk4P9L2') === 'https://api.anthropic.com/v1/claude_code/routines/trig_011XSXRjssx2uPNu1rk4P9L2/fire' && fireUrlOf('https://evil/x') === null && fireUrlOf('trig_../../x') === null);

console.log('\n4. which account answers, and the switch (29/10/2026)');
const J = (x) => JSON.stringify(x);
check('"איזה חשבון" and "על איזה חשבון אתה עובד" = the account question', J(accountCmdOf('איזה חשבון')) === J({ kind: 'account', to: null }) && J(accountCmdOf('על איזה חשבון אתה עובד?')) === J({ kind: 'account', to: null }) && J(accountCmdOf('חשבון')) === J({ kind: 'account', to: null }));
check('"באיזה חשבון אתה עובד?" (Michael, 29/10/2026 11:30) = the account question; "איזה חשבון בנק" is not', J(accountCmdOf('באיזה חשבון אתה עובד?')) === J({ kind: 'account', to: null }) && accountCmdOf('איזה חשבון בנק') === null);
check('"העוזר לגימייל", "עבור ל-gmail" = switch to Gmail', accountCmdOf('העוזר לגימייל').to === 'gmail' && accountCmdOf('עבור לgmail').to === 'gmail' && accountCmdOf('תעבור לחשבון gmail').to === 'gmail');
check('"העוזר לראשי", "עבור לחשבון הראשי" = switch to main', accountCmdOf('העוזר לראשי').to === 'main' && accountCmdOf('עבור לחשבון הראשי').to === 'main');
check('longer or different sentences go to the assistant, not the switch', accountCmdOf('מה מצב החשבון של הספק') === null && accountCmdOf('העוזר לגימייל ותשלח מייל') === null && accountCmdOf('') === null && accountCmdOf('העבר חשבונית לראשי') === null);
check('hidden direction marks and non-breaking spaces from the phone keyboard do not break a phrase (29/10/2026: the first real phrase went to the assistant)', accountCmdOf('\u200f\u05d4\u05e2\u05d5\u05d6\u05e8 \u05dc\u05d2\u05d9\u05de\u05d9\u05d9\u05dc\u200f').to === 'gmail' && accountCmdOf('\u200e\u05d0\u05d9\u05d6\u05d4\u00a0\u05d7\u05e9\u05d1\u05d5\u05df\u200f').to === null && accountCmdOf('\u200f\u05d4\u05e2\u05d5\u05d6\u05e8\u00a0\u05dc\u05e8\u05d0\u05e9\u05d9').to === 'main');
check('fastRoute carries it: the phrase never reaches the Routine', fastRoute({ text: 'העוזר לראשי' }, '', null).kind === 'account' && fastRoute({ text: 'איזה חשבון' }, '', null).kind === 'account');

console.log('\n4. rating a professional answer (21/10/2026, Michael: "do it: accurate / not accurate buttons")');
const pro = { text: 'answer about lifting gear, section 75', ref: 'pro' };
check('the "accurate" button on a professional answer: answered by the server', JSON.stringify(fastRoute(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), '', pro)) === '{"kind":"rate"}');
check('typed "accurate" works too', rateOf(m('\u05de\u05d3\u05d5\u05d9\u05e7'), '', pro).good === true);
check('"not accurate": noted, but goes on to the assistant', rateOf(m('2. \u05dc\u05d0 \u05de\u05d3\u05d5\u05d9\u05e7', 2), '', pro).good === false && fastRoute(m('2. \u05dc\u05d0 \u05de\u05d3\u05d5\u05d9\u05e7', 2), '', pro) === null);
check('not after another kind of message (a hazard alert, a question)', rateOf(m('1', 1), '', prevAlert) === null && rateOf(m('\u05de\u05d3\u05d5\u05d9\u05e7'), '', { text: 'x', ref: 'brief' }) === null && rateOf(m('\u05de\u05d3\u05d5\u05d9\u05e7'), ALERT, pro) === null);
check('a hazard "1" still goes to the hazard, not to the rating', fastRoute(m('1', 1), '', prevAlert).kind === 'hazard');
check('a tap carries the answer as its context ("assistant | ..."): still a rating (21/10/2026, Michael\'s real tap)', rateOf(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), 'assistant | answer | ref pro | 2026-10-21', pro).good === true && JSON.stringify(fastRoute(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), 'assistant | answer | ref pro | 2026-10-21', pro)) === '{"kind":"rate"}');
check('a tap on an older professional answer is rated even when something else went out after it', rateOf(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), 'assistant | answer | ref pro | t', { text: 'done: x', ref: 'dev' }).good === true);
check('a tap on a non-professional message of the assistant: not a rating', rateOf(m('1', 1), 'assistant | a question | ref none | t', pro) === null);
check('an answer logged before the ref was kept: the last answer decides', rateOf(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), 'assistant | answer | t', pro).good === true && rateOf(m('1', 1), 'assistant | answer | t', { text: 'x', ref: 'dev' }) === null);
// 25/10/2026 (dev request: three taps on "1. accurate" in the chat ran the assistant twice): after the thanks
const thanks = { text: 'x', ref: 'rate' };
check('a tap on "accurate" again after the thanks: quiet, not a rating and not a run', rateOf(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), null, thanks) === null && rateAgain(m('1. \u05de\u05d3\u05d5\u05d9\u05e7', 1), thanks) === true && rateAgain(m('\u05de\u05d3\u05d5\u05d9\u05e7'), thanks) === true);
check('"not accurate" after the thanks still goes on, and "accurate" after anything else is not quiet', rateAgain(m('2. \u05dc\u05d0 \u05de\u05d3\u05d5\u05d9\u05e7', 2), thanks) === false && rateAgain(m('1', 1), pro) === false && rateAgain(m('1', 1), { text: 'x', ref: 'brief' }) === false && rateAgain(m('1', 1), null) === false);
const rl = rateAdd(JSON.stringify(Array.from({ length: RATE_MAX }, () => ({ good: true }))), false, 'q '.repeat(300), '2026-10-21T08:00:00Z');
check('ratings: the newest kept, at most ' + RATE_MAX + ', question cut to 200', rl.length === RATE_MAX && rl[rl.length - 1].good === false && rl[rl.length - 1].q.length === 200);
// 25/10/2026: five taps in nine seconds on one answer were two ratings; the same answer again replaces its rating
const r1 = rateAdd('[]', true, 'answer A', '2026-10-25T08:06:50Z'), r2 = rateAdd(JSON.stringify(r1), true, 'answer A', '2026-10-25T08:06:51Z'), r3 = rateAdd(JSON.stringify(r2), false, 'answer A', '2026-10-25T08:06:57Z');
check('ratings: one per answer, the last tap wins', r2.length === 1 && r3.length === 1 && r3[0].good === false && r3[0].at === '2026-10-25T08:06:57Z', r3);
{ const s1 = rateAdd('[]', true, 'מתחיל', '2026-10-26T08:00:05Z', '2026-10-26T08:00:00Z'), s2 = rateAdd(JSON.stringify(s1), false, 'מתחיל', '2026-10-26T09:00:05Z', '2026-10-26T09:00:00Z'), s3 = rateAdd(JSON.stringify(s2), true, 'מתחיל', '2026-10-26T09:00:09Z', '2026-10-26T09:00:00Z');
  check('ratings: two answers with the same short text keep two ratings; a second tap on the same answer replaces (26/10/2026 retro)', s2.length === 2 && s2[0].good === true && s2[1].good === false && s3.length === 2 && s3[1].good === true, { s2, s3 }); }
check('ratings: another answer is a new rating', rateAdd(JSON.stringify(r3), true, 'answer B', '2026-10-25T09:00:00Z').length === 2);
console.log('\n5. the conversation so far (recentLine)');
{
  const N = Date.parse('2026-10-21T10:30:00Z');
  const row = (min, who, text, w) => ({ ts: new Date(N - min * 60000).toISOString(), event_type: who, payload: { text, wamid: w || ('w' + min) } });
  const rows = [row(1, 'owner_in', 'now', 'CUR'), row(2, 'assistant', 'answer B'), row(3, 'owner_in', 'question B'), row(200, 'owner_in', 'too old'), row(5, 'watch', 'alert')];
  const r = recentLine(rows, 'CUR', N);
  check('oldest first, both sides, Israel time, without the message answered now, without old or other kinds', r === '13:27 \u05de\u05d9\u05db\u05d0\u05dc: question B || 13:28 \u05d4\u05e2\u05d5\u05d6\u05e8: answer B', r);
  const many = Array.from({ length: 30 }, (_, i) => row(i + 2, 'assistant', 'x'.repeat(300)));
  check('at most 8 lines and ' + RECENT_MAX + ' characters', recentLine(many, '', N).split(' || ').length <= 8 && recentLine(many, '', N).length <= RECENT_MAX);
}
console.log('\n6. a file Michael sends keeps its media id (26/10/2026, the PDF quote at 11:43)');
{
  const p = ownerInPayload({ id: 'w1', type: 'document', text: '', media: { id: '1234567890', mime: 'application/pdf', name: 'Q3594.pdf' } });
  check('a document with no caption: "\ud83d\udcce name" as text, with media_id, mime and name', p.text === '\ud83d\udcce Q3594.pdf' && p.media_id === '1234567890' && p.mime === 'application/pdf' && p.name === 'Q3594.pdf', p);
  const q = ownerInPayload({ id: 'w2', type: 'text', text: 'hi' });
  check('a text message: no media fields', q.text === 'hi' && !('media_id' in q), q);
  // security review 25/12/2026 (standing_add): the message a tap or a reply is on is kept as ctx, an id only, never its text
  const t = ownerInPayload({ id: 'w4', type: 'interactive', text: '\u05d1\u05e6\u05e2', choice: 1, context: 'wamid.ABC' + 'x'.repeat(200) });
  check('a tap or a reply keeps the id of the message it is on (ctx, 120 at most); none when there is none', t.ctx === ('wamid.ABC' + 'x'.repeat(200)).slice(0, 120) && t.choice === 1 && !('ctx' in q) && !('ctx' in p), t);
  // 27/11/2026 (security review of sign_now): WhatsApp's own send time, so a voice note logged late keeps its place
  check('WhatsApp send time kept as wa_ts (ISO); none when the message has no ts',
    ownerInPayload({ id: 'w3', type: 'text', text: 'hi', ts: 1795770000 }).wa_ts === new Date(1795770000 * 1000).toISOString() && !('wa_ts' in q));
  const N = Date.parse('2026-10-26T10:00:00Z');
  const r = recentLine([{ ts: '2026-10-26T09:43:00Z', event_type: 'owner_in', payload: p }], 'CUR', N);
  check('recent shows the file with its id for wa_media (it used to drop an empty line)', r.indexOf('Q3594.pdf') > 0 && r.indexOf('[wa_media 1234567890]') > 0, r);
}
console.log('\n7. close a tour finding only on his yes to that question (26/10/2026)');
{
  const prev = { ref: 'tourclose:th-12' };
  const y = fastRoute({ text: 'בצע' }, null, prev), n = fastRoute({ text: '2' }, null, prev), q = fastRoute({ text: 'רגע, איזה ליקוי?' }, null, prev);
  check('"בצע" = close, "2" = no, a question = to the assistant', y && y.kind === 'tour_close' && y.id === 'th-12' && y.yes === true && n && n.kind === 'tour_close' && n.yes === false && (!q || q.kind !== 'tour_close'), { y, n, q });
  check('"בצע" with no tour question before it is not a close', !(fastRoute({ text: 'בצע' }, null, { ref: 'brief' }) || {}).kind || fastRoute({ text: 'בצע' }, null, { ref: 'brief' }).kind !== 'tour_close');
}
console.log('\n8. send an invite only on his yes to that question (26/10/2026)');
{
  const prev = { ref: 'calinvite:ab12cd34' };
  const y = fastRoute({ text: 'בצע' }, null, prev), n = fastRoute({ text: 'לא' }, null, prev), q = fastRoute({ text: 'תוסיף גם את נחום' }, null, prev);
  check('"בצע" = send, "לא" = no, a correction = to the assistant', y && y.kind === 'cal_invite' && y.id === 'ab12cd34' && y.yes === true && n && n.kind === 'cal_invite' && n.yes === false && (!q || q.kind !== 'cal_invite'), { y, n, q });
}
console.log('\n8b. sign and publish a training only on his tap on that very question (01/12/2026, talk_publish_ask)');
{
  const about = 'wa_me | לחתום בשמך? | ref talkpub:ab12cd34 | 2026-12-01';
  const y = fastRoute({ text: 'בצע', choice: 1 }, about, null), n = fastRoute({ text: 'לא', choice: 2 }, about, null);
  check('a tap on the question: "בצע" = publish, "לא" = no', y && y.kind === 'talk_pub' && y.id === 'ab12cd34' && y.yes === true && n && n.kind === 'talk_pub' && n.yes === false, { y, n });
  const bare = fastRoute({ text: 'בצע' }, null, { ref: 'talkpub:ab12cd34', text: 'משהו אחר' });
  check('a bare "בצע" that only follows it (no tap on it): not a publish', !bare || bare.kind !== 'talk_pub', bare);
  const other = fastRoute({ text: 'בצע', choice: 1 }, 'wa_me | x | ref calmove:ab12cd34 | 2026-12-01', null);
  check('a tap on another question: not a publish', !other || other.kind !== 'talk_pub', other);
  // refutation 01/12/2026: in /chat a tap is matched by the first 150 characters; two questions on titles that differ at
  // the end must not match, so the request code opens the text
  const T1 = talkPubAskText({ title: 'x'.repeat(118) + 'AA' }, { trainer: 'מ' }, 'aaaaaaaa'), T2 = talkPubAskText({ title: 'x'.repeat(118) + 'BB' }, { trainer: 'מ' }, 'bbbbbbbb');
  check('two questions differ in their first 150 characters', T1.slice(0, 150) !== T2.slice(0, 150) && T1.indexOf('[aaaaaaaa]') === 0);
  const crossed = fastRoute({ text: 'בצע', choice: 1, tapped: T1.slice(0, 150) }, null, { ref: 'talkpub:bbbbbbbb', text: T2 });
  check('a /chat tap on the older question does not publish the newer draft', !crossed || crossed.kind !== 'talk_pub', crossed);
}
console.log('\n9. move an event only on his yes to that question (26/10/2026 retro)');
{
  const prev = { ref: 'calmove:ab12cd34' };
  const ab = 'assistant | x | ref calmove:ab12cd34 | t';
  const y = fastRoute({ text: '1. בצע', choice: 1 }, ab, prev), n = fastRoute({ text: '2. לא', choice: 2 }, ab, prev), q = fastRoute({ text: 'לא, ליום חמישי' }, ab, prev);
  { const P = { ref: 'calmove:ab12cd34', text: '[ab12cd34] move the course' }, k = (x) => (x || {}).kind;
    check('a move runs only on a tap on that very question or a reply to it (security review 24/12/2026)', k(fastRoute({ text: 'בצע' }, ab, P)) === 'cal_move' && k(fastRoute({ text: 'בצע', choice: 1, tapped: P.text }, null, P)) === 'cal_move'
      && k(fastRoute({ text: 'בצע' }, null, P)) !== 'cal_move' && k(fastRoute({ text: 'בצע', choice: 1, tapped: '[zz99zz99] move the course' }, null, P)) !== 'cal_move' && k(fastRoute({ text: 'בצע', choice: 1 }, 'assistant | y | ref del:ab12cd34 | t', P)) !== 'cal_move'); }
  check('"בצע" = move, "לא" = no, a correction = to the assistant', y && y.kind === 'cal_move' && y.id === 'ab12cd34' && y.yes === true && n && n.kind === 'cal_move' && n.yes === false && (!q || q.kind !== 'cal_move'), { y, n, q });
  { const t = calInviteManyText([{ draft: false, attendees: 7 }, { draft: false, attendees: 7 }], ['2027-01-12T08:00']);
    check('several invites: how many were sent and which day failed, DD/MM/YYYY (24/11/2026)', t.indexOf('2 ') === 0 && t.indexOf('7 ') > 0 && t.indexOf('12/01/2027') > 0, t);
    check('several invites: none created = no text (the generic failure path)', calInviteManyText([], ['2027-01-12T08:00']) === null);
    check('several draft meetings: says no attendees', calInviteManyText([{ draft: true }], []).indexOf('\u05d1\u05dc\u05d9 \u05de\u05d5\u05d6\u05de\u05e0\u05d9\u05dd') > 0); }
  { const m = { subject: 'course', start: '2027-01-14T08:00' };
    const t = calMovedManyText([{ ok: true }, { ok: true }, { ok: true }, { ok: true }], [m]);
    check('several moves: how many moved and which did not, with its day DD/MM/YYYY (03/12/2026)', t.indexOf('4 ') === 0 && t.indexOf('course (14/01/2027)') > 0, t);
    check('several moves: none moved = says so with the days, not silence', calMovedManyText([], [m, m]).indexOf('14/01/2027') > 0 && calMovedManyText([{}, {}], []).indexOf('\n') < 0); }
  check('"בצע" after an invite question is an invite, not a move', fastRoute({ text: 'בצע' }, null, { ref: 'calinvite:ab12cd34' }).kind === 'cal_invite');
}

// 28/10/2026 (Michael: "do it: join messages sent together"): a photo and its text 2 seconds apart fired two runs,
// each made its own PDF and its own draft.
{
  console.log('\njoining messages sent together');
  const t = Date.parse('2026-10-28T10:59:26.000Z'), iso = (ms) => new Date(ms).toISOString();
  const photo = { ts: iso(t), event_type: 'owner_in', payload: { wamid: 'w1', text: '\ud83d\udcce photo.jpg', media_id: 'M1' } };
  const text = { ts: iso(t + 2000), event_type: 'owner_in', payload: { wamid: 'w2', text: 'תמיר ל-PDF' } };
  const j = joinCandidates([photo, text], 'w2', t + 2000);
  check('the text 2 seconds after the photo takes the photo along', j.length === 1 && j[0].payload.wamid === 'w1', j);
  check('the joined line carries the photo id, so the run can read it', joinedLine(j) === '\ud83d\udcce photo.jpg [wa_media M1]', joinedLine(j));
  check('the photo sees a newer message within ' + JOIN_MS + 'ms and waits for the join', hasNewer([photo, text], 'w1', t) === true);
  check('a message alone: no newer, no join, no wait', hasNewer([photo], 'w1', t) === false && joinCandidates([photo], 'w1', t).length === 0);
  const late = { ts: iso(t + JOIN_MS + 500), event_type: 'owner_in', payload: { wamid: 'w3', text: 'עוד דבר' } };
  check('a message more than ' + JOIN_MS + 'ms later is its own request (both sides agree)', joinCandidates([photo, late], 'w3', t + JOIN_MS + 500).length === 0 && hasNewer([photo, late], 'w1', t) === false);
  const btn = { ts: iso(t), event_type: 'owner_in', payload: { wamid: 'w4', text: '1. בצע', choice: '1' } };
  check('a button press is never taken along (it has its own answer)', joinCandidates([btn, text], 'w2', t + 2000).length === 0);
  const fast = { ts: iso(t + 100), event_type: 'fast_try', payload: { wamid: 'w1' } };
  check('an earlier message the fast lane answers is not taken along', joinCandidates([photo, fast, text], 'w2', t + 2000).length === 0);
  const c3 = { ts: iso(t + 4000), event_type: 'owner_in', payload: { wamid: 'w5', text: 'third' } };
  const bJoin = { ts: iso(t + 2500), event_type: 'fire_join', payload: { wamid: 'w2', joins: ['w1'] } };
  const j3 = joinCandidates([photo, text, bJoin, c3], 'w5', t + 4000);
  check('three messages 2s apart: the second took the first and fires itself, so the third does not take it again', j3.length === 0, j3);
  const c4 = { ts: iso(t + 2500), event_type: 'owner_in', payload: { wamid: 'w6', text: 'fourth' } };
  check('a message another one already took is not taken twice', joinCandidates([photo, text, bJoin, c4], 'w6', t + 2500).length === 0);
  const fastNew = { ts: iso(t + 1000), event_type: 'fast_try', payload: { wamid: 'w2' } };
  check('a newer message the fast lane takes: no wait for a join that never comes', hasNewer([photo, text, fastNew], 'w1', t) === false);
  // retro 29/10/2026 (c): a failed fire that took earlier messages along names them, and forgets them for a retry
  check('failText: a 429 (activation cap) says to wait, any other status keeps FAIL_TEXT, joined messages still named',
    failText(0, 429) === LIMIT_TEXT && LIMIT_TEXT !== FAIL_TEXT && failText(0, 500) === FAIL_TEXT && failText(0, null) === FAIL_TEXT && failText(3, 429).startsWith(LIMIT_TEXT) && /\b3\b/.test(failText(3, 429).slice(LIMIT_TEXT.length)), [failText(0, 429), failText(3, 429)]);
  check('failText: no joins = FAIL_TEXT as before; 1 = asks to resend the earlier one too; 3 = says how many',
    failText(0) === FAIL_TEXT && failText(1).startsWith(FAIL_TEXT) && failText(1).length > FAIL_TEXT.length && /\b3\b/.test(failText(3)) && !/\b3\b/.test(failText(1)), [failText(1), failText(3)]);
  {
    // run, not read (retro 03/11/2026 (d)): a failed fire forgets the message and every joined one, and sends failText(joins.length)
    const { forgetFired, sendFailText } = await import('./_build/wa-hook.mjs');
    let row = { value: ['w0', 'w1', 'w2', 'w3', 'w9'], updated_at: '2026-11-07T10:00:00.000Z' };
    const sent = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (u, o = {}) => {
      const url = String(u), mth = o.method || 'GET';
      if (url.includes('graph.facebook.com')) { sent.push(JSON.parse(o.body)); return new Response(JSON.stringify({ messages: [{ id: 'x' }] }), { status: 200 }); }
      if (url.includes('server_state')) {
        if (mth === 'GET') return new Response(JSON.stringify([{ value: row.value.slice(), updated_at: row.updated_at }]), { status: 200 });
        if (mth === 'PATCH') {
          if (decodeURIComponent(/updated_at=eq\.([^&]*)/.exec(url)[1]) !== row.updated_at) return new Response('[]', { status: 200 });
          const b = JSON.parse(o.body); row = { value: b.value, updated_at: b.updated_at }; return new Response(JSON.stringify([row]), { status: 200 });
        }
      }
      return new Response('[]', { status: 200 });
    };
    const env = { SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_URL: 'https://sb.test', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't' };
    try {
      await forgetFired(env, { id: 'w1' }, [{ payload: { wamid: 'w2' } }, { payload: { wamid: 'w3' } }]);
      check('a failed fire forgets the message and every joined one from the seen list; others stay', JSON.stringify(row.value) === JSON.stringify(['w0', 'w9']), row.value);
      await sendFailText(env, '972500000000', [{}, {}, {}]);
      const body = JSON.stringify(sent[sent.length - 1] || {});
      check('the failure text sent to Michael is failText(joins.length): names 3', sent.length === 1 && body.includes(JSON.stringify(failText(3)).slice(1, -1)) && !body.includes(JSON.stringify(failText(1)).slice(1, -1)), body.slice(0, 300));
    } finally { globalThis.fetch = realFetch; }
  }
  check('an app chat line (no wamid) is not a newer WhatsApp message', hasNewer([photo, { ts: iso(t + 1000), event_type: 'owner_in', payload: { text: 'x' } }], 'w1', t) === false);
  const ft = fireText({ id: 'w2', text: 'תמיר ל-PDF', type: 'text' }, null, null, '', '', '', joinedLine(j));
  check('the fire text says the photo came with this message and is one request', /joined \(Michael's own messages sent together/.test(ft) && ft.indexOf('[wa_media M1]') > 0 && ft.indexOf('joined') < ft.indexOf('text: '), ft.slice(-300));
  check('no join: no joined line', fireText({ id: 'w2', text: 'x', type: 'text' }, null, null, '', '', '').indexOf('joined (') < 0);
}

console.log('\n9. del_ask: the delete button (28/10/2026, Michael: "do it: a delete button on WhatsApp")');
{
  const prev = { ref: 'del:ab12cd34', text: '\u05dc\u05de\u05d7\u05d5\u05e7 \u05d0\u05ea \u05d4\u05e9\u05d5\u05e8\u05d4? \u05d0\u05d9\u05e8\u05d5\u05e2 01/11/2026, \u05e0\u05e4\u05d9\u05dc\u05d4 \u05d1\u05de\u05d7\u05e1\u05df' };
  // 02/11/2026: a WhatsApp tap carries its message (about); a /chat tap carries the start of its text (tapped)
  const delAbout = 'assistant | x | ref del:ab12cd34 | 2026-11-02T08:00:00Z';
  const y = fastRoute(m('\u05de\u05d7\u05e7', 1), delAbout, prev), n = fastRoute(m('\u05dc\u05d0', 2), delAbout, prev), q = fastRoute(m('\u05de\u05d4 \u05d6\u05d4?'), '', prev);
  check('a tap on "\u05de\u05d7\u05e7" = delete, "\u05dc\u05d0" = no, a question = to the assistant', y && y.kind === 'del' && y.id === 'ab12cd34' && y.yes === true && n && n.kind === 'del' && n.yes === false && (!q || q.kind !== 'del'), { y, n, q });
  { // 29/10/2026 retro: a bare "yes" that happens to follow a delete question (no tap, no reply to it) must not delete
    const bare = ['\u05db\u05df', '\u05d1\u05e1\u05d3\u05e8', '\u05de\u05d7\u05e7', 'ok'].map((t) => fastRoute(m(t), '', prev));
    const about = 'x | ref del:ab12cd34 | \u05de\u05d7\u05e7 \u05d0\u05ea \u05d4\u05e9\u05d5\u05e8\u05d4?', viaReply = fastRoute(m('\u05db\u05df'), about, prev);
    check('delete: a typed yes with no tap and no reply is not a delete; a tap or a reply to that message is', bare.every((r) => !r || r.kind !== 'del') && viaReply && viaReply.kind === 'del' && viaReply.yes === true, { bare, viaReply });
  }
  { // 02/11/2026 (retro 29/10/2026 (b)): a tap on an older message's "1" must not delete
    const tap = (t, c, tapped) => Object.assign(m(t, c), tapped === undefined ? {} : { tapped });
    const waOld = fastRoute(tap('1. \u05db\u05df', 1), 'assistant | old question | ref hz:5 | 2026-11-01T08:00:00Z', prev);
    const waLost = fastRoute(tap('\u05de\u05d7\u05e7', 1), '', prev);
    const chatOld = fastRoute(tap('1. \u05db\u05df', 1, '\u05e9\u05d0\u05dc\u05d4 \u05d9\u05e9\u05e0\u05d4 \u05e2\u05dd \u05db\u05e4\u05ea\u05d5\u05e8\u05d9\u05dd \u05e9\u05dc \u05d4\u05e2\u05d5\u05d6\u05e8'), '', prev);
    const chatDel = fastRoute(tap('\u05de\u05d7\u05e7', 1, prev.text), '', prev);
    const chatNo = fastRoute(tap('\u05dc\u05d0', 2, '  ' + prev.text.replace(/ /g, '  ') + ' '), '', prev);
    const chatShort = fastRoute(tap('\u05de\u05d7\u05e7', 1, '\u05dc\u05de\u05d7\u05d5\u05e7'), '', { ref: 'del:ab12cd34', text: '\u05dc\u05de\u05d7\u05d5\u05e7' });
    { // security review 02/11/2026: an older delete question with the same first 40 letters is not the newest one
      const same = prev.text.slice(0, 45);
      const older = fastRoute(tap('\u05de\u05d7\u05e7', 1, same + ' \u05de\u05e1\u05de\u05da \u05d0\u05d7\u05e8 \u05dc\u05d2\u05de\u05e8\u05d9'), '', prev);
      check('delete tap in /chat: an older delete question that shares the first 40 letters does not delete the newest one', !older || older.kind !== 'del', older);
    }
    check('delete tap: a WhatsApp tap on an older message, or one whose message was not found, does not delete',
      (!waOld || waOld.kind !== 'del') && (!waLost || waLost.kind !== 'del'), { waOld, waLost });
    check('delete tap in /chat: only a tap on the delete question itself (same start of text, spaces aside); an old message\'s button and a typed-less tap do not',
      (!chatOld || chatOld.kind !== 'del') && chatDel && chatDel.kind === 'del' && chatDel.yes === true && chatNo && chatNo.kind === 'del' && chatNo.yes === false && (!chatShort || chatShort.kind !== 'del'), { chatOld, chatDel, chatNo, chatShort });
  }
  check('"\u05de\u05d7\u05e7" with no delete question before it is not a delete', !(fastRoute(m('\u05de\u05d7\u05e7', 1), '', { ref: 'brief' }) || {}).kind || fastRoute(m('\u05de\u05d7\u05e7', 1), '', { ref: 'brief' }).kind !== 'del');
}
await (async () => {
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
  const ROW = { id: 'acc26-28', dt: '2026-02-26', d: '\u05de\u05db\u05d4 \u05d1\u05d9\u05d3', s: '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9' };
  function db(o) {
    const w = { state: { del_ask: JSON.stringify(Object.assign({ k: 'ab12cd34', table: 'inc', id: 'acc26-28', why: '\u05e2\u05d5\u05d1\u05d3 \u05e9\u05e2\u05d6\u05d1', at: new Date().toISOString() }, o.ask || {})) }, calls: [], undoBefore: null };
    if (o.noAsk) delete w.state.del_ask;
    globalThis.fetch = async (url, init) => {
      const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET';
      w.calls.push(mth + ' ' + u.replace(/^.*\/rest\/v1\//, ''));
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.includes('server_state')) {
        const key = (/key=eq\.([a-z_]+)/.exec(u) || [])[1];
        w.ver = w.ver || {};
        if (mth === 'GET') return json(w.state[key] !== undefined ? [{ value: w.state[key], updated_at: w.ver[key] || 'v0' }] : []);
        if (mth === 'DELETE') { delete w.state[key]; return new Response(null, { status: 204 }); }
        if (mth === 'PATCH') { // stateCas (15/11/2026): w.race(key) runs once before the write, as another run saving in between
          if (o.undoFail) return json({ e: 1 }, 500);
          if (w.race) { const r = w.race; w.race = null; r(key); }
          if ((w.ver[key] || 'v0') !== (/updated_at=eq\.([^&]*)/.exec(u) || [])[1]) return json([]);
          const b = JSON.parse(init.body); w.state[key] = b.value; w.ver[key] = b.updated_at; return json([{ key }]);
        }
        if (o.undoFail) return json({ e: 1 }, 500);
        JSON.parse(init.body).forEach((x) => { w.state[x.key] = x.value; });
        return json(JSON.parse(init.body), 201);
      }
      if (u.includes('inc?id=eq.acc26-28')) {
        if (mth === 'DELETE') { w.undoBefore = !!w.state.undo_log; return json([ROW]); }
        return json(o.noRow ? [] : [ROW]);
      }
      return json({ error: 'unexpected ' + u }, 599);
    };
    return w;
  }
  let w = db({});
  let a = await fastDel(ENV, { id: 'ab12cd34', yes: true });
  const undo = JSON.parse(w.state.undo_log || '[]');
  check('"\u05de\u05d7\u05e7": the whole row is kept in undo_log first, then deleted, and the request is gone', /\u05e0\u05de\u05d7\u05e7/.test(a) && w.undoBefore === true && undo.length === 1 && undo[0].row.id === 'acc26-28' && undo[0].table === 'inc' && !w.state.del_ask, { a, calls: w.calls });
  w = db({}); a = await fastDel(ENV, { id: 'ab12cd34', yes: false });
  check('"\u05dc\u05d0": nothing deleted, the request is gone', a === DEL_NO && !w.calls.some((c) => c.startsWith('DELETE inc')) && !w.state.del_ask, w.calls);
  { // 29/10/2026 retro: an unreadable undo_log is never overwritten by one entry, and then nothing is deleted
    w = db({}); w.state.undo_log = '{not json'; a = await fastDel(ENV, { id: 'ab12cd34', yes: true });
    check('an undo_log that cannot be parsed: nothing deleted, the log untouched (the earlier backups survive)', a === null && w.state.undo_log === '{not json' && !w.calls.some((c) => c.startsWith('DELETE inc')), { a, calls: w.calls });
  }
  w = db({}); a = await fastDel(ENV, { id: 'zz99zz99', yes: true });
  check('a tap on an older question (another key): nothing deleted', a === DEL_GONE && !w.calls.some((c) => c.startsWith('DELETE inc')), w.calls);
  w = db({ ask: { at: new Date(Date.now() - 25 * 3600e3).toISOString() } }); a = await fastDel(ENV, { id: 'ab12cd34', yes: true });
  check('a request over a day old: nothing deleted', a === DEL_GONE && !w.calls.some((c) => c.startsWith('DELETE inc')), w.calls);
  w = db({ ask: { table: 'ncr' } }); a = await fastDel(ENV, { id: 'ab12cd34', yes: true });
  check('a stored request for a table off the list (ncr): nothing deleted', a === DEL_GONE && !w.calls.some((c) => /^DELETE (ncr|inc)/.test(c)), w.calls);
  w = db({ noAsk: true }); a = await fastDel(ENV, { id: 'ab12cd34', yes: true });
  check('no request at all: nothing deleted', a === DEL_GONE && !w.calls.some((c) => c.startsWith('DELETE inc')));
  w = db({ undoFail: true }); a = await fastDel(ENV, { id: 'ab12cd34', yes: true }).catch(() => 'threw');
  check('the row cannot be kept: not deleted', !w.calls.some((c) => c.startsWith('DELETE inc')), { a, calls: w.calls });
  { // 15/11/2026 (ideas-lab 12): a row kept by another delete between our read and our write stays in the log
    w = db({}); w.state.undo_log = JSON.stringify([{ table: 'inc', row: { id: 'a0' }, at: '2026-11-01T00:00:00Z' }]); w.ver = { undo_log: 'v-u0' };
    w.race = (k) => { if (k !== 'undo_log') return; const l = JSON.parse(w.state.undo_log); l.push({ table: 'inc', row: { id: 'meanwhile' }, at: new Date().toISOString() }); w.state.undo_log = JSON.stringify(l); w.ver.undo_log = 'v-u-other'; };
    a = await fastDel(ENV, { id: 'ab12cd34', yes: true });
    const ul = JSON.parse(w.state.undo_log);
    check('cas: fastDel keeps a backup saved in between (3 rows: old, meanwhile, ours)', /\u05e0\u05de\u05d7\u05e7/.test(a || '') && ul.length === 3 && ul.map((x) => x.row.id).join() === 'a0,meanwhile,acc26-28', { a, ul });
  }
})();
// 15/11/2026 (ideas-lab 12): a rating saved by another tap between our read and our write is kept (rateNote through stateCas)
await (async () => {
  let val = JSON.stringify([{ q: 'old', good: true, at: '2026-11-01T00:00:00Z' }]), ver = 'v-r0', raced = 0;
  globalThis.fetch = async (url, init) => {
    const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET';
    if (mth === 'GET') return new Response(JSON.stringify([{ value: val, updated_at: ver }]), { status: 200 });
    if (mth === 'PATCH') {
      if (!raced++) { const l = JSON.parse(val); l.push({ q: 'meanwhile', good: false, at: new Date().toISOString() }); val = JSON.stringify(l); ver = 'v-r-other'; }
      if ((/updated_at=eq\.([^&]*)/.exec(u) || [])[1] !== ver) return new Response('[]', { status: 200 });
      const b = JSON.parse(init.body); val = b.value; ver = b.updated_at; return new Response('[{}]', { status: 200 });
    }
    return new Response('{}', { status: 599 });
  };
  await rateNote({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, true, 'ours', null);
  const l = JSON.parse(val);
  check('cas: rateNote keeps a rating saved in between (old, meanwhile, ours)', l.map((x) => x.q).join() === 'old,meanwhile,ours', l);
})();
console.log('\n10. undo_ask: restore a deleted row (02/11/2026, Michael: "do it: 200 and restore from the assistant")');
{
  const uPrev = { ref: 'undo:cd34ef56', text: '\u05dc\u05d4\u05d7\u05d6\u05d9\u05e8 \u05dc\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4 \u05e9\u05d5\u05e8\u05d4 \u05e9\u05e0\u05de\u05d7\u05e7\u05d4, \u05d0\u05d9\u05e8\u05d5\u05e2' };
  const uAbout = 'assistant | x | ref undo:cd34ef56 | 2026-11-02T08:00:00Z';
  const y = fastRoute(m('\u05d4\u05d7\u05d6\u05e8', 1), uAbout, uPrev), n = fastRoute(m('\u05dc\u05d0', 2), uAbout, uPrev);
  const bare = fastRoute(m('\u05db\u05df'), '', uPrev), old = fastRoute(Object.assign(m('1', 1), {}), 'assistant | old | ref hz:5 | 2026-11-01T08:00:00Z', uPrev);
  check('restore: a tap on "\u05d4\u05d7\u05d6\u05e8" = undo yes, "\u05dc\u05d0" = no; a bare yes or a tap on another message is not', y && y.kind === 'undo' && y.id === 'cd34ef56' && y.yes === true && n && n.kind === 'undo' && n.yes === false && (!bare || bare.kind !== 'undo') && (!old || old.kind !== 'undo'), { y, n, bare, old });
}
await (async () => {
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
  const ROW = { id: 'acc26-28', dt: '2026-02-26', d: 'x', s: 'y' };
  function db(o) {
    const w = { state: { undo_ask: JSON.stringify(Object.assign({ k: 'cd34ef56', table: 'inc', id: 'acc26-28', at: new Date().toISOString() }, o.ask || {})),
      undo_log: o.undo !== undefined ? o.undo : JSON.stringify([{ table: 'inc', row: { id: 'other' }, at: '2026-10-01T00:00:00Z' }, { table: 'inc', row: ROW, why: 'w', at: '2026-10-28T17:59:00Z' }]) }, calls: [], inserted: null };
    globalThis.fetch = async (url, init) => {
      const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET';
      w.calls.push(mth + ' ' + u.replace(/^.*\/rest\/v1\//, ''));
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.includes('server_state')) {
        const key = (/key=eq\.([a-z_]+)/.exec(u) || [])[1];
        w.ver = w.ver || {};
        if (mth === 'GET') return json(w.state[key] !== undefined ? [{ value: w.state[key], updated_at: w.ver[key] || 'v0' }] : []);
        if (mth === 'DELETE') { delete w.state[key]; return new Response(null, { status: 204 }); }
        if (mth === 'PATCH') { // stateCas (15/11/2026): w.race(key) runs once before the write, as another run saving in between
          if (o.undoFail) return json({ e: 1 }, 500);
          if (w.race) { const r = w.race; w.race = null; r(key); }
          if ((w.ver[key] || 'v0') !== (/updated_at=eq\.([^&]*)/.exec(u) || [])[1]) return json([]);
          const b = JSON.parse(init.body); w.state[key] = b.value; w.ver[key] = b.updated_at; return json([{ key }]);
        }
        JSON.parse(init.body).forEach((x) => { w.state[x.key] = x.value; });
        return json(JSON.parse(init.body), 201);
      }
      if (/\/inc\?id=eq\.acc26-28/.test(u)) return json(o.exists ? [{ id: 'acc26-28' }] : []);
      if (/\/inc$/.test(u) && mth === 'POST') { if (o.insertFail) return json({ e: 1 }, 409); w.inserted = JSON.parse(init.body)[0]; return json([w.inserted], 201); }
      return json({ error: 'unexpected ' + u }, 599);
    };
    return w;
  }
  let w = db({}); let a = await fastUndo(ENV, { id: 'cd34ef56', yes: true });
  let u = JSON.parse(w.state.undo_log);
  check('"\u05d4\u05d7\u05d6\u05e8": the whole kept row goes back, then leaves the log (the other entry stays), the request is gone', /\u05d4\u05d5\u05d7\u05d6\u05e8/.test(a || '') && w.inserted && w.inserted.id === 'acc26-28' && w.inserted.dt === '2026-02-26' && u.length === 1 && u[0].row.id === 'other' && !w.state.undo_ask, { a, calls: w.calls });
  w = db({}); a = await fastUndo(ENV, { id: 'cd34ef56', yes: false });
  check('"\u05dc\u05d0": nothing inserted, the log untouched', a === UNDO_NO && !w.inserted && JSON.parse(w.state.undo_log).length === 2);
  w = db({ exists: true }); a = await fastUndo(ENV, { id: 'cd34ef56', yes: true });
  check('the row is back in the table already: nothing inserted, the copy stays in the log', a === UNDO_GONE && !w.inserted && JSON.parse(w.state.undo_log).length === 2, w.calls);
  w = db({ insertFail: true }); a = await fastUndo(ENV, { id: 'cd34ef56', yes: true }).catch(() => null);  // the caller's try turns a throw into no answer
  check('the insert fails: the copy stays in the log', a === null && JSON.parse(w.state.undo_log).length === 2, w.calls);
  w = db({}); a = await fastUndo(ENV, { id: 'zz99zz99', yes: true });
  check('a tap on an older question (another key): nothing inserted', a === UNDO_GONE && !w.inserted);
  w = db({ ask: { at: new Date(Date.now() - 25 * 3600e3).toISOString() } }); a = await fastUndo(ENV, { id: 'cd34ef56', yes: true });
  check('a request over a day old: nothing inserted', a === UNDO_GONE && !w.inserted);
  w = db({ ask: { table: 'ncr' } }); a = await fastUndo(ENV, { id: 'cd34ef56', yes: true });
  check('a stored request for a table off the list (ncr): nothing inserted', a === UNDO_GONE && !w.inserted);
  w = db({ undo: '{not json' }); a = await fastUndo(ENV, { id: 'cd34ef56', yes: true });
  check('an unreadable log: nothing inserted, the log untouched', a === null && !w.inserted && w.state.undo_log === '{not json');
  { // 15/11/2026 (ideas-lab 12): a delete kept between the second read and the write is not lost when our row leaves the log
    w = db({}); let n = 0;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET';
      if (u.includes('server_state') && /key=eq\.undo_log/.test(u) && mth === 'GET' && ++n === 2) {
        const res = await realFetch(url, init); const l = JSON.parse(w.state.undo_log); l.push({ table: 'inc', row: { id: 'meanwhile' }, at: new Date().toISOString() }); w.state.undo_log = JSON.stringify(l); w.ver.undo_log = 'v-u-other'; return res;
      }
      return realFetch(url, init);
    };
    a = await fastUndo(ENV, { id: 'cd34ef56', yes: true });
    const ul = JSON.parse(w.state.undo_log);
    check('cas: fastUndo keeps a backup saved in between (other, meanwhile; ours gone)', /\u05d4\u05d5\u05d7\u05d6\u05e8/.test(a || '') && ul.map((x) => x.row.id).join() === 'other,meanwhile', { a, ul });
  }
})();

console.log('\n10b. draft_trash_ask: move a draft to the bin by a tap (20/12/2026, Michael: "\u05d4\u05e2\u05d5\u05d6\u05e8 \u05e9\u05d5\u05dc\u05d7 \u05e9\u05d0\u05dc\u05d4 \u05e2\u05dd \u05db\u05e4\u05ea\u05d5\u05e8")');
{
  // the contractor instructions (routine-db ctr_instructions_ask): only his tap on that question replaces the text
  {
    const prev = { ref: 'ctrinstr:ab12cd34', text: 'q' }, about = 'assistant | x | ref ctrinstr:ab12cd34 | 2027-01-01T08:00:00Z';
    const y = fastRoute(m('\u05d1\u05e6\u05e2', 1), about, prev), n = fastRoute(m('\u05dc\u05d0', 2), about, prev);
    const other = fastRoute(m('\u05d1\u05e6\u05e2', 1), 'assistant | x | ref draft1 | 2027-01-01T08:00:00Z', prev), fwd = fastRoute({ ...m('\u05d1\u05e6\u05e2', 1), forwarded: true }, about, prev);
    const typed = fastRoute(m('\u05d1\u05e6\u05e2'), '', { ref: 'draft1' });
    check('contractor instructions: a tap on the question = yes or no; a tap on another question, a forwarded one or a typed yes after another question is not', y && y.kind === 'ctr_instr' && y.id === 'ab12cd34' && y.yes === true && n && n.yes === false && (!other || other.kind !== 'ctr_instr') && !fwd && (!typed || typed.kind !== 'ctr_instr'), { y, n, other, fwd, typed });
    const store = (pend, cur) => {
      const w = { state: { ctr_instructions: cur === undefined ? 'OLD' : cur, ctr_instructions_ask: JSON.stringify({ k: 'ab12cd34', at: new Date().toISOString(), value: 'NEW', was: 'OLD', ...(pend || {}) }) }, fail: false };
      globalThis.fetch = async (url, init) => {
        const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET', body = init && init.body ? JSON.parse(init.body) : null;
        const key = (/key=eq\.([a-z_]+)/.exec(u) || [])[1] || (body && (Array.isArray(body) ? body[0] : body).key);
        const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
        if (mth === 'GET') return json(w.state[key] !== undefined ? [{ value: w.state[key], updated_at: '2027-01-01T00:00:00.000Z' }] : []);
        if (w.fail && key === 'ctr_instructions') return json({ message: 'down' }, 500);
        if (mth === 'DELETE') { delete w.state[key]; return new Response(null, { status: 204 }); }
        const row = Array.isArray(body) ? body[0] : body; w.state[key] = row.value; return json([row]);
      };
      return w;
    };
    const keep = globalThis.fetch, go = (yes, id) => fastCtrInstr({ SUPABASE_SERVICE_ROLE_KEY: 'srv' }, { id: id || 'ab12cd34', yes });
    let w = store(), a = await go(true);
    check('tap yes: the text is replaced by the one he was shown, the request is gone', a === CTR_INSTR_DONE && w.state.ctr_instructions === 'NEW' && w.state.ctr_instructions_ask === 'null', { a, st: w.state });
    w = store(); a = await go(false);
    check('tap no: the text stays, the request is gone', a === CTR_INSTR_NO && w.state.ctr_instructions === 'OLD' && w.state.ctr_instructions_ask === 'null', { a, st: w.state });
    w = store(null, 'EDITED SINCE'); a = await go(true);
    check('the text changed since the question: not replaced', a === CTR_INSTR_MOVED && w.state.ctr_instructions === 'EDITED SINCE', { a, st: w.state });
    w = store(); a = await go(true, 'zz99zz99');
    check('a tap on an older question: nothing changes, the newer request stays', a === CTR_INSTR_GONE && w.state.ctr_instructions === 'OLD' && !!w.state.ctr_instructions_ask, { a, st: w.state });
    w = store({ at: new Date(Date.now() - 25 * 3600e3).toISOString() }); a = await go(true);
    check('a request over a day old: nothing changes', a === CTR_INSTR_GONE && w.state.ctr_instructions === 'OLD', { a });
    w = store(); w.fail = true; let threw = false; try { await go(true); } catch (e) { threw = true; }
    check('the write failed: not reported as done, the request stays for another tap', threw && w.state.ctr_instructions === 'OLD' && !!w.state.ctr_instructions_ask && !JSON.parse(w.state.ctr_instructions_ask).busy, { st: w.state });
    w = store(null, 'NEW'); a = await go(false);
    check('the text is already the new one (a write whose answer was lost): a "no" says it was replaced, never "not changed"', a === CTR_INSTR_DONE && w.state.ctr_instructions === 'NEW', { a });
    w = store(null, 'NEW'); a = await go(true);
    check('...and a second "yes" says done, not "changed since"', a === CTR_INSTR_DONE, { a });
    globalThis.fetch = keep;
  }
  const dPrev = { ref: 'dtrash:ab12cd34', text: '\u05dc\u05d4\u05e2\u05d1\u05d9\u05e8 \u05dc\u05e1\u05dc \u05d0\u05ea \u05d4\u05d8\u05d9\u05d5\u05d8\u05d4' };
  const dAbout = 'assistant | x | ref dtrash:ab12cd34 | 2026-12-20T08:00:00Z';
  const y = fastRoute(m('\u05d4\u05e2\u05d1\u05e8 \u05dc\u05e1\u05dc', 1), dAbout, dPrev), n = fastRoute(m('\u05dc\u05d0', 2), dAbout, dPrev);
  const bare = fastRoute(m('\u05db\u05df'), '', dPrev), old = fastRoute(m('1', 1), 'assistant | old | ref hz:5 | 2026-12-19T08:00:00Z', dPrev);
  check('draft to the bin: a tap on the first button = dtrash yes, the second = no; a bare yes or a tap on another message is not', y && y.kind === 'dtrash' && y.id === 'ab12cd34' && y.yes === true && n && n.kind === 'dtrash' && n.yes === false && (!bare || bare.kind !== 'dtrash') && (!old || old.kind !== 'dtrash'), { y, n, bare, old });
}
await (async () => {
  const FILE = '20261220-0123456789abcdef.txt';
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' };
  function db(ask) {
    const w = { state: { draft_trash_ask: JSON.stringify(Object.assign({ k: 'ab12cd34', file: FILE, why: 'replaced by a newer draft', at: new Date().toISOString() }, ask || {})) }, calls: [] };
    globalThis.fetch = async (url, init) => {
      const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET';
      w.calls.push(mth + ' ' + u.replace(/^.*\/rest\/v1\//, ''));
      const key = (/key=eq\.([a-z_]+)/.exec(u) || [])[1];
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (!u.includes('server_state')) return json({ error: 'unexpected ' + u }, 599);
      if (mth === 'GET') return json(w.state[key] !== undefined ? [{ value: w.state[key] }] : []);
      if (mth === 'DELETE') { delete w.state[key]; return new Response(null, { status: 204 }); }
      return json({ error: 'unexpected write' }, 599);
    };
    return w;
  }
  const trashed = []; const trash = (r) => { trashed.push(r); return Promise.resolve(trashed.reply || { ok: true, requested: true }); };
  let w = db(), a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash });
  check('tap "move": draft_trash by file (agent wa-hook-trash, the file the question carried) is asked once, the request is gone, the answer says flow 8 moves it', a === DTRASH_ASKED && trashed.length === 1 && trashed[0].op === 'draft_trash' && trashed[0].file === FILE && trashed[0].agent === 'wa-hook-trash' && !w.state.draft_trash_ask, { a, trashed });
  trashed.length = 0; w = db(); a = await fastDtrash(ENV, { id: 'ab12cd34', yes: false }, {}, { trash });
  check('tap "no": nothing asked, the request is gone, the draft stays', a === DTRASH_NO && !trashed.length && !w.state.draft_trash_ask);
  w = db(); a = await fastDtrash(ENV, { id: 'zz99zz99', yes: true }, {}, { trash });
  check('a tap on an older question (another key): nothing asked, the newer request stays', a === DTRASH_GONE && !trashed.length && !!w.state.draft_trash_ask);
  w = db({ at: new Date(Date.now() - 25 * 3600e3).toISOString() }); a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash });
  check('a request over a day old: nothing asked', a === DTRASH_GONE && !trashed.length);
  w = db({ file: '../x.txt' }); a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash });
  check('a file name that is not a drafts_made request file: nothing asked', a === DTRASH_GONE && !trashed.length);
  w = db(); trashed.reply = { ok: true, gone: true }; a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash });
  check('the draft is no longer a draft (sent or deleted): says so', a === DTRASH_ALREADY);
  w = db(); trashed.reply = { ok: false, error: 'Michael edited this draft after it was made: not moved' }; const seen = {}; a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, seen, { trash });
  check('draft_trash refuses (e.g. Michael edited it): null for the assistant, the reason kept in seen, never claims it moved', a === null && /edited/.test(seen.dtrash_error || ''), { a, seen });
  trashed.length = 0; trashed.reply = null; w = db({ id: 'AAMkx', subject: 'RE: quote', to: 'a@x.co.il' }); a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash });
  check('a reply draft (the question kept id and subject): draft_trash by id, not by file', a === DTRASH_ASKED && trashed[0].id === 'AAMkx' && trashed[0].subject === 'RE: quote' && trashed[0].to === 'a@x.co.il' && trashed[0].file === undefined && trashed[0].of === FILE, { a, trashed });
  w = db(); trashed.reply = { ok: false, error: 'requested at 09:03 UTC: flow 8 takes about 5 minutes' }; a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash });
  check('already asked a few minutes ago: says it was asked, no task for the assistant', a === DTRASH_ASKED, { a });
  // the two text filters on draft_trash's refusal: 3 lines that must match, 3 that must not (they go to the assistant)
  const tap = async (error) => { w = db(); trashed.reply = { ok: false, error }; return fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash }); };
  const yes3 = [await tap('requested at 09:03 UTC: flow 8 takes about 5 minutes'), await tap('requested at 23:59 UTC: flow 8 takes about 5 minutes. Look in Drafts'), await tap('already moved or no longer a draft')];
  const no3 = [await tap('the draft was requested at 09:03'), await tap('cannot move: reply draft already moved?'), await tap('id does not match the draft the server made')];
  check('the refusal filters: asked or already moved are answered, anything else goes to the assistant', yes3[0] === DTRASH_ASKED && yes3[1] === DTRASH_ASKED && yes3[2] === DTRASH_ALREADY && no3.every((x) => x === null), { yes3, no3 });
  w = db(); a = await fastDtrash(ENV, { id: 'ab12cd34', yes: true }, {}, { trash: () => { throw new Error('boom'); } }).catch(() => 'threw');
  check('a failure while asking: no false "moved" answer', a !== DTRASH_ASKED);
})();
// 12/11/2026 (ideas-lab 30, Michael: "do the addition"): a short read-only question to the fast Routine (Sonnet)
{
  const yes = ['\u05de\u05d4 \u05e4\u05d2 \u05d4\u05e9\u05d1\u05d5\u05e2?', '\u05de\u05ea\u05d9 \u05d4\u05db\u05d9\u05d5\u05dc \u05e9\u05dc \u05d4\u05de\u05dc\u05d2\u05d6\u05d4', '\u05db\u05de\u05d4 \u05d4\u05d3\u05e8\u05db\u05d5\u05ea \u05e4\u05ea\u05d5\u05d7\u05d5\u05ea', '\u05d9\u05e9 \u05de\u05e9\u05d4\u05d5 \u05d3\u05d7\u05d5\u05e3?', '\u05d0\u05d9\u05e4\u05d4 \u05d4\u05e0\u05d5\u05d4\u05dc \u05e9\u05dc \u05e2\u05d1\u05d5\u05d3\u05d4 \u05d1\u05d2\u05d5\u05d1\u05d4?', '\u05de\u05d4 \u05d1\u05e8\u05d0\u05e9\u05d5\u05df?', '\u05db\u05de\u05d4 \u05de\u05dc\u05d2\u05d6\u05d5\u05ea \u05d9\u05e9?'], no = ['\u05ea\u05db\u05d9\u05df \u05d8\u05d9\u05d5\u05d8\u05d4 \u05dc\u05e1\u05e4\u05e7', '\u05de\u05d4 \u05e2\u05dd \u05d4\u05de\u05d9\u05d9\u05dc \u05e9\u05dc \u05d2\u05d6\u05d9\u05ea', '\u05de\u05d4 \u05e7\u05e8\u05d4 \u05d1\u05ea\u05d0\u05d5\u05e0\u05d4 \u05d0\u05ea\u05de\u05d5\u05dc', '\u05ea\u05d5\u05d3\u05d4', '\u05d1\u05e6\u05e2', '\u05de\u05d4 \u05d4\u05de\u05e6\u05d1 \u05e2\u05dd \u05d3\u05dc\u05d9\u05e4\u05ea \u05d4\u05d0\u05de\u05d5\u05e0\u05d9\u05d4', '\u05e9\u05dc\u05d7 \u05dc\u05d9 \u05d0\u05ea \u05d4\u05d8\u05d5\u05e4\u05e1', '\u05de\u05d4 \u05db\u05ea\u05d5\u05d1 \u05d1\u05e1\u05e2\u05d9\u05e3 5 \u05d5\u05de\u05d4 \u05e6\u05e8\u05d9\u05da \u05dc\u05e2\u05d3\u05db\u05df', '\u05de\u05d4 \u05e2\u05dd \u05d4\u05d2\u05d6 \u05d1\u05de\u05d3\u05d7\u05e1\u05d9\u05dd?', '\u05de\u05d4 \u05e2\u05dd \u05d4\u05d0\u05e9?', '\u05d5\u05de\u05d4 \u05e2\u05dd \u05d4\u05ea\u05d0\u05d5\u05e0\u05d4'];
  check('fastModel: short read-only questions go fast (also "\u05de\u05dc\u05d2\u05d6\u05d4" is not gas, "\u05e8\u05d0\u05e9\u05d5\u05df" is not fire)', yes.every((x) => fastModel({ text: x }, null, 0)), yes.filter((x) => !fastModel({ text: x }, null, 0)));
  check('fastModel: a write, a draft, a form, a mail, safety words, "thanks" and "do it" stay on Opus', no.every((x) => !fastModel({ text: x }, null, 0)), no.filter((x) => fastModel({ text: x }, null, 0)));
  check('fastModel: a reply to a message, joined lines, a file, a button and a long line stay on Opus', !fastModel({ text: '\u05de\u05d4 \u05e4\u05d2?' }, 'x', 0) && !fastModel({ text: '\u05de\u05d4 \u05e4\u05d2?' }, null, 2) && !fastModel({ text: '\u05de\u05d4 \u05d6\u05d4?', media: {} }, null, 0) && !fastModel({ text: '\u05de\u05d4 \u05e4\u05d2?', choice: '1' }, null, 0) && !fastModel({ text: '\u05de\u05d4 \u05e4\u05d2 ' + 'x'.repeat(80) }, null, 0));
  // retro 12/11/2026: approvals, cancellations, one-word answers and injury words with "?" went to Sonnet
  { const ac = ['\u05de\u05d0\u05e9\u05e8\u003f', '\u05d0\u05d9\u05e9\u05d5\u05e8\u003f', '\u05d6\u05d4\u0020\u05de\u05d0\u05d5\u05e9\u05e8\u003f', '\u05d0\u05e4\u05e9\u05e8\u0020\u05dc\u05d0\u05e9\u05e8\u003f', '\u05db\u05df\u003f', '\u05d1\u05e1\u05d3\u05e8\u003f', '\u05d1\u05d8\u05dc\u003f', '\u05dc\u05d1\u05d8\u05dc\u0020\u05d0\u05ea\u0020\u05d6\u05d4\u003f', '\u05ea\u05d1\u05d8\u05dc\u003f', '\u05d1\u05d9\u05d8\u05d5\u05dc\u003f', '\u05e0\u05e4\u05d2\u05e2\u003f', '\u05d9\u05e9\u0020\u05e4\u05e6\u05d5\u05e2\u003f', '\u05de\u05d9\u0020\u05e0\u05e4\u05d2\u05e2\u003f', '\u05de\u05d9\u05e9\u05d4\u05d5\u0020\u05e0\u05e4\u05dc\u003f', '\u05d9\u05e9\u0020\u05e0\u05e4\u05d2\u05e2\u05d9\u05dd\u003f', '\u05e0\u05d7\u05ea\u05da\u003f'];
    check('fastModel: approve, cancel, a one-word answer and an injury with "?" stay on Opus', ac.every((x) => !fastModel({ text: x }, null, 0)), ac.filter((x) => fastModel({ text: x }, null, 0))); }
  { const ac2 = ['\u05de\u05d9\u0020\u05d0\u05d9\u05e9\u05e8\u003f', '\u05dc\u05de\u05d4\u0020\u05d1\u05d9\u05d8\u05dc\u05ea\u003f', '\u05de\u05d9\u05e9\u05d4\u05d5\u0020\u05e0\u05e9\u05e8\u05e3\u003f', '\u05de\u05d9\u05e9\u05d4\u05d5\u0020\u05d4\u05ea\u05d7\u05e9\u05de\u05dc\u003f', '\u05d9\u05e9\u0020\u05d3\u05dd\u003f', '\u05de\u05d9\u05e9\u05d4\u05d5\u0020\u05de\u05ea\u003f', '\u05d6\u05d4\u0020\u05de\u05b0\u05d0\u05bb\u05e9\u05b8\u05bc\u05c1\u05e8\u003f', '\u05d9\u05e9\u0020\u05e0\u05f3\u05e4\u05d2\u05e2\u003f'];
    check('fastModel: past-tense approve/cancel, more injury words, niqqud and geresh stay on Opus', ac2.every((x) => !fastModel({ text: x }, null, 0)), ac2.filter((x) => fastModel({ text: x }, null, 0))); }
  check('fastModel: infinitives, slashes, English and hidden characters stay on Opus', ['\u05de\u05d4 \u05e2\u05dd \u05dc\u05de\u05d7\u05d5\u05e7 \u05d0\u05ea \u05d4\u05e9\u05d5\u05e8\u05d4?', '\u05de\u05ea\u05d9 \u05dc\u05e9\u05dc\u05d5\u05d7?', '\u05db\u05de\u05d4 \u05dc\u05d4\u05d5\u05e1\u05d9\u05e3?', '\u05d0\u05d9\u05e4\u05d4 \u05d4\u05d2\u05d6/\u05d4\u05d7\u05e9\u05de\u05dc?', 'send the mail?', '\u05de\u05d4 \u200b\u05ea\u05e9\u05dc\u05d7?'].every((x) => !fastModel({ text: x }, null, 0)));
  const old = { url: 'u', token: 't', which: 'old' };
  const on = { ASSISTANT_FAST_FIRE_TOKEN: 'k', ASSISTANT_FAST_ON: '1' };
  check('fastFire: only with the token and the switch ASSISTANT_FAST_ON, only the main account', fastFire({}, old) === null && fastFire({ ASSISTANT_FAST_FIRE_TOKEN: 'k' }, old) === null && fastFire(on, { which: 'new' }) === null
    && fastFire(on, old).url === fireUrlOf(ASSISTANT_FAST_TRIGGER) && fastFire(on, old).which === 'fast');
}
console.log('\n8z. /chat: a tap on an older question does not run the newest one (security review 24/12/2026)');
// 01/01/2027: a forwarded message is someone else's words: no fast action on any of them, and the assistant is told
{
  const fwd = (text) => ({ id: 'wamid.f', type: 'text', text, forwarded: true, context: '', choice: null });
  const q = (ref) => ({ ref, text: '?' });
  const got = [
    fastRoute(fwd('\u05d1\u05e6\u05e2'), '', q('tourclose:ab12cd34')), fastRoute(fwd('\u05db\u05df'), '', q('calinvite:ab12cd34')),
    fastRoute(fwd('3'), '', prevAlert), fastRoute(fwd('\u05d4\u05e2\u05d5\u05d6\u05e8 \u05dc\u05d2\u05d9\u05de\u05d9\u05d9\u05dc'), '', null)];
  check('forwarded: no invite, no finding closed, no hazard choice, no account switch', got.every((r) => r === null), got);
  check('forwarded: not his rating of an answer', rateOf(fwd('\u05de\u05d3\u05d5\u05d9\u05e7'), '', { ref: 'pro', text: '?' }) === null && (rateOf({ text: '\u05de\u05d3\u05d5\u05d9\u05e7' }, '', { ref: 'pro', text: '?' }) || {}).good === true);
  check('his own typed yes still sends the invite', (fastRoute({ text: '\u05d1\u05e6\u05e2' }, '', q('calinvite:ab12cd34')) || {}).kind === 'cal_invite');
  const ft = fireText(fwd('x'), '', null, null, '', '', '', Date.now(), '', ''), own = fireText({ id: 'w', type: 'text', text: 'x' }, '', null, null, '', '', '', Date.now(), '', '');
  check('the assistant is told the message was forwarded, and only then', /forwarded \(server\)/.test(ft) && !/forwarded/.test(own), ft);
  const row = (forwarded) => ({ ts: new Date().toISOString(), event_type: 'owner_in', payload: Object.assign({ wamid: 'r1', text: 'x' }, forwarded ? { forwarded: true } : {}) });
  check('recent and joined lines mark a forwarded message', /forwarded/.test(recentLine([row(true)], 'w', Date.now())) && /forwarded/.test(joinedLine([row(true)])) && !/forwarded/.test(recentLine([row(false)], 'w', Date.now()) + joinedLine([row(false)])));
}
[['tourclose', 'tour_close'], ['calinvite', 'cal_invite'], ['calmove', 'cal_move']].forEach(([ref, kind]) => {
  const Q = '\u05dc\u05e1\u05d2\u05d5\u05e8 \u05d0\u05ea \u05dc\u05d9\u05e7\u05d5\u05d9 \u05d4\u05e1\u05d9\u05d5\u05e8 12: \u05e0\u05e7\u05d5\u05d3\u05d5\u05ea \u05e6\u05d1\u05d9\u05d8\u05d4 \u05d1\u05de\u05e1\u05d5\u05e2?';
  const prev = { ref: ref + ':newnew11', text: Q }, YES = '1. \u05d1\u05e6\u05e2';
  const is = (msg, about) => { const r = fastRoute(msg, about || null, prev); return !!r && r.kind === kind && r.id === 'newnew11' && r.yes === true; };
  const old = is({ text: YES, choice: 1, tapped: Q.replace('12', '11') }), none = is({ text: YES, choice: 1 });
  check(kind + ': a tap on an older question, or one whose message is not known, does nothing', !old && !none, { old, none });
  const now = is({ text: YES, choice: 1, tapped: Q }), typed = is({ text: '\u05d1\u05e6\u05e2', choice: null }), wa = is({ text: YES, choice: 1 }, 'assistant | q | ref ' + ref + ':newnew11 | 2026-12-24');
  // a calendar move is stricter: attendees get an update, so a typed yes counts only as a reply (DECISIONS 26/10/2026, review of #3780)
  check(kind + ': a tap on the newest question and a WhatsApp tap with its message count; a typed yes after it: ' + (kind === 'cal_move' ? 'no' : 'yes'), now && wa && typed === (kind !== 'cal_move'), { now, typed, wa });
});
console.log('\n9. one approval, one write; a tap on an older tour question closes nothing (24/12/2026)');
await (async () => {
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv' }, AT = new Date().toISOString();
  const db = (o) => {
    const w = { state: Object.assign({ tour_close_ask: JSON.stringify({ k: 'newnew11', id: 'th-12', note: 'second note', at: AT }) }, o.state || {}), closed: [], order: [] };
    globalThis.fetch = async (url, init) => {
      const u = decodeURIComponent(String(url)), mth = (init && init.method) || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st });
      if (u.includes('server_state')) {
        const key = (/key=eq\.([a-z_]+)/.exec(u) || [])[1];
        if (o.markFail && mth !== 'GET' && (key === 'small_ok_used' || String(init.body || '').includes('small_ok_used'))) return json({}, 500);
        if (mth === 'GET') return json(w.state[key] !== undefined ? [{ value: w.state[key], updated_at: AT }] : []);
        if (mth === 'DELETE') { delete w.state[key]; return new Response(null, { status: 204 }); }
        if (mth === 'PATCH') { w.state[key] = JSON.parse(init.body).value; w.order.push(key); return json([{ key }]); }
        JSON.parse(init.body).forEach((x) => { w.state[x.key] = x.value; w.order.push(x.key); });
        return json(JSON.parse(init.body), 201);
      }
      if (u.includes('/tour_hazards?') && mth === 'PATCH') { w.closed.push(JSON.parse(init.body)); w.order.push('close'); return json([{ id: 'th-12', n: 12, descr: 'x', s: '\u05e1\u05d2\u05d5\u05e8' }]); }
      return json([]);
    };
    return w;
  };
  const real = globalThis.fetch, tap = { text: '1. \u05d1\u05e6\u05e2', choice: 1, at: AT }, yes = (id) => ({ kind: 'tour_close', id, yes: true });
  let w = db({}), a = await fastTourClose(ENV, yes('oldold11'));
  const old = fastRoute(tap, 'assistant | q | ref tourclose:th-12 | 2026-12-24', null), a2 = await fastTourClose(ENV, old);
  check('a tap on an older question (another k, or a th- ref of before) closes nothing and keeps the newer request', a === TOUR_CLOSE_GONE && old.kind === 'tour_close' && a2 === TOUR_CLOSE_GONE && !w.closed.length && !!w.state.tour_close_ask, { a, a2 });
  w = db({ state: { tour_close_ask: JSON.stringify({ id: 'th-12', note: 'x', at: AT }) } });
  check('a request kept with no k matches nothing', await fastTourClose(ENV, { yes: true }) === TOUR_CLOSE_GONE && !w.closed.length);
  w = db({}); await runFast(ENV, '', tap, yes('newnew11'), {}, true);
  check('the newest question closes with its note, and the message is marked used BEFORE the close', w.closed.length === 1 && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(w.closed[0].ts) && w.closed[0].close_note === 'second note' && w.order[0] === 'small_ok_used' && w.order.indexOf('close') > 0 && JSON.parse(w.state.small_ok_used).f[0] === AT, w);
  w = db({ state: { small_ok_used: AT } }); let seen = {};
  check('a message a small write already used closes nothing', await runFast(ENV, '', tap, yes('newnew11'), seen, true) === false && !w.closed.length && seen.fast_fail === 'approval_mark', seen);
  w = db({ markFail: true });
  check('the mark cannot be saved: nothing closed', await runFast(ENV, '', tap, yes('newnew11'), {}, true) === false && !w.closed.length && !!w.state.tour_close_ask);
  w = db({}); await runFast(ENV, '', { text: '2. \u05dc\u05d0', choice: 2, at: AT }, { kind: 'tour_close', id: 'newnew11', yes: false }, {}, true);
  check('a "no" marks nothing and closes nothing', w.state.small_ok_used === undefined && !w.closed.length);
  globalThis.fetch = real;
})();
// 24/12/2026: a failed call used to lose his approval (the request was deleted before the action)
console.log('\n11. the approval outlives a passing failure, and runs once');
await (async () => {
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', ROUTINE_KEY: 'k' }, ID = 'ab12cd34', saveFetch = globalThis.fetch;
  let talkS = 'טיוטה'; // the training as a read finds it; null = the read fails
  // server_state with the version check of PostgREST, so two taps at once race as they do live
  function db(rows) {
    const w = {}; let n = 0;
    for (const k of Object.keys(rows)) w[k] = { value: JSON.stringify(rows[k]), updated_at: '2026-12-24T00:00:00.000Z' };
    globalThis.fetch = async (url, init) => {
      const u = new URL(String(url)), mth = (init && init.method) || 'GET', key = String(u.searchParams.get('key') || '').slice(3), ver = u.searchParams.get('updated_at');
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      await new Promise((r) => setTimeout(r, 1));
      if (u.pathname.endsWith('/toolbox_talks')) return talkS === null ? json({}, 503) : json([{ s: talkS }]);
      if (!u.pathname.endsWith('/server_state')) return json({ error: 'unexpected' }, 599);
      if (mth === 'GET') return json(w[key] ? [w[key]] : []);
      if (mth === 'DELETE') { delete w[key]; return new Response(null, { status: 204 }); }
      if (mth !== 'PATCH') return json({ error: 'unexpected' }, 599);
      if (!w[key] || ver !== 'eq.' + w[key].updated_at) return json([]);
      w[key] = JSON.parse(init.body); n++; return json([w[key]]);
    };
    return { get: (k) => (w[k] ? JSON.parse(w[k].value) : null), set: (k, v) => { w[k] = { value: JSON.stringify(v), updated_at: 'x' + (++n) }; } };
  }
  const at = new Date().toISOString(), mv = { id: 'AAMk1', subject: 'course', start: '2027-01-14T08:00', end: '2027-01-14T10:00' };
  const mv2 = Object.assign({}, mv, { id: 'AAMk2', subject: 'tour' });
  const okMove = { ok: true, status: 200, start: mv.start, end: mv.end };
  const runner = (answers) => { const o = { calls: [] }; o.op = async (e, b) => { o.calls.push(b); await new Promise((r) => setTimeout(r, 5)); const a = answers.length > 1 ? answers.shift() : answers[0]; return a; }; return o; };
  const yes = { id: ID, yes: true }, no = { id: ID, yes: false };
  const down = { ok: false, status: 200, error: 'graph 503' };

  let d = db({ cal_move_ask: { k: ID, at, mv } }), o = runner([down, okMove]);
  let a = await fastCalMove(ENV, yes, o);
  check('move, a passing failure: the request stays (not busy), and the answer carries the button', a && a.ref === 'calmove:' + ID && a.choices.length === 2 && (d.get('cal_move_ask') || {}).k === ID && !d.get('cal_move_ask').busy && a.text.indexOf('course (14/01/2027)') > 0, { a, st: d.get('cal_move_ask') });
  const again = fastRoute({ text: '1. \u05d1\u05e6\u05e2', choice: 1 }, 'assistant | x | ref calmove:' + ID + ' | t', null);
  a = await fastCalMove(ENV, again, o);
  check('move, the second tap works, a third finds nothing', typeof a === 'string' && a.indexOf('14/01/2027') > 0 && o.calls.length === 2 && await fastCalMove(ENV, yes, o) === CAL_MOVE_GONE && o.calls.length === 2, { a, n: o.calls.length });
  d = db({ cal_move_ask: { k: ID, at, mv } }); o = runner([okMove]);
  let two = await Promise.all([fastCalMove(ENV, yes, o), fastCalMove(ENV, yes, o)]);
  check('move, two taps at once: moved once, the other is told it is in work', o.calls.length === 1 && two.filter((x) => x === ASK_BUSY).length === 1, { two, n: o.calls.length });
  d = db({ cal_move_ask: { k: ID, at, mvs: [mv, mv2] } }); o = runner([okMove, down, okMove]);
  a = await fastCalMove(ENV, yes, o);
  check('several moves, one failed: only that one waits', ((d.get('cal_move_ask') || {}).mvs || []).length === 1 && d.get('cal_move_ask').mvs[0].id === 'AAMk2' && a.text.indexOf('[' + ID + '] 1 ') === 0 && a.text.indexOf('tour') > 0, { a, st: d.get('cal_move_ask') });
  await fastCalMove(ENV, yes, o);
  check('several moves, the next tap moves only what failed', o.calls.length === 3 && o.calls[2].id === 'AAMk2' && d.get('cal_move_ask') === null, o.calls.map((x) => x.id));
  d = db({ cal_move_ask: { k: ID, at, mv } }); o = runner([{ ok: false, status: 400, error: 'start in the past' }]);
  check('move, a final refusal: to the assistant as before, nothing waits', await fastCalMove(ENV, yes, o) === null && d.get('cal_move_ask') === null);
  d = db({ cal_move_ask: { k: ID, at, mv } }); o = runner([okMove]);
  check('move, "no": nothing runs, nothing waits', await fastCalMove(ENV, no, o) === CAL_MOVE_NO && !o.calls.length && d.get('cal_move_ask') === null);
  d = db({ cal_move_ask: { k: ID, at, mv, busy: new Date(Date.now() - 10 * 60e3).toISOString() + ' dead' } });
  check('a run that died in the middle: the next tap takes the request after 3 minutes', typeof await fastCalMove(ENV, yes, o) === 'string' && o.calls.length === 1);
  d = db({ cal_move_ask: { k: ID, at, mv } }); const newer = { k: 'zz99zz99', at, mv: mv2 };
  await fastCalMove(ENV, yes, { op: async () => { d.set('cal_move_ask', newer); return down; } });
  check('a newer question that came meanwhile is not overwritten', JSON.stringify(d.get('cal_move_ask')) === JSON.stringify(newer), d.get('cal_move_ask'));
  d = db({ cal_move_ask: { k: ID, at: new Date(Date.now() - 25 * 3600e3).toISOString(), mv } }); o = runner([okMove]);
  check('a request over a day old, or another key: nothing runs', await fastCalMove(ENV, yes, o) === CAL_MOVE_GONE && await fastCalMove(ENV, { id: 'zz99zz99', yes: true }, o) === CAL_MOVE_GONE && !o.calls.length);

  const ask = { k: ID, id: 'tt1', ts: 'T1', fp: 'f', why: 'x', at }, pub = { ok: true, status: 200, text: 'published' };
  const other = { ask: 'tap:tt9:T9', id: 'tt9', at };
  d = db({ talk_pub_ask: ask, talk_publish: [other, { ask: 'tap:tt1:T1', id: 'tt1', at }] }); o = runner([{ ok: false, status: 200, error: 'signature upload 503' }, pub]);
  a = await fastTalkPub(ENV, yes, o);
  check('publish, a passing failure: the request stays, the text opens with the code, the button is there', a && a.ref === 'talkpub:' + ID && a.text.indexOf('[' + ID + ']') === 0 && JSON.stringify(d.get('talk_pub_ask')) === JSON.stringify(ask), { a, st: d.get('talk_pub_ask') });
  check('publish, the "used" mark of this tap is dropped (else the next tap is refused), another mark stays', JSON.stringify(d.get('talk_publish')) === JSON.stringify([other]), d.get('talk_publish'));
  check('publish, the second tap works, a third finds nothing', await fastTalkPub(ENV, yes, o) === 'published' && await fastTalkPub(ENV, yes, o) === TALK_PUB_GONE && o.calls.length === 2, o.calls.length);
  d = db({ talk_pub_ask: ask }); o = runner([pub]); two = await Promise.all([fastTalkPub(ENV, yes, o), fastTalkPub(ENV, yes, o)]);
  check('publish, two taps at once: published once', o.calls.length === 1 && two.filter((x) => x === 'published').length === 1 && two.filter((x) => x === ASK_BUSY).length === 1, two);
  d = db({ talk_pub_ask: ask, talk_publish: [{ ask: 'tap:tt1:T1', id: 'tt1', at }] }); o = runner([{ ok: false, status: 400, why: 'changed', error: 'x' }]);
  a = await fastTalkPub(ENV, yes, o);
  check('publish, a final refusal (the draft changed): said, nothing waits, the mark stays', typeof a === 'string' && a.indexOf('changed') > 0 && d.get('talk_pub_ask') === null && d.get('talk_publish').length === 1, a);
  d = db({ talk_pub_ask: ask }); o = runner([pub]);
  check('publish, "no": nothing runs, nothing waits', await fastTalkPub(ENV, no, o) === TALK_PUB_NO && !o.calls.length && d.get('talk_pub_ask') === null);
  d = db({ talk_pub_ask: ask, talk_publish: [{ ask: 'tap:tt1:T1', id: 'tt1', at }] }); o = runner([{ ok: false, status: 400, why: 'used', error: 'x' }, pub]);
  a = await fastTalkPub(ENV, yes, o);
  check('publish, an earlier run marked the tap and died: the draft is still a draft, so the mark goes and the request stays; the next tap publishes', a && a.ref === 'talkpub:' + ID && d.get('talk_publish').length === 0 && await fastTalkPub(ENV, yes, o) === 'published', a);
  { const cut = { ok: false, status: 0, error: 'timeout' };
    d = db({ talk_pub_ask: ask }); talkS = 'פורסמה'; a = await fastTalkPub(ENV, yes, runner([cut]));
    check('publish, the answer was cut after the row was written: says it is published, nothing waits', a === TALK_PUB_ALREADY && d.get('talk_pub_ask') === null, a);
    d = db({ talk_pub_ask: ask }); talkS = null; a = await fastTalkPub(ENV, yes, runner([cut]));
    check('publish, cut and the row cannot be read: not clear, and never "not published"; the request waits', a.text.indexOf(TALK_PUB_UNSURE) > 0 && a.text.indexOf('לא פורסם') < 0 && d.get('talk_pub_ask').k === ID, a);
    a = await fastTalkPub(ENV, yes, runner([{ ok: false, status: 400, why: 'published', error: 'x' }]));
    check('publish, the next tap finds it published: says so', a === TALK_PUB_ALREADY && d.get('talk_pub_ask') === null, a); talkS = 'טיוטה'; }
  check('passing or final', [{ status: 0 }, { status: 200, error: 'read 503' }, { status: 200, why: 'limit' }].every(askPassing) && ![{ ok: true, status: 200 }, { status: 400 }, { status: 403 }, { status: 200, why: 'missing' }].some(askPassing));
  // refutation 24/12/2026, on the real cal_move: OneDrive keeps files, and a write can be cut after it arrived
  { const real = globalThis.fetch, day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), files = {}; let cut = 0;
    const M = (n) => ({ id: 'AAMkAGIabcdefghijklmnop1234567890abcdefghijklmnop' + n, subject: 'course ' + n, start: day + 'T08:00', end: day + 'T10:00', why: 'asked to move' });
    const drive = (rows) => { const dd = db(rows), sbf = globalThis.fetch; Object.keys(files).forEach((k) => delete files[k]);
      globalThis.fetch = async (url, init) => {
        const u = String(url), json = (x, st = 200) => new Response(JSON.stringify(x), { status: st });
        if (u.includes('/oauth_tokens')) return json([{ user_email: 'm', refresh_token: 'r', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite.All' }]);
        if (u.includes('graph.microsoft.com') && init && init.method === 'PUT') {
          const nm = u.split('/').pop().replace(/:$/, ''), key = decodeURIComponent(u);
          if (files[key] && u.includes('conflictBehavior=fail')) return json({ error: { message: 'An item with the same name already exists' } }, 409);
          files[key] = init.body; if (cut > 0) { cut--; throw new Error('The operation was aborted due to timeout'); }
          return json({ size: 1, name: nm }, 201); }
        return sbf(url, init); };
      return dd; };
    d = drive({ cal_move_ask: { k: ID, at, mv: M(1) } }); cut = 1;
    a = await fastCalMove(ENV, yes);
    const t1 = a && a.text, n1 = Object.keys(files).length, b = await fastCalMove(ENV, yes);
    check('a move cut after its file was written: "not clear", never "not moved"; the next tap writes no second file', n1 === 1 && /לא ברור אם הוזז/.test(t1) && !/לא הוזז/.test(t1) && typeof b === 'string' && b.indexOf('/' + day.slice(5, 7) + '/') > 0 && Object.keys(files).length === 1, { t1, b, files: Object.keys(files) });
    const three = { k: ID, at, mvs: [M(1), M(2), M(3)] };
    d = drive({ cal_move_ask: three }); await fastCalMove(ENV, yes); const all = Object.keys(files);
    d.set('cal_move_ask', Object.assign({}, three, { busy: new Date(Date.now() - 10 * 60e3).toISOString() + ' dead' })); delete files[all[2]];
    const c3 = await fastCalMove(ENV, yes);
    check('three moves, the run died after two: the next tap writes only the third', all.length === 3 && Object.keys(files).sort().join() === all.sort().join() && String(c3).indexOf('3 ') === 0, { c3, n: Object.keys(files) });
    globalThis.fetch = real; }
  // the whole way: runFast, the real cal_move with OneDrive down, WhatsApp mocked
  { const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    d = db({ cal_move_ask: { k: ID, at, mv: { id: 'AAMkAGIabcdefghijklmnop1234567890abcdefghijklmnop', subject: 'course', start: day + 'T08:00', end: day + 'T10:00', why: 'asked to move' } } });
    const sbf = globalThis.fetch, sent = [], logs = [];
    globalThis.fetch = async (url, init) => {
      const u = String(url), json = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (u.includes('graph.facebook.com')) { sent.push(String(init.body)); return json({ messages: [{ id: 'wamid.1' }] }); }
      if (u.includes('/notifications_log') && init && init.method === 'POST') { logs.push(...[].concat(JSON.parse(init.body))); return json([]); }
      return sbf(url, init);
    };
    const seen = {}, E2 = Object.assign({ META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 't', OWNER_WA: '972500000000' }, ENV);
    const ran = await runFast(E2, '972500000000', { id: 'w1', text: 'x', choice: 1 }, { kind: 'cal_move', id: ID, yes: true }, seen);
    const st = d.get('cal_move_ask');
    check('runFast: the failure goes to him with the buttons, and is logged with the ref a tap needs', ran === true && seen.fast === 'cal_move' && sent.some((x) => x.indexOf('interactive') > 0) && logs.some((l) => l.event_type === 'assistant' && l.payload.ref === 'calmove:' + ID) && st && st.k === ID && !st.busy, { ran, seen, sent, logs, st }); }
  globalThis.fetch = saveFetch;
})();
console.log('\n9. the hazard answer does not overwrite a line added meanwhile (24/12/2026)');
for (const [src, table, col] of [['trustee_hazard', 'trustee_reports', 'mgr_note'], ['near_miss', 'near_miss', 'notes']]) {
  for (const before of ['old line', null]) {
    for (const added of [false, true]) {
      // a one-row table that honours the filter on the note column, as PostgREST does
      let val = before;
      const patches = [];
      globalThis.fetch = async (u, init) => {
        const url = new URL(String(u)), method = (init && init.method) || 'GET';
        const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
        if (method === 'GET') { const row = { id: 'r9', [col]: val }; if (added) val = (val ? val + ' | ' : '') + 'added meanwhile'; return json([row]); }
        const f = url.searchParams.get(col);
        patches.push(url.pathname + url.search);
        if (f !== null && f !== (val === null ? 'is.null' : 'eq.' + val)) return json([]);
        val = JSON.parse(init.body)[col];
        return json([{ id: 'r9', [col]: val }]);
      };
      const ans = await fastHazard({ SUPABASE_SERVICE_ROLE_KEY: 'srv' }, { src, id: 'r9', choice: 2 });
      const name = table + '.' + col + (before ? '' : ' (empty)') + ': ';
      if (added) check(name + 'a line added between read and write stays; no confirmation, the assistant answers', ans === null && val === (before ? before + ' | ' : '') + 'added meanwhile' && patches.length === 1, { ans, val, patches });
      else check(name + 'unchanged row: the choice is appended and confirmed', ans === fastHazardText(2, true) && String(val).startsWith(before ? before + ' | ' : HAZARD_OPTIONS[1]) && String(val).includes(HAZARD_OPTIONS[1]), { ans, val, patches });
    }
  }
}
console.log('\n12. a tap takes the request once, and a passing failure puts it back (25/12/2026, run)');
await (async () => {
  const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', ROUTINE_KEY: 'k', META_PHONE_NUMBER_ID: 'P', META_ACCESS_TOKEN: 't' }, AT = new Date().toISOString(), real = globalThis.fetch;
  const world = (state, o = {}) => {
    const db = stateMock(state), w = { db, closed: [], meta: [], hz: 'open', n: {} };
    globalThis.fetch = async (url, init = {}) => {
      const u = decodeURIComponent(String(url)), m = init.method || 'GET', json = (x, st = 200) => new Response(JSON.stringify(x), { status: st });
      const hit = Object.keys(o.failOnce || {}).find((k) => u.includes(k) && m === o.failOnce[k]);
      if (hit && !w.n[hit]) { w.n[hit] = 1; return json({}, 503); }
      if (u.includes('/rest/v1/server_state') && m === 'DELETE') { delete db.state[(/key=eq\.([a-z_]+)/.exec(u) || [])[1]]; return new Response(null, { status: 204 }); }
      if (u.includes('/rest/v1/server_state')) return db.handle(url, init);
      if (u.includes('/tour_hazards?') && m === 'PATCH') { await new Promise((r) => setTimeout(r, 3)); if (w.hz !== 'open') return json([]); w.hz = 'closed'; w.closed.push(JSON.parse(init.body)); return json([{ id: 'th-12', n: 12, descr: 'x', s: '\u05e1\u05d2\u05d5\u05e8' }]); }
      if (u.includes('graph.facebook.com')) { const b = JSON.parse(init.body || '{}'); w.meta.push(String((b.text && b.text.body) || (b.interactive && b.interactive.body.text) || '')); return json({ messages: [{ id: 'wamid.o' + w.meta.length }] }); }
      if (u.includes('/notification_prefs')) return json([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]);
      return json([]);
    };
    return w;
  };
  const ask = (key) => JSON.parse(world.cur.db.state[key] || 'null'), tap = (at) => ({ text: '1. \u05d1\u05e6\u05e2', choice: 1, at: at || AT });
  // tour_close: the close cannot be written once
  let w = world.cur = world({ tour_close_ask: JSON.stringify({ k: 'newnew11', id: 'th-12', note: 'n', at: AT }) }, { failOnce: { '/tour_hazards?': 'PATCH' } });
  let threw = false; try { await fastTourClose(ENV, { kind: 'tour_close', id: 'newnew11', yes: true }); } catch (e) { threw = true; }
  check('tour_close, the close cannot be written: nothing closed and the request is back, free for another tap (before: deleted)', threw && !w.closed.length && ask('tour_close_ask') && ask('tour_close_ask').k === 'newnew11' && !ask('tour_close_ask').busy, w.db.state);
  const again = await fastTourClose(ENV, { kind: 'tour_close', id: 'newnew11', yes: true });
  check('... and his next tap closes it, once, and ends the request', typeof again === 'string' && again !== TOUR_CLOSE_GONE && w.closed.length === 1 && ask('tour_close_ask') === null && await fastTourClose(ENV, { kind: 'tour_close', id: 'newnew11', yes: true }) === TOUR_CLOSE_GONE, [again, w.db.state]);
  w = world.cur = world({ tour_close_ask: JSON.stringify({ k: 'newnew11', id: 'th-12', note: 'n', at: AT }) });
  const both = await Promise.all([1, 2].map(() => fastTourClose(ENV, { kind: 'tour_close', id: 'newnew11', yes: true }).catch((e) => 'threw')));
  check('tour_close, two taps at the same moment: one close, the other hears it is being handled or is turned away', w.closed.length === 1 && both.filter((x) => x === ASK_BUSY || x === 'threw' || x === TOUR_CLOSE_GONE).length === 1, both);
  // works_cond: the permit cannot be read once
  w = world.cur = world({ works_cond_ask: JSON.stringify({ k: 'abcd1234', at: AT, id: 'wk-2027-01-01-1', fp: 'x', cond: ['a'] }) }, { failOnce: { '/ptw?': 'GET' } });
  const w1 = await fastWorksCond(ENV, { kind: 'works_cond', id: 'abcd1234', yes: true });
  check('works_cond, the permit cannot be read: said, and the request is kept for another tap (before: "not approved (read 503)" and deleted)', w1 === WH.WORKS_COND_LATER && !!w1 && ask('works_cond_ask') && ask('works_cond_ask').k === 'abcd1234' && !ask('works_cond_ask').busy, [w1, w.db.state]);
  const w2 = await fastWorksCond(ENV, { kind: 'works_cond', id: 'abcd1234', yes: true });
  check('... the next tap reaches the approval itself (here: no such permit), and the request is ended', w2 !== WORKS_COND_GONE && w2 !== WH.WORKS_COND_LATER && /missing/.test(w2) && ask('works_cond_ask') === null && await fastWorksCond(ENV, { kind: 'works_cond', id: 'abcd1234', yes: true }) === WORKS_COND_GONE, [w2, w.db.state]);
  // ctr_cond: the list of contractors cannot be read once
  w = world.cur = world({ ctr_cond_ask: JSON.stringify({ k: 'abcd1234', at: AT, rid: 'c1', lines: ['\u05de\u05d8\u05e3 \u05d1\u05e7\u05e8\u05d1\u05ea \u05de\u05e7\u05d5\u05dd'], sat: AT }) }, { failOnce: { 'key=eq.ctr_links': 'GET' } });
  let seen = {}; const c1 = await runFast(ENV, '972500000000', tap(), { kind: 'ctr_cond', id: 'abcd1234', yes: true }, seen, false);
  check('ctr_cond, the contractors cannot be read: no answer from the fast lane, and the request is kept (before: deleted)', c1 === false && seen.fast_fail === 'ctr_cond' && ask('ctr_cond_ask') && ask('ctr_cond_ask').k === 'abcd1234' && !ask('ctr_cond_ask').busy, [seen, w.db.state]);
  seen = {}; const c2 = await runFast(ENV, '972500000000', tap(new Date(Date.now() + 1000).toISOString()), { kind: 'ctr_cond', id: 'abcd1234', yes: true }, seen, false);
  check('... the next tap gets its answer, and the request is ended', c2 === true && seen.fast === 'ctr_cond' && ask('ctr_cond_ask') === null && w.meta.length === 1, [seen, w.meta]);
  // cal_invite: two taps at the same moment
  w = world.cur = world({ cal_invite_ask: JSON.stringify({ k: 'ab12cd34', at: AT, inv: { subject: 'x', start: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10) + 'T10:00', end: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10) + 'T11:00', attendees: [] } }) });
  const s1 = {}, s2 = {};
  await Promise.all([runFast(ENV, '972500000000', tap(), { kind: 'cal_invite', id: 'ab12cd34', yes: true }, s1, false), runFast(ENV, '972500000000', tap(new Date(Date.now() + 2000).toISOString()), { kind: 'cal_invite', id: 'ab12cd34', yes: true }, s2, false)]);
  check('cal_invite, two taps at the same moment: only one goes on to the invite, the other hears it is being handled (before: two invites)', w.meta.filter((x) => x === ASK_BUSY).length === 1 && w.meta.filter((x) => x === CAL_INVITE_GONE).length === 0, [w.meta, s1, s2]);
  // 25/12/2026 (security review): the end of the request is the only thing that stops a second tap. When it cannot be
  // written, nothing may go out: before, the invite / the approval went out, the request stayed, and a tap 3 minutes later did it again
  const endFails = (w, key) => { // the second write on the request (askEnd) fails; what is fetched after it is kept in w.after
    const f = globalThis.fetch; let n = 0; w.after = null; w.puts = [];
    globalThis.fetch = async (url, init = {}) => {
      const u = decodeURIComponent(String(url)), m = init.method || 'GET';
      // OneDrive answers, so an invite that is tried is really written (the request file of flow 6)
      if (u.includes('/oauth_tokens?')) return new Response(JSON.stringify([{ user_email: 'm@example.com', refresh_token: 'r', access_token: 'a', expires_at: new Date(Date.now() + 36e5).toISOString(), scope: '' }]));
      if (u.includes('graph.microsoft.com') && m === 'PUT') { w.puts.push(u); return new Response(JSON.stringify({ id: 'f' + w.puts.length, name: 'x.txt' }), { status: 201 }); }
      if (key && u.includes('/rest/v1/server_state') && u.includes('key=eq.' + key) && m === 'PATCH' && ++n === 2) { w.after = []; return new Response('{}', { status: 503 }); }
      if (w.after && !u.includes('graph.facebook.com') && !u.includes('/notification_prefs') && !u.includes('/notifications_log')) w.after.push(m + ' ' + u.slice(0, 120));
      return f(url, init);
    };
  };
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  const invSt = () => ({ cal_invite_ask: JSON.stringify({ k: 'ab12cd34', at: AT, inv: { subject: 'safety walk', start: day + 'T10:00', end: day + 'T11:00', to: 'a@example.com', body: 'hello' } }) });
  const tapInv = async (sn, at) => runFast(ENV, '972500000000', tap(at), { kind: 'cal_invite', id: 'ab12cd34', yes: true }, sn, false);
  w = world.cur = world(invSt()); endFails(w, null); seen = {};
  const e0 = await tapInv(seen);
  check('cal_invite in this world, nothing fails: one invite is written and the request is ended', e0 === true && w.puts.length === 1 && ask('cal_invite_ask') === null, [e0, seen, w.puts.length]);
  w = world.cur = world(invSt()); endFails(w, 'cal_invite_ask'); seen = {};
  const e1 = await tapInv(seen);
  check('cal_invite, the end of the request cannot be written: no invite is made, and the fast lane says it failed', e1 === false && seen.fast_fail === 'cal_invite' && w.puts.length === 0 && Array.isArray(w.after) && w.after.length === 0 && ask('cal_invite_ask') && ask('cal_invite_ask').k === 'ab12cd34', [e1, seen, w.puts.length, w.after]);
  // 3 minutes later the take is free again: his next tap makes the invite, the only one
  { const st = ask('cal_invite_ask'); st.busy = new Date(Date.now() - WH.ASK_BUSY_MS - 1000).toISOString() + ' old'; w.db.set('cal_invite_ask', JSON.stringify(st)); }
  seen = {}; const e2 = await tapInv(seen, new Date(Date.now() + 3000).toISOString());
  check('... and the tap after ' + (WH.ASK_BUSY_MS / 60e3) + ' minutes makes the one invite (before: this was the second)', e2 === true && w.puts.length === 1 && ask('cal_invite_ask') === null, [e2, seen, w.puts.length]);
  w = world.cur = world({ works_cond_ask: JSON.stringify({ k: 'abcd1234', at: AT, id: 'wk-2027-01-01-1', fp: 'x', cond: ['a'] }) }); endFails(w, 'works_cond_ask');
  let wThrew = false, wOut = null; try { wOut = await fastWorksCond(ENV, { kind: 'works_cond', id: 'abcd1234', yes: true }); } catch (e) { wThrew = true; }
  check('works_cond, the end of the request cannot be written: the approval does not run', wThrew && wOut === null && Array.isArray(w.after) && w.after.length === 0 && ask('works_cond_ask') && ask('works_cond_ask').k === 'abcd1234', [wThrew, wOut, w.after]);
  w = world.cur = world({ ctr_cond_ask: JSON.stringify({ k: 'abcd1234', at: AT, rid: 'c1', lines: ['\u05de\u05d8\u05e3 \u05d1\u05e7\u05e8\u05d1\u05ea \u05de\u05e7\u05d5\u05dd'], sat: AT }) }); endFails(w, 'ctr_cond_ask'); seen = {};
  const e3 = await runFast(ENV, '972500000000', tap(), { kind: 'ctr_cond', id: 'abcd1234', yes: true }, seen, false);
  check('ctr_cond, the end of the request cannot be written: the conditions are not handled, and the fast lane says it failed', e3 === false && seen.fast_fail === 'ctr_cond' && Array.isArray(w.after) && w.after.length === 0 && ask('ctr_cond_ask') && ask('ctr_cond_ask').k === 'abcd1234', [e3, seen, w.after]);
  globalThis.fetch = real;
})();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
