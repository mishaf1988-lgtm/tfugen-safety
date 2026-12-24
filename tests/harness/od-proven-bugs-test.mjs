// 24/12/2026: three proven bugs of the OneDrive ops in routine-db.js (the fourth, od_mkdir over a file, is in routine-db-test.mjs):
// od_swap took the old file for the new one (same name and size), ctr_refile left broken links that a second run called
// "already", and od_trash looked for a raw path in addresses that are percent-encoded. A fake OneDrive and a fake database.
import { onRequest, odSwapCheck, odLinkPatterns, OD_DESKTOP, OD_ROOT, OD_TRASH_LINKED } from './_build/routine-db.mjs';
import { CTR_DIR } from './_build/_ctr.mjs';
import { CLAUDE_LOG_Q } from './_build/_claudelog.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 500) : '')); } };
const json = (o, st = 200) => new Response(o === null ? null : JSON.stringify(o), { status: st });
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co/rest/v1/', GR = 'https://graph.microsoft.com/v1.0/me/drive/';
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
const W = 'https://od.example/personal/x/Documents/';
let drive, state, tables, writes, failOn, webEnc = enc;
// LIKE as Postgres reads it: * and % any run, _ one sign, \ takes the next sign as it is; i = ignore case
const like = (pat, v) => {
  let re = '';
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '\\') re += pat[++i].replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
    else re += c === '*' || c === '%' ? '[\\s\\S]*' : c === '_' ? '[\\s\\S]' : c.replace(/[.+?^${}()|[\]\\\/]/g, '\\$&');
  }
  return new RegExp('^' + re + '$', 'i').test(v);
};
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), m = init.method || 'GET';
  if (failOn && failOn(u, m)) return json({ message: 'down' }, 500);
  if (u.startsWith(SB)) {
    const U = new URL(u), t = U.pathname.split('/').pop(), P = U.searchParams;
    if (t === 'oauth_tokens') return json([{ user_email: 'o@x', refresh_token: 'r', access_token: 'a', expires_at: new Date(Date.now() + 36e5).toISOString() }]);
    if (t === 'server_state') {
      const k = String(P.get('key') || '').replace(/^eq\./, '');
      if (m === 'GET') return json(state[k] ? [{ key: k, ...state[k] }] : []);
      let b = JSON.parse(init.body); if (Array.isArray(b)) b = b[0];
      const key = b.key || k; state[key] = { value: b.value, updated_at: b.updated_at }; return json([{ key }]);
    }
    let rows = tables[t] || [];
    for (const [k, v] of P) {
      if (v.startsWith('eq.')) rows = rows.filter((r) => String(r[k]) === v.slice(3));
      if (/^i?like\./.test(v)) rows = rows.filter((r) => r[k] && like(v.replace(/^i?like\./, ''), r[k]));
    }
    if (m === 'PATCH') { writes.push(t); rows.forEach((r) => Object.assign(r, JSON.parse(init.body))); return json(null, 204); }
    return json(rows);
  }
  if (u.startsWith(GR)) {
    const path = u.startsWith(GR + 'root:/') ? decodeURIComponent(u.slice((GR + 'root:/').length).split('?')[0]) : null;
    if (path !== null && path.endsWith(':/content')) {
      const p = path.slice(0, -9);
      if (m === 'GET') return new Response(drive[p].bytes);
      if (drive[p]) return json({}, 409);
      writes.push('PUT ' + p); drive[p] = { id: 'new-put', file: {}, size: init.body.length }; return json({ id: 'new-put' }, 201);
    }
    if (path !== null) { const it = drive[path]; return it ? json({ ...it, bytes: undefined, webUrl: W + webEnc(path) }) : json({}, 404); }
    const id = decodeURIComponent(u.slice((GR + 'items/').length).split(/[/?]/)[0]);
    const at = Object.keys(drive).find((k) => drive[k].id === id);
    if (m === 'POST') { const b = JSON.parse(init.body), p = at + '/' + b.name; drive[p] = { id: 'mk-' + b.name, folder: { childCount: 0 } }; return json(drive[p], 201); }
    if (m === 'PATCH') {
      const b = JSON.parse(init.body), to = Object.keys(drive).find((k) => drive[k].id === b.parentReference.id) + '/' + (b.name || at.split('/').pop());
      if (drive[to]) return json({}, 409);
      writes.push('MOVE ' + at); drive[to] = drive[at]; delete drive[at]; return json({ id, webUrl: W + webEnc(to), name: to.split('/').pop() });
    }
    return json(drive[at]);
  }
  return json({}, 500);
};
const call = async (b) => (await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k', 'content-type': 'application/json' }, body: JSON.stringify({ agent: 'dev', why: 'a test run', ...b }) }), env: { SUPABASE_SERVICE_ROLE_KEY: 's', ROUTINE_KEY: 'k' } })).json();
const fresh = () => { drive = {}; state = {}; tables = {}; writes = []; failOn = null; };

console.log('\n1. od_swap: the file already there counts as the new one only when it is another item with the same content');
{
  const DIR = OD_DESKTOP + '2026/iso', NEWP = OD_ROOT + '17_חירום/b.pdf', ARC = DIR + '/_גרסאות קודמות';
  const bytes = new TextEncoder().encode('%PDF-new'), f = (h) => ({ file: h ? { hashes: { quickXorHash: h } } : {}, size: bytes.length });
  const set = (there, newHash = 'N') => {
    fresh();
    Object.assign(drive, { [DIR]: { id: 'dir', folder: {} }, [ARC]: { id: 'arc', folder: {} }, [DIR + '/a.pdf']: { id: 'old', ...f('O') }, [NEWP]: { id: 'src', ...f(newHash), bytes } });
    if (there) drive[DIR + '/b.pdf'] = there;
  };
  const S = { op: 'od_swap', old: '2026/iso/a.pdf', new: '17_חירום/b.pdf' };
  set(); let r = await call(S);
  check('a plain swap: the new file put, the old one in the archive', r.ok && writes.length === 2 && drive[DIR + '/b.pdf'].id === 'new-put' && drive[ARC + '/a.pdf'].id === 'old', { r, writes });
  set({ id: 'x1', ...f('N') }); r = await call(S);
  check('a retry (another item, same size and hash): only the move is left', r.ok && writes.length === 1 && drive[ARC + '/a.pdf'].id === 'old', { r, writes });
  set({ id: 'x1', ...f('OTHER') }); r = await call(S);
  check('same name and size, other content: refused, nothing moves', r.ok === false && /409/.test(r.error) && !writes.length && !!drive[DIR + '/a.pdf'], { r, writes });
  set({ id: 'x1', ...f('') }, ''); r = await call(S);
  check('no hash from OneDrive on either side: not taken as the same', r.ok === false && !writes.length, { r, writes });
  set({ id: 'old', ...f('N') }); r = await call(S);
  check('the item there is the old file itself: refused, nothing moves', r.ok === false && /same item/.test(r.error) && !writes.length, { r, writes });
  set(); drive[DIR + '/b.pdf'] = drive[DIR + '/a.pdf']; delete drive[DIR + '/a.pdf'];
  r = await call({ ...S, old: '2026/iso/b.pdf' });
  check('the proven bug, old and new of one name and size: refused, the old file stays in its folder', r.ok === false && /same name/.test(r.error) && !writes.length && drive[DIR + '/b.pdf'].id === 'old', { r, writes });
  check('the same name in other letter case: refused too', /same name/.test(odSwapCheck({ agent: 'dev', why: 'a test run', old: '2026/iso/B.PDF', new: '17_חירום/b.pdf' }).error || ''));
}

console.log('\n2. ctr_refile: ctr_links last, a failed link write = ok:false, and the next run completes it');
{
  for (const [CO, how, e] of [['חברה', 'plain', enc], ["א, ב (ג) ד'", 'Graph leaves , as is', (p) => enc(p).replace(/%2C/g, ',')], ["א, ב (ג) ד'", "Graph encodes ( ) '", (p) => enc(p).replace(/[()']/g, (c) => '%' + c.charCodeAt(0).toString(16))]]) {
  webEnc = e; console.log('  company folder: ' + how);
  const OLD = CTR_DIR + '/עבודות קבלן 2026/' + CO, EV = CTR_DIR + '/עצירת המפעל ינואר 2027 - הדרכות ואישורי קבלנים';
  const oldU = W + e(OLD), newU = W + e(EV + '/' + CO);
  const set = () => {
    fresh();
    Object.assign(drive, { [CTR_DIR]: { id: 'cd', folder: {} }, [EV]: { id: 'ev', folder: {} }, [OLD]: { id: 'co', folder: { childCount: 2 } } });
    state.ctr_links = { value: JSON.stringify([{ id: 'cmv00001', ev: 'stop-2027-01', status: 'approved', folder: OLD, summary: oldU + '/s.pdf', form: oldU + '/f.pdf', reg: 'ctr27-1' }]), updated_at: 'u0' };
    tables = { toolbox_reads: [1, 2].map((n) => ({ id: 'r' + n, talk_id: 'ctr-cmv00001', doc_url: oldU + '/w' + n + '.pdf' })), ctr: [{ id: 'ctr27-1', file_url: oldU + '/f.pdf' }] };
  };
  const link = () => JSON.parse(state.ctr_links.value)[0], C = { op: 'ctr_refile', id: 'cmv00001' };
  const allNew = () => link().folder === EV + '/' + CO && link().summary === newU + '/s.pdf' && tables.toolbox_reads.every((r) => r.doc_url.startsWith(newU + '/')) && tables.ctr[0].file_url === newU + '/f.pdf';
  const cases = {
    'one worker row PATCH fails': (u, m) => m === 'PATCH' && /toolbox_reads\?id=eq\.r2/.test(u),
    'the worker rows cannot be read': (u, m) => m === 'GET' && /toolbox_reads/.test(u),
    'the registry PATCH fails': (u, m) => m === 'PATCH' && /\/ctr\?/.test(u),
    'the registry row cannot be read': (u, m) => m === 'GET' && /\/ctr\?/.test(u),
    'ctr_links itself cannot be written': (u, m) => m !== 'GET' && /server_state\?key=eq\.ctr_links/.test(u),
  };
  for (const [name, f] of Object.entries(cases)) {
    set(); failOn = f;
    const a = await call(C);
    const q = JSON.parse((state[CLAUDE_LOG_Q] || {}).value || '[]');
    check(name + ': ok:false, ctr_links still holds the old folder, the move is in the Claude Log', a.ok === false && a.moved === true && link().folder === OLD && q.length === 1, { a, folder: link().folder, q });
    failOn = null; const b = await call(C);
    check(name + ': the next run points every link, no second move', b.ok === true && b.relinked === true && allNew() && writes.filter((x) => /^MOVE/.test(x)).length === 1, { b, reads: tables.toolbox_reads });
  }
  set(); const ok = await call(C);
  check('nothing fails: moved, every link new, ok', ok.ok && ok.state && ok.reads === 2 && ok.reg === true && allNew(), ok);
  }
  webEnc = enc;
}

console.log('\n3. od_trash of an empty folder: a percent-encoded link counts as a link');
{
  const REL = '10_תאונות/2026/כהן (דן), א_ב', P = OD_ROOT + REL, T = { op: 'od_trash', path: REL, folder: true };
  const set = (t, v) => { fresh(); Object.assign(drive, { [OD_ROOT.replace(/\/$/, '')]: { id: 'root', folder: {} }, [P]: { id: 'e', folder: { childCount: 0 } } }); if (t) tables[t] = [{ id: '1', file_url: v }]; };
  const spUrl = W + enc(P).replace(/%2C/g, ',').replace(/\(/g, '%28');
  for (const [name, v] of [['encoded', W + enc(P)], ['encoded, a file in it', W + enc(P) + '/a.pdf'], ['encoded in small letters', W + enc(P).toLowerCase()], ['another encoder (, as is, ( as %28)', spUrl], ['browser address, %2F', 'https://od.example/my?id=' + encodeURIComponent('/personal/x/Documents/' + P).replace(/[_().-]/g, (c) => '%' + c.charCodeAt(0).toString(16)) + '&ga=1'], ['raw', W + P], ['raw with %20', W + P.replace(/ /g, '%20')]]) {
    set('inc', v); const r = await call(T);
    check('link ' + name + ': refused, the folder stays', r.ok === false && r.error === 'folder is linked from inc' && !writes.length, { r, writes });
  }
  for (const t of OD_TRASH_LINKED) { set(t, W + enc(P)); const r = await call(T); check('a link from ' + t + ' is found', r.ok === false && r.error === 'folder is linked from ' + t, r); }
  for (const [name, v] of [['another folder', W + enc(P.replace('דן', 'רן'))], ['a sign in place of the _', W + enc(P.replace('א_ב', 'אXב'))], ['another year', W + enc(P.replace('2026', '2025'))]]) {
    set('inc', v); const r = await call(T); check('no false link: ' + name, r.ok === true && writes.length === 1, { r, writes });
  }
  set('inc', W + enc(P)); failOn = (u) => /ilike/.test(u) && /%25/.test(u); const r = await call(T);
  check('the encoded read fails: refused', r.ok === false && /link check inc 500/.test(r.error) && !writes.length, r);
  check('three patterns, % and _ escaped', odLinkPatterns('a_/ב').join() === '*a\\_/ב*,*a\\_/\\%D7\\%91*,*a*\\%2F\\%D7\\%91*', odLinkPatterns('a_/ב'));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
