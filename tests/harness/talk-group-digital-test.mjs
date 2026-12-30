// Several workers sign one digital training on the same phone (01/12/2026, Michael: "an option that in the same
// training more than one worker signs for me right away", and "so in all trainings"). A digital annual / quality
// training has a video and questions; the manager opens the one-day group link on one device, the video plays once,
// and the workers sign one after another: each types the name and ID, answers the questions, signs. Runs the real
// talk.js with fetch mocked. Weekly talk groups: talk-group-test.mjs; one worker on his own phone: talk-digital-0801-test.mjs.
import { onRequest, makeGroupToken, makeTalkToken, GROUP_TTL_DAYS, LANGS } from './_build/talk.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const URL0 = 'https://tapugan-safety.pages.dev/api/talk';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec', GEMINI_API_KEY: 'g' };
const VID = SB + '/storage/v1/object/public/incidents-photos/talkvid-1.mp4';
const QUIZ = [{ q: 'מי מותר לו לנהוג במלגזה?', a: ['כל עובד', 'מי שהוסמך ויש לו רישיון'], c: 1 }, { q: 'איפה מורידים את המזלגות בחניה?', a: ['על הרצפה', 'באוויר'], c: 0 }];
const TALK = { id: 'v1', kind: 'annual', d: '2026-12-01', title: 'הדרכת מלגזנים', body: 'x', s: 'פורסמה', trainer: 'מיכאל', trainer_qual: 'ממונה', trainer_signed_at: '2026-12-01T07:00:00Z', dur: '30', subjects: 'מלגזה', eff_ok: true, video_url: VID, quiz: QUIZ };
const w = { inserts: [], readsSel: 0, reads: [] };
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET', body = init && init.body;
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
  if (u.startsWith(SB + '/rest/v1/toolbox_talks')) return json([TALK]);
  if (u.startsWith(SB + '/rest/v1/emp')) return m === 'PATCH' ? new Response(null, { status: 204 }) : json([]);
  if (u.startsWith(SB + '/rest/v1/toolbox_reads')) {
    if (m === 'POST') { const r = JSON.parse(body); w.inserts.push(r); w.reads.push({ id: r.id, emp_name: r.emp_name, dept: r.dept, id_no: r.id_no, sig_url: r.sig_url, read_at: r.read_at, emp_id: r.emp_id }); return new Response(null, { status: 201 }); }
    if (/select=id,emp_name,dept,id_no,sig_url,read_at/.test(u)) { w.readsSel++; return json(w.reads); }
    const e = u.match(/emp_id=(?:eq|like)\.([^&]+)/);
    if (e) return json(w.reads.filter((r) => String(r.emp_id).startsWith(decodeURIComponent(e[1]).replace('*', ''))).map((r) => ({ id: r.id })));
    return json(w.reads.map((r) => ({ emp_id: r.emp_id })));
  }
  if (u.includes('/storage/v1/object/sign/')) return json({ signedURL: '/object/sign/incidents-photos/talkvid-1.mp4?token=t' });
  if (u.startsWith(SB + '/storage/v1/object/')) return json({ Key: 'x' });
  if (u.startsWith(SB + '/rest/v1/server_state')) return json([]);
  if (u.includes('login.microsoftonline.com') || u.includes('graph.microsoft.com')) return json({ error: 'no' }, 401);
  if (u === SB + '/auth/v1/user') return json({ id: 'u1', email: 'michael@tfugen.local' });
  if (u.startsWith(SB + '/rest/v1/app_users')) return json([{ role: 'מנהל', active: true }]);
  return json({ error: 'unexpected ' + u }, 599);
};
const png = new Uint8Array(1024); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0);
const SIG = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
const get = (q) => onRequest({ request: new Request(URL0 + '?' + q), env: ENV });
const post = (fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v); return onRequest({ request: new Request(URL0, { method: 'POST', body: fd, headers: { 'user-agent': 'Mozilla/5.0 (iPad) Mobile' } }), env: ENV }); };
const link = (b) => onRequest({ request: new Request(URL0, { method: 'POST', body: JSON.stringify(b), headers: { 'Content-Type': 'application/json', Origin: 'https://tapugan-safety.pages.dev', Authorization: 'Bearer good' } }), env: ENV });
const W = (name, id, qa) => ({ l: 'he', emp: '__other__', oname: name, oid: id, idep: 'אריזה', ok: '1', sig: SIG, qa });

