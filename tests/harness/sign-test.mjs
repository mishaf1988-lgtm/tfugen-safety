// Michael's signature on a PDF only after his own "בצע" (21/10/2026, project-files/briefs/owner-sign.md).
// pdf-lib is the file that was checked, a request alone never signs, "בצע" on another message never signs,
// the original is never replaced, and a real small PDF is signed (pdf-lib in Node).
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { PDFDocument, PDFName } from './_build/_pdflib.mjs';
import { CAPTION_PNG_B64 } from './_build/_signcaption.mjs';
import { SIGN_SHA_RE, signHashOpts, sha256Hex, signDoneText, signAdd, signTake, signMark, signRefOf, signAnswer, signedName, signAskText, stampPdf, signRun, ilDate, SIGN_TTL_MS, SIGN_KEY, SIGN_OBJ, signReplyCheck, SIGN_REPLY_TEXT } from './_build/_sign.mjs';
import { fastRoute, fastSign, signReplyDraft } from './_build/wa-hook.mjs';
import { signRequestCheck, OD_ROOT, draftRequest } from './_build/routine-db.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const T0 = '2026-10-21T10:00:00.000Z', ms0 = Date.parse(T0);
const iso = (h) => new Date(ms0 + h * 3600e3).toISOString();

console.log('\n1. pdf-lib is the file that was checked (owner-sign.md: 1.17.1, sha256)');
const lib = readFileSync(new URL('../../functions/_pdflib.js', import.meta.url));
check('523,417 bytes', lib.length === 523417, lib.length);
check('sha256 72c052d9...d969', createHash('sha256').update(lib).digest('hex') === '72c052d97b4d5d9fa6cdbdcb7ad709f03d4ddb1122390cb3afeba4d88651d969');
check('no import from outside', !/^\s*import\s/m.test(lib.toString('utf8')) && !/\bimport\(/.test(lib.toString('utf8')));
check('the signature image is not in the repo, only its place in the bucket', SIGN_OBJ === 'owner-signature/sig.png');

console.log('\n2. the request (routine-db sign_request)');
const ok = { agent: 'wa-assistant', why: 'Michael asked to sign', path: 'מינויים/מכתב מינוי.pdf' };
const c = signRequestCheck(ok);
check('a PDF in the safety folder: the full path under the root', c.path === OD_ROOT + 'מינויים/מכתב מינוי.pdf' && c.name === 'מכתב מינוי.pdf' && c.folder === 'מינויים', c);
check('not a PDF = refused', signRequestCheck({ ...ok, path: 'מינויים/x.docx' }).error === 'bad path');
check('the protected folders = refused', ['_גרסאות קודמות/a.pdf', 'למחיקה/a.pdf', 'x/ARCHIVE/a.pdf', '_בקשות מהמייל/a.pdf', '_טיוטות למייל/a.pdf'].every((p) => signRequestCheck({ ...ok, path: p }).error === 'bad path'));
// 21/10/2026: a quote that came by mail sits in the inbox; it is signed there (Michael tapped one at 21:44).
const ib = signRequestCheck({ ...ok, path: '_נכנס מהמייל/q.pdf' });
check('the mail inbox: allowed, the full path keeps the inbox', !ib.error && ib.path === OD_ROOT + '_נכנס מהמייל/q.pdf' && ib.folder === '_נכנס מהמייל', ib);
check('.. and a file at the root alone = refused', signRequestCheck({ ...ok, path: '../a.pdf' }).error && signRequestCheck({ ...ok, path: 'a.pdf' }).error);
check('a signed copy is not signed again', signRequestCheck({ ...ok, path: 'מינויים/מכתב מינוי - חתום.pdf' }).error === 'bad path');
check('no agent / no why = refused', signRequestCheck({ ...ok, agent: 'X Y' }).error === 'bad agent name' && signRequestCheck({ ...ok, why: '' }).error === 'why required');
check('page and place: numbers in range only', signRequestCheck({ ...ok, page: 2, x: 300, y: 80 }).page === 2 && signRequestCheck({ ...ok, page: 0 }).error && signRequestCheck({ ...ok, x: '5' }).error && signRequestCheck({ ...ok, page: 1.5 }).error);
const ask = signAskText('מכתב מינוי.pdf', 'מינויים');
check('a permit spot: the question names the safety officer row (23/10/2026)', signAskText('a.pdf', 'x', { page: 2, permit: true }).includes('\u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea'));
check('a spot Michael approved: the question says page N, the place you approved, not "no place found" (22/10/2026)', signAskText('a.pdf', 'x', { page: 2, set: true }).includes('\u05d1\u05e2\u05de\u05d5\u05d3 2, \u05d1\u05de\u05e7\u05d5\u05dd \u05e9\u05d0\u05d9\u05e9\u05e8\u05ea') && !signAskText('a.pdf', 'x', { page: 2, set: true }).includes('\u05dc\u05d0 \u05de\u05e6\u05d0\u05ea\u05d9'));
check('the question names the file and the new name, keyboard characters only', /^לחתום בשמך על מכתב מינוי\.pdf\?/.test(ask) && ask.indexOf('מכתב מינוי - חתום.pdf') > 0 && !/[—–־«»“”→·…]/.test(ask));

console.log('\n3. waiting, answering, expiring (server_state ' + SIGN_KEY + ')');
const a = signAdd('[]', { agent: 'wa-assistant', path: c.path, name: c.name }, T0, 'ab12');
check('a new request waits', a.created && a.list.length === 1 && a.list[0].status === 'pending' && /^s[a-z0-9]{6,20}$/.test(a.id), a);
const a2 = signAdd(JSON.stringify(a.list), { agent: 'x', path: c.path, name: c.name }, iso(1));
check('the same file again within 24 hours = the same request, no second message', !a2.created && a2.id === a.id && a2.list.length === 1);
const no = signTake(JSON.stringify(a.list), a.id, false, iso(1), 'w1');
check('"no" = cancelled, nothing to sign', !no.error && no.req.status === 'cancelled');
const yes = signTake(JSON.stringify(a.list), a.id, true, iso(1), 'w2');
check('"do it" = approved, with the message that approved it', !yes.error && yes.req.status === 'approved' && yes.req.by === 'w2');
check('a second answer to the same request = done, not signed twice', signTake(JSON.stringify(yes.list), a.id, true, iso(2)).error === 'done');
check('after 24 hours = expired', signTake(JSON.stringify(a.list), a.id, true, new Date(ms0 + SIGN_TTL_MS).toISOString()).error === 'expired');
check('an unknown id = not ours', signTake(JSON.stringify(a.list), 'szzzzzzz', true, iso(1)).error === 'unknown');
check('signMark sets the outcome', signMark(JSON.stringify(yes.list), a.id, 'signed', { signed: 'n' })[0].status === 'signed');

console.log('\n4. which message is an answer (wa-hook fast lane)');
const m = (text, choice) => ({ text, choice: choice || null });
const prev = { text: ask, ref: 'sign:' + a.id };
const about = 'assistant | ' + ask.slice(0, 40) + ' | ref sign:' + a.id + ' | 2026-10-21';
// 02/11/2026 (Michael: "do it: only signing"): a typed yes that is not a tap or a reply to the question does not sign
check('"בצע" typed right after the question, not as a reply = not a signature (to the assistant)', !fastRoute(m('בצע'), '', prev) || fastRoute(m('בצע'), '', prev).kind !== 'sign');
check('"בצע" as a reply to the question = sign yes', JSON.stringify(fastRoute(m('בצע'), about, prev)) === JSON.stringify({ kind: 'sign', id: a.id, yes: true }));
check('a tap in /chat on the question itself (tapped = its text) = yes; a tap on an older message = not a signature', (fastRoute(Object.assign(m('בצע', 1), { tapped: ask }), '', prev) || {}).yes === true && (!fastRoute(Object.assign(m('1. כן', 1), { tapped: 'שאלה ישנה אחרת לגמרי של העוזר' }), '', prev) || fastRoute(Object.assign(m('1. כן', 1), { tapped: 'שאלה ישנה אחרת לגמרי של העוזר' }), '', prev).kind !== 'sign'));
check('a tap on button 1 / "1" / "1. בצע" in reply to the question = yes', fastRoute(m('בצע', 1), about, prev).yes === true && fastRoute(m('1'), about, prev).yes === true && fastRoute(m('1. בצע'), about, prev).yes === true);
check('"לא" / "2" = no', fastRoute(m('לא'), '', prev).yes === false && fastRoute(m('2', 2), about, prev).yes === false);
check('a reply to the question itself = that request', fastRoute(m('בצע'), about, null).id === a.id);
// 21/10/2026 (Michael: "no need for exact words for the approval"): a plain yes word is a yes; a sentence is not.
['כן', 'אוקיי', 'תחתום', 'מאשר', '👍'].forEach((w) => check('"' + w + '" in reply to the question = approval; typed bare = not', (fastRoute(m(w), about, prev) || {}).kind === 'sign' && fastRoute(m(w), about, prev).yes === true && (!fastRoute(m(w), '', prev) || fastRoute(m(w), '', prev).kind !== 'sign')));
['בצע אבל רק בעמוד 2', 'מה המצב?', 'כן אבל לא בעמוד הזה'].forEach((w) => check('"' + w + '" = not an approval, to the assistant', !fastRoute(m(w), '', prev) || fastRoute(m(w), '', prev).kind !== 'sign'));
['בטל', 'עזוב'].forEach((w) => check('"' + w + '" = cancel', (fastRoute(m(w), '', prev) || {}).yes === false));
check('"בצע" with no signature question before it = not a signature', !fastRoute(m('בצע'), '', { text: 'x', ref: 'pro' }) || fastRoute(m('בצע'), '', { text: 'x', ref: 'pro' }).kind !== 'sign');
check('"בצע" in reply to ANOTHER message (an alert) = not a signature, even if the last question was one', !fastRoute(m('בצע'), 'trustee_hazard | x | id r9 | t', prev) || fastRoute(m('בצע'), 'trustee_hazard | x | id r9 | t', prev).kind !== 'sign');
check('"בצע" in reply to another answer of the assistant (ref pro) = not a signature', signRefOf('assistant | y | ref pro | t', prev) === null);
check('a ref that only looks like one = nothing', signRefOf('', { ref: 'sign:../x' }) === null && signAnswer(m('בצע!')) === true);

console.log('\n5. a real small PDF is signed (pdf-lib in Node)');
const src = await PDFDocument.create(); src.addPage([595, 842]); src.addPage([595, 842]);
const srcBytes = await src.save();
const before = Buffer.from(srcBytes).toString('base64');
const sig = Uint8Array.from(Buffer.from(CAPTION_PNG_B64, 'base64')); // any PNG stands in for the signature
const out = await stampPdf(srcBytes, sig, '21/10/2026', {});
check('the input bytes are not changed', Buffer.from(srcBytes).toString('base64') === before);
const back = await PDFDocument.load(out);
check('still two pages, a valid PDF', back.getPageCount() === 2 && Buffer.from(out.slice(0, 5)).toString() === '%PDF-');
const raw = Buffer.from(out).toString('latin1');
check('two images (signature + caption) and the date in Helvetica were added', (raw.match(/\/Subtype\s*\/Image/g) || []).length >= 2 && !!back.getPage(1).node.Resources().get(PDFName.of('Font')), (raw.match(/\/Subtype\s*\/Image/g) || []).length);
check('the default is the last page', !!back.getPage(1).node.Resources().get(PDFName.of('XObject')) && !back.getPage(0).node.Resources().get(PDFName.of('XObject')));
const p1 = await PDFDocument.load(await stampPdf(srcBytes, sig, '21/10/2026', { page: 1 }));
check('page: 1 = the first page', !!p1.getPage(0).node.Resources().get(PDFName.of('XObject')));
let thrown = false; try { await stampPdf(srcBytes, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]), 'd', {}); } catch (e) { thrown = true; }
check('a signature that is not an image = refused', thrown);
check('the date is DD/MM/YYYY, Israel time', ilDate(Date.parse('2026-10-21T22:30:00Z')) === '22/10/2026');
check('the new name keeps the old one', signedName('מכתב מינוי.pdf') === 'מכתב מינוי - חתום.pdf' && signedName('a.PDF') === 'a - חתום.pdf');

