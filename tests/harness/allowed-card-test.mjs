// "What are you allowed to do" (25/12/2026, functions/_allowed.js): the three lists Michael gets are tied to the server.
// A new routine-db op with no line in the card, an op the server gates behind Michael's approval listed as "alone", or a
// fact behind a "never" line that is no longer true in the code = red.
import { CARD, CARD_HIDDEN, ASK_NAME_ONLY, ALONE_LOGGED, CARD_MAX, CARD_TITLE, cardOps, allowedCard } from './_build/_allowed.mjs';
import { onRequest, SMALL_OPS, CAL_SERVER_ONLY, DEL_TABLES, COLUMNS, TABLES } from './_build/routine-db.mjs';
import { LOG_OPS, SMALL_DB_OPS } from './_build/_claudelog.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { internalPath } from './lib/internal.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(/^(project-files\/|STATUS\.md$|DECISIONS\.md$)/.test(rel) ? internalPath(rel) : path.join(ROOT, rel), 'utf8'); // INTERNAL_DIR (25/12/2026)
const rdb = read('functions/api/routine-db.js');
const serverOps = [...new Set([...rdb.matchAll(/body\.op === '([a-z0-9_]+)'/g)].map((m) => m[1]))].sort();
const place = cardOps();

console.log('\n1. every op of the server has exactly one place');
check('found the ops in routine-db.js (sanity)', serverOps.length >= 150, serverOps.length);
const missing = serverOps.filter((op) => !place[op]);
check('no op without a line in the card (a new op: add it to CARD or CARD_HIDDEN in functions/_allowed.js)', missing.length === 0, missing);
const stale = Object.keys(place).filter((op) => serverOps.indexOf(op) < 0);
check('no line names an op the server no longer has', stale.length === 0, stale);
check('no op sits in two lines', Object.keys(place).filter((op) => place[op] === 'twice').length === 0, Object.keys(place).filter((op) => place[op] === 'twice'));
check('every hidden op carries its reason', Object.values(CARD_HIDDEN).every((r) => typeof r === 'string' && r.length >= 8));

console.log('\n2. what the server gates behind Michael is never listed as "alone"');
const alone = Object.keys(place).filter((op) => place[op] === 'alone');
const isAsk = (op) => place[op] === 'ask';
const gated = [...new Set(SMALL_OPS.concat(SMALL_DB_OPS, CAL_SERVER_ONLY))];
check('the small database writes and the calendar ops (SMALL_OPS, SMALL_DB_OPS, CAL_SERVER_ONLY) wait for his "do it"', gated.length >= 9 && gated.every(isAsk), gated.filter((op) => !isAsk(op)));
// an op whose own request takes Michael's words in "approved": the field list right after the op's name
const approved = serverOps.filter((op) => { const i = rdb.indexOf("body.op === '" + op + "'"); return /'approved'|body\.approved/.test(rdb.slice(i, i + 700)); });
check('an op that takes "approved" waits for his "do it"', approved.length >= 5 && approved.every(isAsk), approved.filter((op) => !isAsk(op)));
const asks = serverOps.filter((op) => /_ask$/.test(op) && ASK_NAME_ONLY.indexOf(op) < 0);
check('a question to Michael (*_ask) is in the "do it" list', asks.length >= 8 && asks.every(isAsk), asks.filter((op) => !isAsk(op)));
check('the three *_ask names that ask nobody are named, and the server says so for gemini_ask', ASK_NAME_ONLY.every((op) => serverOps.indexOf(op) >= 0) && /despite the name it asks no one/.test(rdb));
const loggedAlone = alone.filter((op) => Object.prototype.hasOwnProperty.call(LOG_OPS, op));
check('a write the Claude Log records is "alone" only with a written reason (ALONE_LOGGED)', loggedAlone.every((op) => ALONE_LOGGED[op]), loggedAlone.filter((op) => !ALONE_LOGGED[op]));
check('every ALONE_LOGGED op is really in the "alone" list', Object.keys(ALONE_LOGGED).every((op) => place[op] === 'alone'), Object.keys(ALONE_LOGGED).filter((op) => place[op] !== 'alone'));
const logged = Object.keys(LOG_OPS).filter((op) => serverOps.indexOf(op) >= 0);
check('every other logged write (Microsoft 365, database) waits for him or is plumbing', logged.every((op) => isAsk(op) || place[op] === 'hidden' || ALONE_LOGGED[op]), logged.filter((op) => !(isAsk(op) || place[op] === 'hidden' || ALONE_LOGGED[op])));
// pairs: which lines the "approved" probe must and must not catch
const takes = (line) => /'approved'|body\.approved/.test(line);
check('the "approved" probe: 3 real lines caught', ["for (const k of Object.keys(body)) if (['op', 'agent', 'why', 'id', 'subject', 'start', 'end', 'approved', 'req'].indexOf(k) < 0)", 'const okTs = await smallOwnerOk(url, h, body.approved);', "['op', 'agent', 'why', 'approved', 'doc', 'n']"].every(takes));
check('the "approved" probe: 3 real lines not caught', !["for (const k of Object.keys(body)) if (['op', 'agent', 'why', 'kind'].indexOf(k) < 0)", "// no \"approved\" field: like mail_draft it only makes a draft", 'select=supplier,num,approved_at'].some(takes));

