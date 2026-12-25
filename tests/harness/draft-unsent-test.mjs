// A draft that was made and not sent (25/12/2026, functions/_draftunsent.js): two working days after the server made a
// mail draft that the mail-triage agent still saw in Drafts, the morning update carries one line, once per draft.
// The server takes file names only from the agent, and only ones of its own drafts_made.
import { DU_SAID_KEY, DU_WORKDAYS, DU_MAX_DAYS, DU_FRESH_MS, DU_FILE_RE, DU_SHOW, workdaysSince, duLeft, duPick, duLine, duSaidNext, draftUnsentRead, draftUnsentMark } from './_build/_draftunsent.mjs';
import { run, SEP } from './_build/wa-morning.mjs';
import { STATE_READ, STATE_WRITE } from './_build/routine-db.mjs';
import { stateMock } from './lib/state-mock.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { internalPath } from './lib/internal.mjs'; // INTERNAL_DIR (25/12/2026)
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  \u2713 ' + l); } else { fail++; console.log('  \u2717 ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DAY = 864e5, T = (s) => Date.parse(s);
const F = (n) => '2027011' + n + '-' + String(n).repeat(16) + '.txt';
// January 2027, winter (Israel = UTC+2): 10 Sunday, 11 Monday, 12 Tuesday, 13 Wednesday, 14 Thursday, 15 Friday, 16 Saturday, 17 Sunday

console.log('\n1. working days in Israel (Sunday to Thursday)');
check('Monday to Wednesday morning = 2', workdaysSince(T('2027-01-11T08:00:00Z'), T('2027-01-13T05:45:00Z')) === 2);
check('Monday to Tuesday = 1; the same day = 0', workdaysSince(T('2027-01-11T08:00:00Z'), T('2027-01-12T05:45:00Z')) === 1 && workdaysSince(T('2027-01-11T08:00:00Z'), T('2027-01-11T15:00:00Z')) === 0);
check('Thursday to Sunday = 1 (Friday and Saturday do not count), to Monday = 2', workdaysSince(T('2027-01-14T08:00:00Z'), T('2027-01-17T05:45:00Z')) === 1 && workdaysSince(T('2027-01-14T08:00:00Z'), T('2027-01-18T05:45:00Z')) === 2);
check('Wednesday to Sunday = 2', workdaysSince(T('2027-01-13T08:00:00Z'), T('2027-01-17T05:45:00Z')) === 2);
check('the day is Israel\'s: Sunday 23:30 Israel (21:30 UTC) to Tuesday 00:30 Israel (Monday 22:30 UTC) = 2', workdaysSince(T('2027-01-10T21:30:00Z'), T('2027-01-11T22:30:00Z')) === 2);
check('summer time: Thursday 23:30 UTC is already Friday in Israel, so Sunday is 1', workdaysSince(T('2027-06-10T23:30:00Z'), T('2027-06-13T05:00:00Z')) === 1);
check('a broken or future time = 0', workdaysSince(NaN, T('2027-01-13T05:45:00Z')) === 0 && workdaysSince(T('2027-01-20T00:00:00Z'), T('2027-01-13T05:45:00Z')) === 0);

console.log('\n2. what the agent wrote is checked');
const NOW = T('2027-01-13T05:45:00Z'); // Wednesday 07:45 Israel
const leftAt = '2027-01-12T06:20:00.000Z'; // the agent's run on Tuesday morning
const tri = (o) => JSON.stringify(Object.assign({ at: leftAt, ids: ['x'] }, o));
check('files of the right shape only, no repeats', JSON.stringify(duLeft(tri({ drafts_left: { at: leftAt, files: [F(1), F(1), 'x.txt', 5, '../' + F(2), F(2)] } }), NOW).files) === JSON.stringify([F(1), F(2)]));
check('pairs: 3 real request file names pass', ['20261224-0a1b2c3d4e5f6071.txt', '20270111-ffffffffffffffff.txt', '20261201-0000000000000000.txt'].every((f) => DU_FILE_RE.test(f)));
check('pairs: 3 other names do not (a trash request, a path, upper case)', !['20261224T101500-ab12.txt', 'a/20261224-0a1b2c3d4e5f6071.txt', '20261224-0A1B2C3D4E5F6071.txt'].some((f) => DU_FILE_RE.test(f)));
check('no drafts_left, a broken one, or a list that is not a list = nothing', duLeft(tri({}), NOW) === null && duLeft('not json', NOW) === null && duLeft(tri({ drafts_left: { at: leftAt, files: 'all' } }), NOW) === null && duLeft(tri({ drafts_left: [F(1)] }), NOW) === null);
check('a check older than 4 days, or from the future = nothing', duLeft(tri({ drafts_left: { at: new Date(NOW - DU_FRESH_MS - 60000).toISOString(), files: [F(1)] } }), NOW) === null && duLeft(tri({ drafts_left: { at: new Date(NOW + 3600e3).toISOString(), files: [F(1)] } }), NOW) === null);
check('at most 50 files', duLeft(tri({ drafts_left: { at: leftAt, files: Array.from({ length: 80 }, (_, i) => '20270101-' + String(i).padStart(16, '0') + '.txt') } }), NOW).files.length === 50);

