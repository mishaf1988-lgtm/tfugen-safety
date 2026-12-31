// The monthly restore drill (31/12/2026, Michael: "do both", after the review of outside recommendations).
// Once a month backup-od reads the newest complete backup BACK FROM ONEDRIVE and checks it against
// the live schema and row counts. It writes nothing to any table and no file: a real insert is not
// attempted (that was the one-off drill of 01/10/2026). The verdict is backup_od.drill; the weekly
// mail names a failure. Pure helpers are tested in restore-drill-test.mjs.

// The tables the nightly worker saves (workers/backup-cron.js TABLES; the test keeps them equal).
export const DRILL_TABLES = [
  'docs','auds','ncr','inc','tr','rsk','emp','ptw','ppe','med','ins','drl',
  'ctr','wst','hzm','env','leg','equip_inspections','near_miss','rounds',
  'hearing_tests','tasks','app_users','toolbox','tour_hazards','env_aspects','page_files',
  'locations','saved_views','notification_prefs','custom_props','projects',
  'inspection_types','issue_types',
  'trustee_reports','trustees','trustee_winners','trustee_tasks',
  'ncr_ai','ncr_comments','ncr_patterns','equip_inspection_history','audit_log',
  'record_history','mgmt_reviews'
];
export const DRILL_NEEDS = DRILL_TABLES.length + 12; // subrequests: counts, schema, file, slack
const PARALLEL = 6;
// A column name comes from the backup file, which a person can edit in OneDrive, and the verdict is
// read by the assistant and the weekly mail: only a plain identifier is quoted, the rest are counted.
const PLAIN = /^[a-z_][a-z0-9_]{0,40}$/;
const names = (set) => { const ok = [...set].filter((k) => PLAIN.test(k)).slice(0, 4); const n = set.size - ok.length; return ok.concat(n ? ['+' + n] : []).join(', '); };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUM = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;
// Would the database take this value back into a column of this format?
export function fits(value, format) {
  if (value === null || value === undefined) return true;
  const f = String(format || '');
  if (/^(integer|bigint|smallint)$/.test(f)) return Number.isInteger(value) || /^-?\d+$/.test(String(value));
  if (/^(numeric|real|double precision)$/.test(f)) return typeof value === 'number' || NUM.test(String(value));
  if (f === 'boolean') return typeof value === 'boolean';
  if (f === 'uuid') return UUID.test(String(value));
  if (f === 'date' || /^timestamp/.test(f)) return !isNaN(Date.parse(String(value)));
  return true;
}

// One table of the backup against the live definition and count. Returns the problems, in Hebrew.
export function checkTable(name, rows, def, live) {
  if (!Array.isArray(rows)) return [name + ': \u05d7\u05e1\u05e8\u05d4 \u05d1\u05d2\u05d9\u05d1\u05d5\u05d9'];
  const out = [];
  if (!def || !def.properties) out.push(name + ': \u05d4\u05d8\u05d1\u05dc\u05d4 \u05dc\u05d0 \u05e7\u05d9\u05d9\u05de\u05ea \u05d1\u05de\u05e1\u05d3');
  else {
    const gone = new Set(), bad = new Set();
    for (const row of rows) {
      if (!row || typeof row !== 'object') { bad.add('row'); continue; }
      for (const k of Object.keys(row)) {
        const col = def.properties[k];
        if (!col) gone.add(k);
        else if (!fits(row[k], col.format) || (row[k] === null && (def.required || []).includes(k))) bad.add(k);
      }
    }
    if (gone.size) out.push(name + ': \u05e2\u05de\u05d5\u05d3\u05d5\u05ea \u05e9\u05d0\u05d9\u05e0\u05df \u05d1\u05de\u05e1\u05d3 (' + names(gone) + ')');
    if (bad.size) out.push(name + ': \u05e2\u05e8\u05db\u05d9\u05dd \u05e9\u05d4\u05de\u05e1\u05d3 \u05dc\u05d0 \u05d9\u05e7\u05d1\u05dc (' + names(bad) + ')');
  }
  // The backup is from 03:00 and the count from now: a few rows of difference are normal.
  if (live === null) out.push(name + ': \u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05e1\u05e4\u05d5\u05e8 \u05d1\u05de\u05e1\u05d3');
  else if ((!rows.length && live > 2) || live - rows.length > Math.max(20, live * 0.1)) out.push(name + ': \u05d1\u05d2\u05d9\u05d1\u05d5\u05d9 ' + rows.length + ' \u05e9\u05d5\u05e8\u05d5\u05ea \u05de\u05ea\u05d5\u05da ' + live);
  return out;
}

export function checkBackup(text, defs, counts) {
  let snap = null; try { snap = JSON.parse(text); } catch (e) { snap = null; }
  if (!snap || typeof snap !== 'object') return { problems: ['\u05e7\u05d5\u05d1\u05e5 \u05d4\u05d2\u05d9\u05d1\u05d5\u05d9 \u05dc\u05d0 \u05e0\u05e7\u05e8\u05d0'], tables: 0, rows: 0 };
  const problems = [];
  let tables = 0, rows = 0;
  if (snap._meta && Array.isArray(snap._meta.errors) && snap._meta.errors.length) problems.push('\u05d4\u05d2\u05d9\u05d1\u05d5\u05d9 \u05e0\u05e9\u05de\u05e8 \u05e2\u05dd ' + snap._meta.errors.length + ' \u05e9\u05d2\u05d9\u05d0\u05d5\u05ea');
  for (const t of DRILL_TABLES) {
    const p = checkTable(t, snap[t], defs && defs[t], counts && Object.prototype.hasOwnProperty.call(counts, t) ? counts[t] : null);
    if (!p.length) { tables++; rows += snap[t].length; }
    problems.push(...p);
  }
  return { problems, tables, rows };
}

// Once a calendar month; a failed or unfinished drill runs again the next morning.
export function drillDue(prev, today) {
  return !prev || !prev.ok || String(prev.month) !== String(today).substring(0, 7);
}

// f = backup-od's counting fetch; read(name) = the text of one file of _Backups/cron.
export async function restoreDrill({ f, sbUrl, sbh, name, read, today }) {
  const rec = { at: new Date().toISOString(), month: today.substring(0, 7), file: name, ok: false, tables: 0, rows: 0, problems: [] };
  try {
    const s = await f(sbUrl + '/rest/v1/', { headers: sbh });
    if (!s.ok) throw new Error('schema ' + s.status);
    const defs = (await s.json()).definitions || {};
    const counts = {};
    for (let i = 0; i < DRILL_TABLES.length; i += PARALLEL) {
      await Promise.all(DRILL_TABLES.slice(i, i + PARALLEL).map(async (t) => {
        const r = await f(sbUrl + '/rest/v1/' + t + '?select=*', { method: 'HEAD', headers: { ...sbh, Prefer: 'count=exact', Range: '0-0' } });
        const m = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
        counts[t] = m ? Number(m[1]) : null;
      }));
    }
    const got = checkBackup(await read(name), defs, counts);
    Object.assign(rec, { tables: got.tables, rows: got.rows, problems: got.problems.slice(0, 12), ok: !got.problems.length });
  } catch (e) {
    rec.problems = [String((e && e.message) || e).substring(0, 160)];
  }
  return rec;
}
