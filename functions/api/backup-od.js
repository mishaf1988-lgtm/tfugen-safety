// Daily copy of the backups to OneDrive, from the server (upgrade review 21;
// Michael, 01/10/2026: "yes, do it", folder under _Backups, 15 days + 12
// months + every photo).
//
// Until now the only copy outside the live tables was the bucket `backups`
// in the SAME Supabase project (workers/backup-cron.js, 03:00 UTC daily), and
// the copy to OneDrive ran in the browser, only when someone opened the app
// (index.html _backupSyncFromStorage). The photos (bucket incidents-photos:
// tour hazards before/after, trustee findings) were in no backup at all.
//
// pg_cron calls this every morning at 06:30 Israel time (after the worker),
// with the Vault secret as /api/vitre and /api/weekly-digest do. Through the
// server OneDrive connection of sviva (_onedrive.js) it writes:
//   _Backups/cron     every file of the bucket not yet there, newest DAILY_KEEP kept
//                     (the folder the browser mirror already fills: same names,
//                     so neither side copies twice)
//   _Backups/monthly  the first complete backup of each month, MONTHLY_KEEP kept
//   _Backups/photos   every photo of incidents-photos not yet there, never pruned:
//                     a photo deleted in the app stays here, that is the point
//                     Since 24/12/2026 also the files of the works form (works/<friday>/<n>/<file>, until
//                     then only the root of the bucket was read): flat, '/' written as '__' (photoOdName).
//   _Backups/induction-docs  the induction photos still waiting in backups/induction-docs/ (24/12/2026:
//                     a sub-folder, so no copy read it). A mirror, not an archive: DECISIONS 13/10 and
//                     15/10/2026 keep these personal documents only until the form is filed, so a copy
//                     whose source is gone is removed here too. DOCS_MAX folders a run.
//   _Backups/talks    the weekly talk and who signed it (toolbox_talks + toolbox_reads,
//                     and since 15/10/2026 the annual training plan, train_plan;
//                     two reads), one file a day, newest TALKS_KEEP kept (03/10/2026,
//                     Michael: OneDrive rather than Workers Paid; the nightly worker
//                     has no room left, backup-cron-budget-test). The signatures are
//                     images in incidents-photos, copied with the photos.
//   _Backups/code     once a week, the code of the repos as a zip from GitHub (17/10/2026, Michael:
//                     "the code and everything I did with the agents, to a backup"): the app, the
//                     server, the Routine prompts (project-files/routine-*.md), the skills and the
//                     decisions all live in the repo. CODE_KEEP kept. michael-skills is private and
//                     reads with GH_SKILLS_TOKEN (the one the weekly mail reads its queue with); without it only the public repo.
// The result goes to server_state.backup_od; the weekly mail names a failure.
//
// Cloudflare's free plan allowed 50 subrequests per invocation; the account moved to Workers Paid on 07/12/2026
// (10,000 allowed, measured: 120 in one call), so the default is SUB_DEFAULT (150; SUBREQ_LIMIT in the env overrides). The token and
// the state write take up to RESERVE; the daily and monthly copies go first;
// the photos take what is left, PHOTO_MAX per run at most, and the rest wait
// for tomorrow (photos_left says how many).
import { odConfigured, accessToken, stateGet, stateSet } from '../_onedrive.js';
import { corsHeaders, defaultAllowedOrigins, jsonResp, requireRole, FILE_TIMEOUT_MS as FILE_MS, tmo, SITE, SB_LIVE, secretOk } from '../_shared.js';

