// Who still has to sign a training, by name (26/12/2026, DECISIONS; Michael tapped "do it: names too").
// The server computes and words it, never the model. "Signed" is exactly missingByDept of talk.js.
// Rules per topic (server_state signer_rules): skip = not relevant (by Michael, later also by the manager),
// add = workers Michael wants on the topic whatever their role. His add beats a skip.
import { missingByDept, deptMatch, KIND_FIELD } from './api/talk.js';
import { keyboardText } from './_wa.js';

export const SG_KEY = 'signer_rules', SG_TEXT_MAX = 200, SG_ROLE_MAX = 30;
const one = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
export const clean = (s) => one(String(s == null ? '' : s).replace(/[\u0000-\u001f<>|{}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' '));
const left = (e, today) => /^\d{4}-\d{2}-\d{2}/.test(String(e.left_d || '')) && String(e.left_d).slice(0, 10) <= today;

// The topic a rule belongs to: the next year's training of the same subject keeps the rules.
export function sgTopic(talk) {
  const t = one(talk && talk.topic_id);
  if (t) return 'id:' + t;
  const words = one(talk && talk.title).replace(/[0-9]+/g, '').replace(/[^\p{L}]+/gu, ' ').trim().substring(0, 80);
  return words.length > 2 ? 't:' + words : 'talk:' + one(talk && talk.id);
}
export function sgRules(raw) {
  if (raw === undefined || raw === null || raw === '') return {};
  let v = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch (e) { return null; } }
  return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
}
const ruleOf = (rules, topic) => { const r = Object.prototype.hasOwnProperty.call(rules || {}, topic) ? rules[topic] : null; return { skip: (r && r.skip) || {}, add: (r && r.add) || {} }; };