console.log('\n1. the group link of a digital training');
const r0 = await link({ op: 'group', id: 'v1' }); const j0 = await r0.json();
check('a manager gets a group link for a published, signed digital training', r0.status === 200 && /\/go\/group\//.test(j0.url) && j0.days === GROUP_TTL_DAYS, [r0.status, j0]);
const gt = await makeGroupToken(ENV, 'v1'), lt = await makeTalkToken(ENV, 'v1');

console.log('\n2. the group page: the video once, the questions, the name typed');
const gp = await (await get('k=' + encodeURIComponent(gt) + '&g=1')).text();
check('the group banner (face to face, one phone)', gp.includes(LANGS.he.group), gp.slice(0, 200));
check('the video is on the page', gp.includes('/api/talk-video?f=talkvid-1.mp4&amp;') && /<video/.test(gp), gp.replace(/<[^>]+>/g,' ').slice(0,400));
check('the questions are on the page', (gp.match(/<fieldset data-q=/g) || []).length === 2);
check('the worker types the name (no list of workers) and the department', gp.includes('name="oname"') && gp.includes('name="idep"') && !gp.includes('<select name="emp"'));
check('the form carries g=1', gp.includes('name="g" value="1"'));

console.log('\n3. three workers sign in a row on the same phone');
const a = await post({ k: gt, g: '1', ...W('אחמד כהן', '1111111', '0:1,1:0') });
const ta = await a.text();
check('worker 1: saved, mode "group", 2 of 2 right', a.status === 200 && w.inserts[0] && w.inserts[0].mode === 'group' && w.inserts[0].quiz_ok === 2 && w.inserts[0].quiz_n === 2, [a.status, ta.replace(/<[^>]+>/g,' ').slice(0,300), w.inserts[0]]);
check('"next worker" stays in group mode', /g=1/.test(ta), ta.slice(-300));
const b = await post({ k: gt, g: '1', ...W('דנה לוי', '2222222', '0:0,1:1') });
check('worker 2: saved with his own answers (0 of 2), not the first one\'s', b.status === 200 && w.inserts[1] && w.inserts[1].emp_name === 'דנה לוי' && w.inserts[1].quiz_ok === 0, [b.status, w.inserts[1]]);
const c = await post({ k: gt, g: '1', ...W('יוסי מזרחי', '3333333', '0:1,1:0') });
check('worker 3: saved', c.status === 200 && w.inserts.length === 3 && w.inserts[2].mode === 'group', [c.status, w.inserts.length]);
check('three different rows, one per worker', new Set(w.inserts.map((r) => r.emp_id)).size === 3, w.inserts.map((r) => r.emp_id));
const dup = await post({ k: gt, g: '1', ...W('אחמד כהן', '1111111', '0:1,1:0') });
check('the same worker twice: not saved again', w.inserts.length === 3, [dup.status, w.inserts.length]);

console.log('\n4. form 08.01 after each signature (digital), with everyone signed so far');
check('the form is built after every signature, not only at the end (3 signatures = 3 builds at least)', w.readsSel >= 3, w.readsSel);

console.log('\n5. a group token is not the shared link');
const forged = await post({ k: lt, g: '1', ...W('מתחזה', '4444444', '') });
check('a shared-link token sent with g=1 is refused, nothing saved', forged.status === 403 && w.inserts.length === 3, [forged.status, w.inserts.length]);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