export const STATE_KEY = 'backup_od';
export const BASE = SITE.odRoot + '/_Backups';
export const DAILY = BASE + '/cron', MONTHLY = BASE + '/monthly', PHOTOS = BASE + '/photos';
export const DAILY_KEEP = 15, MONTHLY_KEEP = 12, PHOTO_MAX = 15;
export const TALKS = BASE + '/talks', TALKS_KEEP = 15;
export const DOCS = BASE + '/induction-docs', DOCS_SRC = 'induction-docs', DOCS_MAX = 20;
export const CODE = BASE + '/code', CODE_KEEP = 8, CODE_EVERY_DAYS = 7;
// [repo, private?]. A private one is skipped (and said so) until the token is there.
export const CODE_REPOS = SITE.codeRepos;
const CODE_RE = /^(.+)-(\d{2})-(\d{2})-(\d{4})\.zip$/;
export function codeName(repo, today) { const [y, m, d] = String(today).split('-'); return repo.split('/')[1] + '-' + d + '-' + m + '-' + y + '.zip'; }
// The newest zip of this repo is at least CODE_EVERY_DAYS old (or there is none).
export function codeDue(names, repo, today) {
  const base = repo.split('/')[1], t = Date.parse(today + 'T00:00:00Z');
  const ds = (names || []).map((n) => CODE_RE.exec(n)).filter((m) => m && m[1] === base).map((m) => Date.parse(m[4] + '-' + m[3] + '-' + m[2] + 'T00:00:00Z'));
  return !ds.length || t - Math.max(...ds) >= CODE_EVERY_DAYS * 864e5;
}
// The zips of one repo beyond the newest `keep`, by the date in the name.
export function codePrune(names, repo, keep) {
  const base = repo.split('/')[1];
  const key = (n) => { const m = CODE_RE.exec(n); return m && m[1] === base ? m[4] + m[3] + m[2] : ''; };
  return names.filter((n) => key(n)).sort((a, b) => key(b).localeCompare(key(a))).slice(keep);
}
// "לא לתיוק" (11/10/2026, Michael in the questionnaire: "בצע: מחיקה אחרי 30 יום"): copies of mail
// attachments that were not filed (invoices, quotes, duplicates). The original stays in the mail.
// A file created there more than SKIP_DAYS ago is deleted (to the OneDrive recycle bin), at most
// SKIP_MAX a day. Only this folder, only files, never a sub-folder. skipOld.
export const SKIP = '\u05e9\u05d5\u05dc\u05d7\u05df \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4/\u05e0\u05d9\u05d4\u05d5\u05dc \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea/_\u05e0\u05db\u05e0\u05e1 \u05de\u05d4\u05de\u05d9\u05d9\u05dc/\u05dc\u05d0 \u05dc\u05ea\u05d9\u05d5\u05e7', SKIP_DAYS = 30, SKIP_MAX = 20;
// moved: server_state.skip_moved {itemId: ISO} written by routine-db od_move (12/10/2026). The age
// counts from the later of the creation and the move: OneDrive keeps createdDateTime on a move.
// seen: server_state.skip_seen {itemId: ISO}, the first night this run saw the file there
// (12/10/2026, Michael "שדרג הכול"): a file Michael drags in by hand has no skip_moved entry, and
// counts from that night. A file not in seen counts as seen today (only delays). skipSeen.
export const SEEN_KEY = 'skip_seen';
export function skipSeen(items, prev, nowIso) {
  const p = prev && typeof prev === 'object' ? prev : {}, out = {};
  (items || []).forEach((x) => { if (x && x.id) out[x.id] = typeof p[x.id] === 'string' && !isNaN(Date.parse(p[x.id])) ? p[x.id] : nowIso; });
  return out;
}
export function skipOld(items, nowMs, moved, seen) {
  const mv = moved && typeof moved === 'object' ? moved : {};
  const sn = seen && typeof seen === 'object' ? seen : null;
  return (items || []).filter((x) => {
    if (!x || !x.id || !x.created || isNaN(Date.parse(x.created))) return false;
    const t = Math.max(Date.parse(x.created), Date.parse(mv[x.id]) || 0, sn ? (Date.parse(sn[x.id]) || nowMs) : 0);
    return nowMs - t > SKIP_DAYS * 864e5;
  });
}
// One request for both tables (FK toolbox_reads.talk_id). Max rows applies to the talks only.
export const TALKS_Q = 'toolbox_talks?select=*,toolbox_reads(*)&order=id.asc';
export const PLAN_Q = 'train_plan?select=*&order=id.asc';
const TALKS_RE = /^talks-(\d{2})-(\d{2})-(\d{4})\.json$/;
// The worker runs once a day; a newest file older than this means it stopped.
export const FRESH_MS = 36 * 3600 * 1000;
// The works files: every week is a folder and every work in it another, so listing all of them every
// night grows without end. Each run lists the WORKS_RECENT newest weeks (files are added only around
// their Friday) and then older weeks from where the last run stopped (photos.cursor in backup_od),
// up to DIR_MAX list requests, wrapping round at the end.
export const WORKS_DIR = 'works', WORKS_RECENT = 3, DIR_MAX = 60;
export function photoOdName(path) { return String(path).split('/').join('__'); }
// The weeks to list this run, in order: the newest first, then the older ones from the cursor on.
export function walkOrder(weeks, cursor) {
  const all = weeks.slice().sort().reverse(), old = all.slice(WORKS_RECENT);
  const i = cursor ? old.findIndex((w) => w <= cursor) : 0;
  return { recent: all.slice(0, WORKS_RECENT), old: i > 0 ? old.slice(i).concat(old.slice(0, i)) : old };
}
const SUB_DEFAULT = 150; // per-invocation budget on Workers Paid (07/12/2026)
const RESERVE = 6; // token read + refresh + token save (2) + state write + slack
const SB_DEFAULT = SB_LIVE;
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';

