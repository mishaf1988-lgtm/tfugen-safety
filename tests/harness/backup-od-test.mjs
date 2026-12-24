// Daily copy of the backups to OneDrive (upgrade review 21; Michael,
// 01/10/2026). Only the caller with the secret or an admin runs it; the
// newest 15 of the bucket land in _Backups/cron and older ones are pruned;
// one complete backup per month in _Backups/monthly, 12 kept; the photos
// copied a few per run within the subrequest budget (50 on the free plan, 150 by default on Workers Paid), never
// pruned; a stale bucket or a refusing OneDrive is a failure in
// server_state.backup_od, and the weekly mail names it.
import { onRequest, missing, pruneList, monthlyPick, STATE_KEY, DAILY, MONTHLY, PHOTOS, DAILY_KEEP, MONTHLY_KEEP, PHOTO_MAX, TALKS, TALKS_KEEP, talksName, talksPrune, talksFile, SKIP, SKIP_DAYS, SKIP_MAX, skipOld, skipSeen, SEEN_KEY, DOCS, DOCS_MAX, CODE, CODE_KEEP, codeName, codeDue, codePrune, photoOdName, walkOrder, WORKS_RECENT, DIR_MAX } from './_build/backup-od.mjs';
import { backupProblem, schemaProblem } from './_build/weekly-digest.mjs';
import fs from 'fs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const G = 'https://graph.microsoft.com/v1.0/me/drive';
const ENV = { SUBREQ_LIMIT: '50', SUPABASE_SERVICE_ROLE_KEY: 'srv', ONEDRIVE_CLIENT_ID: 'cid', ONEDRIVE_CLIENT_SECRET: 'cs', TRUSTEE_NOTIFY_SECRET: 'nsec' };
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const nameAt = (ms, partial) => { const d = new Date(ms); return 'tapugan-backup-' + d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + '_03-00-' + pad(d.getUTCSeconds()) + (partial ? '-partial' : '') + '.json'; };
// The latest 03:00:30 UTC not in the future, then whole days back. Until 02/10/2026
// each day was shifted on its own: before 03:00:30 at3(0) moved to yesterday and
// at3(1) was yesterday too, so two names matched and CI failed in that window.
const at3 = (daysAgo) => { const d = new Date(); d.setUTCHours(3, 0, 30, 0); const t0 = d.getTime() > Date.now() ? d.getTime() - DAY : d.getTime(); return t0 - daysAgo * DAY; };
const daily = (n, from) => Array.from({ length: n }, (_, i) => nameAt(at3((from || 0) + i)));

