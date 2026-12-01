// Form 08.01 after every signature of a digital training (01/12/2026, Michael after signing the electricians' video
// training: "I did not get a mail with the form, and it was not filed"; questionnaire: "both filing and mail").
// An annual / quality training with a video is signed alone on a phone, with no manager to close it: after each
// signature the server builds the form, files it and mails it (talk.js fileDigital0801). Not for a training with no
// video, not for a weekly talk, not for a closed one; routine-db talk_file0801 does the same on request.
import { onRequest, makeTalkToken, isDigital, fileDigital0801, F0801_DIGITAL_MAX, F0801_BIG_MSG } from './_build/talk.mjs';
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
const w = { readsSel: [], reads: [], graph: 0 };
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
  check('more than ' + F0801_DIGITAL_MAX + ' signers: the clear message, not a form with blank signatures', (await fileDigital0801(ENV, 'a1')).error === F0801_BIG_MSG);
  w.reads = [{ id: 'r1', emp_name: 'x', sig_url: null, read_at: '2026-12-01T08:00:00Z' }];
  check('a draft: refused', /not a published digital training/.test((await fileDigital0801(ENV, 'd1')).error || ''));
  check('a closed training: not filed again (security review 01/12/2026)', (await fileDigital0801(ENV, 'c1')).error === 'closed');
  check('the cap is below the close\'s 20: the sign request made its own calls out', F0801_DIGITAL_MAX < 20);
  { // a signature arrived while this form was built: this older form is not filed
    const one = [{ id: 'r1', emp_name: 'x', sig_url: null, read_at: '2026-12-01T08:00:00Z' }], two = one.concat([{ id: 'r2', emp_name: 'y', sig_url: null, read_at: '2026-12-01T08:00:05Z' }]);
    let calls = 0; const orig = globalThis.fetch;
    globalThis.fetch = async (u, i) => { if (/select=id,emp_name,dept,id_no,sig_url,read_at/.test(String(u))) { calls++; return new Response(JSON.stringify(calls === 1 ? one : two), { status: 200 }); } return orig(u, i); };
    const o = await fileDigital0801(ENV, 'a1'); globalThis.fetch = orig;
    check('a newer signature came in: the older form is skipped, the newer job files the fuller one', o.skipped === true && o.error === 'newer signature', o);
  }
  check('no video: refused', /not a published digital training/.test((await fileDigital0801(ENV, 'a2')).error || ''));
  w.graph = 0;
  let threw = null; try { await fileDigital0801(ENV, 'a1'); } catch (e) { threw = e; }
  check('a published digital training goes on to filing (OneDrive is reached)', w.graph > 0 || !!threw, [w.graph, threw && threw.message]);

  console.log('\n4. routine-db talk_file0801 and the Claude Log');
  const src = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
  check('the op takes only agent, why and id, and calls fileDigital0801', /op === 'talk_file0801'[\s\S]{0,400}\['op', 'agent', 'why', 'id'\][\s\S]{0,600}fileDigital0801\(env, id\)/.test(src));
  check('the op is in the Claude Log list (it files and mails)', /talk_file0801:/.test(fs.readFileSync(new URL('../../functions/_claudelog.js', import.meta.url), 'utf8')));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