const BACKUP_RE = new RegExp('^' + SITE.backupPrefix + '-(\\d{4})-(\\d{2})-\\d{2}_[\\d-]+\\.json$'); // complete; "-partial" does not match

// Pure helpers (tested).
export function missing(source, have) {
  const h = new Set(have);
  return source.filter((n) => !h.has(n));
}
// Names to delete so that the newest `keep` stay (names embed the timestamp).
export function pruneList(names, keep) {
  return names.slice().sort().reverse().slice(keep);
}
// Michael reads dates as DD-MM-YYYY (CLAUDE.md, file names in OneDrive); sorted by the date itself.
export function talksName(today) { const [y, m, d] = String(today).split('-'); return 'talks-' + d + '-' + m + '-' + y + '.json'; }
export function talksPrune(names, keep) {
  const key = (n) => { const m = TALKS_RE.exec(n); return m ? m[3] + m[2] + m[1] : ''; };
  return names.filter((n) => key(n)).sort((a, b) => key(b).localeCompare(key(a))).slice(keep);
}
// The rows as they are in the two tables, so a restore is two plain inserts.
export function talksFile(rows, at) {
  const talks = [], reads = [];
  (Array.isArray(rows) ? rows : []).forEach((t) => { const { toolbox_reads: r, ...rest } = t || {}; talks.push(rest); (r || []).forEach((x) => reads.push(x)); });
  return { at, tables: { toolbox_talks: talks, toolbox_reads: reads } };
}
// The backup to keep for the month of `today` (YYYY-MM-DD), or null when the
// monthly folder already has one for this month or the bucket has none yet.
export function monthlyPick(bucket, monthly, today) {
  const ym = today.substring(0, 7);
  const of = (n) => { const m = BACKUP_RE.exec(n); return m ? m[1] + '-' + m[2] : ''; };
  if (monthly.some((n) => of(n) === ym)) return null;
  const cand = bucket.filter((n) => of(n) === ym).sort();
  return cand[0] || null;
}

function seg(path) { return String(path).split('/').filter(Boolean).map(encodeURIComponent).join('/'); }