console.log('\n6. the server never replaces a file (signRun with Graph and the bucket mocked)');
const req = { path: OD_ROOT + 'מינויים/מכתב מינוי.pdf', name: 'מכתב מינוי.pdf' };
function mockFetch(opts) {
  const calls = [];
  const f = async (u, init) => {
    const method = (init && init.method) || 'GET'; calls.push({ u: String(u), method });
    const s = String(u);
    if (s.indexOf('/storage/v1/object/backups/owner-signature/sig.png') > 0) return opts.noSig ? new Response('{}', { status: 400 }) : new Response(sig, { status: 200 });
    if (method === 'PUT') return new Response(JSON.stringify({ webUrl: 'https://x/y', size: 1 }), { status: 201 });
    if (/:\/content$/.test(s)) return new Response(opts.notPdf ? new Uint8Array([1, 2, 3, 4, 5, 6]) : srcBytes, { status: 200 });
    if (s.indexOf(encodeURIComponent('מכתב מינוי - חתום') ) > 0 && s.indexOf('?select=id') > 0) { const first = s.indexOf(encodeURIComponent('מכתב מינוי - חתום.pdf')) > 0; const t = opts.taken === 'all' || (opts.taken && first); return new Response(t ? '{"id":"1"}' : '{}', { status: t ? 200 : 404 }); }
    return new Response('{}', { status: 500 });
  };
  return { f, calls };
}
const env = { SUPABASE_SERVICE_ROLE_KEY: 'k' };
let mk = mockFetch({}); globalThis.fetch = mk.f;
let r = await signRun(env, 'https://sb', 'tok', req, ms0);
const puts = mk.calls.filter((x) => x.method === 'PUT');
check('signed: one PUT, to the new name, with conflictBehavior=fail', r.ok && puts.length === 1 && puts[0].u.indexOf(encodeURIComponent('מכתב מינוי - חתום.pdf') + ':/content?@microsoft.graph.conflictBehavior=fail') > 0, r);
check('no write to the original path', !mk.calls.some((x) => x.method !== 'GET' && x.u.indexOf(encodeURIComponent('מכתב מינוי.pdf') + ':') > 0));
check('no DELETE and no PATCH at all', !mk.calls.some((x) => x.method === 'DELETE' || x.method === 'PATCH'));
mk = mockFetch({ taken: true }); globalThis.fetch = mk.f;
r = await signRun(env, 'https://sb', 'tok', req, ms0);
check('signed again (22/10/2026): the first signed copy stays, the new one is "(2)", one PUT', r.ok && r.name === 'מכתב מינוי - חתום (2).pdf' && mk.calls.filter((x) => x.method === 'PUT').length === 1, r);
mk = mockFetch({ taken: 'all' }); globalThis.fetch = mk.f;
r = await signRun(env, 'https://sb', 'tok', req, ms0);
check('a signed copy already there (every name taken) = not signed, nothing written', !r.ok && r.error === 'signed file exists' && !mk.calls.some((x) => x.method === 'PUT'));
mk = mockFetch({ noSig: true }); globalThis.fetch = mk.f;
r = await signRun(env, 'https://sb', 'tok', req, ms0);
check('no signature image in the bucket = not signed, nothing written', !r.ok && r.error === 'no signature image' && !mk.calls.some((x) => x.method === 'PUT'));
mk = mockFetch({ notPdf: true }); globalThis.fetch = mk.f;
r = await signRun(env, 'https://sb', 'tok', req, ms0);
check('not a PDF = not signed', !r.ok && r.error === 'not a pdf' && !mk.calls.some((x) => x.method === 'PUT'));
// 26/11/2026 (security review of sign_now with media_id): the bytes signed must be the bytes checked
{ const want = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', srcBytes))).map((b) => b.toString(16).padStart(2, '0')).join('');
  mk = mockFetch({}); globalThis.fetch = mk.f;
  r = await signRun(env, 'https://sb', 'tok', req, ms0, { sha256: '0'.repeat(64) });
  check('sha256 given and the file changed = not signed, nothing written', !r.ok && r.error === 'file changed since it was checked' && !mk.calls.some((x) => x.method === 'PUT'), r);
  mk = mockFetch({}); globalThis.fetch = mk.f;
  r = await signRun(env, 'https://sb', 'tok', req, ms0, { sha256: want });
  check('sha256 given and the same file = signed', r.ok && mk.calls.filter((x) => x.method === 'PUT').length === 1, r); }

