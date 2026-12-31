// Close a training on request (30/12/2026, Michael: "when I talk to you here or through the assistant and I say close the
// forms, it can do it"): one question on WhatsApp, only his tap closes, and the five-minute watch files the separate
// forms, mails them and writes to him. Also a training with no video, and more than 150 signers.
import { talkCloseTookCall, talkCloseJobStep, talkCloseStart, talkCloseKey, talkMailTo, F0801_CLOSE_MAX, TALK_CLOSE_TRIES, SIGS_READ, makeTalkToken, onRequest as talkReq } from './_build/talk.mjs';
import { onRequest, talkCloseAskText, talkCloseFp, talkCloseRefOf, TALK_CLOSE_ASK_KEY, TALK_PUB, waMeKind } from './_build/routine-db.mjs';
import { fastRoute, fastTalkClose, TALK_CLOSE_NO, TALK_CLOSE_GONE, TALK_CLOSE_ALREADY, TALK_CLOSE_CHANGED } from './_build/wa-hook.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', META_PHONE_NUMBER_ID: '1', META_ACCESS_TOKEN: 'm', WEEKEND_QUIET: 'off' };
const SUBJ = 'כיבוי אש\nחשמל\nאיכות סביבה\nHACCP\nאלרגנים';
const QA = { name: 'מנהלת האיכות', qual: 'מנהלת איכות', sig_url: SB + '/storage/v1/object/public/incidents-photos/qa.png', at: '2027-01-12T08:00:00Z', subj: 'HACCP\nאלרגנים' };
const T = { id: 'joint-1', d: '2027-01-12', title: 'הדרכה שנתית משותפת', body: 'x', s: TALK_PUB, kind: 'annual', trainer: 'המדריך', trainer_qual: 'ממונה', trainer_note: 'גם מדריך חיצוני', trainer_signed_at: '2027-01-12T07:00:00Z',
  trainer_sig_url: SB + '/storage/v1/object/public/incidents-photos/tr.png', dur: '30', subjects: SUBJ, dept: null, video_url: null, mail_cc: 'q1@x.co, q2@x.co', closed_at: null, first_closed_at: null, form_at: null, qa_tr: QA };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const w = {};