console.log('\n3. which drafts are told');
const row = (n, at, subject, to) => ({ at, to: to || 'a@x.co.il', subject: subject || 'subject ' + n, reply: false, file: F(n) });
const made = [row(1, '2027-01-11T08:00:00Z', '\u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8 \u05dc\u05de\u05d8\u05e4\u05d9\u05dd'), row(2, '2027-01-12T08:00:00Z'), row(3, '2027-01-10T08:00:00Z')];
const left = { at: T(leftAt), files: [F(1), F(2), F(3)] };
let p = duPick(JSON.stringify(made), '[]', '{}', left, NOW);
check('2 working days and more, the oldest first; a draft of yesterday is not told yet', JSON.stringify(p.map((x) => x.file)) === JSON.stringify([F(3), F(1)]), p);
check('only what the agent saw in Drafts', duPick(JSON.stringify(made), '[]', '{}', { at: left.at, files: [F(1)] }, NOW).length === 1 && duPick(JSON.stringify(made), '[]', '{}', { at: left.at, files: [] }, NOW).length === 0 && duPick(JSON.stringify(made), '[]', '{}', null, NOW).length === 0);
check('a file the server did not make is ignored', duPick(JSON.stringify(made), '[]', '{}', { at: left.at, files: ['20270101-aaaaaaaaaaaaaaaa.txt'] }, NOW).length === 0);
check('a draft already told is not told again', JSON.stringify(duPick(JSON.stringify(made), '[]', JSON.stringify({ [F(3)]: '2027-01-12T05:45:00Z' }), left, NOW).map((x) => x.file)) === JSON.stringify([F(1)]));
check('a draft that was asked to the bin (drafts_trashed .made) is not told', JSON.stringify(duPick(JSON.stringify(made), JSON.stringify([{ file: '20270112T080000-ab12.txt', made: F(1), at: '2027-01-12T08:00:00Z' }]), '{}', left, NOW).map((x) => x.file)) === JSON.stringify([F(3)]));
check('a draft made again for the same people and subject: only the newest counts', duPick(JSON.stringify([row(1, '2027-01-10T08:00:00Z', 'Offer'), row(2, '2027-01-12T09:00:00Z', 'RE: offer')]), '[]', '{}', { at: T('2027-01-12T10:00:00Z'), files: [F(1), F(2)] }, NOW).length === 0);
check('a draft made after the agent\'s check is not told on that check', duPick(JSON.stringify([row(1, '2027-01-11T08:00:00Z')]), '[]', '{}', { at: T('2027-01-11T06:20:00Z'), files: [F(1)] }, NOW).length === 0);
check('older than ' + DU_MAX_DAYS + ' days = not told', duPick(JSON.stringify([row(1, new Date(NOW - (DU_MAX_DAYS + 1) * DAY).toISOString())]), '[]', '{}', { at: left.at, files: [F(1)] }, NOW).length === 0);
check('Thursday\'s draft is not told on Sunday (1 working day), it is on Monday', duPick(JSON.stringify([row(4, '2027-01-14T08:00:00Z')]), '[]', '{}', { at: T('2027-01-15T06:20:00Z'), files: [F(4)] }, T('2027-01-17T05:45:00Z')).length === 0
  && duPick(JSON.stringify([row(4, '2027-01-14T08:00:00Z')]), '[]', '{}', { at: T('2027-01-17T06:20:00Z'), files: [F(4)] }, T('2027-01-18T05:45:00Z')).length === 1);
check('broken lists never throw and tell nothing', duPick('not json', 'x', 'y', left, NOW).length === 0 && duPick('{"a":1}', null, null, left, NOW).length === 0);
check('the rule is ' + DU_WORKDAYS + ' working days', DU_WORKDAYS === 2);

