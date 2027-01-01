// The "done" link of a task: the real task-done.js and _closelink.js, fetch mocked.
import { onRequest, MARK, REPORTS_MAX, PREFIX } from './_build/task-done.mjs';
import { makeLinkToken, makeCloseToken } from './_build/_closelink.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const URL0 = 'https://tapugan-safety.pages.dev/api/task-done';
const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'nsec' };
const OPEN = 'פתוח', DONE = 'הושלם', PROG = 'בהתקדמות';
const T = { id: 'task12345', title: 'להתקין <b>מגן</b>', due: '2027-02-01', status: OPEN, notes: 'SECRET-NOTE', assignee: 'SECRET-NAME', ts: '2027-01-01T10:00:00+00:00' };
const JPG = new Uint8Array(3000); JPG.set([0xFF, 0xD8, 0xFF, 0xC0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x20, 0x03], 0);

function world(o = {}) {
  const w = { task: o.task === null ? null : { ...T, ...(o.task || {}) }, patches: [], uploads: [], urls: [] };
  globalThis.fetch = async (url, init) => {
    const u = String(url), m = (init && init.method) || 'GET';
    w.urls.push(m + ' ' + u);
    const json = (x, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (u.startsWith(SB + '/rest/v1/tasks')) {
      if (m === 'PATCH') {
        w.patches.push({ u, body: JSON.parse(init.body) });
        const q = new URL(u).searchParams;
        const same = (c) => { const v = q.get(c); return v === null || (v === 'is.null' ? w.task[c] === null : v === 'eq.' + w.task[c]); };
        if (o.changed || !w.task || !['ts', 'notes', 'status'].every(same)) return json([]);
        Object.assign(w.task, JSON.parse(init.body)); return json([w.task]);
      }
      const out = w.task ? [{ ...w.task }] : [];
      // another writer changes the notes after the read, without moving ts
      if (o.edit && w.task) w.task.notes += ' EDIT';
      return json(out);
    }
    if (u.startsWith(SB + '/storage/')) { w.uploads.push(u); return json({}); }
    if (u.startsWith(SB + '/auth/v1/user')) return o.user ? json(o.user) : json({}, 401);
    if (u.startsWith(SB + '/rest/v1/app_users')) return json([{ role: o.role || 'מדווח', active: true }]);
    return json([]);
  };
  return w;
}
const get = (tok) => onRequest({ request: new Request(URL0 + '?k=' + encodeURIComponent(tok)), env: ENV });
const post = (tok, f = {}) => {
  const fd = new FormData(); fd.set('k', tok);
  for (const [k, v] of Object.entries({ who: 'דנה', note: 'הותקן', ...f })) fd.set(k, v);
  return onRequest({ request: new Request(URL0, { method: 'POST', body: fd }), env: ENV });
};
const link = (o, auth = true) => onRequest({ request: new Request(URL0, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer x' } : {}) }, body: JSON.stringify(o) }), env: ENV });

const tok = await makeLinkToken(ENV, PREFIX, T.id, 30);

let w = world();
let r = await get(tok), h = await r.text();
check('GET shows the task, escaped, and writes nothing', r.status === 200 && h.includes('&lt;b&gt;') && h.includes('01/02/2027') && !w.patches.length, r.status);
check('GET never shows notes or assignee', !h.includes('SECRET-NOTE') && !h.includes('SECRET-NAME'));

w = world(); r = await post(tok);
check('a report appends a line and keeps the old notes', w.task.notes.startsWith('SECRET-NOTE\n' + MARK) && w.task.notes.includes('דנה: הותקן'), w.task.notes);
check('an open task moves to in progress, never to done', w.task.status === PROG && w.patches.every((p) => p.body.status !== DONE));

w = world(); await post(tok, { note: 'a\n' + MARK + ' x\u202E' });
check('a note stays on one line: it cannot forge a report line', w.task.notes.split('\n').length === 2 && !w.task.notes.includes('\u202E'), w.task.notes);

w = world(); await post(tok, { photo: new File([JPG], 'a.jpg', { type: 'image/jpeg' }) });
check('a photo is stored under a random name', w.uploads.length === 1 && /task-done-[0-9a-f-]{36}\.jpg$/.test(w.uploads[0]) && w.task.notes.includes('task-done-'));
w = world(); r = await post(tok, { photo: new File(['<svg onload=x>'], 'a.jpg', { type: 'image/jpeg' }) }); h = await r.text();
check('a file that is not a picture by its bytes is not stored, and the page says so', !w.uploads.length && h.includes('לא נשמרה'));

w = world(); r = await post(tok, { note: '  ' });
check('no note, nothing written', !w.patches.length);
w = world({ task: { status: DONE } }); await post(tok, { photo: new File([JPG], 'a.jpg') });
check('a closed task takes no report and no photo', !w.patches.length && !w.uploads.length);
w = world({ task: { notes: Array(REPORTS_MAX).fill(MARK + ' x').join('\n') } }); await post(tok, { photo: new File([JPG], 'a.jpg') });
check('after ' + REPORTS_MAX + ' reports the link takes no more', !w.patches.length && !w.uploads.length);
w = world({ changed: true }); r = await post(tok); h = await r.text();
check('a task changed in the meantime is not overwritten and not reported as saved', h.includes('השתנתה') && w.task.notes === 'SECRET-NOTE');
w = world({ task: null }); r = await post(tok);
check('a deleted task: 404', r.status === 404);

w = world();
const closeTok = await makeCloseToken(ENV, T.id);
check('a hazard close token is refused', (await get(closeTok)).status === 400 && (await post(closeTok)).status === 400 && !w.patches.length);
check('a changed id is refused', (await post(tok.replace(T.id, 'task99999'))).status === 400 && !w.patches.length);
check('an expired link: 410', (await get(await makeLinkToken(ENV, PREFIX, T.id, 1, Date.now() - 3 * 86400000))).status === 410);

w = world();
check('no session: no link', (await link({ id: T.id }, false)).status === 401);
w = world({ user: { email: 'x@tfugen.local' }, role: 'מדווח' });
check('a reporter gets no link', (await link({ id: T.id })).status === 403);
w = world({ user: { is_anonymous: true } });
check('an anonymous session gets no link', (await link({ id: T.id })).status === 403);
w = world({ user: { email: 'x@tfugen.local' }, role: 'מנהל' });
r = await link({ id: T.id }); const j = await r.json();
check('a manager gets a link that opens the task', r.status === 200 && (await get(new URL(j.url).searchParams.get('k'))).status === 200, j);
check('a bad id is refused', (await link({ id: 'a&select=*' })).status === 400);

w = world({ edit: true }); await post(tok, { photo: new File([JPG], 'a.jpg') });
check('notes edited by another writer (ts unmoved) are not overwritten, and no photo is stored', w.task.notes === 'SECRET-NOTE EDIT' && !w.uploads.length);
w = world({ task: { status: 'בוטל' } }); await post(tok, { photo: new File([JPG], 'a.jpg') });
check('a cancelled task takes no report and no photo', !w.patches.length && !w.uploads.length);
w = world({ task: { notes: 'x'.repeat(3900) } }); await post(tok, { photo: new File([JPG], 'a.jpg') });
check('full notes: no photo is stored', !w.patches.length && !w.uploads.length);
w = world(); await post(tok, { note: '[task_done] fixed', who: '[a]' });
check('typed brackets are removed', !/[\[\]]/.test(w.task.notes), w.task.notes);

w = world(); await post(tok); r = await post(tok); h = await r.text();
check('the same report sent again is counted once and answers thanks', w.patches.length === 1 && r.status === 200 && h.includes('תודה'), w.task.notes);
w = world(); await post(tok, { note: 'a\u{E0041}\u00AD\u2060\u061C\uFF3Btask_done\uFF3D', who: 'x'.repeat(59) + '\u{1F600}y' });
check('invisible characters and full-width brackets are removed, an emoji is not split', !/[\p{Cf}\p{Cs}\[\]\uFF3B\uFF3D]/u.test(w.task.notes) && w.task.notes.includes('\u{1F600}'), w.task.notes);
w = world({ user: { email: 'x@tfugen.local' }, role: 'מנהל', task: { notes: Array(REPORTS_MAX).fill(MARK + ' x').join('\n') } });
check('a task whose reports are used up gets no new link', (await link({ id: T.id })).status === 409);
check('duplicating a task drops the report lines', (await import('fs')).readFileSync(new URL('../../index.html', import.meta.url), 'utf8').includes("l.indexOf('\\u05d3\\u05d5\\u05d5\\u05d7"));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