console.log('\n7. the answer in wa-hook: "no" and an old request never reach OneDrive');
// 15/11/2026: fastSign writes through stateCas (GET with updated_at, then PATCH on that version); race(n) runs before the n-th PATCH
function stateFetch(list, race) {
  const calls = []; let saved = null, ver = 'v0', patches = 0;
  globalThis.fetch = async (u, init) => {
    const s = String(u), method = (init && init.method) || 'GET'; calls.push({ u: s, method });
    if (s.indexOf('server_state') >= 0 && s.indexOf('key=eq.' + SIGN_KEY) >= 0 && method === 'GET') return new Response(JSON.stringify([{ value: JSON.stringify(saved || list), updated_at: ver }]), { status: 200 });
    if (s.indexOf('server_state') >= 0 && method === 'PATCH') {
      patches++; if (race) { const nv = race(patches, saved || list); if (nv) { saved = nv; ver = 'v-other-' + patches; } }
      if (decodeURIComponent(/updated_at=eq\.([^&]*)/.exec(s)[1]) !== ver) return new Response('[]', { status: 200 });
      const b = JSON.parse(init.body); saved = JSON.parse(b.value); ver = b.updated_at; return new Response(JSON.stringify([{ key: SIGN_KEY }]), { status: 200 });
    }
    if (s.indexOf('notifications_log') >= 0) return new Response(null, { status: 201 });
    return new Response('{}', { status: 500 });
  };
  return { calls, saved: () => saved };
}
const fresh = signAdd('[]', { agent: 'wa-assistant', path: req.path, name: req.name }, new Date().toISOString(), 'cd34');
let st = stateFetch(fresh.list);
let t = await fastSign({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, { id: fresh.id, yes: false }, 'w9');
check('"no": cancelled, logged, no Graph call', /^בוטל/.test(t) && st.saved()[0].status === 'cancelled' && !st.calls.some((x) => /graph|login\.microsoft/.test(x.u)) && st.calls.some((x) => x.u.indexOf('notifications_log') >= 0));
const old = signAdd('[]', { agent: 'wa-assistant', path: req.path, name: req.name }, new Date(Date.now() - SIGN_TTL_MS - 1000).toISOString(), 'ef56');
st = stateFetch(old.list);
t = await fastSign({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, { id: old.id, yes: true }, 'w10');
check('"do it" after 24 hours: expired, no Graph call', /פגה/.test(t) && st.saved()[0].status === 'expired' && !st.calls.some((x) => /graph|login\.microsoft|oauth_tokens/.test(x.u)));
st = stateFetch(fresh.list);
t = await fastSign({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, { id: 'szzzzzzz', yes: true }, 'w11');
check('an id that is not waiting = back to the assistant (null), nothing written', t === null && !st.calls.some((x) => x.method === 'POST' || x.method === 'PATCH'));
{ // 15/11/2026 (ideas-lab 12): a second tap took the request between our read and our write: we do not sign it again
  const f2 = signAdd('[]', { agent: 'wa-assistant', path: req.path, name: req.name }, new Date().toISOString(), 'gh78');
  let hit = 0;
  st = stateFetch(f2.list, (n, cur) => { if (n !== 1) return null; hit++; const l = JSON.parse(JSON.stringify(cur)); l[0].status = 'approved'; l[0].by = 'w-other'; return l; });
  t = await fastSign({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, { id: f2.id, yes: true }, 'w12');
  check('cas: two taps at once: the second finds it taken, no Graph call, the first tap kept', hit === 1 && st.saved()[0].by === 'w-other' && !st.calls.some((x) => /graph|login\.microsoft|oauth_tokens/.test(x.u)), { t, saved: st.saved(), hit });
  // and a request added by another run in between stays in the list after "no"
  const f3 = signAdd('[]', { agent: 'wa-assistant', path: req.path, name: req.name }, new Date().toISOString(), 'ij90');
  st = stateFetch(f3.list, (n, cur) => n === 1 ? cur.concat([{ id: 'sother000', status: 'pending', at: new Date().toISOString(), path: 'x/y.pdf', name: 'y.pdf' }]) : null);
  t = await fastSign({ SUPABASE_SERVICE_ROLE_KEY: 'k' }, { id: f3.id, yes: false }, 'w13');
  check('cas: a request added meanwhile is kept when "no" is saved', st.saved().length === 2 && st.saved()[0].status === 'cancelled' && st.saved()[1].id === 'sother000', st.saved());
}

console.log('\n7. a question that did not go out is not left pending (22/10/2026 retro)');
{
  const q = signAdd('[]', { agent: 'wa-assistant', path: 'a/b.pdf', name: 'b.pdf' }, T0, 'zz11');
  check('still pending: a second request on the same file is "already waiting" (the bug)', signAdd(JSON.stringify(q.list), { agent: 'x', path: 'a/b.pdf', name: 'b.pdf' }, iso(1)).created === false);
  const failed = signMark(JSON.stringify(q.list), q.id, 'failed', { error: 'window' });
  check('marked failed: the next request creates a new one', signAdd(JSON.stringify(failed), { agent: 'x', path: 'a/b.pdf', name: 'b.pdf' }, iso(1)).created === true);
  const src = (await import('node:fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
  const i = src.indexOf("const s = await sendToOwner(env, to, text, { kind: 'sign', ref, windowOpen: win, choices: SIGN_CHOICES });");
  check('sign_request marks the request failed when the question was not sent, through stateCas (read, then write only if unchanged; a source check: the handler itself is not run here)', i > 0 && /if \(!s\.ok && !again\)[\s\S]{0,500}stateCas\(url, h, SIGN_KEY[\s\S]{0,700}signMark\(raw === undefined \? JSON\.stringify\(r\.list\) : raw, r\.id, 'failed'/.test(src.slice(i - 200, i + 1800)));
}

console.log('\n8. after the signature: a reply draft to the original sender (24/11/2026, Michael: "sign, fill in, reply to the mail")');
{
  const MID = 'AAMkADNmMjhjNWNiLTk4ZTItNDA4Ny1hYTM4LWM3MWJjMTc2MzUyMwBGAAAAAA=';
  check('no reply fields = no reply (an ordinary signature is unchanged)', signReplyCheck({ path: 'a/b.pdf' }).reply === null);
  const r = signReplyCheck({ reply_to: MID, reply_mail_to: 'office@rotem-safety.co.il', reply_subject: 'תעודת משלוח 262201201' });
  check('a reply: RE: on the subject, his sentence as the default text', r.reply && r.reply.subject === 'RE: תעודת משלוח 262201201' && r.reply.text === SIGN_REPLY_TEXT && /חתומה וממולאת/.test(r.reply.text), r);
  check('RE: is not doubled', signReplyCheck({ reply_to: MID, reply_mail_to: 'a@b.co.il', reply_subject: 'RE: x' }).reply.subject === 'RE: x');
  check('a mail id shorter than routine-db MAIL_REQ_ID (40) = refused here, not after the signature', /reply_to/.test(signReplyCheck({ reply_to: 'A'.repeat(30), reply_mail_to: 'a@b.co.il', reply_subject: 's' }).error || ''));
  check('direction and control characters are dropped from the subject', signReplyCheck({ reply_to: MID, reply_mail_to: 'a@b.co.il', reply_subject: 'a\u202eb\u0007c' }).reply.subject === 'RE: abc');
  check('an id retyped with one extra character (length 1 mod 4) = refused before the signature (13/12/2026)', /not a valid message id/.test(signReplyCheck({ reply_to: MID.slice(0, -1) + 'AA=', reply_mail_to: 'a@b.co.il', reply_subject: 's' }).error || ''));
  check('a bad mail id = refused', /reply_to/.test(signReplyCheck({ reply_to: 'x y', reply_mail_to: 'a@b.co.il', reply_subject: 's' }).error || ''));
  check('two addresses = refused (one sender)', /reply_mail_to/.test(signReplyCheck({ reply_to: MID, reply_mail_to: 'a@b.co.il;c@d.co.il', reply_subject: 's' }).error || ''));
  check('no subject = refused', /reply_subject/.test(signReplyCheck({ reply_to: MID, reply_mail_to: 'a@b.co.il' }).error || ''));
  check('a text over 300 = refused', /reply_text/.test(signReplyCheck({ reply_to: MID, reply_mail_to: 'a@b.co.il', reply_subject: 's', reply_text: 'א'.repeat(301) }).error || ''));
  const a = signAdd('[]', { agent: 'wa-hook-sign', path: 'x/t.pdf', name: 't.pdf', reply: r.reply }, T0, 'rp01');
  check('the request keeps the reply until the signature', a.list[0].reply && a.list[0].reply.id === MID);
  check('a request without one has no reply field', !('reply' in signAdd('[]', { agent: 'x', path: 'x/u.pdf', name: 'u.pdf' }, T0, 'rp02').list[0]));
  const d = draftRequest({ to: r.reply.to, subject: r.reply.subject, body: r.reply.text, attach: ['06_כיולים/גלאי/t - חתום.pdf'], reply_to: MID });
  check('the draft the server asks for is a valid mail_draft: in the thread, the signed file attached', !d.error && JSON.parse(d.file).reply_to === MID && d.attach.length === 1, d.error);
  check('no reply = no draft line', (await signReplyDraft({}, null, 'x/t.pdf')) === '');
  const saved = globalThis.fetch; globalThis.fetch = async () => new Response('{}', { status: 500 });
  let line = ''; try { line = await signReplyDraft({ ROUTINE_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 'k' }, r.reply, 'x/t - חתום.pdf'); } finally { globalThis.fetch = saved; }
  check('a draft that failed says so, and does not throw (the signature already happened)', /לא נוצרה/.test(line), line);
}

console.log('\n9. the file Michael was sent is the file his yes signs (17/12/2026, security review of 17/12/2026)');
{
  const sent = await sha256Hex(srcBytes);
  const swapped = await (async () => { const d = await PDFDocument.load(srcBytes); d.setTitle('replaced after it was sent'); return d.save(); })();
  check('the bytes are not the same file (test setup)', (await sha256Hex(swapped)) !== sent);
  const hashed = signAdd('[]', { agent: 'wa-hook-sign', path: req.path, name: req.name, sha256: sent }, T0, 'hs01');
  check('the request keeps the hash of the bytes sent', hashed.list[0].sha256 === sent && signHashOpts(hashed.list[0]).sha256 === sent);
  check('a bad hash value is not stored (no half-checks)', !('sha256' in signAdd('[]', { agent: 'x', path: 'x/z.pdf', name: 'z.pdf', sha256: 'abc' }, T0, 'hs02').list[0]));
  // pairs (17/12/2026): SIGN_SHA_RE, 3 real hashes that match and 3 values that must not
  check('SIGN_SHA_RE: 3 real SHA-256 hex values match', [sent, await sha256Hex(swapped), await sha256Hex(new Uint8Array([7]))].every((x) => SIGN_SHA_RE.test(x)));
  check('SIGN_SHA_RE: upper case, a 63-char value and a value with a trailing newline do not match', [sent.toUpperCase(), sent.slice(1), sent + '\n'].every((x) => !SIGN_SHA_RE.test(x)));
  check('a request with no hash (saved before 17/12/2026): no opts, as before', signHashOpts(signAdd('[]', { agent: 'x', path: 'x/z.pdf', name: 'z.pdf' }, T0, 'hs03').list[0]) === undefined);
  const mkOne = (bytes) => { const calls = []; const f = async (u, init) => { const m = (init && init.method) || 'GET', x = String(u); calls.push({ u: x, m });
    if (x.indexOf('/storage/v1/object/backups/owner-signature/sig.png') > 0) return new Response(sig, { status: 200 });
    if (m === 'PUT') return new Response(JSON.stringify({ webUrl: 'https://x/y', size: 1 }), { status: 201 });
    if (/:\/content$/.test(x)) return new Response(bytes, { status: 200 });
    if (x.indexOf('?select=id') > 0) return new Response('{}', { status: 404 });
    return new Response('{}', { status: 500 }); }; return { f, calls }; };
  // the file replaced after it was sent: refused, nothing written, and the answer to Michael says why
  let m1 = mkOne(swapped); globalThis.fetch = m1.f;
  let rr = await signRun(env, 'https://sb', 'tok', hashed.list[0], ms0, signHashOpts(hashed.list[0]));
  check('file replaced after the send: not signed, no PUT', !rr.ok && rr.error === 'file changed since it was checked' && !m1.calls.some((x) => x.m === 'PUT'), rr);
  const say = signDoneText(rr, hashed.list[0]);
  check('and the answer is clear Hebrew: replaced since I sent it, not signed, ask again; keyboard characters only', /^לא נחתם: /.test(say) && /הקובץ הוחלף מאז ששלחתי לך/.test(say) && /לא חתמתי אותו/.test(say) && !/file changed/.test(say) && !/[—–־«»“”→·…]/.test(say), say);
  // the file as it was sent: signed
  m1 = mkOne(srcBytes); globalThis.fetch = m1.f;
  rr = await signRun(env, 'https://sb', 'tok', hashed.list[0], ms0, signHashOpts(hashed.list[0]));
  check('file not replaced: signed, one PUT', rr.ok && m1.calls.filter((x) => x.m === 'PUT').length === 1, rr);
  // an old request with no hash: still signs (backward compatible)
  m1 = mkOne(swapped); globalThis.fetch = m1.f;
  const legacy = signAdd('[]', { agent: 'x', path: req.path, name: req.name }, T0, 'hs04').list[0];
  rr = await signRun(env, 'https://sb', 'tok', legacy, ms0, signHashOpts(legacy));
  check('request with no hash: signs as it did before', rr.ok && m1.calls.filter((x) => x.m === 'PUT').length === 1, rr);

  // the real path: his yes through fastSign (wa-hook), Graph and the state mocked
  const fsEnv = { SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_URL: 'https://sb' };
  async function yesFlow(list, bytes) {
    const calls = []; let saved = null, ver = 'v0';
    globalThis.fetch = async (u, init) => { const x = String(u), m = (init && init.method) || 'GET'; calls.push({ u: x, m });
      if (x.indexOf('oauth_tokens') >= 0) return new Response(JSON.stringify([{ user_email: 'o@x', refresh_token: 'r', access_token: 'tok', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'Files.ReadWrite' }]), { status: 200 });
      if (x.indexOf('server_state') >= 0 && x.indexOf('key=eq.' + SIGN_KEY) >= 0 && m === 'GET') return new Response(JSON.stringify([{ value: JSON.stringify(saved || list), updated_at: ver }]), { status: 200 });
      if (x.indexOf('server_state') >= 0 && m === 'PATCH') { const b = JSON.parse(init.body); saved = JSON.parse(b.value); ver = b.updated_at; return new Response(JSON.stringify([{ key: SIGN_KEY }]), { status: 200 }); }
      if (x.indexOf('notifications_log') >= 0) return new Response(null, { status: 201 });
      if (x.indexOf('/storage/v1/object/backups/owner-signature/sig.png') > 0) return new Response(sig, { status: 200 });
      if (m === 'PUT') return new Response(JSON.stringify({ webUrl: 'https://x/y', size: 1 }), { status: 201 });
      if (/:\/content$/.test(x)) return new Response(bytes, { status: 200 });
      if (x.indexOf('?select=id') > 0) return new Response('{}', { status: 404 });
      return new Response('{}', { status: 500 }); };
    const text = await fastSign(fsEnv, { id: list[0].id, yes: true }, 'wy');
    return { text, calls, saved: () => saved };
  }
  const fresh2 = (extra) => signAdd('[]', Object.assign({ agent: 'wa-hook-sign', path: req.path, name: req.name }, extra), new Date().toISOString(), 'hs05').list;
  let fl = await yesFlow(fresh2({ sha256: sent }), swapped);
  check('his yes on a file replaced since the question: refused in Hebrew, nothing written to OneDrive, marked failed', /הקובץ הוחלף/.test(fl.text || '') && !fl.calls.some((x) => x.m === 'PUT') && fl.saved() && fl.saved()[0].status === 'failed', { t: fl.text, saved: fl.saved() });
  fl = await yesFlow(fresh2({ sha256: sent }), srcBytes);
  check('his yes on the file as sent: signed', /^נחתם/.test(fl.text || '') && fl.calls.filter((x) => x.m === 'PUT').length === 1 && fl.saved()[0].status === 'signed', { t: fl.text });
  fl = await yesFlow(fresh2({}), swapped);
  check('his yes on an old request with no hash: signed as before, and the log has a line saying there was no hash', /^נחתם/.test(fl.text || '') && fl.calls.filter((x) => x.m === 'PUT').length === 1 && fl.calls.some((x) => x.u.indexOf('notifications_log') >= 0), { t: fl.text });
  // the server side: the hash is taken from the bytes sent in sign_request (a source check: the handler itself is not run here)
  const rsrc = (await import('node:fs')).readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
  check('sign_request hashes the bytes it sends and saves the hash with the request (renewed only after the document was delivered when sent again; no bytes read = nothing saved, no question)', /sentSha = pdfBytes && pdfBytes\.length \? await sha256Hex\(pdfBytes\)/.test(rsrc) && /reply: rq\.reply, sha256: sentSha \}, now\)/.test(rsrc) && /cur\.sha256 = sentSha/.test(rsrc) && /doc && doc\.ok && sentSha/.test(rsrc) && /if \(!sentSha\) \{ noFile = true/.test(rsrc));
  check('sign_now: the media hash still wins, else the one saved with a waiting request', /signRun\(env, url, at\.token, t\.req, nowMs, mediaSha \? \{ sha256: mediaSha \} : signHashOpts\(t\.req\)\)/.test(rsrc));
}

console.log('\nsign-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
