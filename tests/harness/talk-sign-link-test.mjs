// /api/routine-db op talk_sign_link (29/11/2026, Michael on WhatsApp: "do it: sign link"): read only. The link that
// opens a draft training's editor in the app (#sign-tbt-<id>), what is missing before publishing, and the workers'
// permanent link only for a published, signed, complete annual / quality training. Nothing is ever written.
import { onRequest, talkSignCheck, talkSignInfo, TALK_DRAFT } from './_build/routine-db.mjs';
import { readPermToken, readGroupToken } from './_build/talk.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'sec-xyz' };
const PUB = 'פורסמה';
const FULL = { id: 'vid-20261129-e04r', title: 'רענון שנתי למלגזנים', d: '2026-11-29', s: TALK_DRAFT, kind: 'annual', trainer: 'מיכאל', trainer_qual: 'ממונה בטיחות', trainer_signed_at: '2026-11-29T12:00:00Z', subjects: 'מלגזות', dur: '1', eff_ok: true, closed_at: null, link_v: 2 };
let rows = [], calls = [];
globalThis.fetch = async (url, opt = {}) => {
  calls.push({ url, method: opt.method || 'GET' });
  if (url.startsWith(SB + '/rest/v1/toolbox_talks')) { const id = decodeURIComponent((/id=eq\.([^&]*)/.exec(url) || [])[1] || ''); return new Response(JSON.stringify(rows.filter((r) => r.id === id)), { status: 200 }); }
  return new Response('[]', { status: 200 });
};
const call = async (body, key = 'k-123') => {
  const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV });
  return { status: r.status, json: await r.json() };
};
const writes = () => calls.filter((c) => c.method !== 'GET');

(async () => {
  console.log('\n1. the key and the request');
  calls = [];
  check('no key: 403, nothing read', (await call({ op: 'talk_sign_link', id: FULL.id }, '')).status === 403 && !calls.length);
  check('a good id passes', talkSignCheck({ op: 'talk_sign_link', agent: 'routine-wa-assistant', id: FULL.id }).id === FULL.id);
  check('the id copied from the sign link (tbt-<id>, sign-tbt-<id>) is the training id (fault 29/11/2026)', talkSignCheck({ id: 'tbt-' + FULL.id }).id === FULL.id && talkSignCheck({ id: 'sign-tbt-' + FULL.id }).id === FULL.id && talkSignCheck({ id: 'tbt-vid-20261129-it72' }).id === 'vid-20261129-it72');
  check('only a leading link prefix is dropped (x-tbt-1 stays)', talkSignCheck({ id: 'x-tbt-1' }).id === 'x-tbt-1');
  check('an extra field is refused (no status or link from the caller)', !!talkSignCheck({ op: 'talk_sign_link', id: FULL.id, s: PUB }).error);
  check('an id with a slash or a hash is refused', !!talkSignCheck({ id: 'a/b#c' }).error && !!talkSignCheck({ id: '' }).error);
  check('an id with a filter is refused (no PostgREST injection)', !!talkSignCheck({ id: 'x&s=eq.y' }).error);

  console.log('\n2. a draft: the editor link and what is missing');
  rows = [{ ...FULL, trainer: null, trainer_qual: null, trainer_signed_at: null }];
  calls = [];
  let r = await call({ op: 'talk_sign_link', agent: 'routine-wa-assistant', id: FULL.id });
  check('ok, status draft', r.json.ok && r.json.status === 'draft', r.json);
  check('the link opens the editor in the app', /^https:\/\/[^/]+\/#sign-tbt-vid-20261129-e04r$/.test(r.json.sign_url), r.json.sign_url);
  check('missing: trainer and signature', r.json.missing.length === 2 && r.json.missing.indexOf('חתימת המדריך') >= 0, r.json.missing);
  check('no workers link and no group link for a draft', r.json.worker_url === null && r.json.group_url === null && !r.json.can_link);
  check('nothing written', !writes().length);

  console.log('\n3. published and complete: the workers link');
  rows = [{ ...FULL, s: PUB }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('status published, nothing missing', r.json.status === 'published' && !r.json.missing.length, r.json);
  const k = r.json.worker_url && decodeURIComponent(r.json.worker_url.split('/go/talk/')[1] || '');
  const t = k ? await readPermToken(ENV, k) : null;
  check('the workers link is the permanent token of this talk and its current version', t && t.id === FULL.id && t.v === 2, t);
  check('nothing written', !writes().length);
  // 01/12/2026 (Michael: several workers sign right away on one phone): the one-day group link, as the app's group button makes it
  const gu = r.json.group_url ? new URL(r.json.group_url) : null;
  const gt = gu ? await readGroupToken(ENV, decodeURIComponent(gu.pathname.split('/go/group/')[1] || '')) : null;
  check('a group link too: the group token of this talk, g=1, one day', gu && gt && gt.id === FULL.id && r.json.group_days === 1, [r.json.group_url, gt]);
  check('the group link is not the workers link', gu && r.json.group_url !== r.json.worker_url);
  rows = [{ ...FULL, s: PUB, closed_at: '2026-11-30T00:00:00Z' }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('closed: no workers link, no group link', r.json.status === 'closed' && r.json.worker_url === null && r.json.group_url === null, r.json);
  rows = [{ ...FULL, s: PUB, trainer_signed_at: null }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('published without the trainer signature: no workers link, no group link', r.json.worker_url === null && r.json.group_url === null, r.json);
  rows = [{ ...FULL, s: PUB, kind: null }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('weekly talk: no link from here (the app makes the 14-day link)', r.json.ok && r.json.worker_url === null && !r.json.typed, r.json);
  rows = [{ ...FULL, s: PUB, kind: 'induction' }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('induction (changed 01/12/2026, Michael: send me the link): the permanent link comes from here', typeof r.json.worker_url === 'string' && r.json.can_link === true, r.json);
  check('induction: no group link (each new worker signs alone with the permanent link)', r.json.group_url === null, r.json);
  rows = [{ ...FULL, s: PUB, kind: 'contractor' }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('contractor instructions: refused', !r.json.ok, r.json);
  rows = [];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('no such training: ok false', !r.json.ok && r.json.error === 'no such training', r.json);
  rows = [{ ...FULL, s: null }];
  r = await call({ op: 'talk_sign_link', id: FULL.id });
  check('no status (not exactly published): no workers link', r.json.status === 'other' && r.json.worker_url === null, r.json);
  check('pure info: no row = error', !!talkSignInfo(null, 'https://a').error);

  console.log('\n7. the new-worker induction (01/12/2026): the permanent link, nothing else needed');
  const IND = { id: 'ind-0802', title: 'הוראות הכנסת עובדים למשמרת', kind: 'induction', s: 'פורסמה', link_v: 2 };
  rows = [IND];
  r = await call({ op: 'talk_sign_link', id: IND.id });
  check('published induction: a workers link, permanent token of its version', r.json.ok && r.json.can_link === true && /\/go\/talk\/ind-0802-v2\./.test(String(r.json.worker_url)), r.json);
  rows = [{ ...IND, s: 'טיוטה' }];
  r = await call({ op: 'talk_sign_link', id: IND.id });
  check('a draft induction: no link', r.json.ok && r.json.can_link === false && r.json.worker_url === null, r.json);
  rows = [{ ...IND, kind: null }];
  r = await call({ op: 'talk_sign_link', id: IND.id });
  check('a weekly talk (no kind) is not given a link by this rule', r.json.can_link === false && r.json.worker_url === null, r.json);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