const PDF = (n) => { const b = new Uint8Array(n); b.set([0x25, 0x50, 0x44, 0x46]); return b; };
const png = new Uint8Array(1024); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0);
const SIG = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
const reset = (n = 3, talk = {}, o = {}) => Object.assign(w, { talk: { ...T, ...talk }, reads: Array.from({ length: n }, (_, i) => ({ id: 'r' + i, emp_name: 'עובד ' + i, dept: 'ייצור', id_no: '1', sig_url: SB + '/storage/v1/object/public/incidents-photos/s' + i + '.png', read_at: '2027-01-12T09:00:00Z' })),
  kept: new Set(Array.from({ length: o.kept === undefined ? n : o.kept }, (_, i) => 'r' + i)), st: new Map(), html: [], filed: new Map(), mails: [], wa: [], said: [], audit: [], mailFail: 0, failAfter: 0, strict: true, noImg: false, formAtFail: false, mailCut: false, stFail: false, waFail: false, pdfFail: false, pdfSize: 2000, longest: 0, beforePdf: null }, o.kept === undefined ? o : {});
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  if (u.startsWith(SB)) w.longest = Math.max(w.longest, u.length);
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) {
    if (m === 'PATCH') {
      if (/closed_at=is\.null/.test(u) && w.talk.closed_at) return json([]);
      const c = /closed_at=eq\.([^&]+)/.exec(u); if (c && decodeURIComponent(c[1]) !== w.talk.closed_at) return json([]);
      if (w.formAtFail && /form_at/.test(init.body) && !/closed_at/.test(init.body)) return json({ error: 'down' }, 500);
      Object.assign(w.talk, JSON.parse(init.body)); return json([w.talk]);
    }
    return json(w.talk && (!/s=eq\./.test(u) || w.talk.s === TALK_PUB) ? [w.talk] : []);
  }
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) { if (m === 'POST') return new Response(null, { status: 201 }); return json(/select=id(,emp_name,dept|&talk_id)/.test(u) ? w.reads : []); }
  if (u.startsWith(SB + '/rest/v1/toolbox_sigs')) {
    if (m === 'POST') { JSON.parse(init.body).forEach((x) => w.kept.add(x.read_id)); return new Response(null, { status: 201 }); }
    return json(decodeURIComponent(/in\.\(([^)]*)\)/.exec(u)[1]).split(',').filter((x) => w.kept.has(x)).map((read_id) => ({ read_id, b64: SIG })));
  }
  if (u.startsWith(SB + '/storage/v1/object/')) return w.noImg && /\/s\d+\.png/.test(u) ? json({ error: 'gone' }, 404) : m === 'GET' ? new Response(png, { status: 200 }) : json({ Key: 'x' });
  if (u.startsWith(SB + '/rest/v1/emp')) return json([{ id: 'e1', n: 'אחמד כהן', dep: 'ייצור', eid: '7777777' }]);
  if (u.startsWith(SB + '/rest/v1/audit_log')) { w.audit.push(JSON.parse(init.body)); return new Response('', { status: 201 }); }
  if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
  if (u.startsWith(SB + '/rest/v1/server_state')) {
    if (m === 'GET' && /key=like\.talk_close_job_/.test(u)) return json([...w.st.entries()].filter(([k, v]) => k.startsWith('talk_close_job_') && !/"done"/.test(v.value)).map(([k, v]) => ({ key: k, value: v.value, updated_at: v.at })));
    const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (m === 'GET') { const v = w.st.get(key); return json(v ? [{ value: v.value, updated_at: v.at }] : []); }
    const body = JSON.parse(init.body || '[]'), rec = Array.isArray(body) ? body[0] : body;
    if (w.stFail) return json({ error: 'down' }, 500);
    if (m === 'POST') { if (/ignore-duplicates/.test(JSON.stringify(init.headers)) && w.st.has(rec.key)) return json([]); w.st.set(rec.key, { value: rec.value, at: rec.updated_at }); return json([rec], 201); }
    const cur = w.st.get(key), was = decodeURIComponent((/updated_at=eq\.([^&]+)/.exec(u) || [])[1] || '');
    if (!cur || cur.at !== was) return json([]);
    cur.value = rec.value; cur.at = rec.updated_at; return json([rec]);
  }
  if (u.includes('graph.microsoft.com')) {
    if (/\/sendMail$/.test(u)) { if (w.mailCut) throw new Error('timeout'); if (w.mailFail > 0) { w.mailFail--; return json({ error: { message: 'down' } }, 503); } w.mails.push(JSON.parse(init.body).message); if (w.failAfter && w.mails.length === w.failAfter) { w.failAfter = 0; w.mailFail = 1; } return new Response(null, { status: 202 }); }
    if (m === 'PUT') { const n = decodeURIComponent(u); if (/\.html/.test(n)) w.html.push(new TextDecoder().decode(init.body)); else w.filed.set(n, init.body.length); return json({ webUrl: 'https://od/' + w.filed.size, size: 10 }); }
    if (/format=pdf/.test(u)) { if (w.beforePdf) await w.beforePdf(); return w.pdfFail ? json({ error: 'pdf' }, 500) : new Response(PDF(w.pdfSize), { status: 200 }); }
    if (m === 'PATCH') { const n = decodeURIComponent(u).replace(/:$/, ''), hit = [...w.filed.keys()].find((x) => x.includes(n.split('/').pop())); if (!hit) return json({ error: 'no' }, 404); w.filed.delete(hit); return json({ id: 'moved' }); }
    if (/:\/content/.test(u)) { const n = decodeURIComponent(u).split('/').slice(-2)[0].replace(/:$/, ''); return w.strict && ![...w.filed.keys()].some((x) => x.includes(n)) ? json({ error: 'gone' }, 404) : new Response(PDF(w.pdfSize), { status: 200 }); }
    return json({ error: 'no' }, 404);
  }
  if (u.includes('notification_prefs')) return json([{ prefs: { trustee_hazard: { whatsapp_to: '972500000000' } } }]);
  if (u.startsWith(SB + '/rest/v1/notifications_log')) return m === 'GET' ? json(/owner_in/.test(u) ? w.said : []) : json([], 201);
  if (u.includes('graph.facebook.com')) { if (w.waFail) return json({ error: { message: 'down' } }, 500); w.wa.push(JSON.stringify(JSON.parse(init.body))); return json({ messages: [{ id: 'wamid.' + w.wa.length }] }); }
  return json([]);
};
const call = async (body, internal) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV, ...(internal ? { internal: true } : {}) }); return { status: r.status, json: await r.json() }; };
const ASK = { op: 'talk_close_ask', agent: 'project-chat', why: 'Michael: close the forms', id: T.id };
const job = () => JSON.parse(w.st.get(talkCloseKey(T.id)).value);
const step = (ms) => talkCloseJobStep(ENV, ms || Date.now() + 60000);