console.log('\n4. the line');
let line = duLine(p.slice(1), T(leftAt));
check('one draft: the subject, its day, the day it was checked (DD/MM), and the question', /\u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8 \u05dc\u05de\u05d8\u05e4\u05d9\u05dd" \u05de-11\/01/.test(line) && /\(\u05e0\u05d1\u05d3\u05e7 12\/01\)/.test(line) && /\u05dc\u05d0 \u05e6\u05e8\u05d9\u05da/.test(line), line);
check('one line, no address, keyboard characters only', line.indexOf('\n') < 0 && line.indexOf('@') < 0 && !/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u200b-\u200f\u202a-\u202e]/.test(line));
const many = [1, 2, 3, 4].map((n) => ({ file: F(n), subject: 's' + n, at: '2027-01-10T08:00:00Z' }));
line = duLine(many, T(leftAt));
check('several drafts are still one line: the count, ' + DU_SHOW + ' subjects, "and N more"', /^4 /.test(line) && line.indexOf('"s1"') > 0 && line.indexOf('"s2"') > 0 && line.indexOf('"s3"') < 0 && /\u05d5\u05e2\u05d5\u05d3 2/.test(line) && line.indexOf('\n') < 0, line);
line = duLine([{ file: F(1), subject: 'a "quoted"\nsecond line \u202e\u2014 ' + 'x'.repeat(200), at: '2027-01-11T08:00:00Z' }], T(leftAt));
check('a subject with a line break, a direction mark, a long dash and 200 letters stays one short keyboard line', line.indexOf('\n') < 0 && !/[\u202e\u2014]/.test(line) && line.length < 160 && (line.match(/"/g) || []).length === 2, line);
check('nothing to tell = no line', duLine([], NOW) === '' && duLine(null, NOW) === '');
const sn = duSaidNext(JSON.stringify({ old: '2027-01-01T00:00:00Z' }), many, '2027-01-13T05:45:00.000Z');
check('after the line went out every picked draft is marked, also the ones in "and N more"', many.every((m) => sn[m.file] === '2027-01-13T05:45:00.000Z') && sn.old === '2027-01-01T00:00:00Z');
check('the said list is capped at 200, the newest kept', Object.keys(duSaidNext(JSON.stringify(Object.fromEntries(Array.from({ length: 230 }, (_, i) => ['k' + i, '2026-12-01T00:00:00Z']))), many, '2027-01-13T05:45:00.000Z')).length === 200 && !!duSaidNext(JSON.stringify(Object.fromEntries(Array.from({ length: 230 }, (_, i) => ['k' + i, '2026-12-01T00:00:00Z']))), many, '2027-01-13T05:45:00.000Z')[F(1)]);

console.log('\n5. inside the real morning update');
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co', OWNER = '972501234567';
const ENV = { TRUSTEE_NOTIFY_SECRET: 'sec', SUPABASE_SERVICE_ROLE_KEY: 'srv', META_PHONE_NUMBER_ID: 'P1', META_ACCESS_TOKEN: 'mt' };
let state = {}, metas = [], logs = [], inWindow = true;
const db = stateMock(() => state);
globalThis.fetch = async (url, opt = {}) => {
  url = String(url); const m = opt.method || 'GET';
  if (url.startsWith(SB + '/rest/v1/notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '+' + OWNER } } }]), { status: 200 });
  if (url.startsWith(SB + '/rest/v1/server_state')) return db.handle(url, opt);
  if (url.startsWith(SB + '/rest/v1/notifications_log') && m !== 'GET') { logs.push(...JSON.parse(opt.body)); return new Response('', { status: 201 }); }
  if (url.startsWith('https://graph.facebook.com/')) { metas.push(JSON.parse(opt.body)); return new Response(JSON.stringify({ messages: [{ id: 'wamid.M' }] }), { status: 200 }); }
  return new Response('[]', { status: 200 });
};
const seed = (extra) => { state = Object.assign({ drafts_made: JSON.stringify(made), mail_triage: tri({ drafts_left: { at: leftAt, files: [F(1), F(2), F(3)] } }) }, inWindow ? { wa_owner_in_at: new Date(NOW - 3600e3).toISOString() } : {}, extra || {}); metas = []; logs = []; };
seed();
const base = await run(ENV, new Date(NOW), { dry: true });
state.mail_triage = tri({}); const plain = await run(ENV, new Date(NOW), { dry: true });
check('the dry run of the update carries the line at its end, and without drafts_left it does not', base && typeof base.text === 'string' && /\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e9\u05d4\u05db\u05e0\u05ea\u05d9 \u05e2\u05d3\u05d9\u05d9\u05df \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7\u05d5/.test(base.text) && base.text.startsWith(plain.text) && plain.text.indexOf('\u05d8\u05d9\u05d5\u05d8') < 0, [base && base.text, plain && plain.text]);
check('it is the last line, after a separator', base.text.slice(plain.text.length).startsWith(SEP) || base.text.slice(plain.text.length).startsWith('\n\n'), base.text.slice(plain.text.length, plain.text.length + 10));
check('a dry run marks nothing', state[DU_SAID_KEY] === undefined);
seed();
const sent = await run(ENV, new Date(NOW), {});
const body = JSON.stringify(metas);
check('the real update went out with the line', sent && sent.sent === true && metas.length >= 1 && /subject 3/.test(body), [sent, body.slice(0, 300)]);
let said = {}; try { said = JSON.parse(state[DU_SAID_KEY] || '{}'); } catch (e) { said = {}; }
check('and the two drafts are marked as told (not the one of yesterday)', !!said[F(1)] && !!said[F(3)] && !said[F(2)], said);
delete state.wa_morning_last; metas = [];
const stale = await run(ENV, new Date(NOW + DAY), { dry: true });
check('a draft made after the agent\'s last check waits for the next check', stale.text.indexOf('subject 2') < 0, stale.text);
state.mail_triage = tri({ drafts_left: { at: '2027-01-13T06:20:00.000Z', files: [F(1), F(2), F(3)] } });
const again = await run(ENV, new Date(NOW + DAY), {});
check('the next morning: the two are not told again, yesterday\'s draft now is (once)', again && again.sent === true && /subject 2/.test(JSON.stringify(metas)) && !/subject 3/.test(JSON.stringify(metas)), JSON.stringify(metas).slice(0, 400));
seed({ msg_prefs: JSON.stringify({ morning: { mode: 'off', at: '2027-01-01T00:00:00Z', words: 'no morning update' } }) });
const off = await run(ENV, new Date(NOW), {});
check('the morning update turned off by Michael: no line, and nothing is marked', off && !/subject 3/.test(JSON.stringify(metas)) && state[DU_SAID_KEY] === undefined, [off, metas.length]);
seed();
const f0 = globalThis.fetch;
globalThis.fetch = async (url, opt = {}) => (String(url).startsWith('https://graph.facebook.com/') ? new Response(JSON.stringify({ error: { message: 'down', code: 131000 } }), { status: 500 }) : f0(url, opt));
const failSend = await run(ENV, new Date(NOW), {});
globalThis.fetch = f0;
check('the update did not go out = nothing is marked, the line comes tomorrow', failSend && failSend.sent === false && state[DU_SAID_KEY] === undefined, failSend);
const r404 = await draftUnsentRead(ENV, NOW, { fetch: async () => new Response('{}', { status: 500 }) });
check('a failed read = no line, never a throw', r404 === null && (await draftUnsentRead(ENV, NOW, { fetch: async () => { throw new Error('net'); } })) === null);
globalThis.fetch = async () => { throw new Error('net'); };
const mk = await draftUnsentMark(ENV, many, NOW);
globalThis.fetch = f0;
check('draftUnsentMark never throws on a failed write', mk === null, mk);

console.log('\n6. permissions and instructions');
check('no new permission: the agent writes only its own key (mail_triage was writable before), the said list is not writable or readable by agents', STATE_WRITE.indexOf('mail_triage') >= 0 && STATE_WRITE.indexOf(DU_SAID_KEY) < 0 && STATE_READ.indexOf(DU_SAID_KEY) < 0 && STATE_WRITE.indexOf('drafts_made') < 0);
const mod = fs.readFileSync(path.join(ROOT, 'functions/_draftunsent.js'), 'utf8');
check('the module reads no mailbox and writes nothing but its said list (no Graph call)', !/graph\.microsoft\.com/.test(mod) && !/accessToken/.test(mod) && (mod.match(/stateCas\(/g) || []).length === 1 && !/method: '(POST|PATCH|DELETE)'/.test(mod));
check('no raw Hebrew in the module (CLAUDE.md rule 1)', !/[\u0590-\u05ff]/.test(mod));
const triage = fs.readFileSync(internalPath('project-files/routine-mail-triage.md'), 'utf8');
check('the mail-triage agent is told to look the drafts up in Drafts and to save drafts_left', /4\u05d1\. \*\*\u05d8\u05d9\u05d5\u05d8\u05d5\u05ea \u05e9\u05e2\u05d5\u05d3 \u05dc\u05d0 \u05e0\u05e9\u05dc\u05d7\u05d5\*\*/.test(triage) && /drafts_left = \{"at"/.test(triage) && /_draftunsent\.js/.test(triage));
const topic = fs.readFileSync(internalPath('project-files/wa-topics/docs.md'), 'utf8');
check('the assistant is told what the line is and what to do with each answer', /0\u05d16\u05d2\./.test(topic) && /_draftunsent\.js/.test(topic) && /draft_trash_ask/.test(topic.split('0\u05d16\u05d2.')[1].split('\n')[0]));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