async function run(env) {
  const sbUrl = env.SUPABASE_URL || SB_DEFAULT;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const sbh = { apikey: key, Authorization: 'Bearer ' + key };
  const limit = (parseInt(env.SUBREQ_LIMIT, 10) || SUB_DEFAULT) - RESERVE;
  let used = 0;
  const f = (url, init) => { if (used >= limit) throw new Error('subrequest budget exhausted'); used++; return fetch(url, init && init.signal ? init : { ...(init || {}), signal: tmo(FILE_MS) }); };
  const left = () => limit - used;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const rec = { at: new Date().toISOString(), ok: false, daily: { copied: [], pruned: 0 }, monthly: { copied: null, pruned: 0 }, photos: { copied: 0, left: null, total: null }, newest: null, errors: [] };
  const err = (where, e) => rec.errors.push(where + ': ' + String((e && e.message) || e).substring(0, 160));

  // Many files can fail for one reason (a full OneDrive): the first is named, the rest are counted.
  const errMany = (where, list) => { if (list.length) err(where, String((list[0] && list[0].message) || list[0]).substring(0, 120) + (list.length > 1 ? ' (+' + (list.length - 1) + ')' : '')); };

  const { token } = await accessToken(env);
  const gh = { Authorization: 'Bearer ' + token };

  // The files directly under dir ('' = the root) and the names of its sub-folders.
  async function bucketDir(bucket, dir) {
    const out = { files: [], dirs: [] }, prefix = dir ? dir + '/' : '';
    for (let offset = 0; ; offset += 1000) {
      const r = await f(sbUrl + '/storage/v1/object/list/' + bucket, { method: 'POST', headers: { ...sbh, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) });
      if (!r.ok) throw new Error('list ' + bucket + ' ' + r.status);
      const rows = await r.json();
      (rows || []).forEach((x) => { if (x && x.name) { if (x.id) out.files.push(prefix + x.name); else out.dirs.push(x.name); } }); // folders have no id
      if (!rows || rows.length < 1000) return out;
    }
  }
  // The works files of this run (see WORKS_DIR). weeks_left = older weeks waiting for the next runs.
  // A folder that cannot be listed is an error by name and the rest go on.
  async function worksFiles(cursor) {
    const out = { files: [], next: cursor || null, weeksLeft: 0 }, bad = [];
    let lists = 0;
    const can = () => lists < DIR_MAX && left() > 6; // keep room to copy what was found
    const list = async (dir) => { lists++; return bucketDir('incidents-photos', dir); };
    // false = the budget ended inside the week; what was found is still copied.
    const week = async (w) => {
      let ns;
      try { ns = await list(WORKS_DIR + '/' + w); } catch (e) { bad.push(e); return true; }
      out.files.push(...ns.files);
      for (const n of ns.dirs) {
        if (!can()) return false;
        try { out.files.push(...(await list(WORKS_DIR + '/' + w + '/' + n)).files); } catch (e) { bad.push(e); }
      }
      return true;
    };
    const top = await list(WORKS_DIR);
    out.files.push(...top.files);
    const { recent, old } = walkOrder(top.dirs, cursor);
    let cut = 0;
    for (const w of recent) if (!can() || !(await week(w))) cut++;
    let done = 0;
    for (const w of old) { if (!can() || !(await week(w))) break; done++; }
    out.weeksLeft = old.length - done;
    out.next = out.weeksLeft ? old[done] : null;
    // One old week bigger than a whole run would hold the cursor for good: say so.
    if (!cut && old.length && !done && lists >= DIR_MAX) err('photos', 'works: week ' + old[0] + ' is too big to list in one run');
    if (cut) err('photos', 'works: ' + cut + ' of the newest weeks not fully listed');
    errMany('photos', bad);
    return out;
  }
  async function odList(path) {
    const out = [];
    let url = GRAPH + '/root:/' + seg(path) + ':/children?$select=id,name,file,createdDateTime&$top=200';
    while (url) {
      const r = await f(url, { headers: gh });
      if (r.status === 404) return out;
      if (!r.ok) throw new Error('onedrive list ' + r.status);
      const j = await r.json();
      (j.value || []).forEach((x) => { if (x && x.file && x.name) out.push({ id: x.id, name: x.name, created: x.createdDateTime || null }); });
      url = j['@odata.nextLink'] || null;
    }
    return out;
  }
  async function copy(bucket, name, folder, type, as) {
    const r = await f(sbUrl + '/storage/v1/object/' + bucket + '/' + name.split('/').map(encodeURIComponent).join('/'), { headers: sbh });
    if (!r.ok) throw new Error('read ' + name + ' ' + r.status);
    const bytes = await r.arrayBuffer();
    const p = await f(GRAPH + '/root:/' + seg(folder) + '/' + encodeURIComponent(as || name) + ':/content', { method: 'PUT', headers: { ...gh, 'Content-Type': type || r.headers.get('content-type') || 'application/octet-stream' }, body: bytes });
    if (!p.ok) throw new Error('onedrive put ' + name + ' ' + p.status);
  }
  async function prune(items, keep, by) {
    let n = 0;
    const del = new Set((by || pruneList)(items.map((x) => x.name), keep));
    for (const it of items) {
      if (!it.id || !del.has(it.name)) continue; // id null = copied this run
      const r = await f(GRAPH + '/items/' + encodeURIComponent(it.id), { method: 'DELETE', headers: gh });
      if (r.ok || r.status === 404) n++;
    }
    return n;
  }

  // 1. daily: the bucket into _Backups/cron, newest first, then prune.
  let bucket = [], bucketDirs = null;
  try {
    const top = await bucketDir('backups', '');
    bucket = top.files; bucketDirs = top.dirs;
    const done = bucket.filter((n) => BACKUP_RE.test(n)).sort();
    rec.newest = done.length ? done[done.length - 1] : null;
    const od = await odList(DAILY);
    // Only the newest DAILY_KEEP are wanted there; an older one would be pruned at once.
    const todo = missing(bucket.slice().sort().reverse().slice(0, DAILY_KEEP), od.map((x) => x.name));
    // One file that fails does not stop the others or the prune (24/12/2026).
    const bad = [];
    for (const n of todo) {
      try { await copy('backups', n, DAILY, 'application/json'); rec.daily.copied.push(n); od.push({ id: null, name: n }); } catch (e) { bad.push(e); }
    }
    errMany('daily', bad);
    rec.daily.pruned = await prune(od, DAILY_KEEP);
  } catch (e) { err('daily', e); }

  // 2. monthly: one complete backup per month, twelve kept.
  try {
    const od = await odList(MONTHLY);
    const pick = monthlyPick(bucket, od.map((x) => x.name), today);
    if (pick) { await copy('backups', pick, MONTHLY, 'application/json'); rec.monthly.copied = pick; od.push({ id: null, name: pick }); }
    rec.monthly.pruned = await prune(od, MONTHLY_KEEP);
  } catch (e) { err('monthly', e); }

  // 3. the weekly talk: one read, one file, before the photos take the rest of the budget.
  try {
    const r = await f(sbUrl + '/rest/v1/' + TALKS_Q, { headers: sbh });
    if (!r.ok) throw new Error('read toolbox_talks ' + r.status);
    const file = talksFile(await r.json(), rec.at);
    // The annual training plan (form 08.01, 15/10/2026) rides in the same file: 30 rows a year,
    // no room for it in the nightly worker (backup-cron-budget-test). A failed read does not stop the talks.
    const tp = await f(sbUrl + '/rest/v1/' + PLAN_Q, { headers: sbh });
    if (tp.ok) file.tables.train_plan = await tp.json(); else err('talks', 'read train_plan ' + tp.status);
    const n = talksName(today);
    const p = await f(GRAPH + '/root:/' + seg(TALKS) + '/' + encodeURIComponent(n) + ':/content', { method: 'PUT', headers: { ...gh, 'Content-Type': 'application/json' }, body: JSON.stringify(file) });
    if (!p.ok) throw new Error('onedrive put ' + n + ' ' + p.status);
    rec.talks = { file: n, talks: file.tables.toolbox_talks.length, reads: file.tables.toolbox_reads.length, pruned: 0 };
    // PostgREST stops at 1000 rows: at that size a file may be short, say so.
    if (rec.talks.talks >= 1000) err('talks', '1000 talks: the file may be cut');
    const od = await odList(TALKS);
    if (!od.some((x) => x.name === n)) od.push({ id: null, name: n });
    rec.talks.pruned = await prune(od, TALKS_KEEP, talksPrune);
  } catch (e) { err('talks', e); }

  // 4. photos: whatever the budget leaves, never pruned. A file that fails is skipped and tried
  // again tomorrow, so one bad file does not hold back all those after it (24/12/2026).
  const bad = [];
  let todo = null, tried = 0, prev = null, walk = null;
  try {
    const root = await bucketDir('incidents-photos', '');
    const od = await odList(PHOTOS);
    if (root.dirs.includes(WORKS_DIR)) {
      used++;
      try { const st = await stateGet(env, [STATE_KEY]); prev = (JSON.parse((st[STATE_KEY] && st[STATE_KEY].value) || '{}').photos || {}).cursor || null; } catch (e) { prev = null; } // unread = from the newest again
      try { walk = await worksFiles(prev); } catch (e) { err('photos', e); }
    }
    const src = root.files.concat(walk ? walk.files : []);
    const have = new Set(od.map((x) => x.name));
    todo = src.filter((n) => !have.has(photoOdName(n)));
    rec.photos.total = src.length;
    for (const n of todo) {
      if (rec.photos.copied >= PHOTO_MAX || bad.length >= PHOTO_MAX || left() < 2) break;
      tried++;
      try { await copy('incidents-photos', n, PHOTOS, null, photoOdName(n)); rec.photos.copied++; } catch (e) { bad.push(e); }
    }
  } catch (e) { err('photos', e); }
  errMany('photos', bad);
  // null = the lists could not be read, so nobody knows how many are left (not 0).
  if (todo) rec.photos.left = todo.length - rec.photos.copied;
  // The cursor moves on only when every file found was tried; otherwise the same weeks again tomorrow.
  if (walk) rec.photos.weeks_left = walk.weeksLeft;
  rec.photos.cursor = walk && todo && tried === todo.length ? walk.next : prev;

  // 5. "לא לתיוק": files older than SKIP_DAYS, through the same prune (one DELETE call site),
  // after the photos and only with budget left: the backups come first, these can wait a day.
  if (left() >= 5) try {
    const od = await odList(SKIP);
    // A failed read throws (strict): better a day late than deleting by the wrong date. One subrequest.
    used++;
    const st = await stateGet(env, ['skip_moved', SEEN_KEY], true);
    let moved = {}; try { moved = JSON.parse((st.skip_moved && st.skip_moved.value) || '{}'); } catch (e) { moved = {}; }
    let prev = {}; try { prev = JSON.parse((st[SEEN_KEY] && st[SEEN_KEY].value) || '{}'); } catch (e) { prev = {}; }
    const seen = skipSeen(od, prev, new Date().toISOString());
    const old = skipOld(od, Date.now(), moved, seen).slice(0, Math.max(0, Math.min(SKIP_MAX, left() - 3))).map((x) => x.name);
    rec.skip = { files: od.length, pruned: old.length ? await prune(od, 0, () => old) : 0 };
    const gone = new Set(old);
    od.forEach((x) => { if (gone.has(x.name)) delete seen[x.id]; });
    used++;
    await stateSet(env, { [SEEN_KEY]: JSON.stringify(seen) });
  } catch (e) { err('skip', e); }

  // 5b. the induction photos still waiting to be filed (see the header). After the photos and the skip
  // cleanup, on what is left of the budget (150 by default, far above what the steps before use). Any list that fails, or more
  // folders than DOCS_MAX, means the source is not fully known: nothing is removed that run.
  if (bucketDirs && left() >= 2) try {
    const od = await odList(DOCS);
    const dirs = bucketDirs.includes(DOCS_SRC) ? (await bucketDir('backups', DOCS_SRC)).dirs : [];
    const files = [];
    for (const d of dirs.slice(0, DOCS_MAX)) files.push(...(await bucketDir('backups', DOCS_SRC + '/' + d)).files);
    const nameOf = (p) => photoOdName(p.slice(DOCS_SRC.length + 1));
    const have = new Set(od.map((x) => x.name)), bad = [];
    rec.docs = { waiting: files.length, copied: 0, pruned: 0 };
    for (const p of files.filter((n) => !have.has(nameOf(n)))) {
      try { await copy('backups', p, DOCS, 'image/jpeg', nameOf(p)); rec.docs.copied++; } catch (e) { bad.push(e); }
    }
    errMany('docs', bad);
    if (dirs.length > DOCS_MAX) err('docs', (dirs.length - DOCS_MAX) + ' folders over ' + DOCS_MAX + ' not copied');
    else { const want = new Set(files.map(nameOf)); rec.docs.pruned = await prune(od, 0, () => od.map((x) => x.name).filter((n) => /__\d+\.jpg$/.test(n) && !want.has(n))); }
  } catch (e) { err('docs', e); }

  // 6. the code, once a week per repo, last: a day late is fine, the data backups come first.
  // A zip is about 12MB: one GET from GitHub, one PUT (simple upload takes up to 250MB).
  if (left() >= 4) try {
    const od = await odList(CODE);
    rec.code = { copied: [], skipped: [], pruned: 0 };
    for (const [repo, priv] of CODE_REPOS) {
      if (!codeDue(od.map((x) => x.name), repo, today)) continue;
      if (priv && !env.GH_SKILLS_TOKEN) { rec.code.skipped.push(repo + ': no GH_SKILLS_TOKEN'); continue; }
      if (left() < 3) { rec.code.skipped.push(repo + ': budget, tomorrow'); continue; }
      const url = priv ? 'https://api.github.com/repos/' + repo + '/zipball/main' : 'https://codeload.github.com/' + repo + '/zip/refs/heads/main';
      const hd = priv ? { Authorization: 'Bearer ' + env.GH_SKILLS_TOKEN, 'User-Agent': SITE.backupPrefix, Accept: 'application/vnd.github+json' } : { 'User-Agent': SITE.backupPrefix };
      const r = await f(url, { headers: hd, signal: tmo(60000) });
      if (!r.ok) { err('code', repo + ' ' + r.status); continue; }
      const bytes = await r.arrayBuffer();
      if (bytes.byteLength < 1000) { err('code', repo + ' zip too small: ' + bytes.byteLength); continue; }
      const n = codeName(repo, today);
      const p = await f(GRAPH + '/root:/' + seg(CODE) + '/' + encodeURIComponent(n) + ':/content', { method: 'PUT', headers: { ...gh, 'Content-Type': 'application/zip' }, body: bytes, signal: tmo(60000) });
      if (!p.ok) { err('code', 'onedrive put ' + n + ' ' + p.status); continue; }
      rec.code.copied.push(n + ' (' + Math.round(bytes.byteLength / 1048576 * 10) / 10 + 'MB)');
      od.push({ id: null, name: n });
    }
    for (const [repo] of CODE_REPOS) {
      if (left() < 2) break;
      rec.code.pruned += await prune(od, CODE_KEEP, (names) => codePrune(names, repo, CODE_KEEP));
    }
  } catch (e) { err('code', e); }

  if (!rec.newest) rec.errors.push('no complete backup in the bucket');
  else {
    const m = /(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})/.exec(rec.newest);
    const at = m ? Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':' + m[4] + 'Z') : 0;
    if (!at || Date.now() - at > FRESH_MS) rec.errors.push('newest backup is old: ' + rec.newest);
  }
  rec.subrequests = used;
  rec.ok = !rec.errors.length;
  return rec;
}