(async () => {
  console.log('\n1. the question');
  reset(170); w.st.set('wa_owner_in_at', { value: new Date().toISOString(), at: new Date().toISOString() });
  let r = await call(ASK);
  const q = (w.wa[0] || '').replace(/\\"/g, '"'), pend = w.st.get(TALK_CLOSE_ASK_KEY) ? JSON.parse(w.st.get(TALK_CLOSE_ASK_KEY).value) : {};
  check('a joint training with no video and 170 signers: one question, nothing closed', r.json.ok === true && w.wa.length === 1 && !w.talk.closed_at && pend.id === T.id && pend.k, r.json);
  check('it says how many signed, both trainers, the note and who gets the mail', /חתמו עד עכשיו: 170/.test(q) && /המדריך, יש חתימה/.test(q) && /איכות: מנהלת האיכות, יש חתימה/.test(q) && /גם מדריך חיצוני/.test(q) && /3 טפסים נפרדים/.test(q) && /q1@x\.co, q2@x\.co/.test(q), q);
  check('and that the tap also says the quality trainer confirmed she is done', /קיבלת אישור על סיום ההדרכה ממנהלת האיכות/.test(q), q);
  check('two buttons', (q.match(/"type":"reply"/g) || []).length === 2, q);
  r = await call(ASK); check('asked again within 30 minutes: no second question', r.json.waiting === true && w.wa.length === 1, r.json);
  reset(3, { qa_tr: { name: 'מנהלת האיכות', qual: 'x' } }); r = await call(ASK);
  check('the quality trainer has not signed: no question, and the answer says who and how many signed', !r.json.ok && r.json.waits_for === 'מנהלת האיכות' && r.json.n === 3 && !w.wa.length, r.json);
  reset(0); r = await call(ASK); check('nobody signed: no question', !r.json.ok && !w.wa.length, r.json);
  reset(3, { closed_at: '2027-01-12T10:00:00Z', form_at: '2027-01-12T10:05:00Z' }); r = await call(ASK); check('closed already: no question', r.json.closed === true && !w.wa.length, r.json);
  reset(3, { kind: 'field' }); r = await call(ASK); check('a field training: refused', !r.json.ok && !w.wa.length, r.json);
  reset(3, { s: 'טיוטה' }); r = await call(ASK); check('a draft: refused', !r.json.ok && !w.wa.length, r.json);
  reset(F0801_CLOSE_MAX + 1); r = await call(ASK); check('above the limit: said, no question', !r.json.ok && r.json.n === F0801_CLOSE_MAX + 1 && !w.wa.length, r.json);
  reset(3); r = await call({ ...ASK, id: 'x&s=eq.y' }); check('a hostile id: refused', r.status === 400 && !w.wa.length, r.json);
  check('a training of next year: told that it counts by the day of the close', /לשנת 2028/.test(talkCloseAskText({ ...T, title: 'הדרכה לשנת 2028', d: '2027-12-30' }, 3, 'abcd1234', 2027)) && !/שים לב/.test(talkCloseAskText(T, 3, 'abcd1234', 2027)));
  const one = talkCloseAskText({ ...T, subjects: 'חשמל', qa_tr: null }, 3, 'abcd1234', 2027);
  check('a training of one field: one form, no quality trainer in the text', /טופס 08\.01/.test(one) && !/קיבלת אישור|טפסים נפרדים/.test(one), one);
  check('the question passes the quiet hours only from the server', waMeKind({ askInternal: true, ref: 'talkclose:abcd1234' }) === 'sign' && waMeKind({ ref: 'talkclose:abcd1234' }) === 'agent');
  reset(3); r = await call({ op: 'wa_me', agent: 'x-agent', text: 'לסגור?', choices: ['בצע', 'לא'], ref: 'talkclose:abcd1234' }); check('an agent cannot send its own question with this ref', r.status === 400 && !w.wa.length, r.json);

  console.log('\n2. only his tap closes');
  const about = 'wa_me | x | ref talkclose:abcd1234 | 2027-01-12';
  const y = fastRoute({ text: 'בצע' }, about, null), no = fastRoute({ text: 'לא' }, about, null), bare = fastRoute({ text: 'בצע' }, null, { ref: 'talkclose:abcd1234', text: 'משהו אחר' });
  check('a tap on the question: yes and no; a bare "do it" that only follows it: nothing', y && y.kind === 'talk_close' && y.yes === true && no && no.yes === false && (!bare || bare.kind !== 'talk_close'), { y, no, bare });
  check('the ref is read only from the last field', talkCloseRefOf('wa_me | ref talkclose:aaaaaaaa | x | ref other | 2027') === null);
  reset(3); const tapBody = { op: 'talk_close', agent: 'wa-hook', why: 'his ask', id: T.id, fp: talkCloseFp(T) };
  r = await call(tapBody); check('the wa-hook name from outside the server: 403, not closed', r.status === 403 && !w.talk.closed_at, r.json);
  r = await call({ ...tapBody, agent: 'project-chat', fp: undefined }); check('another agent: refused', r.status === 403 && !w.talk.closed_at, r.json);
  r = await call({ op: 'talk_close', agent: 'routine-wa-assistant', why: 'close it', id: T.id }); check('the assistant on an open training: sent to the question', r.json.ask === true && !w.talk.closed_at, r.json);
  r = await call({ ...tapBody, fp: talkCloseFp({ ...T, mail_cc: 'other@x.co' }) }, true); check('the recipients changed after the question: not closed', r.json.why === 'changed' && !w.talk.closed_at, r.json);
  r = await call(tapBody, true); check('his tap: closed, and a job waits', r.json.ok && w.talk.closed_at && w.talk.first_closed_at && job().id === T.id && r.json.forms === 3, r.json);
  check('the record of the close holds no name', w.audit.length === 1 && !/מיכאל|michael/i.test(JSON.stringify(w.audit)), w.audit);
  r = await call(tapBody, true); check('a second tap: closed already', r.json.why === 'closed', r.json);
  const pendNow = () => w.st.set(TALK_CLOSE_ASK_KEY, { value: JSON.stringify({ k: 'abcd1234', id: T.id, fp: 'f', why: 'close it', at: new Date().toISOString() }), at: new Date().toISOString() });
  const run = async (res, yes = true) => { const c = []; const o = await fastTalkClose(ENV, { id: 'abcd1234', yes }, { op: async (e, b) => { c.push(b); return res; } }); return { o, c }; };
  reset(3); pendNow(); let f = await run(null, false); check('"no": nothing runs, nothing waits', f.o === TALK_CLOSE_NO && !f.c.length && (await run({})).o === TALK_CLOSE_GONE);
  pendNow(); f = await run({ ok: true, status: 200, forms: 3, to: ['q1@x.co'] }); check('yes: says how many forms and who gets them, and the request is done', /3 טפסים/.test(f.o) && /q1@x\.co/.test(f.o) && f.c[0].agent === 'wa-hook' && f.c[0].fp === 'f' && (await run({})).o === TALK_CLOSE_GONE, f);
  pendNow(); const ch = (await run({ ok: false, status: 200, why: 'changed' })).o; pendNow(); const cl = (await run({ ok: false, status: 200, why: 'closed' })).o; check('changed / closed: said', ch === TALK_CLOSE_CHANGED && cl === TALK_CLOSE_ALREADY, [ch, cl]);
  pendNow(); f = await run({ ok: false, status: 0, error: 'cut' }); check('the answer was cut: not "closed", the button again and the request waits', f.o.ref === 'talkclose:abcd1234' && f.o.text.indexOf('[abcd1234]') === 0 && JSON.parse(w.st.get(TALK_CLOSE_ASK_KEY).value).k === 'abcd1234', f);
  reset(3); w.stFail = true; r = await call(tapBody, true); check('the job cannot be saved: not closed', !r.json.ok && !w.talk.closed_at, r.json);

  console.log('\n3. the forms');
  reset(170); await call(tapBody, true);
  check('right after the close: waits for a signature on its way', (await step(Date.now())) === null && !w.html.length);
  let s = await step();
  const F = [...w.filed.keys()];
  check('170 signers, no video: three PDF files, one mail, form_at written', s.mailed && F.length === 3 && F.every((x) => /\.pdf/.test(x)) && w.mails.length === 1 && w.mails[0].attachments.length === 3 && !!w.talk.form_at, [s, F]);
  check('the three are safety, environment and quality', ['בטיחות', 'איכות סביבה', 'איכות'].every((x) => F.some((n) => n.includes(' - ' + x + ' - 08.01'))), F);
  check('every one of the 170 is on every form, with a signature', w.html.length === 3 && w.html.every((h) => w.reads.every((x) => h.includes(x.emp_name)) && h.split(SIG).length > 170), w.html.map((h) => h.split(SIG).length));
  check('the quality form: her name, never the main trainer', w.html[2].includes('מנהלת האיכות') && !w.html[2].includes('המדריך<') && !w.html[2].includes('גם מדריך חיצוני') && !w.html[0].includes('מנהלת האיכות'));
  check('to Michael and to both addresses', w.mails[0].toRecipients.map((x) => x.emailAddress.address).join() === 'me@x.co,q1@x.co,q2@x.co', w.mails[0].toRecipients);
  check('he is told once, with how many signed', w.wa.length === 1 && /נסגרה\. חתמו: 170/.test(w.wa[0]) && /q1@x\.co/.test(w.wa[0]), w.wa);
  check('neither the forms, the mail nor the message say who closed', ![...w.html, JSON.stringify(w.mails), ...w.wa].some((x) => /נסגרה? על ידי|סגר את/.test(x)));
  check('signatures are read in groups, no long address', w.longest < 4000 && SIGS_READ <= 100, w.longest);
  check('the next ticks: nothing', (await step()) === null && w.mails.length === 1 && w.wa.length === 1);

  reset(3, { subjects: 'חשמל', qa_tr: null, mail_cc: null, video_url: 'https://v' }); await talkCloseStart(ENV, w.talk); s = await step();
  check('a training of one field with a video: one form', s.mailed && w.filed.size === 1 && w.mails[0].attachments.length === 1, [s, [...w.filed.keys()]]);

  reset(3, { subjects: 'HACCP', kind: 'quality', qa_tr: null, video_url: 'https://v' }); await talkCloseStart(ENV, w.talk); s = await step(); check('a quality training with a video: its one form is not taken away before the mail', s.mailed && w.mails.length === 1 && w.filed.size === 1, s);
  reset(170, {}, { pdfSize: 1400000 }); await talkCloseStart(ENV, w.talk); s = await step();
  check('three forms too big for one mail: each goes attached in its own mail', s.mailed && w.mails.length === 3 && w.mails.every((m) => m.attachments.length === 1 && m.toRecipients.length === 3), w.mails.map((m) => m.attachments.length));
  reset(170, {}, { pdfSize: 1400000, failAfter: 1 }); await talkCloseStart(ENV, w.talk); await step(); const m1 = w.mails.length; await step();
  check('the second of them failed: the next run sends only the missing ones', m1 === 1 && w.mails.length === 3 && new Set(w.mails.map((m) => m.subject)).size === 3, w.mails.map((m) => m.subject));

  console.log('\n4. a run that was cut, a failure, a reopen');
  reset(40, {}, { kept: 0 }); await talkCloseStart(ENV, w.talk); let k = 0; do { s = await step(); k++; } while (s && s.warm && k < 10);
  check('no copies of the signatures yet: a few in every run, then all, none left out', k === 3 && s.mailed && w.wa.length === 1 && !/לא נטענו/.test(w.wa[0]), [k, s]);
  reset(3); await talkCloseStart(ENV, w.talk); let c = 0; w.beforePdf = async () => { if (++c === 2) throw new Error('cut'); }; await step(); w.beforePdf = null; const had = job().files.length; s = await step();
  check('the second form failed: the first stays filed and is not built again', had === 1 && s.mailed && w.html.length === 4 && w.filed.size === 3 && w.mails.length === 1, [had, w.html.length, s]);
  reset(3); await talkCloseStart(ENV, w.talk); w.beforePdf = () => new Promise((z) => setTimeout(z, 30)); const two = await Promise.all([step(), step()]); w.beforePdf = null;
  check('two runs at once: one mail', w.mails.length === 1 && two.filter((x) => x && x.mailed).length === 1, two);
  reset(3); await talkCloseStart(ENV, w.talk); w.mailFail = 1; await step(); check('the mail failed: not told as sent, form_at empty', !w.talk.form_at && !w.wa.length); s = await step(); check('the next run mails, without building again', s.mailed && w.html.length === 3 && w.mails.length === 1);
  reset(3); await talkCloseStart(ENV, w.talk); w.pdfFail = true; for (let i = 0; i < TALK_CLOSE_TRIES; i++) s = await step();
  check('no PDF after all the tries: no HTML filed, he is told once to use the app, and it stops', s.failed && !w.filed.size && !w.mails.length && w.wa.length === 1 && /באפליקציה/.test(w.wa[0]) && (await step()) === null, [s, w.wa]);
  reset(3); await talkCloseStart(ENV, w.talk); w.waFail = true; await step(); w.waFail = false; s = await step(); check('the WhatsApp failed: told on the next run, no second mail', s.told && w.mails.length === 1 && w.wa.length === 1, s);
  reset(3); await talkCloseStart(ENV, w.talk); w.talk.closed_at = null; s = await step(Date.now() + 11 * 60000); check('opened again before the forms: nothing filed, never closed again', s.skip && !w.talk.closed_at && !w.html.length && (await step()) === null, s);
  reset(3); await talkCloseStart(ENV, w.talk); w.talk.closed_at = '2027-01-12T12:00:00Z'; s = await step(); check('opened and closed in the app meanwhile: that close has its own forms', s.skip && !w.mails.length, s);
  reset(3); await talkCloseStart(ENV, w.talk); w.st.set(talkCloseKey(T.id), { value: JSON.stringify({ ...job(), n: 2, files: [{ title: 'x', name: 'x.pdf', folder: 'f', url: 'u' }] }), at: new Date().toISOString() });
  s = await step(); check('a signature saved in the moment of the close: all the forms again, with everyone', s.n === 3 && w.filed.size === 3, s);
  reset(3, { closed_at: '2027-01-12T10:00:00Z' }); r = await call(ASK); const p2 = JSON.parse(w.st.get(TALK_CLOSE_ASK_KEY).value);
  check('closed with no forms: the question is about sending them', r.json.ok && /עוד לא יצאו/.test(w.wa[0]) && p2.closed === '2027-01-12T10:00:00Z', [r.json, w.wa]);
  r = await call({ op: 'talk_close', agent: 'wa-hook', why: 'his ask', id: T.id, fp: p2.fp, closed: p2.closed }, true); s = await step(); check('his tap sends them, and the close keeps its time', r.json.ok && s && s.mailed && w.talk.closed_at === '2027-01-12T10:00:00Z', [r.json, s]);

  console.log('\n4b. the security review (30/12/2026)');
  for (const [what, ch] of [['the recipients', { mail_cc: 'evil@x.co' }], ['the trainer', { trainer: 'אחר' }], ['the topics', { subjects: 'חשמל' }]]) {
    reset(3); await talkCloseStart(ENV, w.talk); Object.assign(w.talk, ch); s = await step(); check(what + ' changed after the tap: nothing is mailed, he is told, and it stops', s.failed && !w.mails.length && /השתנו/.test(w.wa[0]) && !w.talk.form_at && (await step()) === null, s); }
  reset(3); await talkCloseStart(ENV, w.talk); let left = 0; for (; left < 20; left++) { const j = job(); if (j.done) break; w.st.set(talkCloseKey(T.id), { value: JSON.stringify({ ...j, busy: null, tries: Math.max(j.tries, left) }), at: new Date().toISOString() }); if (left >= TALK_CLOSE_TRIES) s = await step(); }
  check('runs that were killed every time (no error caught): it stops and he is told', left < 20 && w.wa.length === 1 && !w.mails.length, [left, w.wa]);
  reset(3); await talkCloseStart(ENV, w.talk); w.st.set(talkCloseKey(T.id), { value: JSON.stringify({ ...job(), n: 3, sending: 0, files: [{ title: 'x', name: 'x.pdf', folder: 'f', url: 'u' }] }), at: new Date().toISOString() });
  s = await step(); check('cut while the mail was going out: never sent again by itself, he is told it is not clear', s.failed && !w.mails.length && /לא ברור/.test(w.wa[0]) && (await step()) === null, [s, w.wa]);
  reset(3); await talkCloseStart(ENV, w.talk); w.mailCut = true; s = await step(); w.mailCut = false; check('no answer from the mail server: the same', s.failed && w.wa.length === 1 && /לא ברור/.test(w.wa[0]) && (await step()) === null, s);
  reset(3, {}, { pdfSize: 3500000 }); await talkCloseStart(ENV, w.talk); s = await step(); check('a form too big for any mail: the link goes, and he is told which', s.mailed && w.mails.length === 3 && /גדול מדי לצירוף/.test(w.wa[0]), w.wa);
  reset(3); await talkCloseStart(ENV, w.talk); w.beforePdf = async () => { w.beforePdf = null; w.reads.push({ ...w.reads[0], id: 'r0b', emp_name: 'מאחר' }); }; s = await step(); const again = s.again; s = await step();
  check('one more signature saved while the forms were built: all again before the mail, with everyone', again === true && s.mailed && s.n === 4 && w.mails.length === 1 && w.html.slice(-3).every((h) => h.includes('מאחר')), s);

  console.log('\n4c. the adversarial run (30/12/2026)');
  reset(40, {}, { kept: 0 }); w.noImg = true; await talkCloseStart(ENV, w.talk); let i2 = 0; do { s = await step(); i2++; } while (s && s.warm && i2 < 30);
  check('40 signature images that cannot be read: it ends, and says how many are missing', i2 <= 4 && s.mailed && /לא נטענו לטופס: 40/.test(w.wa[0]), [i2, s, w.wa]);
  reset(200, {}, { kept: 0 }); w.noImg = true; await talkCloseStart(ENV, w.talk); i2 = 0; do { s = await step(); i2++; } while (s && s.warm && i2 < 30);
  for (; s && !s.failed && i2 < 30; i2++) s = await step();
  check('200 of them: it stops and he is told', i2 < 12 && s.failed && w.wa.length === 1 && !w.mails.length, [i2, s]);
  reset(3); await talkCloseStart(ENV, w.talk); w.formAtFail = true; for (let i = 0; i <= TALK_CLOSE_TRIES + 1; i++) await step();
  check('only the time of the form was not written: one mail, and he is told that it went out', w.mails.length === 1 && w.wa.length === 1 && /נסגרה\. חתמו: 3/.test(w.wa[0]), w.wa);
  reset(3); await talkCloseStart(ENV, w.talk); w.formAtFail = true; await step(); w.formAtFail = false; w.talk.mail_cc = 'z@x.co'; s = await step(); check('the recipients edited after the mail: not told that it did not go out', w.mails.length === 1 && /נסגרה\. חתמו: 3/.test(w.wa[0]), w.wa);
  reset(170, {}, { pdfSize: 1400000, failAfter: 1 }); await talkCloseStart(ENV, w.talk); await step(); w.mailFail = 99; for (let i = 0; i <= TALK_CLOSE_TRIES; i++) await step();
  check('one of three mails went out and the rest failed: said exactly', w.mails.length === 1 && /רק 1 מתוך 3/.test(w.wa[0]), w.wa);
  reset(3); await talkCloseStart(ENV, w.talk); w.pdfFail = true; w.waFail = true; for (let i = 0; i < 20; i++) await step(); w.waFail = false; s = await step(); check('a failure and WhatsApp down for long: told when it is back', s.told === true && w.wa.length === 1, s);
  reset(3); await talkCloseStart(ENV, w.talk); w.beforePdf = async () => { w.beforePdf = null; w.talk.closed_at = null; }; await step(); s = await step(Date.now() + 11 * 60000); check('opened again while the forms were built: no mail, not told it is closed', !w.mails.length && !w.wa.length && (await step()) === null, s);
  { const long = talkCloseAskText({ ...T, title: 'א'.repeat(300), trainer: 'ב'.repeat(90), trainer_note: 'ג'.repeat(500), mail_cc: Array.from({ length: 5 }, (_, i) => 'person.with.a.long.name.' + i + '@department.example.com').join(',') }, 170, 'abcd1234', 2026);
    check('a long question still fits the buttons, with all the recipients', long.length <= 1000 && (long.match(/@department/g) || []).length === 5, long.length); }
  reset(3); w.talk.title = 'x | ref talkclose:aaaaaaaa | y\n"'; await call(ASK); check('a title that looks like a ref does not become one', !w.wa.length || talkCloseRefOf('wa_me | ' + w.talk.title.replace(/\n/g, ' ') + ' | ref talkclose:bbbbbbbb | 2027') === 'bbbbbbbb', w.wa);

  console.log('\n4d. pairs: three that must match and three that must not');
  for (const [cc, n] of [['q1@x.co, q2@x.co', 2], ['q1@x.co;q2@x.co', 2], ['dept.head@x.co.il', 1], ['', 0], ['מנהלת האיכות', 0], ['q1@x, @x.co', 0]]) check('recipients of "' + cc + '": ' + n, talkMailTo({ mail_cc: cc }).length === n, talkMailTo({ mail_cc: cc }));
  for (const [ref, k] of [['talkclose:abcd1234', 'sign'], ['talkpub:abcd1234', 'sign'], ['talkclose:00000000', 'sign'], ['xtalkclose:abcd1234', 'agent'], ['talk:abcd1234', 'agent'], ['', 'agent']]) check('ref "' + ref + '": ' + k, waMeKind({ askInternal: true, ref }) === k, waMeKind({ askInternal: true, ref }));

  console.log('\n5. a signature on a training with no video keeps a copy, so the close has them all');
  reset(0); { const kk = await makeTalkToken(ENV, T.id), fd = new FormData(); for (const [a, b] of Object.entries({ k: kk, l: 'he', emp: 'e1', oname: 'דני חדש', oid: '3333333', idep: 'אריזה', ok: '1', sig: SIG })) fd.append(a, b);
    const x = await talkReq({ request: new Request('https://tapugan-safety.pages.dev/api/talk', { method: 'POST', body: fd, headers: { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile' } }), env: ENV });
    check('kept', x.status === 200 && w.kept.size === 1, [x.status, w.kept.size]); }

  console.log('\n6. which step results leave the rest of the clock waiting');
  for (const [r, ms, k] of [[{ mailed: true }, 0, true], [{ filed: 1 }, 0, true], [{ warm: true }, 0, true], [{ error: 'pdf' }, 9000, true], [{ error: 'read 500' }, 10, false], [{ wait: true }, 10, false], [{ told: false }, 800, false], [null, 9000, false]]) check(JSON.stringify(r) + ' after ' + ms + 'ms: ' + k, talkCloseTookCall(r, ms) === k);

  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