(async () => {
  console.log('\n1. the rules');
  check('missing: what the source has and the target not', missing(['a', 'b', 'c'], ['b']).join() === 'a,c');
  check('pruneList: the oldest beyond keep, by the timestamp in the name', pruneList(['tapugan-backup-2026-09-03_x.json', 'tapugan-backup-2026-09-01_x.json', 'tapugan-backup-2026-09-02_x.json'], 2).join() === 'tapugan-backup-2026-09-01_x.json');
  const B = ['tapugan-backup-2026-10-01_03-00-56-partial.json', 'tapugan-backup-2026-10-02_03-00-50.json', 'tapugan-backup-2026-10-01_12-44-39.json', 'tapugan-backup-2026-09-30_03-00-49.json'];
  check('monthly: the first complete one of the month, a partial file never', monthlyPick(B, [], '2026-10-05') === 'tapugan-backup-2026-10-01_12-44-39.json', monthlyPick(B, [], '2026-10-05'));
  check('monthly: nothing when this month is already there', monthlyPick(B, ['tapugan-backup-2026-10-02_03-00-50.json'], '2026-10-05') === null);
  check('monthly: nothing when the bucket has none of this month yet', monthlyPick(B, [], '2026-11-01') === null);
  check('keep: 15 days, 12 months', DAILY_KEEP === 15 && MONTHLY_KEEP === 12);
  check('the folders: under Apps/Tapugan Safety/_Backups', DAILY === 'Apps/Tapugan Safety/_Backups/cron' && MONTHLY === 'Apps/Tapugan Safety/_Backups/monthly' && PHOTOS === 'Apps/Tapugan Safety/_Backups/photos');

  function world(o) {
    const w = { state: {}, od: { [DAILY]: new Map(), [MONTHLY]: new Map(), [PHOTOS]: new Map(), [TALKS]: new Map(), [SKIP]: new Map(), [CODE]: new Map(), [DOCS]: new Map() }, created: {}, moved: {}, seen: {}, puts: [], dels: [], seq: 0, bodies: {}, talkReads: [], planReads: [] };
    (o.skip || []).forEach((x) => { const id = 'id' + (++w.seq); w.od[SKIP].set(x.name, id); w.created[id] = x.created; if (x.moved) w.moved[id] = x.moved; if (x.seen !== null) w.seen[id] = x.seen || x.created; });
    if (Object.keys(w.moved).length) w.state.skip_moved = JSON.stringify(w.moved);
    // Seen since it was created, unless the case says otherwise (seen: null = never seen before).
    if (Object.keys(w.seen).length) w.state[SEEN_KEY] = JSON.stringify(w.seen);
    if (o.prevRec) w.state[STATE_KEY] = JSON.stringify(o.prevRec);
    Object.keys(o.od || {}).forEach((k) => o.od[k].forEach((n) => w.od[k].set(n, 'id' + (++w.seq))));
    const buckets = { backups: o.backups || [], 'incidents-photos': o.photos || [] };
    globalThis.fetch = async (url, init) => {
      const u = String(url), mth = (init && init.method) || 'GET';
      const json = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
      if (u.startsWith(SB + '/auth/v1/user')) return json(o.email ? { id: 'u1', email: o.email, is_anonymous: false } : { id: 'a', is_anonymous: true });
      if (u.startsWith(SB + '/rest/v1/app_users')) return json(o.row ? [o.row] : []);
      if (u.startsWith(SB + '/rest/v1/oauth_tokens')) return json(o.noToken ? [] : [{ user_email: 'sviva@tapugan.co.il', refresh_token: 'rt', access_token: 'at', expires_at: new Date(Date.now() + 3600e3).toISOString(), scope: 'offline_access User.Read Files.ReadWrite Mail.Send' }]);
      if (u.startsWith(SB + '/rest/v1/train_plan')) { w.planReads.push(u); return o.planFail ? json({ message: 'x' }, 500) : json(o.plan || []); }
      if (u.startsWith(SB + '/rest/v1/toolbox_talks')) { w.talkReads.push(u); return o.talksFail ? json({ message: 'x' }, 500) : json(o.talks || []); }
      if (u.startsWith(SB + '/rest/v1/server_state')) { if (mth === 'POST') { JSON.parse(init.body).forEach((r) => { w.state[r.key] = r.value; }); return new Response(null, { status: 201 }); } if (o.stateFail) return json({ message: 'x' }, 500); return json(Object.keys(w.state).map((k) => ({ key: k, value: w.state[k], updated_at: null }))); }
      let m = /\/storage\/v1\/object\/list\/([^/?]+)$/.exec(u);
      if (m) { // as Storage does: one level under the prefix, a folder is a name with id null
        const b = JSON.parse(init.body), seen = new Map(); (w.lists = w.lists || []).push(m[1] + ':' + b.prefix);
        if (o.listFail && o.listFail(b.prefix)) return json({ message: 'x' }, 500);
        buckets[m[1]].filter((n) => n.startsWith(b.prefix)).forEach((n) => { const rest = n.slice(b.prefix.length), i = rest.indexOf('/'); if (i < 0) seen.set(rest, 'x' + n); else seen.set(rest.slice(0, i), null); });
        return json([...seen].sort((a, c) => (a[0] < c[0] ? -1 : 1)).slice(b.offset, b.offset + b.limit).map(([name, id]) => ({ name, id })));
      }
      m = /\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(u);
      if (m && o.bad && o.bad(decodeURIComponent(m[2]))) return json({}, 500);
      if (m) return buckets[m[1]].includes(decodeURIComponent(m[2])) ? new Response('data:' + m[2], { status: 200, headers: { 'Content-Type': m[1] === 'backups' ? 'application/json' : 'image/jpeg' } }) : json({}, 404);
      m = /\/root:\/(.+):\/children/.exec(u);
      if (m) { const f = decodeURIComponent(m[1]); const map = w.od[f]; if (!map || !map.size) return json({}, 404); return json({ value: [...map].map(([n, id]) => ({ id, name: n, file: {}, createdDateTime: w.created[id] })) }); }
      m = /\/root:\/(.+)\/([^/]+):\/content$/.exec(u);
      if (m && mth === 'PUT') { if (o.putFail) return json({ error: { message: 'quota' } }, 507); const f = decodeURIComponent(m[1]), n = decodeURIComponent(m[2]); w.od[f].set(n, 'id' + (++w.seq)); w.puts.push(f + '|' + n); w.bodies[f + '|' + n] = init.body; return json({ id: 'x' }, 201); }
      m = /\/items\/([^/?]+)$/.exec(u);
      if (m && mth === 'DELETE') { const id = decodeURIComponent(m[1]); for (const map of Object.values(w.od)) for (const [n, i] of map) if (i === id) { map.delete(n); w.dels.push(n); } return new Response(null, { status: 204 }); }
      if (u.startsWith('https://codeload.github.com/') || u.startsWith('https://api.github.com/repos/')) { w.gets = (w.gets || []).concat(u); w.ghAuth = (w.ghAuth || []).concat((init && init.headers && init.headers.Authorization) || ''); return o.codeFail ? json({}, 502) : new Response(new Uint8Array(o.codeBytes || 5000), { status: 200, headers: { 'Content-Type': 'application/zip' } }); }
      return json({ error: 'unexpected ' + mth + ' ' + u }, 599);
    };
    return w;
  }
  const call = async (o, secret) => {
    const w = world(o);
    const headers = { 'content-type': 'application/json' };
    if (secret) headers['x-notify-secret'] = secret; else headers.authorization = 'Bearer tok';
    const r = await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/backup-od', { method: 'POST', headers, body: '{}' }), env: ENV });
    let j = null; try { j = await r.json(); } catch (e) {}
    let rec = null; try { rec = JSON.parse(w.state[STATE_KEY]); } catch (e) {}
    return { status: r.status, j, w, rec };
  };

  console.log('\n1c. the code, once a week (17/10/2026)');
  {
    check('zip name in Michael\'s date order', codeName('mishaf1988-lgtm/tfugen-safety', '2026-10-17') === 'tfugen-safety-17-10-2026.zip');
    const Z = ['tfugen-safety-11-10-2026.zip', 'michael-skills-16-10-2026.zip'];
    check('due: 6 days after the last zip, not yet', !codeDue(Z, 'mishaf1988-lgtm/tfugen-safety', '2026-10-17'));
    check('due: 7 days after, yes', codeDue(Z, 'mishaf1988-lgtm/tfugen-safety', '2026-10-18'));
    check('due: per repo (the other repo\'s zip does not count)', codeDue(['michael-skills-17-10-2026.zip'], 'mishaf1988-lgtm/tfugen-safety', '2026-10-17'));
    const ZN = Array.from({ length: 10 }, (_, i) => codeName('mishaf1988-lgtm/tfugen-safety', new Date(Date.parse('2026-12-31T00:00:00Z') - i * 7 * DAY).toISOString().slice(0, 10)));
    check('prune: the oldest beyond ' + CODE_KEEP + ', by the date, this repo only', codePrune(ZN.concat(['michael-skills-01-01-2020.zip']), 'mishaf1988-lgtm/tfugen-safety', CODE_KEEP).join() === ZN.slice(8).join(), codePrune(ZN, 'mishaf1988-lgtm/tfugen-safety', CODE_KEEP));
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const c1 = await call({ backups: [], photos: [] }, 'nsec');
    const nm = codeName('mishaf1988-lgtm/tfugen-safety', today);
    check('no zip yet: the public repo copied to _Backups/code, without a token', c1.w.od[CODE].has(nm) && (c1.w.gets || []).length === 1 && /codeload\.github\.com\/mishaf1988-lgtm\/tfugen-safety\/zip/.test(c1.w.gets[0]) && !c1.w.ghAuth[0], [c1.rec && c1.rec.code, c1.w.gets]);
    check('...the private repo skipped and said so, not a failure', JSON.stringify((c1.rec.code || {}).skipped || []).includes('michael-skills: no GH_SKILLS_TOKEN') && !JSON.stringify(c1.rec.errors).includes('code'), c1.rec);
    const c2 = await call({ backups: [], photos: [], od: { [CODE]: [nm] } }, 'nsec');
    check('a zip from today: nothing downloaded', !(c2.w.gets || []).length, c2.w.gets);
    const ENV0 = Object.assign({}, ENV); ENV.GH_SKILLS_TOKEN = 'ghp_x';
    const c3 = await call({ backups: [], photos: [], od: { [CODE]: [nm] } }, 'nsec');
    Object.keys(ENV).forEach((k) => { if (!(k in ENV0)) delete ENV[k]; });
    check('with the token: the private repo through the API, the token sent', (c3.w.gets || []).length === 1 && /api\.github\.com\/repos\/mishaf1988-lgtm\/michael-skills\/zipball/.test(c3.w.gets[0]) && c3.w.ghAuth[0] === 'Bearer ghp_x', [c3.w.gets, c3.w.ghAuth]);
    const c4 = await call({ backups: [], photos: [], codeFail: true }, 'nsec');
    check('GitHub refusing: a failure in the record, the mail names it', JSON.stringify(c4.rec.errors).includes('code: mishaf1988-lgtm/tfugen-safety 502'), c4.rec.errors);
    const c5 = await call({ backups: [], photos: [], codeBytes: 10 }, 'nsec');
    check('an empty answer is not saved as a backup', !c5.w.od[CODE].size && JSON.stringify(c5.rec.errors).includes('too small'), c5.rec.errors);
  }

  console.log('\n1d. induction photos waiting to be filed (24/12/2026: a sub-folder of backups, in no copy)');
  {
    const SRC = ['induction-docs/r1/1.jpg', 'induction-docs/r1/2.jpg', 'induction-docs/r2-c0/1.jpg', 'owner-signature/sig.png'];
    const d1 = await call({ backups: SRC, photos: [] }, 'nsec');
    check('the waiting photos are copied, flat names, nothing else from the sub-folders', [...d1.w.od[DOCS].keys()].sort().join() === 'r1__1.jpg,r1__2.jpg,r2-c0__1.jpg' && (d1.rec.docs || {}).copied === 3 && (d1.rec.docs || {}).waiting === 3, [[...d1.w.od[DOCS].keys()], d1.rec.docs, d1.rec.errors]);
    const d2 = await call({ backups: ['induction-docs/r1/1.jpg'], photos: [], od: { [DOCS]: ['r1__1.jpg', 'r9__1.jpg', 'note.txt'] } }, 'nsec');
    check('filed since (the source is gone): the copy is removed; a file that is not ours stays; nothing copied twice', d2.w.dels.join() === 'r9__1.jpg' && (d2.rec.docs || {}).copied === 0 && (d2.rec.docs || {}).pruned === 1, [d2.w.dels, d2.rec.docs]);
    const d3 = await call({ backups: [], photos: [], od: { [DOCS]: ['r9__1.jpg'] } }, 'nsec');
    check('nothing waiting at all: the last copy goes too', d3.w.dels.join() === 'r9__1.jpg', d3.w.dels);
    const d4 = await call({ backups: SRC, photos: [], od: { [DOCS]: ['r9__1.jpg'] }, listFail: (p) => p === 'induction-docs/r2-c0/' }, 'nsec');
    check('a folder that cannot be listed: an error, nothing removed', !d4.w.dels.length && JSON.stringify(d4.rec.errors).includes('docs: list backups 500'), [d4.w.dels, d4.rec.errors]);
    const many = Array.from({ length: DOCS_MAX + 2 }, (_, i) => 'induction-docs/m' + String(i).padStart(2, '0') + '/1.jpg');
    const keep = ENV.SUBREQ_LIMIT; delete ENV.SUBREQ_LIMIT;
    const d5 = await call({ backups: many, photos: [], od: { [DOCS]: ['r9__1.jpg'] } }, 'nsec'); ENV.SUBREQ_LIMIT = keep;
    check('more folders than the cap: said, and nothing removed', (d5.rec.docs || {}).copied === DOCS_MAX && !d5.w.dels.includes('r9__1.jpg') && /2 folders over/.test(JSON.stringify(d5.rec.errors)), [d5.rec.docs, d5.rec.errors]);
  }

  console.log('\n1b. "not filed": deleted after ' + SKIP_DAYS + ' days');
  {
    const now = Date.parse('2026-11-20T03:00:00Z');
    const ago = (d) => new Date(now - d * 864e5).toISOString();
    const items = [{ id: 'a', name: 'old.pdf', created: ago(31) }, { id: 'b', name: 'new.pdf', created: ago(29) }, { id: 'c', name: 'nodate.pdf', created: null }, { id: null, name: 'noid.pdf', created: ago(90) }];
    check('older than 30 days only; no date or no id: kept', skipOld(items, now).map((x) => x.name).join() === 'old.pdf', skipOld(items, now));
    check('the folder: not filed, inside the mail inbox of the safety folder', /\/_נכנס מהמייל\/לא לתיוק$/.test(SKIP) && SKIP.indexOf('שולחן העבודה/ניהול בטיחות/') === 0);
  }

  console.log('\n2. who may run it');
  let c = await call({});
  check('anonymous: refused, nothing copied', (c.status === 401 || c.status === 403) && !c.w.puts.length, c.status);
  c = await call({}, 'wrong');
  check('a wrong secret: refused', (c.status === 401 || c.status === 403) && !c.w.puts.length, c.status);
  c = await call({ email: 'mgr@tfugen.local', row: { role: 'מנהל', active: true } });
  check('a manager: refused (admin only)', c.status === 403 && !c.w.puts.length, c.status);
  const cronAllowed = fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8').includes("'/api/backup-od'");
  check('the middleware lets pg_cron through the country gate', cronAllowed);

  console.log('\n3. the first run: empty OneDrive');
  const BK = daily(20);
  const PH = Array.from({ length: 30 }, (_, i) => 'tru-ph-' + i + '-1-17900000' + pad(i) + '.jpg');
  c = await call({ backups: BK, photos: PH }, 'nsec');
  const newest15 = BK.slice().sort().reverse().slice(0, 15);
  check('cron: the newest 15 copied, nothing older', c.j.ok && c.w.od[DAILY].size === 15 && newest15.every((n) => c.w.od[DAILY].has(n)), [c.j.errors, c.w.od[DAILY].size]);
  const ym = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).substring(0, 7);
  const firstOfMonth = BK.filter((n) => n.includes('-backup-' + ym)).sort()[0];
  check('monthly: the first backup of this month', c.w.od[MONTHLY].size === 1 && c.w.od[MONTHLY].has(firstOfMonth) && c.rec.monthly.copied === firstOfMonth, [...c.w.od[MONTHLY].keys()]);
  check('photos: some copied, the rest counted for tomorrow, within the budget', c.rec.photos.copied > 0 && c.rec.photos.copied + c.rec.photos.left === 30 && c.rec.photos.total === 30 && c.rec.subrequests <= 44, c.rec.photos);
  check('recorded in server_state: ok, newest, when', c.rec && c.rec.ok && c.rec.newest === BK[0] && !!c.rec.at, c.rec);

  console.log('\n4. the next runs');
  const before = c.rec.photos.copied;
  c = await call({ backups: BK, photos: PH, od: { [DAILY]: newest15, [MONTHLY]: [firstOfMonth], [PHOTOS]: PH.slice(0, before) } }, 'nsec');
  check('nothing new in the bucket: no daily or monthly copy', c.j.ok && !c.rec.daily.copied.length && c.rec.monthly.copied === null && !c.w.puts.some((p) => !p.startsWith(PHOTOS) && !p.startsWith(TALKS)), c.w.puts);
  check('photos: up to 15 more, none twice', c.rec.photos.copied === Math.min(15, 30 - before) && new Set(c.w.puts).size === c.w.puts.length && c.w.puts.every((p) => !PH.slice(0, before).includes(p.split('|')[1])), c.rec.photos);
  const OLD = daily(18, 1); // OneDrive has 18 from earlier days, the bucket a new one today
  c = await call({ backups: [nameAt(at3(0))], photos: [], od: { [DAILY]: OLD } }, 'nsec');
  check('a new day: today copied, the oldest pruned so 15 stay', c.j.ok && c.rec.daily.copied.length === 1 && c.w.od[DAILY].size === 15 && c.rec.daily.pruned === 4 && c.w.dels.every((n) => OLD.slice(-4).includes(n)), [c.rec.daily, c.w.dels]);
  const MON = Array.from({ length: 12 }, (_, i) => 'tapugan-backup-20' + (24 + Math.floor(i / 12)) + '-' + pad(i + 1) + '-01_03-00-29.json');
  c = await call({ backups: BK, photos: [], od: { [DAILY]: newest15, [MONTHLY]: MON } }, 'nsec');
  check('monthly: the 13th month pushes out the oldest, 12 stay', c.w.od[MONTHLY].size === 12 && c.w.od[MONTHLY].has(firstOfMonth) && !c.w.od[MONTHLY].has(MON[0]) && c.rec.monthly.pruned === 1, [...c.w.od[MONTHLY].keys()]);
  c = await call({ backups: BK, photos: PH, od: { [PHOTOS]: PH.slice(0, 5) } }, 'nsec');
  check('photos are never pruned (a photo removed in the app stays in OneDrive)', c.w.dels.every((n) => !/\.jpg$/.test(n)));

  console.log('\n5. failures are recorded, not swallowed');
  c = await call({ backups: daily(5, 3), photos: [] }, 'nsec');
  check('the newest backup is 3 days old (the worker stopped): ok false, named', !c.j.ok && c.rec.errors.some((e) => /newest backup is old/.test(e)), c.rec.errors);
  c = await call({ backups: [], photos: [] }, 'nsec');
  check('an empty bucket: ok false', !c.j.ok && c.rec.errors.some((e) => /no complete backup/.test(e)), c.rec.errors);
  c = await call({ backups: BK, photos: PH, putFail: true }, 'nsec');
  check('OneDrive refuses: ok false, the status in the error, recorded', !c.j.ok && c.rec && !c.rec.ok && c.rec.errors.some((e) => /onedrive put .* 507/.test(e)), c.rec && c.rec.errors);
  c = await call({ backups: BK, noToken: true }, 'nsec');
  check('OneDrive not connected: ok false, recorded', !c.j.ok && c.rec && /not connected/.test(c.rec.errors.join()), c.rec);
  c = await call({ email: 'admin@tfugen.local', backups: BK, photos: [] });
  check('admin can run it by hand', c.j.ok && c.w.od[DAILY].size === 15);

  console.log('\n3. the weekly talk (03/10/2026, Michael: OneDrive, not Workers Paid)');
  check('file name in Michael\'s date order, DD-MM-YYYY', talksName('2026-10-03') === 'talks-03-10-2026.json');
  const TN = ['talks-01-10-2026.json', 'talks-30-09-2026.json', 'talks-02-10-2026.json', 'talks-15-08-2026.json', 'other.json'];
  check('prune by the date, not by the name (30-09 is older than 01-10)', talksPrune(TN, 2).join() === 'talks-30-09-2026.json,talks-15-08-2026.json', talksPrune(TN, 2));
  const f0 = talksFile([{ id: 't1', title: 'a', toolbox_reads: [{ id: 'r1', talk_id: 't1' }, { id: 'r2', talk_id: 't1' }] }, { id: 't2', title: 'b', toolbox_reads: [] }], 'AT');
  check('the file holds the two tables as rows, ready to insert back', f0.at === 'AT' && f0.tables.toolbox_talks.length === 2 && !('toolbox_reads' in f0.tables.toolbox_talks[0]) && f0.tables.toolbox_reads.map((x) => x.id).join() === 'r1,r2', f0);
  const TALK_ROWS = [{ id: 't1', title: 'עבודה בגובה', toolbox_reads: [{ id: 'r1', talk_id: 't1', emp_name: 'דנה', id_no: '0123' }] }];
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  // Calendar days back from today, not 24-hour steps: across the clock change (25/10/2026) two steps
  // landed on the same date, so one file was missing and only one was pruned.
  const OLDT = Array.from({ length: 16 }, (_, i) => talksName(new Date(Date.parse(today + 'T12:00:00Z') - (i + 1) * DAY).toISOString().slice(0, 10)));
  c = await call({ backups: BK, photos: PH, talks: TALK_ROWS, plan: [{ id: 'tp2026-28', yr: 2026, n: 28, t: 'x', done: [] }], od: { [TALKS]: OLDT } }, 'nsec');
  const tf = TALKS + '|' + talksName(today), body = JSON.parse(c.w.bodies[tf] || '{}');
  check('one read for both tables, today\'s file written', c.j.ok && c.w.talkReads.length === 1 && /select=\*,toolbox_reads\(\*\)/.test(c.w.talkReads[0]) && !!c.w.bodies[tf], [c.j.errors, c.w.talkReads]);
  check('the annual training plan rides in the same file (15/10/2026)', c.w.planReads.length === 1 && Array.isArray(body.tables && body.tables.train_plan) && body.tables.train_plan[0].n === 28, [c.w.planReads, body.tables && body.tables.train_plan]);
  {
    const cf = await call({ backups: BK, photos: PH, talks: TALK_ROWS, plan: [], planFail: true }, 'nsec');
    const b2 = JSON.parse(cf.w.bodies[TALKS + '|' + talksName(today)] || '{}');
    check('the plan read fails: the talks file is still written, and the failure is reported', !!(b2.tables && b2.tables.toolbox_talks.length === 1) && !b2.tables.train_plan && JSON.stringify(cf.j.errors || []).includes('train_plan'), [cf.j.errors]);
  }
  check('the file has the talk and the signature, ID included', body.tables && body.tables.toolbox_talks[0].title === 'עבודה בגובה' && body.tables.toolbox_reads[0].id_no === '0123', body);
  check('15 days kept, the oldest pruned, counts recorded', c.w.od[TALKS].size === TALKS_KEEP && !c.w.od[TALKS].has(OLDT[15]) && !c.w.od[TALKS].has(OLDT[14]) && c.rec.talks.pruned === 2 && c.rec.talks.talks === 1 && c.rec.talks.reads === 1, [c.w.od[TALKS].size, c.rec.talks]);
  // A first-run day (20 backups, 16 old talk files): since the plan read (15/10/2026) no photo slot is
  // left; what is not copied waits for tomorrow and is counted. A normal day copies photos (below).
  check('still within the 50-subrequest budget, photos take what is left and the rest are counted', c.rec.subrequests <= 44 && c.rec.photos.copied + c.rec.photos.left === c.rec.photos.total, [c.rec.subrequests, c.rec.photos]);
  // Workers Paid (07/12/2026): with no SUBREQ_LIMIT in the env the default budget is 150, so the same first-run day
  // is no longer cut by the budget: only PHOTO_MAX limits the photos, and the run may use more than 44 subrequests.
  { const keep = ENV.SUBREQ_LIMIT; delete ENV.SUBREQ_LIMIT;
    const dflt = await call({ backups: BK, photos: PH, talks: TALK_ROWS, plan: [] }, 'nsec'); ENV.SUBREQ_LIMIT = keep;
    check('default budget is 150 (Workers Paid): photos capped only by PHOTO_MAX, more than 44 subrequests allowed, under 150', dflt.rec.photos.copied === PHOTO_MAX && dflt.rec.subrequests > 44 && dflt.rec.subrequests <= 150, [dflt.rec.subrequests, dflt.rec.photos]); }
  {
    const D = 864e5;
    const sk = [{ name: 'a-old.pdf', created: new Date(Date.now() - 40 * D).toISOString() }, { name: 'b-new.pdf', created: new Date(Date.now() - 2 * D).toISOString() }];
    const c2 = await call({ backups: [], photos: [], talks: [], skip: sk }, 'nsec');
    check('not filed: the old one deleted, the new one kept, counted', c2.w.dels.includes('a-old.pdf') && !c2.w.dels.includes('b-new.pdf') && c2.w.od[SKIP].has('b-new.pdf') && c2.rec.skip.pruned === 1 && c2.rec.skip.files === 2, [c2.w.dels, c2.rec.skip]);
    const many = Array.from({ length: SKIP_MAX + 5 }, (_, i) => ({ name: 'x' + i + '.pdf', created: new Date(Date.now() - 60 * D).toISOString() }));
    const c3 = await call({ backups: [], photos: [], talks: [], skip: many }, 'nsec');
    check('at most ' + SKIP_MAX + ' a day', c3.rec.skip.pruned === SKIP_MAX && c3.w.od[SKIP].size === 5, c3.rec.skip);
    // 12/10/2026: counted from the move, not from the creation (OneDrive keeps createdDateTime on a move)
    const mvd = [{ name: 'm-moved.pdf', created: new Date(Date.now() - 40 * D).toISOString(), moved: new Date(Date.now() - 2 * D).toISOString() }, { name: 'm-old.pdf', created: new Date(Date.now() - 40 * D).toISOString(), moved: new Date(Date.now() - 35 * D).toISOString() }];
    const c5 = await call({ backups: [], photos: [], talks: [], skip: mvd }, 'nsec');
    check('created 40 days ago, moved 2 days ago: kept; moved 35 days ago: deleted', !c5.w.dels.includes('m-moved.pdf') && c5.w.dels.includes('m-old.pdf'), c5.w.dels);
    // 12/10/2026 ("שדרג הכול"): dragged in by hand, so no skip_moved; counted from the first night seen.
    const t2 = new Date(Date.now() - 2 * D).toISOString(), t40 = new Date(Date.now() - 40 * D).toISOString();
    const drag = [{ name: 'd-new.pdf', created: t40, seen: null }, { name: 'd-2.pdf', created: t40, seen: t2 }, { name: 'd-35.pdf', created: t40, seen: new Date(Date.now() - 35 * D).toISOString() }];
    const c7 = await call({ backups: [], photos: [], talks: [], skip: drag }, 'nsec');
    const s7 = JSON.parse(c7.w.state[SEEN_KEY] || '{}');
    check('dragged by hand, created 40 days ago: never seen = kept, seen 2 days ago = kept, seen 35 days ago = deleted', !c7.w.dels.includes('d-new.pdf') && !c7.w.dels.includes('d-2.pdf') && c7.w.dels.includes('d-35.pdf') && c7.rec.skip.pruned === 1, [c7.w.dels, c7.rec.skip]);
    check('skip_seen saved: the new one recorded today, the old time kept, the deleted one gone', s7.id1 && Date.now() - Date.parse(s7.id1) < 60e3 && s7.id2 === t2 && !('id3' in s7), s7);
    check('skipSeen: a bad stored time counts as today; ids no longer there dropped', JSON.stringify(skipSeen([{ id: 'a' }, { id: 'b' }], { a: 'x', b: t2, z: t2 }, 'NOW')) === JSON.stringify({ a: 'NOW', b: t2 }));
    check('skipOld: without seen, as before (created and moved only)', skipOld([{ id: 'q', created: t40 }], Date.now()).length === 1 && skipOld([{ id: 'q', created: t40 }], Date.now(), {}, {}).length === 0);
    const c6 = await call({ backups: [], photos: [], talks: [], skip: sk, stateFail: true }, 'nsec');
    check('the move record not read: nothing deleted that day, the error named', !c6.w.dels.length && c6.rec.errors.some((e) => /^skip/.test(e)), [c6.w.dels, c6.rec.errors]);
    const c4 = await call({ backups: [], photos: [], talks: [] }, 'nsec');
    check('no such folder: nothing deleted, no error', c4.rec.skip.pruned === 0 && !c4.rec.errors.some((e) => /^skip/.test(e)), c4.rec);
  }
  c = await call({ backups: BK, photos: [], talksFail: true }, 'nsec');
  check('the talk read fails: named in the result (and so in the weekly mail), the rest still copied', !c.j.ok && c.rec.errors.some((e) => /^talks: read toolbox_talks 500/.test(e)) && c.w.od[DAILY].size === 15, c.rec.errors);
  check('the weekly mail names it', /talks: read toolbox_talks/.test(backupProblem(JSON.stringify(c.rec), Date.now()) || ''), backupProblem(JSON.stringify(c.rec), Date.now()));
  c = await call({ backups: BK, photos: [], talks: [] }, 'nsec');
  check('no talks yet: an empty file is still written (the path is proven every day)', c.j.ok && c.rec.talks.talks === 0 && !!c.w.bodies[tf], c.rec.talks);

  const rd = async (o, body, secret) => { const w = world(o); const headers = { 'content-type': 'application/json' }; if (secret) headers['x-notify-secret'] = secret; else headers.authorization = 'Bearer tok';
    const r = await onRequest({ request: new Request('https://tapugan-safety.pages.dev/api/backup-od', { method: 'POST', headers, body: JSON.stringify(body) }), env: ENV }); return { status: r.status, text: await r.text(), w }; };
  const odRead = (o) => { const w = world(o); const f0 = globalThis.fetch; globalThis.fetch = async (u, i) => { const m = /\/root:\/(.+)\/([^/]+):\/content$/.exec(String(u)); if (m && (!i || !i.method || i.method === 'GET')) { const f = decodeURIComponent(m[1]), n = decodeURIComponent(m[2]); return w.od[f] && w.od[f].has(n) ? new Response('{"from":"onedrive","f":"' + f + '"}', { status: 200 }) : new Response('{}', { status: 404 }); } return f0(u, i); }; return w; };
  let q = await rd({}, { op: 'read', name: BK[0] }, 'wrong');
  check('read-back for the drill: not without the secret', q.status === 401 || q.status === 403, q.status);
  q = await rd({ email: 'admin@tfugen.local' }, { op: 'read', name: BK[0] });
  check('... not even for an admin session', q.status === 403, q.status);
  q = await rd({}, { op: 'read', name: '../index.html' }, 'nsec');
  check('... a backup name only', q.status === 400, q.status);
  { const w = odRead({ od: { [DAILY]: [BK[0]] } }); const r = await onRequest({ request: new Request('https://x/api/backup-od', { method: 'POST', headers: { 'x-notify-secret': 'nsec' }, body: JSON.stringify({ op: 'read', name: BK[0] }) }), env: ENV });
    const t = await r.text(); check('... the file comes back from OneDrive _Backups/cron', r.status === 200 && t.includes('"from":"onedrive"') && t.includes(DAILY) && !w.puts.length, [r.status, t]); }
  { odRead({ od: { [MONTHLY]: [BK[0]] } }); const r = await onRequest({ request: new Request('https://x/api/backup-od', { method: 'POST', headers: { 'x-notify-secret': 'nsec' }, body: JSON.stringify({ op: 'read', folder: 'monthly', name: BK[0] }) }), env: ENV });
    check('... or from monthly; a missing file is an error, not an empty backup', r.status === 200 && (await r.text()).includes(MONTHLY)); }
  { odRead({}); const r = await onRequest({ request: new Request('https://x/api/backup-od', { method: 'POST', headers: { 'x-notify-secret': 'nsec' }, body: JSON.stringify({ op: 'read', name: BK[0] }) }), env: ENV });
    check('... missing in OneDrive: 502', r.status === 502, r.status); }

  // Lesson 8: the browser prune of _Backups must never delete the server's folders
  // (the lesson said this test checked it; until the retro of 01/10/2026 it did not).
  { const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const m = html.match(/var browserFolders=[^\n]*/);
    // Since 04/10/2026 only a timestamp folder is a candidate (a name list missed
    // `talks`); backup-prune-test.js runs the function itself.
    const re = html.match(/var _BACKUP_STAMP_RE=\/(.*)\/;/);
    const rx = re && new RegExp(re[1]);
    check('the browser prune of _Backups only takes timestamp folders', !!m && m[0].includes('_BACKUP_STAMP_RE.test(') && !!rx && ['cron', 'monthly', 'photos', 'talks'].every((f) => !rx.test(f)) && rx.test('2026-10-04_07-58-20'), m && m[0].slice(0, 200)); }

  console.log('\n5b. one bad file does not stop the others, and what is left is true (24/12/2026)');
  {
    const keep = ENV.SUBREQ_LIMIT; delete ENV.SUBREQ_LIMIT;
    let b = await call({ backups: BK, photos: PH.slice(0, 10), bad: (n) => n === newest15[0] || n === PH[0] }, 'nsec');
    check('daily: the newest cannot be read, the other 14 are copied', b.rec.daily.copied.length === 14 && b.w.od[DAILY].size === 14 && b.rec.errors.some((e) => /^daily: read .* 500/.test(e)), [b.rec.daily, b.rec.errors]);
    check('photos: the first cannot be read, the other 9 are copied, 1 left', b.rec.photos.copied === 9 && b.rec.photos.left === 1 && b.rec.errors.some((e) => /^photos: read .* 500/.test(e)) && !b.rec.ok, [b.rec.photos, b.rec.errors]);
    b = await call({ backups: BK, photos: PH, putFail: true }, 'nsec');
    check('a full OneDrive: all 30 are left (not 0), one error line per step with a count', b.rec.photos.left === 30 && b.rec.photos.copied === 0 && b.rec.errors.filter((e) => /^photos/.test(e)).length === 1 && b.rec.errors.some((e) => /^daily: .*\(\+14\)$/.test(e)), [b.rec.photos, b.rec.errors]);
    b = await call({ backups: BK, photos: PH, listFail: (p) => p === '' }, 'nsec');
    check('the photo list cannot be read: left is unknown (null), not 0', b.rec.photos.left === null && b.rec.errors.some((e) => /^photos: list/.test(e)), [b.rec.photos, b.rec.errors]);

    console.log('\n5c. the files of the works form, in sub-folders (24/12/2026)');
    check('the OneDrive name keeps the path, flat', photoOdName('works/2026-12-25/3/permit-a1.pdf') === 'works__2026-12-25__3__permit-a1.pdf' && photoOdName(PH[0]) === PH[0]);
    const W1 = ['works/2026-12-25/1/permit-a.pdf', 'works/2026-12-25/12/lift-b.jpg', 'works/2026-12-18/2/permit-c.pdf'];
    b = await call({ backups: BK, photos: PH.slice(0, 2).concat(W1) }, 'nsec');
    check('all three copied with the two root photos, total 5, left 0', b.j.ok && b.rec.photos.total === 5 && b.rec.photos.left === 0 && W1.every((n) => b.w.od[PHOTOS].has(photoOdName(n))), [b.rec, [...b.w.od[PHOTOS].keys()]]);
    b = await call({ backups: BK, photos: PH.slice(0, 2).concat(W1), od: { [PHOTOS]: PH.slice(0, 2).concat(W1.map(photoOdName)) } }, 'nsec');
    check('the next night: nothing copied twice', b.rec.photos.copied === 0 && b.rec.photos.left === 0, b.rec.photos);
    b = await call({ backups: BK, photos: PH.slice(0, 2).concat(W1), listFail: (p) => p === 'works/2026-12-25/1/' }, 'nsec');
    check('one folder refuses: named, the rest copied', b.rec.photos.copied === 4 && b.rec.errors.some((e) => /^photos: list/.test(e)), [b.rec.photos, b.rec.errors]);

    const wk = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 11, 25) - i * 7 * DAY).toISOString().slice(0, 10));
    const o1 = walkOrder(wk, wk[10]);
    check('order: the newest ' + WORKS_RECENT + ' always, then from the cursor and round', o1.recent.join() === wk.slice(0, WORKS_RECENT).join() && o1.old[0] === wk[10] && o1.old.length === 27 && o1.old[o1.old.length - 1] === wk[9], o1);
    check('a cursor of a week that is gone goes on from the next older one', walkOrder(wk.filter((x) => x !== wk[10]), wk[10]).old[0] === wk[11]);
    const MANY = []; wk.forEach((x) => { for (let n = 1; n <= 4; n++) MANY.push('works/' + x + '/' + n + '/permit-x' + n + '.pdf'); });
    // night after night until everything is there: 30 weeks, 120 files, never over the budget
    let od = [], prev = null, nights = 0, maxSub = 0, maxLists = 0;
    while (nights < 40 && od.length < MANY.length) {
      const c1 = await call({ backups: BK, photos: MANY, od: { [DAILY]: newest15, [PHOTOS]: od }, prevRec: prev }, 'nsec');
      nights++; prev = c1.rec; od = [...c1.w.od[PHOTOS].keys()];
      maxSub = Math.max(maxSub, c1.rec.subrequests); maxLists = Math.max(maxLists, c1.w.lists.filter((x) => /:works/.test(x)).length);
      if (!c1.rec.ok) { check('no error on the way', false, c1.rec.errors); break; }
    }
    check('30 weeks of files: all are copied over the nights, inside the budget', od.length === MANY.length && maxSub <= 144 && maxLists <= DIR_MAX && nights <= 12, { nights, n: od.length, maxSub, maxLists });
    ENV.SUBREQ_LIMIT = keep;
    b = await call({ backups: BK, photos: PH.concat(MANY), od: { [DAILY]: newest15 } }, 'nsec');
    check('a small budget (50): never over it, the weeks not listed are counted', b.rec.subrequests <= 44 && b.rec.photos.weeks_left > 0, [b.rec.subrequests, b.rec.photos, b.rec.errors]);
  }

  console.log('\n6. the weekly mail');
  const now = Date.now();
  check('a fresh good run: no line', backupProblem(JSON.stringify({ at: new Date(now - 3600e3).toISOString(), ok: true }), now) === null);
  const failed = backupProblem(JSON.stringify({ at: new Date(now - 3600e3).toISOString(), ok: false, errors: ['onedrive put x 507'] }), now);
  check('a failed run: the line says failed, when (DD/MM/YYYY) and why', /^גיבוי ל-OneDrive: נכשל ב-\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(onedrive put x 507\)$/.test(failed), failed);
  check('no run for 3 days: "not run since"', /^גיבוי ל-OneDrive: לא רץ מאז \d{2}\/\d{2}\/\d{4}/.test(backupProblem(JSON.stringify({ at: new Date(now - 3 * DAY).toISOString(), ok: true }), now)));
  check('never ran: "not run yet"', backupProblem('', now) === 'גיבוי ל-OneDrive: לא רץ עדיין');
  // 03/10/2026: private.db_columns_check() writes db_columns_drift; the mail names a column change.
  check('schema: no drift, no line', schemaProblem(JSON.stringify({ at: 'x', added: [], removed: [] })) === null && schemaProblem('') === null && schemaProblem('{bad') === null);
  const sp = schemaProblem(JSON.stringify({ at: 'x', added: ['hzm.ms'], removed: ['ncr.src_date'] }));
  check('schema: added and removed columns are named', sp === 'שינוי במבנה המסד: נוספו 1 (hzm.ms), נמחקו 1 (ncr.src_date). לבדוק עם Claude ולאשר', sp);
  const many = schemaProblem(JSON.stringify({ added: ['a.1', 'a.2', 'a.3', 'a.4', 'a.5', 'a.6', 'a.7', 'a.8'] }));
  check('schema: a long list is cut at 6 with +N', /נוספו 8 \(a\.1, a\.2, a\.3, a\.4, a\.5, a\.6 \+2\)/.test(many || ''), many);
  check('keyboard characters only', !/[—–־«»“”…•→←]/.test(failed));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
})();
