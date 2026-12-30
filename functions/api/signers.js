// Cloudflare Pages Function: the department manager's signature page (26/12/2026, DECISIONS; Michael tapped
// "a signature page on the phone"). The manager opens a signed link for one training and one department (and/or
// role), sees who did not sign, opens the existing signing page for them, and marks "not relevant".
//
//   GET  ?k=<token>&d=<department>&r=<role>    the page
//   POST k, d, r, id, act=skip|undo            one mark, then back to the page
//
// No account: the link is the key. The token is signed over the training AND the department and role, so a
// changed address is refused. The holder can read the names of that list, sign through the same page every
// worker signs on (the existing group page, which lists the training's own workers and who signed), and mark or
// unmark "not relevant" (his own marks only). Every change is a line in
// Michael's morning update, and Michael can take it back (people_msg_edit reset).
import { sbFrom, SITE, sbKey, sbHdr, jsonResp } from '../_shared.js';
import { makeLinkToken, readLinkToken } from '../_closelink.js';
import { stateCas } from '../_cas.js';
import { SG_KEY, sgLoad, sgList, sgTopic, sgRules, sgEdit, clean } from '../_signers.js';
import { page, esc, talkUrl, makeGroupToken, KIND_IND, KIND_CTR, TYPED_KINDS, qaUnsigned } from './talk.js';
import { agentEntry, trimLog } from './routine-db.js';

const PREFIX = 'talk-mgr:v1:';
export const SG_TTL_DAYS = 14;
const PUB = '\u05e4\u05d5\u05e8\u05e1\u05de\u05d4';
const prefixOf = (d, r) => PREFIX + JSON.stringify([d, r]) + ':';
// the same gate as the app's group link (talk.js): an annual / quality training opens only after the trainer signed
// it and ticked the topics (security review 26/12/2026)
const openTalk = (t) => !!t && t.s === PUB && !t.closed_at && t.kind !== KIND_IND && t.kind !== KIND_CTR
  && (TYPED_KINDS.indexOf(t.kind) < 0 || (!!t.trainer_signed_at && !!String(t.subjects || '').trim() && !qaUnsigned(t)));

export const enc = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function dec(s) {
  try { return new TextDecoder().decode(Uint8Array.from(atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))); } catch (e) { return ''; }
}
const query = (tok, d, r) => '?k=' + encodeURIComponent(tok) + (d ? '&d=' + enc(d) : '') + (r ? '&r=' + enc(r) : '');

// '' = no link: no department and no role (that would be the whole factory), or the training takes no signatures.
export async function sgLink(env, talk, dept, role, nowMs) {
  // trimmed: a blank department is no department, never the whole factory
  const d = String(dept || '').trim(), r = String(role || '').trim();
  if ((!d && !r) || !openTalk(talk)) return '';
  const tok = await makeLinkToken(env, prefixOf(d, r), talk.id, SG_TTL_DAYS, nowMs);
  return tok ? SITE.appUrl + '/api/signers' + query(tok, d, r) : '';
}