console.log('\n3. the facts behind "never"');
// security review 25/12/2026: the probe looked only for the Graph address, so a new sendMailTo with the assistant's own text
// passed. Every line of routine-db.js that names sendMailTo must be one of the known places: the import, and the four
// works ops that hand it to works.js, which builds the mail itself (the request carries no text: only op, agent, id,
// closed). Returns the lines that are not known (and a note when a works op takes a new field).
const MAIL_KNOWN = [
  /^import \{ accessToken, putFile, sendMailTo, runLeased \} from '\.\.\/_onedrive\.js';$/,
  /^try \{ return jsonResp\(await (worksTryMail|worksMailNow|worksApproveMail)\(env, new Date\(\), \{ accessToken, sendMailTo \}\), 200, \{\}\); \}$/,
  /^try \{ return jsonResp\(await worksPermit\(env, String\(body\.id\), body\.closed === true, \{ accessToken, sendMailTo \}\), 200, \{\}\); \}$/,
  // 25/12/2026 (owner gate): works_mail_now hands the gate of Michael's "do it" too; still no text and no recipients from the request
  /^const out = await worksMailNow\(env, new Date\(\), \{ accessToken, sendMailTo, gate, again: body\.again === true \}\);$/,
];
const MAIL_OPS = { works_try_mail: "['op', 'agent']", works_mail_now: "['op', 'agent', 'approved', 'again']", works_approve_mail: "['op', 'agent']", works_permit: "['op', 'agent', 'id', 'closed']" };
function mailSends(src) {
  const bad = src.split('\n').map((l) => l.trim()).filter((l) => /sendMail(To)?\b/.test(l) && !/graph\.microsoft\.com\/v1\.0\/me\/sendMail/.test(l) && !MAIL_KNOWN.some((re) => re.test(l)));
  for (const op of Object.keys(MAIL_OPS)) {
    const i = src.indexOf("body.op === '" + op + "'");
    if (i < 0 || src.slice(i, i + 300).indexOf("for (const k of Object.keys(body)) if (" + MAIL_OPS[op] + ".indexOf(k) < 0) return jsonResp({ ok: false, error: 'field not allowed: ' + k }, 400, {});") < 0) bad.push(op + ': the fields of the request changed');
  }
  return bad;
}
const probes = {
  // only the diagnostic mail to the connected account itself is sent from this file; a mail to a person is a draft file for the flow
  mail_draft_only: () => {
    const sends = [...rdb.matchAll(/graph\.microsoft\.com\/v1\.0\/me\/sendMail/g)];
    const i = rdb.indexOf("body.op === 'mail_probe'"), j = rdb.indexOf('/me/sendMail');
    return sends.length === 1 && i > 0 && j > i && j - i < 2500 && /toRecipients: \[\{ emailAddress: \{ address: at\.email \} \}\]/.test(rdb.slice(i, j + 200))
      && ['mail_draft', 'mail_forward', 'mail_bundle'].every((op) => /\u05d8\u05d9\u05d5\u05d8/.test(LOG_OPS[op] || ''))
      && mailSends(rdb).length === 0;
  },
  no_permanent_delete: () => !/permanentDelete/.test(rdb + read('functions/_onedrive.js') + read('functions/_draftlate.js')) && !/mailFolders\/[^'"`]*\/messages\/[^'"`]*['"`],\s*\{\s*method: 'DELETE'/.test(rdb) && !/me\/messages\/[^;]*method: 'DELETE'/.test(rdb),
  ncr_never_deleted: () => ['ncr', 'ncr_ai', 'trustee_reports'].every((t) => !Object.prototype.hasOwnProperty.call(DEL_TABLES, t)) && !/rest\/v1\/(ncr|ncr_ai|trustee_reports)\?[^;]*method: 'DELETE'/.test(rdb) && TABLES.indexOf('ncr_ai') < 0,
  medical_expiry_only: () => JSON.stringify(COLUMNS.med) === '["id","e"]' && JSON.stringify(COLUMNS.hearing_tests) === '["id","e"]',
  no_teams_write: () => !fs.readdirSync(path.join(ROOT, 'functions'), { recursive: true }).filter((f) => /\.js$/.test(String(f))).some((f) => /graph\.microsoft\.com\/v1\.0\/(teams|chats|me\/chats|me\/joinedTeams)/.test(read(path.join('functions', String(f))))),
};
for (const line of CARD.never) check('never: ' + line.probe + ' holds in the code', typeof probes[line.probe] === 'function' && probes[line.probe]() === true);
check('the mail probe: the server as it is has no unknown send', mailSends(rdb).length === 0, mailSends(rdb));
check('the mail probe: 3 new sends are caught', ["      const r = await sendMailTo(tok, body.to, body.subject, body.text);", "      await sendMailTo(at.token, [m.email], 'x', String(body.html));", "      try { return jsonResp(await worksMailNow(env, new Date(), { accessToken, sendMailTo }, body.text), 200, {}); }"].every((l) => mailSends(rdb + '\n' + l).length === 1));
check('the mail probe: a works op that starts to take a text field is caught', mailSends(rdb.replace("if (body.op === 'works_mail_now') {\n      for (const k of Object.keys(body)) if (['op', 'agent', 'approved', 'again']", "if (body.op === 'works_mail_now') {\n      for (const k of Object.keys(body)) if (['op', 'agent', 'approved', 'again', 'text']")).length === 1);
check('the mail probe: 3 lines that send nothing are not caught', mailSends(rdb + "\n// the flow sends the mail, not this file\nconst mailSendTo = 1;\nconst note = 'send mail to nobody';").length === 0);
check('every probe belongs to a line', Object.keys(probes).every((p) => CARD.never.some((x) => x.probe === p)));

console.log('\n4. the card itself');
const c = allowedCard();
check('three lists, each with lines', ['alone', 'ask', 'never'].every((k) => Array.isArray(c.lists[k]) && c.lists[k].length >= 3), c.lists);
check('the text fits one WhatsApp list (' + c.text.length + ' of ' + CARD_MAX + ')', c.text.length <= CARD_MAX, c.text.length);
check('the text carries every line', [].concat(c.lists.alone, c.lists.ask, c.lists.never).every((t) => c.text.indexOf('- ' + t) >= 0));
check('keyboard characters only (no long dash, no curly quotes, no hidden marks)', !/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(c.text));
check('no raw Hebrew in the module (CLAUDE.md rule 1)', !/[\u0590-\u05ff]/.test(read('functions/_allowed.js')));
check('no op name and no internal id reaches Michael', !/[a-z]+_[a-z]+/.test(c.text));

// security review 25/12/2026: the card promised what the server does not enforce
const lineOf = (op) => CARD.alone.concat(CARD.ask).find((x) => x.ops.indexOf(op) >= 0) || { t: '' };
check('the title says "by my rules", and does not promise "by the server\'s code"', /\u05dc\u05e4\u05d9 \u05d4\u05db\u05dc\u05dc\u05d9\u05dd \u05e9\u05dc\u05d9/.test(CARD_TITLE) && !/\u05e7\u05d5\u05d3 \u05d4\u05e9\u05e8\u05ea/.test(c.text), CARD_TITLE);
// ops the server runs on the request alone (no "approved" field, no tap): his own request is the approval
// 25/12/2026 (owner gate): ctr_remind and works_mail_now left this list, the server now asks for his "do it" in `approved`
const onRequest_ = ['sign_now', 'talk_video_draft'];
check('ctr_remind and works_mail_now take his "do it" in `approved` (the gate of the small writes), and sit in the "ask" list', ['ctr_remind', 'works_mail_now'].every((op) => approved.indexOf(op) >= 0 && isAsk(op)), approved);
check('ops with no approval field in the server sit under "only when you asked, or after your do it"', onRequest_.every((op) => isAsk(op) && approved.indexOf(op) < 0) && /\n\u05e8\u05e7 \u05db\u05e9\u05d1\u05d9\u05e7\u05e9\u05ea, \u05d0\u05d5 \u05d0\u05d7\u05e8\u05d9 "\u05d1\u05e6\u05e2" \u05e9\u05dc\u05da:\n/.test(c.text), c.text.split('\n').filter((l) => /:$/.test(l)));
check('the OneDrive line names its exception: the regular filing of induction forms (docs.md 0b8 files them with no question)', /\u05d7\u05d5\u05e5 \u05de\u05ea\u05d9\u05d5\u05e7 \u05e7\u05d1\u05d5\u05e2 \u05e9\u05dc \u05d8\u05e4\u05e1\u05d9 \u05e7\u05dc\u05d9\u05d8\u05d4/.test(lineOf('od_move').t) && /^0\u05d18\. .*\u05d5\u05dc\u05d0 \u05e9\u05d5\u05d0\u05dc\u05d9\u05dd "\u05dc\u05ea\u05d9\u05d9\u05e7\?"/m.test(read('project-files/wa-topics/docs.md')), lineOf('od_move').t);
check('the works line says a mail goes out (works_mail_now sends the fixed works mail to the list)', /\u05de\u05d9\u05d9\u05dc/.test(lineOf('works_mail_now').t), lineOf('works_mail_now').t);
check('"tell me when": the three ops are "alone" (a watch, read only, one message to Michael), and the line says so', ['notify_when', 'notify_list', 'notify_off'].every((op) => place[op] === 'alone') && /\u05ea\u05d5\u05d3\u05d9\u05e2 \u05dc\u05d9 \u05db\u05e9/.test(lineOf('notify_when').t), lineOf('notify_when').t);

console.log('\n5. the op: read only, the same card');
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', SUPABASE_URL: 'https://sb.test' };
const calls = [];
globalThis.fetch = async (u, init) => { calls.push([String(u), (init && init.method) || 'GET']); return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }); };
const call = async (body, key) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': key || 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { s: r.status, j: await r.json().catch(() => null) }; };
const r1 = await call({ op: 'allowed_card', agent: 'routine-wa-assistant' });
check('allowed_card answers the card', r1.s === 200 && r1.j && r1.j.ok === true && r1.j.text === c.text && JSON.stringify(r1.j.lists) === JSON.stringify(c.lists), r1);
check('it writes nothing', calls.every((x) => x[1] === 'GET'), calls.filter((x) => x[1] !== 'GET'));
const r2 = await call({ op: 'allowed_card', agent: 'routine-wa-assistant' }, 'wrong');
check('without the key it is refused like every op', r2.s !== 200 || !(r2.j && r2.j.text), r2);

console.log('\n6. the assistant knows the command');
const cmds = read('project-files/wa-topics/commands.md'), core = read('project-files/routine-wa-core.md');
check('commands.md has the command and the op', /\u05de\u05d4 \u05de\u05d5\u05ea\u05e8 \u05dc\u05da/.test(cmds) && /allowed_card/.test(cmds));
check('the core sends the command to commands.md', /\u05de\u05d4 \u05de\u05d5\u05ea\u05e8 \u05dc\u05da/.test(core));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