// q = { dept, role }. Returns { names, noId, skipped, added }: names = did not sign, noId = cannot be checked.
// rows = the same two lists with the card id, for the manager's page (signers.js); never sent to the model.
export function sgList(talk, emps, reads, rules, q, today) {
  const { skip, add } = ruleOf(rules, sgTopic(talk));
  const has = (o, id) => Object.prototype.hasOwnProperty.call(o, String(id));
  const role = one(q && q.role), dept = one(q && q.dept);
  const skipped = [], added = [];
  const pool = (emps || []).filter((e) => {
    if (!e || e.id == null || left(e, today)) return false;
    if (dept && !deptMatch(dept, e.dep)) return false;
    if (has(add, e.id)) { added.push(one(e.n)); return true; }
    // missingByDept gets dept: null below, so the training's own department is applied here
    // a field training keeps the field in dept, which is not a department of the card
    if (talk && talk.dept && talk.kind !== KIND_FIELD && !deptMatch(talk.dept, e.dep)) return false;
    if (role && String(e.r || '').indexOf(role) < 0) return false;
    if (has(skip, e.id)) { skipped.push({ n: clean(e.n), by: (skip[String(e.id)] || {}).by || 'michael', id: String(e.id) }); return false; }
    return true;
  });
  // the pool is already the department: talk.dept must not filter an added worker out
  const m = missingByDept(Object.assign({}, talk, { dept: null }), pool, reads, today);
  const names = (l) => l.map((w) => clean(w.n)).sort((a, b) => a.localeCompare(b, 'he'));
  const open = Object.values(m.groups).flat().concat(m.noDept), blind = Object.values(m.noId).flat().concat(m.noIdNoDept);
  const rows = [];
  for (const [list, noId] of [[open, false], [blind, true]]) for (const w of list) rows.push({ id: w.id, n: clean(w.n), noId, added: has(add, w.id) });
  rows.sort((a, b) => a.n.localeCompare(b.n, 'he'));
  return { names: names(open), noId: names(blind), skipped, added, pool: pool.length, rows };
}
// The text of the message: as many names as fit in SG_TEXT_MAX, then "and N more". Workers with no ID on
// the card cannot be checked, so they are named apart, not as "did not sign". '' = nobody to remind.
// Keyboard characters only (people-text.md). Inside the quoted title, the " of a Hebrew abbreviation stays;
// any other " becomes ', so it does not read as the end of the title.
const typed = (s) => clean(keyboardText(s));
export function sgText(talk, list) {
  const a = list.names.map(typed), b = list.noId.map(typed), total = a.length + b.length;
  if (!total) return '';
  const title = '"' + typed(talk.title).replace(/(?<![\u05d0-\u05ea])"|"(?![\u05d0-\u05ea])/g, "'").substring(0, 60) + '"';
  const make = (n) => {
    const x = a.slice(0, n), y = b.slice(0, Math.max(0, n - a.length));
    const parts = [];
    if (x.length) parts.push('\u05d8\u05e8\u05dd \u05d7\u05ea\u05de\u05d5 \u05e2\u05dc ' + title + ': ' + x.join(', '));
    if (y.length) parts.push((x.length ? '' : title + ', ') + '\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05d1\u05d3\u05d5\u05e7 (\u05d0\u05d9\u05df \u05ea\u05d6): ' + y.join(', '));
    return parts.join('. ') + (total > n ? ' \u05d5\u05e2\u05d5\u05d3 ' + (total - n) : '');
  };
  let n = total;
  while (n > 1 && make(n).length > SG_TEXT_MAX) n--;
  return make(n).substring(0, SG_TEXT_MAX);
}
// Pure: Michael's change to a topic. ids are emp ids already resolved from names.
export function sgEdit(rules, topic, change, at) {
  const out = Object.assign({}, rules);
  const r = ruleOf(rules, topic), skip = Object.assign({}, r.skip), add = Object.assign({}, r.add);
  for (const id of change.skip || []) { skip[id] = { by: change.by || 'michael', at }; delete add[id]; }
  for (const id of change.add || []) { add[id] = { at }; delete skip[id]; }
  for (const id of change.reset || []) { delete add[id]; delete skip[id]; }
  out[topic] = { skip, add };
  return out;
}
// One name of the card list, exactly or as a single partial match.
export function sgFind(emps, name) {
  const n = one(name);
  if (n.length < 2) return { error: 'name too short' };
  const live = (emps || []).filter((e) => e && e.id != null);
  let hit = live.filter((e) => one(e.n) === n);
  if (!hit.length) hit = live.filter((e) => one(e.n).indexOf(n) >= 0);
  if (hit.length !== 1) return { error: (hit.length ? 'more than one worker: ' + hit.slice(0, 5).map((e) => one(e.n)).join(', ') : 'no worker with this name') + ' (' + n.substring(0, 30) + ')' };
  return { id: String(hit[0].id), n: one(hit[0].n) };
}
// Reads what sgList needs. get(path) = rows or null; a failed read is never "everyone signed".
export async function sgLoad(get, talkId) {
  const id = encodeURIComponent(talkId);
  const [talks, emps, reads, st] = await Promise.all([
    get('toolbox_talks?select=id,title,kind,dept,s,closed_at,topic_id,trainer_signed_at,subjects&id=eq.' + id),
    get('emp?select=id,n,dep,r,eid,left_d&order=n.asc&limit=2000'),
    get('toolbox_reads?select=emp_id,id_no,emp_name&talk_id=eq.' + id + '&limit=2000'),
    get('server_state?select=value&key=eq.' + SG_KEY),
  ]);
  if (![talks, emps, reads, st].every(Array.isArray)) return { error: 'read failed' };
  // the database hands out at most 1000 rows: a full page may hide signatures
  if (emps.length >= 1000 || reads.length >= 1000) return { error: 'too many rows to check safely: needs a developer' };
  if (!talks.length) return { error: 'no such training' };
  const rules = sgRules(st[0] ? st[0].value : null);
  if (!rules) return { error: 'the stored rules cannot be read' };
  return { talk: talks[0], emps, reads, rules };
}