const HE = 'he';
const note = (title, text, status) => page(title, '<p>' + text + '</p>', 'err', status, '', HE);
const BAD = () => note('\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df', '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 403);
const RETRY = () => note('\u05ea\u05e7\u05dc\u05d4 \u05d6\u05de\u05e0\u05d9\u05ea', '\u05dc\u05d0 \u05d4\u05e6\u05dc\u05d7\u05ea\u05d9 \u05dc\u05e7\u05e8\u05d5\u05d0 \u05d0\u05ea \u05d4\u05e8\u05e9\u05d9\u05de\u05d4. \u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 \u05d3\u05e7\u05d4.', 503);
const today = (now) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

async function open(env, k, d, r, now) {
  const t = await readLinkToken(env, prefixOf(d, r), k, now);
  if (t.error === 'expired') return { res: note('\u05e4\u05d2 \u05ea\u05d5\u05e7\u05e3', '\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05e4\u05d2. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05e7\u05e9 \u05e7\u05d9\u05e9\u05d5\u05e8 \u05d7\u05d3\u05e9 \u05de\u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.', 410) };
  if (t.error || (!d && !r)) return { res: BAD() };
  const url = sbFrom(env), h = sbHdr(sbKey(env));
  const get = (p) => fetch(url + '/rest/v1/' + p, { headers: h, signal: AbortSignal.timeout(15000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const x = await sgLoad(get, t.id).catch(() => ({ error: 'read failed' }));
  if (x.error) return { res: RETRY() };
  if (!openTalk(x.talk)) return { res: note('\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05e1\u05d2\u05d5\u05e8\u05d4', '\u05d4\u05d4\u05d3\u05e8\u05db\u05d4 \u05d4\u05d6\u05d5 \u05dc\u05d0 \u05e4\u05ea\u05d5\u05d7\u05d4 \u05dc\u05d7\u05ea\u05d9\u05de\u05d5\u05ea.', 410) };
  return { x, url };
}

const BTN = 'border:1px solid #9ca3af;border-radius:8px;background:#fff;color:#374151;font-size:15px;padding:10px 14px;min-height:44px';
function form(k, d, r, id, act, label) {
  return '<form method="POST" action="/api/signers" style="margin:0;flex:none">'
    + [['k', k], ['d', enc(d)], ['r', enc(r)], ['id', id], ['act', act]].map((f) => '<input type="hidden" name="' + f[0] + '" value="' + esc(f[1]) + '">').join('')
    + '<button type="submit" style="' + BTN + '">' + label + '</button></form>';
}
const row = (name, small, button) => '<li style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid #e5e7eb;padding:8px 0">'
  + '<span style="min-width:0;overflow-wrap:anywhere"><b>' + esc(name) + '</b>' + (small ? '<span style="display:block;font-size:13px;color:#6b7280">' + small + '</span>' : '') + '</span>' + button + '</li>';
const UL = '<ul style="list-style:none;margin:0 0 16px;padding:0">';

async function show(env, k, d, r, now) {
  const o = await open(env, k, d, r, now);
  if (o.res) return o.res;
  const { talk, emps, reads, rules } = o.x;
  const l = sgList(talk, emps, reads, rules, { dept: d, role: r }, today(now));
  const sign = talkUrl(await makeGroupToken(env, talk.id, now), HE, true);
  const mine = l.skipped.filter((s) => s.by === 'manager'), his = l.skipped.filter((s) => s.by !== 'manager');
  const inner = '<div style="font-size:19px;font-weight:700">' + esc(talk.title || '') + '</div>'
    + '<div style="font-size:14px;color:#6b7280;margin-bottom:12px">' + esc([d, r].filter(Boolean).join(', ')) + '</div>'
    + (l.rows.length
      ? '<p style="margin:0 0 10px">\u05d8\u05e8\u05dd \u05d7\u05ea\u05de\u05d5: <b>' + l.rows.length + '</b></p>'
        + '<a href="' + esc(sign) + '" style="display:block;text-align:center;padding:14px;border-radius:10px;background:#15803d;color:#fff;font-size:18px;font-weight:700;text-decoration:none;margin-bottom:6px">\u270d\ufe0f \u05dc\u05d7\u05ea\u05d9\u05de\u05ea \u05d4\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd</a>'
        + '<p style="font-size:13px;color:#6b7280;margin:0 0 12px">\u05db\u05dc \u05e2\u05d5\u05d1\u05d3 \u05de\u05de\u05dc\u05d0 \u05d0\u05ea \u05d4\u05e4\u05e8\u05d8\u05d9\u05dd \u05e9\u05dc\u05d5 \u05d5\u05d7\u05d5\u05ea\u05dd \u05d1\u05d0\u05e6\u05d1\u05e2. \u05d0\u05d7\u05e8\u05d9 \u05d4\u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05de\u05e8\u05e2\u05e0\u05e0\u05d9\u05dd \u05d0\u05ea \u05d4\u05d3\u05e3 \u05d4\u05d6\u05d4.</p>'
        + UL + l.rows.map((w) => row(w.n, w.noId ? '\u05d0\u05d9\u05df \u05ea.\u05d6 \u05d1\u05db\u05e8\u05d8\u05d9\u05e1: \u05d0\u05d9 \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05d0\u05dd \u05d7\u05ea\u05dd' : '',
          w.added ? '<span style="font-size:13px;color:#6b7280">\u05e0\u05d3\u05e8\u05e9</span>' : form(k, d, r, w.id, 'skip', '\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9'))).join('') + '</ul>'
      : !l.pool && !l.skipped.length ? '<p style="font-weight:700;color:#b91c1c">\u05d0\u05d9\u05df \u05e2\u05d5\u05d1\u05d3\u05d9\u05dd \u05e9\u05de\u05ea\u05d0\u05d9\u05de\u05d9\u05dd \u05dc\u05e8\u05e9\u05d9\u05de\u05d4 \u05d4\u05d6\u05d5. \u05db\u05d3\u05d0\u05d9 \u05dc\u05d1\u05d3\u05d5\u05e7 \u05e2\u05dd \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea.</p>'
      : '<p style="font-size:18px;font-weight:700;color:#15803d">\u05d0\u05d9\u05df \u05de\u05d9 \u05e9\u05e2\u05d3\u05d9\u05d9\u05df \u05e6\u05e8\u05d9\u05da \u05dc\u05d7\u05ea\u05d5\u05dd.</p>')
    + (mine.length ? '<p style="font-weight:700;margin:0">\u05e1\u05d5\u05de\u05e0\u05d5 \u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9\u05d9\u05dd</p>' + UL + mine.map((s) => row(s.n, '', form(k, d, r, s.id, 'undo', '\u05d4\u05d7\u05d6\u05e8'))).join('') + '</ul>' : '')
    + (his.length ? '<p style="font-size:13px;color:#6b7280">\u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9\u05d9\u05dd \u05dc\u05e4\u05d9 \u05de\u05de\u05d5\u05e0\u05d4 \u05d4\u05d1\u05d8\u05d9\u05d7\u05d5\u05ea: ' + his.map((s) => esc(s.n)).join(', ') + '</p>' : '');
  return page('\u05d7\u05ea\u05d9\u05de\u05d5\u05ea \u05d4\u05de\u05d7\u05dc\u05e7\u05d4', inner, '', 200, '', HE);
}

// A line for Michael's morning update: one per training and list, rewritten after every change with what is
// marked NOW. The count comes first and the line fits the update's 160 characters (security review 26/12/2026).
export function markLine(title, scope, names) {
  const what = ' (' + Array.from(clean(title)).slice(0, 30).join('') + ', ' + Array.from(clean(scope)).slice(0, 25).join('') + ')';
  if (!names.length) return '\u05d1\u05d3\u05e3 \u05d4\u05de\u05e0\u05d4\u05dc \u05d1\u05d5\u05d8\u05dc\u05d5 \u05db\u05dc \u05d4\u05e1\u05d9\u05de\u05d5\u05e0\u05d9\u05dd' + what;
  const head = '\u05d1\u05d3\u05e3 \u05d4\u05de\u05e0\u05d4\u05dc \u05e1\u05d5\u05de\u05e0\u05d5 ' + names.length + ' \u05dc\u05d0 \u05e8\u05dc\u05d5\u05d5\u05e0\u05d8\u05d9\u05d9\u05dd' + what + ': ';
  let n = names.length;
  const make = (k) => head + names.slice(0, k).map(clean).join(', ') + (k < names.length ? ' \u05d5\u05e2\u05d5\u05d3 ' + (names.length - k) : '');
  while (n > 0 && make(n).length > 160) n--;
  return make(n);
}
// marked() reads the rules again: a slower request must not write an older count over a newer one.
async function tell(env, url, talk, scope, marked, nowIso) {
  try {
    const h = sbHdr(sbKey(env), { 'Content-Type': 'application/json' });
    const names = await marked(h);
    if (!names) return;
    await stateCas(url, h, 'agent_log', (cur) => {
      let log = []; try { log = JSON.parse(cur || '[]'); } catch (e) { return { write: false }; }
      if (!Array.isArray(log)) return { write: false };
      const ent = agentEntry({ agent: 'signers', ok: true, line: 'not relevant ' + talk.id + ' ' + scope, for_michael: markLine(talk.title, scope, names) }, nowIso);
      log = log.filter((a) => !(a && a.agent === 'signers' && a.line === ent.line));
      log.push(ent);
      return { value: JSON.stringify(trimLog(log)) };
    });
  } catch (e) { /* the mark itself is saved and shows in people_msg_signers */ }
}

async function mark(env, request, now) {
  let f;
  try { f = await request.formData(); } catch (e) { return BAD(); }
  const [k, d0, r0, id, act] = ['k', 'd', 'r', 'id', 'act'].map((n) => String(f.get(n) || ''));
  const d = dec(d0), r = dec(r0);
  if (act !== 'skip' && act !== 'undo') return BAD();
  const o = await open(env, k, d, r, now);
  if (o.res) return o.res;
  const { talk, emps, reads } = o.x, topic = sgTopic(talk), at = new Date(now).toISOString();
  let done = false;
  const cas = await stateCas(o.url, sbHdr(sbKey(env), { 'Content-Type': 'application/json' }), SG_KEY, (raw) => {
    done = false;
    const cur = sgRules(raw);
    if (!cur) return { write: false };
    const l = sgList(talk, emps, reads, cur, { dept: d, role: r }, today(now));
    // only a worker on this manager's own list; a worker Michael added stays, and Michael's marks are not the manager's
    const w = act === 'skip' ? l.rows.find((x) => x.id === id && !x.added) : l.skipped.find((x) => x.id === id && x.by === 'manager');
    if (!w) return { write: false };
    done = true;
    const next = sgEdit(cur, topic, act === 'skip' ? { skip: [id], by: 'manager' } : { reset: [id] }, at);
    return { value: JSON.stringify(next) };
  }).catch(() => null);
  if (!cas) return RETRY();
  if (cas.written && done) {
    await tell(env, o.url, talk, [d, r].filter(Boolean).join(', '), async (h) => {
      const x = await fetch(o.url + '/rest/v1/server_state?select=value&key=eq.' + SG_KEY, { headers: h, signal: AbortSignal.timeout(15000) });
      const cur = x.ok ? sgRules(((await x.json())[0] || {}).value) : null;
      return cur && sgList(talk, emps, reads, cur, { dept: d, role: r }, today(now)).skipped.filter((s) => s.by === 'manager').map((s) => s.n);
    }, at);
  }
  const back = '/api/signers' + query(k, d, r);
  return new Response(null, { status: 303, headers: { Location: back, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

export async function onRequest(context) {
  const { request, env } = context;
  if (!sbKey(env)) return jsonResp({ error: 'not configured' }, 503, {});
  const now = Date.now(), q = new URL(request.url).searchParams;
  try {
    if (request.method === 'GET') return await show(env, q.get('k') || '', dec(q.get('d')), dec(q.get('r')), now);
    if (request.method === 'POST') return await mark(env, request, now);
  } catch (e) { return RETRY(); }
  return jsonResp({ error: 'method not allowed' }, 405, {});
}