export async function onRequest(context) {
  const { request, env } = context;
  const cors = corsHeaders(request.headers.get('Origin') || '', defaultAllowedOrigins(env), 'POST,OPTIONS');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return jsonResp({ error: 'method not allowed' }, 405, cors);
  const secret = env.TRUSTEE_NOTIFY_SECRET;
  const bySecret = !!secret && (await secretOk(request.headers.get('x-notify-secret'), secret));
  if (!bySecret) {
    const who = await requireRole(request, env, ['admin']);
    if (!who.ok) return jsonResp({ error: who.error }, who.status, cors);
  }
  if (!odConfigured(env)) return jsonResp({ ok: false, error: 'server not configured' }, 200, cors);
  let body = {}; try { body = await request.json(); } catch (e) {}
  // The restore drill (01/10/2026): one backup read back FROM OneDrive, not
  // from the bucket, so what is tested is the copy that survives Supabase.
  // pg_cron's caller only, a backup name only, from the two folders only.
  if (body.op === 'read') {
    if (!bySecret) return jsonResp({ error: 'forbidden' }, 403, cors);
    const folder = body.folder === 'monthly' ? MONTHLY : DAILY;
    if (!BACKUP_RE.test(String(body.name || ''))) return jsonResp({ error: 'bad name' }, 400, cors);
    try {
      const { token } = await accessToken(env);
      const r = await fetch(GRAPH + '/root:/' + seg(folder) + '/' + encodeURIComponent(body.name) + ':/content', { headers: { Authorization: 'Bearer ' + token }, signal: tmo(FILE_MS) });
      if (!r.ok) return jsonResp({ error: 'onedrive read ' + r.status }, 502, cors);
      return new Response(r.body, { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (e) { return jsonResp({ error: String((e && e.message) || e).substring(0, 200) }, 502, cors); }
  }
  let rec;
  try { rec = await run(env); } catch (e) {
    rec = { at: new Date().toISOString(), ok: false, errors: [String((e && e.message) || e).substring(0, 200)] };
  }
  await stateSet(env, { [STATE_KEY]: JSON.stringify(rec) }).catch(() => {});
  return jsonResp(rec, 200, cors);
}
