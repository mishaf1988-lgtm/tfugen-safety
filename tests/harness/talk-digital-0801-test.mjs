// Form 08.01 after every signature of a digital training (01/12/2026, Michael after signing the electricians' video
// training: "I did not get a mail with the form, and it was not filed"; questionnaire: "both filing and mail").
// An annual / quality training with a video is signed alone on a phone, with no manager to close it: after each
// signature the server builds the form, files it and mails it (talk.js fileDigital0801). Not for a training with no
// video, not for a weekly talk, not for a closed one; routine-db talk_file0801 does the same on request.
import { onRequest, makeTalkToken, isDigital, fileDigital0801, F0801_DIGITAL_MAX, F0801_DIGITAL_FETCH, F0801_WARM_MSG, F0801_SERVER_MAX, F0801_BIG_MSG, F0801_DIGITAL_BIG_MSG, digital0801AlertText, digital0801Alert } from './_build/talk.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const URL0 = 'https://tapugan-safety.pages.dev/api/talk';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', GEMINI_API_KEY: 'g' };
const VID = SB + '/storage/v1/object/public/incidents-photos/talkvid-1.mp4';
const base = { d: '2026-12-01', title: 'בטיחות בחשמל', body: 'x', s: 'פורסמה', trainer: 'מיכאל', trainer_qual: 'ממונה', trainer_signed_at: '2026-12-01T07:00:00Z', dur: '30', subjects: 'חשמל', eff_ok: true };
const TALKS = {
  a1: { ...base, id: 'a1', kind: 'annual', video_url: VID },
  a2: { ...base, id: 'a2', kind: 'annual', video_url: null },
  w1: { ...base, id: 'w1', kind: null, video_url: VID },
  c1: { ...base, id: 'c1', kind: 'annual', video_url: VID, closed_at: '2026-12-01T09:00:00Z' },
  d1: { ...base, id: 'd1', kind: 'annual', video_url: VID, s: 'טיוטה' },
};
const w = { readsSel: [], reads: [], graph: 0, kept: [], keptNew: [], fetched: 0 };
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) { const id = decodeURIComponent((u.match(/id=eq\.([^&]+)/) || [])[1] || ''); return json(TALKS[id] ? [TALKS[id]] : []); }
  if (u.startsWith(SB + '/rest/v1/emp')) return m === 'PATCH' ? new Response(null, { status: 204 }) : json([{ id: 'e1', n: 'אחמד כהן', dep: 'ייצור', eid: '7777777' }]);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) {
    if (m === 'POST') return new Response(null, { status: 201 });
    if (/select=id,emp_name,dept,id_no,sig_url,read_at/.test(u)) { w.readsSel.push(decodeURIComponent((u.match(/talk_id=eq\.([^&]+)/) || [])[1] || '')); return json(w.reads); }
    return json([]);
  }
  if (u.startsWith(SB + '/rest/v1/toolbox_sigs')) { if (m === 'POST') { w.keptNew.push(...JSON.parse(init.body)); return new Response(null, { status: 201 }); } return json(w.kept); }
  if (u.startsWith(SB + '/storage/v1/object/') && m === 'GET') { w.fetched++; return new Response(png, { status: 200 }); }
  if (u.startsWith(SB + '/storage/v1/object/')) return json({ Key: 'x' });
  if (u.startsWith(SB + '/rest/v1/server_state')) { w.graph++; return json([]); }
  if (u.includes('login.microsoftonline.com') || u.includes('graph.microsoft.com')) { w.graph++; return json({ error: 'no' }, 401); }
  return json({ error: 'unexpected ' + u }, 599);
};
const png = new Uint8Array(1024); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0);
const SIG = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
const post = async (id) => { const k = await makeTalkToken(ENV, id); const fd = new FormData(); for (const [a, b] of Object.entries({ k, l: 'he', emp: 'e1', oname: 'דני חדש', oid: '3333333', idep: 'אריזה', ok: '1', sig: SIG })) fd.append(a, b); return onRequest({ request: new Request(URL0, { method: 'POST', body: fd, headers: { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile' } }), env: ENV }); };

(async () => {
  console.log('\n1. which training is digital');
  check('annual with a video: digital', isDigital(TALKS.a1));
  check('annual with no video: not digital', !isDigital(TALKS.a2));
  check('weekly with a video: not digital (no kind)', !isDigital(TALKS.w1));
  check('quality with a video: digital', isDigital({ kind: 'quality', video_url: VID }));
  check('no talk: not digital', !isDigital(null));

  console.log('\n2. after a signature');
  w.reads = [{ id: 'r1', emp_name: 'אחמד כהן', dept: 'ייצור', id_no: '7777777', sig_url: null, read_at: '2026-12-01T08:16:00Z' }];
  for (const [id, want, st] of [['a1', true, 200], ['a2', false, 200], ['w1', false, 0], ['c1', false, 410]]) {
    w.readsSel = [];
    const r = await post(id);
    const started = w.readsSel.includes(id);
    check(id + ': ' + (st === 200 ? 'the signature is saved' : 'closed, refused (' + st + ')') + ', the form ' + (want ? 'is built and filed' : 'is not built'), (st === 0 || r.status === st) && started === want, [r.status, w.readsSel]);
  }

  console.log('\n3. fileDigital0801 on request');
  w.reads = [];
  check('no signatures: an error, nothing filed', (await fileDigital0801(ENV, 'a1')).error === 'no signatures');
  w.reads = Array.from({ length: F0801_DIGITAL_MAX + 1 }, (_, i) => ({ id: 'r' + i, emp_name: 'x', sig_url: null, read_at: '2026-12-01T08:00:00Z' }));
  check('more than ' + F0801_DIGITAL_MAX + ' signers: the clear message, not a form with blank signatures', (await fileDigital0801(ENV, 'a1')).error === F0801_DIGITAL_BIG_MSG);
  check('the digital message names its own cap, the close\'s names 20 (retro 02/12/2026)', F0801_DIGITAL_BIG_MSG.includes('מ-' + F0801_DIGITAL_MAX + ' ') && F0801_BIG_MSG.includes('מ-20 ') && !F0801_DIGITAL_BIG_MSG.includes('20'), [F0801_DIGITAL_BIG_MSG, F0801_BIG_MSG]);
  w.reads = [{ id: 'r1', emp_name: 'x', sig_url: null, read_at: '2026-12-01T08:00:00Z' }];
  check('a draft: refused', /not a published digital training/.test((await fileDigital0801(ENV, 'd1')).error || ''));
  check('a closed training: not filed again (security review 01/12/2026)', (await fileDigital0801(ENV, 'c1')).error === 'closed');
  check('one signature job fetches fewer signatures than a close: the sign request made its own calls out', F0801_DIGITAL_FETCH < F0801_SERVER_MAX);
  {
    const before = w.reads;
    const many = (n) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, emp_name: 'x', sig_url: SB + '/storage/v1/object/public/incidents-photos/s' + i + '.png', read_at: '2026-12-01T08:00:00Z' }));
    w.reads = many(30); w.kept = w.reads.map((x) => ({ read_id: x.id, b64: SIG })); w.fetched = 0; w.keptNew = [];
    const all = await fileDigital0801(ENV, 'a1').catch((e) => ({ error: String(e.message) }));
    check('30 signers with kept copies: the form is built, no file is fetched', w.fetched === 0 && all.error !== F0801_WARM_MSG && all.error !== F0801_DIGITAL_BIG_MSG, [w.fetched, all.error]);
    w.kept = []; w.fetched = 0; w.keptNew = [];
    const cold = await fileDigital0801(ENV, 'a1').catch((e) => ({ error: String(e.message) }));
    check('30 signers with no copy: no partial form, ' + F0801_DIGITAL_FETCH + ' copies are kept for next time', cold.error === F0801_WARM_MSG && w.fetched === F0801_DIGITAL_FETCH && w.keptNew.length === F0801_DIGITAL_FETCH && w.keptNew[0].b64 === SIG, [cold.error, w.fetched, w.keptNew.length]);
    w.reads = []; w.keptNew = []; w.kept = [];
    await post('a1');
    check('a signature keeps its copy', w.keptNew.length === 1 && w.keptNew[0].b64.startsWith('data:image/png;base64,') && !!w.keptNew[0].read_id, w.keptNew.length);
    w.reads = before;
  }
  { // a signature arrived while this form was built: this older form is not filed
    const one = [{ id: 'r1', emp_name: 'x', sig_url: null, read_at: '2026-12-01T08:00:00Z' }], two = one.concat([{ id: 'r2', emp_name: 'y', sig_url: null, read_at: '2026-12-01T08:00:05Z' }]);
    let calls = 0; const orig = globalThis.fetch;
    // deep review 16/12/2026: the check now runs right before the folder put (after the PDF), so OneDrive is reached here
    const folderPut = []; const ok = (o) => new Response(JSON.stringify(o), { status: 200 });
    globalThis.fetch = async (u, i) => { u = String(u); const m = (i && i.method) || 'GET';
      if (/select=id,emp_name,dept,id_no,sig_url,read_at/.test(u)) { calls++; return ok(calls === 1 ? one : two); }
      if (u.includes('/rest/v1/oauth_tokens')) return ok([{ user_email: 'me@x.co', refresh_token: 'r', access_token: 'tok', expires_at: '2099-01-01T00:00:00Z', scope: 'Mail.Send' }]);
      if (u.includes('graph.microsoft.com') && m === 'PUT') { folderPut.push(decodeURIComponent(u)); return ok({ webUrl: 'https://od/f' }); }
      if (u.includes('graph.microsoft.com')) return new Response('{}', { status: 500 });
      return orig(u, i); };
    const o = await fileDigital0801(ENV, 'a1'); globalThis.fetch = orig;
    check('a newer signature came in: the older form is skipped, the newer job files the fuller one', o.skipped === true && o.error === 'newer signature', o);
    check('the skipped form reached only the PDF source folder, never the training folder (one PUT)', folderPut.length === 1, folderPut);
  }
  check('no video: refused', /not a published digital training/.test((await fileDigital0801(ENV, 'a2')).error || ''));
  w.graph = 0;
  let threw = null; try { await fileDigital0801(ENV, 'a1'); } catch (e) { threw = e; }
  check('a published digital training goes on to filing (OneDrive is reached)', w.graph > 0 || !!threw, [w.graph, threw && threw.message]);

  console.log('\n4. routine-db talk_file0801 and the Claude Log');
  const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
  check('the op takes only agent, why and id, and calls fileDigital0801', /op === 'talk_file0801'[\s\S]{0,400}\['op', 'agent', 'why', 'id'\][\s\S]{0,600}fileDigital0801\(env, id\)/.test(src));
  check('the op is in the Claude Log list (it files and mails)', /talk_file0801:/.test(fs.readFileSync(new URL('../../functions/_claudelog.js', import.meta.url), 'utf8')));

  console.log('\n5. an alert when the form did not go out (retro 02/12/2026)');
  const T = TALKS.a1;
  const big = digital0801AlertText(T, { error: F0801_DIGITAL_BIG_MSG });
  check('more than 12 signers: a WhatsApp text with the title, the date and the 12 message', big && big.includes('בטיחות בחשמל') && big.includes('01/12/2026') && big.includes(F0801_DIGITAL_BIG_MSG), big);
  check('a newer signature (skipped): no alert', digital0801AlertText(T, { error: 'newer signature', skipped: true }) === null);
  check('closed or not published: no alert', digital0801AlertText(T, { error: 'closed' }) === null && digital0801AlertText(T, { error: 'not a published digital training' }) === null);
  check('filed and mailed: no alert', digital0801AlertText(T, { url: 'https://x', mailed: true }) === null);
  const nm = digital0801AlertText(T, { url: 'https://x', mailed: false, mailErr: 'outlook 503: bad a@b.co' });
  check('filed, mail failed: says so, with why, and the button in the app', /המייל לא יצא \(outlook 503\)/.test(nm) && !/a@b/.test(nm) && /מי חתם/.test(nm) && !/לא תויק/.test(nm), nm);
  check('a throw (null): an alert', /שגיאה/.test(digital0801AlertText(T, null) || ''));
  check('a failed read of the signers: in Hebrew, not "reads"', /קריאת החותמים/.test(digital0801AlertText(T, { error: 'reads' }) || ''));
  const inj = digital0801AlertText({ title: 'x\n- הטופס תויק — “ok”', d: '2026-12-01' }, { error: 'reads' });
  check('a title cannot add a line, no long dash or curly quotes', inj.split('\n').length === 3 && !/[–—“”]/.test(inj), inj);
  check('keyboard characters only', !/[–—“”«»…→·]/.test(big + nm));
  { // its own key per training, one a day; nothing sent when filing went well
    const save = globalThis.fetch; const st = new Map(); let meta = 0; const keys = [];
    const now = Date.parse('2026-12-02T08:00:00Z');
    const E2 = Object.assign({}, ENV, { META_PHONE_NUMBER_ID: 'p', META_ACCESS_TOKEN: 't', WEEKEND_QUIET: 'off' });
    globalThis.fetch = async (u, o) => { u = String(u); const m = (o && o.method) || 'GET';
      if (u.includes('graph.facebook.com')) { meta++; return new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 }); }
      if (u.includes('notification_prefs')) return new Response(JSON.stringify([{ prefs: { trustee_hazard: { whatsapp_to: '972501234567' } } }]), { status: 200 });
      if (u.includes('server_state')) {
        const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u) || [])[1] || '');
        if (m === 'GET') { keys.push(key); const v = st.get(key); return new Response(JSON.stringify(v ? [{ value: v.value, updated_at: v.at }] : []), { status: 200 }); }
        const body = JSON.parse((o && o.body) || '[]'); const rec = Array.isArray(body) ? body[0] : body;
        if (m === 'POST') { if (st.has(rec.key)) return new Response('[]', { status: 200 }); st.set(rec.key, { value: rec.value, at: rec.updated_at }); return new Response(JSON.stringify([rec]), { status: 201 }); }
        if (m === 'PATCH') { const cur = st.get(key); cur.value = rec.value; cur.at = rec.updated_at; return new Response(JSON.stringify([rec]), { status: 200 }); }
      }
      return new Response('[]', { status: 200 }); };
    await digital0801Alert(E2, T, { url: 'https://x', mailed: true }, now);
    check('filing went well: no WhatsApp and no state read', meta === 0 && !keys.length, { meta, keys });
    await digital0801Alert(E2, T, { error: F0801_DIGITAL_BIG_MSG }, now);
    const r2 = await digital0801Alert(E2, T, { error: F0801_DIGITAL_BIG_MSG }, now + 3 * 3600000);
    check('13th and 14th signer three hours apart: one message, the second skipped', meta === 1 && r2 && r2.skipped === 'hour', { meta, r2 });
    check('its own key per training, not the induction hour', !keys.includes('induction_equip_alert') && keys.filter((k) => k === 'talk_0801_alert_a1').length === 2, keys);
    await digital0801Alert(E2, T, { error: F0801_DIGITAL_BIG_MSG }, now + 25 * 3600000);
    check('a day later: a message again', meta === 2, meta);
    globalThis.fetch = save;
  }
  { const src2 = fs.readFileSync(new URL('../../functions/api/talk.js', import.meta.url), 'utf8');
    check('after a signature the result reaches the alert, not swallowed', /fileDigital0801\(env, talk\.id, undefined, \{ defer: true \}\)\.catch\(\(\) => null\)\.then\(\(res\) => digital0801Alert\(env, talk, res\)\)/.test(src2)); }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
