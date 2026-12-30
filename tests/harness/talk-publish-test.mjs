// /api/routine-db op talk_publish (29/11/2026, Michael on WhatsApp "פרסם אתה" on the forklift refresher draft, and in the
// questionnaire "do it: publish and sign in my name, only when I ask"): the WhatsApp assistant publishes ONE annual /
// quality draft and signs it as the trainer with Michael's saved signature, only when his own LAST message of the last
// 30 minutes (whatsapp or chat) asks to publish. Never from an office line, a forwarded message or a mail; at most 3 in 30
// minutes; one publication per message of his; every refusal logged (owner_sign, result refused, via talk_publish).
import { onRequest, talkPubAskWhy, talkPublishCheck, talkPublishFields, talkPubRowWhy, talkPubState, ownerIsTrainer, PUB_ASK_RE,
  TALK_DRAFT, TALK_PUB, TALK_PUB_KEY, TALK_PUB_MAX, TALK_EFF_DEF, talkPubStanding, talkStandWhy, talkMadeList, talkPubFp, talkPubAskText, talkPubWaiting, TALK_PUB_ASK_MS } from './_build/routine-db.mjs';
import { SITE } from './_build/_site.mjs';
import { fastTalkPub, TALK_PUB_ALREADY } from './_build/wa-hook.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', TRUSTEE_NOTIFY_SECRET: 'sec-xyz' };
const OWNER = SITE.owner;
const TITLE = 'רענון שנתי למלגזנים';
const PNG = () => { const b = new Uint8Array(40); b.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); return b; };
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const msg = (id, text, msAgo, extra = {}) => ({ id, ts: ago(msAgo), event_type: 'owner_in', channel: 'whatsapp', text, ...extra });
const draft = (o = {}) => ({ id: 'vid-20261129-ab12', title: TITLE, s: TALK_DRAFT, kind: 'annual', created_by: 'routine', trainer: null, trainer_qual: null, dur: null,
  subjects: 'מלגזות', eff_desc: null, eff_ok: null, trainer_signed_at: null, trainer_sig_url: null, closed_at: null, link_v: 0, ...o });
const PREV = [
  { trainer: 'מדריך חיצוני', trainer_qual: 'מדריך מלגזות', dur: '4 שעות', kind: 'annual', ts: ago(1e6) },
  { trainer: OWNER, trainer_qual: 'ממונה בטיחות', dur: 'שעה', kind: 'annual', ts: ago(2e6) },
];

let madeState = null, owner = [], talks = [], prev = PREV, state = null, calls = [], sigStatus = 200, sigBytes = PNG(), patchRows = null, upStatus = 200, patchStatus = 200; // patchStatus 0 = no answer
globalThis.fetch = async (url, opt = {}) => {
  const method = opt.method || 'GET';
  calls.push({ url, method, body: opt.body });
  const u = decodeURIComponent(url);
  if (url.startsWith(SB + '/rest/v1/notifications_log')) return new Response(method === 'GET' ? JSON.stringify(owner) : '', { status: method === 'GET' ? 200 : 201 });
  if (url.startsWith(SB + '/rest/v1/server_state')) {
    if (method === 'GET' && u.includes('talk_made')) return new Response(JSON.stringify(madeState === null ? [] : [{ key: 'talk_made', value: madeState, updated_at: '2026-11-29T00:00:00.000Z' }]), { status: 200 });
    if (method === 'GET') return new Response(JSON.stringify(state === null ? [] : [{ key: TALK_PUB_KEY, value: state, updated_at: '2026-11-29T00:00:00.000Z' }]), { status: 200 });
    const b = JSON.parse(opt.body); state = Array.isArray(b) ? b[0].value : b.value;
    return new Response(JSON.stringify([{ key: TALK_PUB_KEY }]), { status: 200 });
  }
  if (url.startsWith(SB + '/storage/v1/object/backups/owner-signature/sig.png')) return sigStatus === 200 ? new Response(sigBytes, { status: 200 }) : new Response('no', { status: sigStatus });
  if (url.startsWith(SB + '/storage/v1/object/incidents-photos/')) return new Response('{"Key":"x"}', { status: upStatus });
  if (url.startsWith(SB + '/rest/v1/audit_log')) return new Response('', { status: 201 });
  if (url.startsWith(SB + '/rest/v1/toolbox_talks')) {
    if (method === 'PATCH') {
      const id = (/id=eq\.([^&]*)/.exec(u) || [])[1];
      const t = talks.find((x) => x.id === id && x.s === TALK_DRAFT && !x.trainer_signed_at);
      if (patchStatus === 0) throw new Error('timeout');
      if (patchStatus !== 200) return new Response('{}', { status: patchStatus });
      if (patchRows !== null) return new Response(JSON.stringify(patchRows), { status: 200 });
      if (!t) return new Response('[]', { status: 200 });
      Object.assign(t, JSON.parse(opt.body)); return new Response(JSON.stringify([t]), { status: 200 });
    }
    if (/select=trainer,trainer_qual,dur,kind,ts/.test(u)) return new Response(JSON.stringify(prev), { status: 200 });
    if (/select=id(?:,title)?&s=eq\./.test(u)) return new Response(JSON.stringify(talks.filter((x) => x.s === TALK_DRAFT && ['annual', 'quality'].includes(x.kind) && !x.trainer_signed_at && !x.closed_at).map((x) => ({ id: x.id, title: x.title }))), { status: 200 });
    if (/&or=\(closed_at\.is\.null,id\.eq\./.test(u)) return new Response(JSON.stringify(talks.filter((x) => x.s === TALK_PUB)), { status: 200 }); // talk_close
    const dq = (m) => (m ? decodeURIComponent(m[1]) : undefined);
    const id = dq(/[?&]id=eq\.([^&]*)/.exec(url)), title = dq(/title=eq\.([^&]*)/.exec(url)); // parsed before decoding, as PostgREST does
    return new Response(JSON.stringify(talks.filter((x) => (id !== undefined ? x.id === id : x.title === title))), { status: 200 });
  }
  return new Response('[]', { status: 200 });
};
const call = async (body, key = 'k-123') => {
  const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV });
  return { status: r.status, json: await r.json() };
};
const GOOD = { op: 'talk_publish', agent: 'routine-wa-assistant', why: 'Michael asked to publish the refresher', id: 'vid-20261129-ab12' };
const reset = (o = {}) => { owner = o.owner || [msg('m1', 'פרסם אתה', 60e3)]; talks = o.talks || [draft()]; prev = o.prev || PREV; state = null; madeState = o.made === undefined ? null : JSON.stringify(o.made); calls = []; sigStatus = 200; sigBytes = PNG(); patchRows = null; upStatus = 200; patchStatus = 200; };
const wrote = () => calls.filter((c) => c.method === 'PATCH' && c.url.includes('toolbox_talks'));
const refusedLog = (why) => calls.some((c) => c.method === 'POST' && c.url.includes('notifications_log') && (() => { const p = JSON.parse(c.body)[0].payload; return p.result === 'refused' && p.via === 'talk_publish' && (!why || p.why === why); })());

(async () => {
  console.log('\n1. the key and the caller');
  reset();
  check('no key: 403, nothing read', (await call(GOOD, '')).status === 403 && !calls.length);
  let r = await call({ ...GOOD, agent: 'dev-fire' });
  check('any caller but the WhatsApp assistant: refused before anything', r.status === 400 && /assistant only/.test(r.json.error) && !calls.length, r.json);
  r = await call({ ...GOOD, ts: '2026-11-29T00:00:00Z' });
  check('the assistant cannot pass a ts (only his tap, through wa-hook)', r.status === 400 && /ts/.test(r.json.error) && !calls.length, r.json);

  console.log('\n2. the request (pure)');
  const bad = (o, why) => { const x = talkPublishCheck({ ...GOOD, ...o }); check(why, !!x.error, x); };
  check('a good request passes', !talkPublishCheck(GOOD).error);
  check('the id copied from the sign link (tbt-vid-...) is the training id (fault 29/11/2026)', talkPublishCheck({ ...GOOD, id: 'tbt-vid-20261129-it72' }).id === 'vid-20261129-it72');
  bad({ title: TITLE }, 'id and title together: refused');
  bad({ id: undefined }, 'neither id nor title: refused');
  bad({ id: "x' or 1=1" }, 'an id with quotes: refused');
  bad({ id: 'a&s=eq.x' }, 'an id that adds a filter: refused');
  bad({ s: 'פורסמה' }, 'status from the caller: refused');
  bad({ trainer: 'מישהו אחר' }, 'a trainer from the caller: refused (the trainer is Michael, from the server)');
  bad({ trainer_sig_url: 'https://evil/x.png' }, 'a signature URL from the caller: refused');
  bad({ dur: 'שעה — אחת' }, 'a long dash in dur: refused');
  bad({ why: '' }, 'no why: refused');
  check('title alone: passes', !talkPublishCheck({ ...GOOD, id: undefined, title: TITLE }).error);
  check('a title with a control character: refused', !!talkPublishCheck({ ...GOOD, id: undefined, title: 'x\u0000yz' }).error);

  console.log('\n3. the ask (pure)');
  const now = Date.now();
  const W = (rows, single = true, used = []) => talkPubAskWhy(rows, TITLE, used, now, single ? [] : ['הדרכת איכות במחסן']).why;
  check('"פרסם אתה", the only draft waiting: ok', W([msg('a', 'פרסם אתה', 1e3)]) === '');
  check('"תפרסם את זה בבקשה", the only draft waiting: ok', W([msg('a', 'תפרסם את זה בבקשה', 1e3)]) === '');
  check('"פרסם את הנוהל החדש" while one draft waits: names something else, refused', W([msg('a', 'פרסם את הנוהל החדש', 1e3)]) === 'names_other');
  check('"פרסם אתה", other drafts waiting: no_name',W([msg('a', 'פרסם אתה', 1e3)], false) === 'no_name');
  check('"תפרסם את רענון המלגזנים", other drafts waiting: names it, ok', W([msg('a', 'תפרסם את רענון המלגזנים', 1e3)], false) === '');
  check('"פרסם את ההדרכה השנתית" names no word of its own: no_name', W([msg('a', 'פרסם את ההדרכה השנתית', 1e3)], false) === 'no_name');
  check('"לפרסם?": not an imperative, refused', W([msg('a', 'לפרסם?', 1e3)]) === 'no_ask');
  check('"פרסם?": a question, refused', W([msg('a', 'פרסם?', 1e3)]) === 'question');
  check('"אל תפרסם": refused', W([msg('a', 'אל תפרסם', 1e3)]) === 'no_ask');
  check('"פרסם, לא עכשיו": cancel', W([msg('a', 'פרסם, לא עכשיו', 1e3)]) === 'cancel');
  check('"פרסם" and then "רגע": later_message', W([msg('a', 'פרסם', 60e3), msg('b', 'רגע', 1e3)]) === 'later_message');
  check('forwarded message: refused', W([msg('a', 'פרסם אתה', 1e3, { forwarded: 'true' })]) === 'forwarded');
  check('an office line (any routine key writes it): refused', W([msg('a', 'פרסם אתה', 1e3, { channel: 'office' })]) === 'office');
  check('a file line: not an ask', W([msg('a', '📎 פרסם.pdf', 1e3)]) === 'no_ask');
  check('the ask used already: used', W([msg('a', 'פרסם אתה', 1e3)], true, ['a']) === 'used');
  check('WhatsApp says sent 31 minutes ago: stale', W([msg('a', 'פרסם אתה', 1e3, { wa_ts: ago(31 * 60e3) })]) === 'stale');
  check('a stop reaction after the ask: later message ends it', W([msg('a', 'פרסם אתה', 60e3), { id: 'r', ts: ago(1e3), event_type: 'owner_react', channel: 'whatsapp', emoji: '\u{1F6D1}' }]) === 'later_message');
  check('a thumbs-up reaction after the ask: not a message', W([msg('a', 'פרסם אתה', 60e3), { id: 'r', ts: ago(1e3), event_type: 'owner_react', channel: 'whatsapp', emoji: '\u{1F44D}' }]) === '');
  check('only the imperative at the start is an ask (refutation 29/11/2026)', !PUB_ASK_RE.test('ראיתי פרסומת') && !PUB_ASK_RE.test('לפרסם') && !PUB_ASK_RE.test('פרסום') && PUB_ASK_RE.test('ותפרסם') && PUB_ASK_RE.test('בבקשה פרסם') && PUB_ASK_RE.test('פרסם אתה'));
  check('no rows: empty', W([]) === 'empty');

  console.log('\n4. the row and the fields (pure)');
  check('a routine annual draft: may', talkPubRowWhy(draft()) === '');
  check('published already: refused', talkPubRowWhy(draft({ s: TALK_PUB })) === 'published');
  check('a weekly talk: refused', talkPubRowWhy(draft({ kind: null })) === 'kind');
  check('a contractor talk: refused', talkPubRowWhy(draft({ kind: 'contractor' })) === 'kind');
  check('no creator: refused', talkPubRowWhy(draft({ created_by: null })) === 'no_creator');
  check('signed by a trainer already: refused', talkPubRowWhy(draft({ trainer_signed_at: ago(1) })) === 'signed');
  check('closed: refused', talkPubRowWhy(draft({ closed_at: ago(1) })) === 'closed');
  check('ownerIsTrainer: his name with a title after it', ownerIsTrainer(OWNER + ', ממונה בטיחות', OWNER) && !ownerIsTrainer('מדריך חיצוני', OWNER) && !ownerIsTrainer(OWNER.split(' ')[0], OWNER));
  const f = talkPublishFields(draft(), PREV, { dur: null, subjects: null }, OWNER, '2026-11-29', '2026-11-29T10:00:00.000Z');
  check('the newest talk Michael was the trainer of gives trainer, qualification and duration (not the outside trainer\'s newer one)',
    f.fields && f.fields.trainer === OWNER && f.fields.trainer_qual === 'ממונה בטיחות' && f.fields.dur === 'שעה', f);
  check('the fields the app writes: published, eff_req, eff_d = d, eff_by = trainer, default effectiveness line',
    f.fields.s === TALK_PUB && f.fields.eff_req === true && f.fields.eff_d === '2026-11-29' && f.fields.d === '2026-11-29' && f.fields.eff_by === OWNER && f.fields.eff_desc === TALK_EFF_DEF && f.fields.eff_ok === true && f.fields.trainer_signed_at === '2026-11-29T10:00:00.000Z');
  check('no talk of his: missing trainer', /trainer/.test(talkPublishFields(draft(), [PREV[0]], {}, OWNER, 'd', 'n').error || ''));
  // deep review 02/12/2026: a draft that already names Michael but has no qualification takes the pair from his last talk
  const nq = talkPublishFields(draft({ trainer: OWNER, trainer_qual: null }), PREV, {}, OWNER, 'd', 'n');
  check('draft with his name but no qualification: name and qualification from his last talk',
    nq.fields && nq.fields.trainer === OWNER && nq.fields.trainer_qual === '\u05de\u05de\u05d5\u05e0\u05d4 \u05d1\u05d8\u05d9\u05d7\u05d5\u05ea', nq);
  const own = talkPublishFields(draft({ trainer: OWNER, trainer_qual: 'x1' }), PREV, {}, OWNER, 'd', 'n');
  check('draft with his name and a qualification: both kept from the draft', own.fields && own.fields.trainer === OWNER && own.fields.trainer_qual === 'x1', own);
  check('no subjects anywhere: missing', /subjects/.test(talkPublishFields(draft({ subjects: null }), PREV, {}, OWNER, 'd', 'n').error || ''));
  check('subjects from the request fill a draft that has none', talkPublishFields(draft({ subjects: null }), PREV, { subjects: 'מלגזה' }, OWNER, 'd', 'n').fields.subjects === 'מלגזה');
  check('a draft naming another trainer: refused (his signature never under another name)', /another trainer/.test(talkPublishFields(draft({ trainer: 'מדריך חיצוני', trainer_qual: 'x' }), PREV, {}, OWNER, 'd', 'n').error || ''));
  check('talkPubState: counts the window, knows a used ask', (() => { const s = talkPubState(JSON.stringify([{ ask: 'a', at: ago(60e3) }, { ask: 'b', at: ago(40 * 60e3) }]), Date.now(), 'b'); return s.n === 1 && s.used && s.list.length === 2; })());

  console.log('\n5. the op end to end');
  reset();
  r = await call(GOOD);
  const t = talks[0];
  check('published: ok, row published with the fields and a signature file', r.json.ok && t.s === TALK_PUB && t.trainer === OWNER && t.trainer_signed_at && /\/storage\/v1\/object\/public\/incidents-photos\/sig-vid-20261129-ab12-trainer-[0-9a-f]{12}\.png$/.test(t.trainer_sig_url), r.json);
  const pw = wrote()[0];
  check('the write is guarded: still a draft and not signed at the moment of the write', pw && decodeURIComponent(pw.url).includes('s=eq.' + TALK_DRAFT) && pw.url.includes('trainer_signed_at=is.null'));
  const upC = calls.find((c) => c.method === 'POST' && c.url.includes('/storage/v1/object/incidents-photos/'));
  check('the signature copied from the private bucket, no upsert, PNG', upC && calls.some((c) => c.url.endsWith('/storage/v1/object/backups/owner-signature/sig.png')));
  const au = calls.find((c) => c.url.includes('/rest/v1/audit_log'));
  check('audit_log: the assistant, on his ask, the training and the signature file', au && (() => { const b = JSON.parse(au.body); return b.table_name === 'toolbox_talks' && b.record_id === t.id && b.source === 'talk_publish_assistant' && b.title.includes('m1') && b.title.includes(t.trainer_sig_url.split('/').pop()); })(), au && au.body);
  check('the answer: the workers\' link (a permanent link) and the text for Michael', /\/api\/talk\?k=/.test(r.json.url || '') && r.json.text.includes(r.json.url) && r.json.text.includes(TITLE), r.json);
  check('the success logged as owner_sign signed via talk_publish', calls.some((c) => c.method === 'POST' && c.url.includes('notifications_log') && JSON.parse(c.body)[0].payload.result === 'signed'));
  r = await call(GOOD);
  check('the same call again: refused (published), nothing written', !r.json.ok && wrote().length === 1, r.json);

  console.log('\n6. the gate');
  reset({ owner: [] });
  r = await call(GOOD);
  check('no message of Michael (a mail or an agent asked): refused no_ask, logged, nothing written', !r.json.ok && r.json.why === 'no_ask' && !wrote().length && refusedLog('no_ask'), r.json);
  reset({ owner: [msg('m1', 'פרסם אתה', 31 * 60e3)] });
  owner = owner.filter((x) => Date.parse(x.ts) >= Date.now() - 30 * 60e3); // the server asks for the window only
  r = await call(GOOD);
  check('his ask is 31 minutes old: refused, nothing written', !r.json.ok && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם אתה', 60e3, { wa_ts: ago(40 * 60e3) })] });
  r = await call(GOOD);
  check('logged recently but WhatsApp says 40 minutes old: stale, nothing written', !r.json.ok && r.json.why === 'stale' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם אתה', 60e3, { channel: 'office' })] });
  r = await call(GOOD);
  check('only an office line asks: refused, nothing written', !r.json.ok && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם אתה', 60e3, { forwarded: 'true' })] });
  r = await call(GOOD);
  check('only a forwarded message asks: refused, nothing written', !r.json.ok && r.json.why === 'forwarded' && !wrote().length, r.json);
  reset({ talks: [draft({ s: TALK_PUB })] });
  r = await call(GOOD);
  check('a training published already: refused (published), nothing written', !r.json.ok && r.json.why === 'published' && !wrote().length, r.json);
  reset();
  r = await call({ ...GOOD, id: undefined, title: 'רענון שנתי' });
  check('a title that is not exact: not_found, nothing written', !r.json.ok && r.json.why === 'not_found' && !wrote().length, r.json);
  reset({ talks: [draft(), draft({ id: 'vid-20261129-cd34' })] });
  r = await call({ ...GOOD, id: undefined, title: TITLE });
  check('two trainings with that title: ambiguous, nothing written', !r.json.ok && r.json.why === 'ambiguous' && !wrote().length, r.json);
  reset({ talks: [draft(), draft({ id: 'vid-x2', title: 'הדרכת איכות' })] });
  r = await call(GOOD);
  check('"פרסם אתה" with two drafts waiting: no_name, nothing written', !r.json.ok && r.json.why === 'no_name' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם את רענון המלגזנים', 60e3)], talks: [draft(), draft({ id: 'vid-x2', title: 'הדרכת איכות' })] });
  r = await call(GOOD);
  check('naming the training with two drafts waiting: published', r.json.ok && talks[0].s === TALK_PUB && talks[1].s === TALK_DRAFT, r.json);
  reset({ prev: [PREV[0]] });
  r = await call(GOOD);
  check('no earlier talk of his (only an outside trainer): refused missing, nothing written', !r.json.ok && r.json.why === 'missing' && !wrote().length, r.json);

  console.log('\n7. the limit and one use per message');
  reset();
  state = JSON.stringify([1, 2, 3].map((i) => ({ ask: 'x' + i, id: 'y' + i, at: ago(i * 60e3) })));
  r = await call(GOOD);
  check(TALK_PUB_MAX + ' publications in 30 minutes: refused limit, nothing written', !r.json.ok && r.json.why === 'limit' && !wrote().length, r.json);
  reset();
  state = JSON.stringify([{ ask: 'm1', id: 'other', at: ago(5 * 60e3) }]);
  r = await call(GOOD);
  check('his message used for another publication: refused used, nothing written', !r.json.ok && r.json.why === 'used' && !wrote().length, r.json);

  console.log('\n8. failures write nothing to the training');
  reset(); sigStatus = 404;
  r = await call(GOOD);
  check('no signature image: error, nothing written', !r.json.ok && /no signature image/.test(r.json.error) && !wrote().length, r.json);
  reset(); sigBytes = new TextEncoder().encode('<svg onload=alert(1)>');
  r = await call(GOOD);
  check('the signature object is not a PNG: error, nothing written', !r.json.ok && /not a PNG/.test(r.json.error) && !wrote().length, r.json);
  reset(); patchRows = [];
  r = await call(GOOD);
  check('published or signed between the read and the write: error, the answer says so', !r.json.ok && /changed meanwhile/.test(r.json.error), r.json);

  console.log('\n8b. a failure before anything was written gives his message back, once (24/12/2026)');
  for (const [name, brk] of [['no signature image', () => { sigStatus = 500; }], ['a signature that is not a PNG', () => { sigBytes = new Uint8Array([1, 2, 3]); }], ['an upload that failed', () => { upStatus = 500; }],
    ['a write the database refused', () => { patchStatus = 400; }]]) {
    reset(); brk();
    const f1 = await call(GOOD);
    sigStatus = 200; sigBytes = PNG(); upStatus = 200; patchStatus = 200; patchRows = null; calls = [];
    const f2 = await call(GOOD);
    talks = [draft()]; calls = [];
    const f3 = await call(GOOD);
    check(name + ': the same message works on the next try, and only once', !f1.json.ok && f1.json.released === true && f2.json.ok === true && !f3.json.ok && f3.json.why === 'used' && !wrote().length, { f1: f1.json, f2: f2.json, f3: f3.json });
  }
  for (const [name, brk] of [['no answer to the write', () => { patchStatus = 0; }], ['a server error on the write', () => { patchStatus = 503; }], ['a timeout on the way (408)', () => { patchStatus = 408; }]]) {
    reset(); brk();
    const f1 = await call(GOOD);
    patchStatus = 200; calls = [];
    const f2 = await call(GOOD);
    check(name + ': it may have been published, so the message stays used', !f1.json.ok && f1.json.released === false && /may have been published/.test(f1.json.error) && !f2.json.ok && f2.json.why === 'used' && !wrote().length, { f1: f1.json, f2: f2.json });
  }
  reset(); patchRows = [];
  const c1 = await call(GOOD);
  patchRows = null; calls = [];
  const c2 = await call(GOOD);
  check('a row that changed meanwhile: the message stays used', !c1.json.ok && c1.json.released === false && /changed meanwhile/.test(c1.json.error) && c2.json.why === 'used' && !wrote().length, { c1: c1.json, c2: c2.json });
  for (const [name, ed] of [['its content', { subjects: 'edited by a manager' }], ['only its ts', { ts: '2026-12-24T10:00:00.000Z' }]]) {
    reset(); upStatus = 500;
    const e1 = await call(GOOD);
    upStatus = 200; Object.assign(talks[0], ed); calls = [];
    const e2 = await call(GOOD);
    check('a draft edited after the failure (' + name + '): not signed on the old request', e1.json.released === true && !e2.json.ok && e2.json.why === 'used' && !wrote().length, { e1: e1.json, e2: e2.json });
  }
  reset(); upStatus = 500;
  await call(GOOD);
  upStatus = 200; talks = [draft({ id: 'vid-other', title: '\u05e8\u05e2\u05e0\u05d5\u05df \u05e9\u05e0\u05ea\u05d9 \u05dc\u05d7\u05e9\u05de\u05dc' })]; calls = [];
  r = await call({ ...GOOD, id: 'vid-other' });
  check('a message given back is good for the same training only, not for another draft', !r.json.ok && r.json.why === 'used' && !wrote().length, r.json);
  reset(); upStatus = 500;
  for (let i = 0; i < TALK_PUB_MAX; i++) await call(GOOD);
  calls = [];
  r = await call(GOOD);
  check('failed tries still count in the limit of ' + TALK_PUB_MAX + ' in 30 minutes', !r.json.ok && r.json.why === 'limit' && !wrote().length, r.json);

  console.log('\n10. the paths the security review and the refutation proved (29/11/2026), each refused');
  const GH = 'רענון שנתי לעבודה בגובה';
  reset({ owner: [msg('m1', 'פרסם את רענון העבודה בגובה', 60e3)], talks: [draft(), draft({ id: 'vid-x2', title: GH })] });
  r = await call(GOOD);
  check('[1] two drafts, his ask names the work at height one, the forklift id asked: refused, nothing written', !r.json.ok && r.json.why === 'names_other' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם את הדרכת הבטיחות בחשמל', 60e3)], talks: [draft({ title: 'הדרכת בטיחות במלגזה' })] });
  r = await call(GOOD);
  check('[1] "electricity" asked, the forklift safety draft the only one: refused, nothing written', !r.json.ok && r.json.why === 'names_other' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם את רענון המלגזנים', 60e3)], talks: [draft(), draft({ id: 'vid-x2', title: 'רענון שנתי למלגזנים בלילה' })] });
  r = await call(GOOD);
  check('[1] two drafts fit his words equally: ambiguous, nothing written', !r.json.ok && r.json.why === 'ambiguous' && !wrote().length, r.json);
  check('[1] "5S" counts as a word: the 5S draft yes, a 6S ask on it no', talkPubAskWhy([msg('a', 'פרסם את 5S', 1e3)], 'הדרכת 5S', [], Date.now(), ['הדרכת 6S']).why === ''
    && talkPubAskWhy([msg('a', 'פרסם את 6S', 1e3)], 'הדרכת 5S', [], Date.now(), ['הדרכת 6S']).why === 'names_other');
  for (const t of ['תזכיר לי לפרסם את הרענון', 'צריך לפרסם את הרענון מחר', 'לפרסם את הרענון אחרי שאבדוק', 'מתי לפרסם את הרענון', 'אפשר לפרסם את הרענון', 'פרסום הרענון נדחה', 'פרסם את הרענון מחר', 'פרסם אחרי שאבדוק']) {
    reset({ owner: [msg('m1', t, 60e3)] });
    r = await call(GOOD);
    check('[2] "' + t + '" is not an ask now: refused, nothing written', !r.json.ok && !wrote().length, r.json);
  }
  for (const tn of ['יוסי כהן ו ' + OWNER, 'לא ' + OWNER + ' אלא יוסי כהן', OWNER + ' ויוסי כהן']) {
    reset({ talks: [draft({ trainer: tn, trainer_qual: 'ממונה בטיחות' })] });
    r = await call(GOOD);
    check('[3] draft trainer "' + tn.replace(OWNER, '<owner>') + '": refused, nothing written', !r.json.ok && !wrote().length, r.json);
  }
  reset({ prev: [{ trainer: 'יוסי כהן במקום ' + OWNER, trainer_qual: 'מדריך', dur: 'שעה', kind: 'annual', ts: ago(1e5) }] });
  r = await call(GOOD);
  check('[3] the only earlier talk names "X instead of <owner>": not copied, refused missing, nothing written', !r.json.ok && r.json.why === 'missing' && !wrote().length, r.json);
  check('[3] ownerIsTrainer: exact, or his name, a comma and a short title', ownerIsTrainer(' ' + OWNER + '  ', OWNER) && ownerIsTrainer(OWNER + ', ממונה בטיחות', OWNER)
    && !ownerIsTrainer(OWNER + ', ממונה בטיחות, ויוסי כהן', OWNER) && !ownerIsTrainer('יוסי ' + OWNER, OWNER));
  reset({ talks: [draft({ eff_ok: false, eff_desc: 'נבדק בשטח', eff_d: '2026-11-20' })] });
  r = await call(GOOD);
  check('[4] what the draft holds of effectiveness is kept (eff_ok false, its line, its date)', r.json.ok && talks[0].eff_ok === false && talks[0].eff_desc === 'נבדק בשטח' && talks[0].eff_d === '2026-11-20' && talks[0].d !== '2026-11-20', talks[0]);
  reset();
  r = await call(GOOD);
  const g5 = decodeURIComponent((wrote()[0] || {}).url || '');
  check('[5] the write holds only while the row is as checked: kind, not closed, no signature file, the same trainer', r.json.ok && /kind=eq\.annual/.test(g5) && /closed_at=is\.null/.test(g5) && /trainer_sig_url=is\.null/.test(g5) && /trainer=is\.null/.test(g5), g5);

  console.log('\n9. a training he asks for is on the air at once (29/11/2026: "I do not want to write publish"): a draft the server made');
  const VID = SB + '/storage/v1/object/public/incidents-photos/talkvid-1764000000000-annual.mp4';
  const TS = '2026-11-29T19:40:00.123+00:00';
  const sdraft = (o = {}) => draft({ video_url: VID, ts: TS, ...o });
  const rec = (id, ts = TS) => ({ id, ts, agent: 'routine-wa-assistant', at: new Date().toISOString() });
  const MADE = ['vid-20261129-ab12', 'vid-20261129-cd34', 'a2', 'a3', 'a4'].map((id) => rec(id));
  const ELEC = 'קליטה: מנהל חשמלייה - בטיחות חשמל, נעילה וסיכוני המפעל';
  check('pure: recorded by talk_video_draft with the same ts string: standing', talkPubStanding(sdraft(), SB, MADE));
  check('pure: not recorded and made after the record existed (a manager inserted it): not', !talkPubStanding(sdraft(), SB, []));
  check('pure: made before the record existed (the two drafts of 29/11/2026): standing', talkPubStanding(sdraft({ ts: '2026-11-29T15:00:00+00:00' }), SB, []));
  check('pure: edited in the app (newer ts): not', !talkPubStanding(sdraft({ ts: '2026-11-29T20:30:00+00:00' }), SB, MADE));
  check('pure: the same instant written differently (microseconds, another zone): not (exact string)', !talkPubStanding(sdraft({ ts: '2026-11-29T19:40:00.123999+00:00' }), SB, MADE) && !talkPubStanding(sdraft({ ts: '2026-11-29T21:40:00.123+02:00' }), SB, MADE));
  check('pure: recorded for another agent: not', !talkPubStanding(sdraft(), SB, [{ ...MADE[0], agent: 'routine-weekly' }]));
  check('pure: a draft made in the app (his email): not', !talkPubStanding(sdraft({ created_by: 'michael@x' }), SB, MADE));
  check('pure: a video from another place: not', !talkPubStanding(sdraft({ video_url: 'https://evil.example/talkvid-1.mp4' }), SB, MADE));
  check('pure: a quality draft: not', !talkPubStanding(sdraft({ kind: 'quality' }), SB, MADE));
  check('pure: a corrupt record: not', !talkPubStanding(sdraft(), SB, talkMadeList('{{{', Date.now())) && !talkPubStanding(sdraft(), SB, talkMadeList('{"id":"x"}', Date.now())));
  check('pure: a record dated in the far future is dropped', talkMadeList(JSON.stringify([{ ...MADE[0], at: '2099-01-01T00:00:00Z' }]), Date.now()).length === 0);
  const ok1 = async (text, why, o = {}) => {
    reset({ owner: [msg('m1', text, 60e3, o.extra || {}), ...(o.after || [])], talks: o.talks || [sdraft()], made: o.made === undefined ? MADE : o.made });
    const x = await call({ ...GOOD, ...(o.body || {}) });
    const res = why ? (!x.json.ok && x.json.why === why && !wrote().length) : (x.json.ok && wrote().length === 1);
    if (!res && !o.quiet) console.log('    got: ' + JSON.stringify({ ok: x.json.ok, why: x.json.why, error: x.json.error }).slice(0, 300));
    return res;
  };
  check('"תכין לי רענון למלגזנים": on the air, signed, no publish word', await ok1('תכין לי רענון למלגזנים', ''));
  check('"שלח לי קישור להדרכת המלגזנים": on the air', await ok1('שלח לי קישור להדרכת המלגזנים', ''));
  reset({ owner: [msg('m1', 'תכין לי רענון למלגזנים', 60e3)], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('the answer says it is available, not "published"', r.json.ok && !/פורסמה/.test(r.json.text) && /זמינה לעובדים/.test(r.json.text), r.json.text);
  check('the audit says his training request', calls.some((c) => c.method === 'POST' && c.url.includes('audit_log') && /training request/.test(c.body)));
  check('the publish write is guarded on the creation ts', decodeURIComponent(wrote()[0].url).includes('ts=eq.' + TS));
  check('his request 31 minutes ago: refused stale', await ok1('תכין לי רענון למלגזנים', 'stale', { extra: { wa_ts: ago(31 * 60e3) } }));
  check('"בוקר טוב" (not a training ask): refused', await ok1('בוקר טוב', 'not_training'));
  check('"מה עם הדוח של אתמול?": refused', await ok1('מה עם הדוח של אתמול?', 'not_training'));
  const ELECD = () => [sdraft(), sdraft({ id: 'vid-20261129-cd34', title: ELEC })];
  check('"שלח קישור להדרכת החשמל" with both drafts: the forklift one refused', await ok1('שלח קישור לאחראי חשמל להדרכה עובד חדשה', 'names_other', { talks: ELECD() }));
  check('the same message: the electricity one goes out (his words 29/11/2026 21:11)', await ok1('שלח קישור לאחראי חשמל להדרכה עובד חדשה', '', { talks: ELECD(), body: { id: 'vid-20261129-cd34' } }));
  check('"שלח קישור להדרכה" with two drafts waiting: ambiguous', await ok1('שלח קישור להדרכה', 'ambiguous', { talks: ELECD() }));
  // dev-20261130041325-095k (30/11/2026 06:12): his reply button "1. קישור חשמלייה" was refused names_other for the "1."
  check('button "1. קישור חשמלייה": the electricity one goes out', await ok1('1. קישור חשמלייה', '', { talks: [sdraft({ id: 'vid-20261129-cd34', title: ELEC })], body: { id: 'vid-20261129-cd34' } }));
  check('button "1. קישור חשמלייה" with both drafts: the forklift one still refused', await ok1('1. קישור חשמלייה', 'names_other', { talks: ELECD() }));
  check('pure: "2) קישור חשמלייה" = "קישור חשמלייה"', talkStandWhy([msg('m1', '2) קישור חשמלייה', 1e3)], ELEC, [], Date.now(), []).why === '' && talkStandWhy([msg('m1', 'קישור חשמלייה', 1e3)], ELEC, [], Date.now(), []).why === '');
  check('pure: "1. פרסם" is an ask, as "פרסם"', talkPubAskWhy([msg('a', '1. פרסם', 1e3)], TITLE, [], Date.now(), []).why === '');
  // pairs: the leading list number goes ("1. ", "2) ", "\u200f3. "), nothing else does ("10.30", "123.", "1.5")
  for (const t of ['1. פרסם', '2) פרסם', '\u200f3. פרסם']) check('pair: "' + t + '" is an ask', talkPubAskWhy([msg('a', t, 1e3)], TITLE, [], Date.now(), []).why === '');
  for (const t of ['10.30 פרסם', '123. פרסם', '1.5 פרסם']) check('pair: "' + t + '" is not an ask', talkPubAskWhy([msg('a', t, 1e3)], TITLE, [], Date.now(), []).why === 'no_ask');
  check('pure: a number inside the text still counts ("קישור 3 חשמלייה" vs a title without 3)', talkStandWhy([msg('m1', 'קישור 3 חשמלייה', 1e3)], ELEC, [], Date.now(), []).why === 'names_other');
  // dev-20261201075040-wpzn (01/12/2026 09:47): his button "קישור הדרכת בטיחות" came cut to "קישור הדרכת בטיחו" and was refused names_other
  check('button cut "קישור הדרכת בטיחו", one draft: goes out', talkStandWhy([msg('m1', 'קישור הדרכת בטיחו', 1e3)], ELEC, [], Date.now(), []).why === '');
  check('button cut "קישור הדרכת בטיחו", two drafts: ambiguous, not sent', talkStandWhy([msg('m1', 'קישור הדרכת בטיחו', 1e3)], ELEC, [], Date.now(), [TITLE]).why === 'ambiguous');
  check('a cut filler inside the text still counts ("קישור בטיחו חשמלייה")', talkStandWhy([msg('m1', 'קישור בטיחו חשמלייה', 1e3)], ELEC, [], Date.now(), []).why === 'names_other');
  check('a cut word that is not a filler still counts ("קישור הדרכת מלגז" vs electricity)', talkStandWhy([msg('m1', 'קישור הדרכת מלגז', 1e3)], ELEC, [], Date.now(), []).why === 'names_other');
  check('3 letters are not a cut filler ("קישור הדרכת בטי")', talkStandWhy([msg('m1', 'קישור הדרכת בטי', 1e3)], ELEC, [], Date.now(), []).why === 'names_other');
  check('security review: "פרסם הדרכה לעובד" is not a cut filler, still refused', talkPubAskWhy([msg('a', 'פרסם הדרכה לעובד', 1e3)], 'עבודה בגובה', [], Date.now(), []).why === 'names_other');
  check('pair: "קישור הדרכת רענו" (רענון cut) = "קישור הדרכת"', talkStandWhy([msg('m1', 'קישור הדרכת רענו', 1e3)], ELEC, [], Date.now(), []).why === '');
  check('pure: "פרסם בטיחו" = "פרסם"', talkPubAskWhy([msg('a', 'פרסם בטיחו', 1e3)], TITLE, [], Date.now(), []).why === '');
  check('"שלח קישור להדרכה" with one draft waiting: goes out', await ok1('שלח קישור להדרכה', ''));
  for (const t of ['אני אפרסם בעצמי את ההדרכה', 'תראה לי קודם את ההדרכה', 'רק טיוטה של ההדרכה', 'אבדוק את ההדרכה ואחזור אליך', 'תחזיק את ההדרכה', 'תמחק את ההדרכה', 'תוריד את ההדרכה', 'הדרכה אחר כך', 'הדרכה מחר', 'נדבר על ההדרכה', 'training later'])
    check('hold "' + t + '": refused', await ok1(t, 'hold') || await ok1(t, 'not_training') || await ok1(t, 'cancel'));
  for (const t of ['הדרכה 👎', 'הדרכה 🙅', 'הדרכה ✖️', 'ל-א הדרכה', 'ל א הדרכה', 'אל תשלח הדרכה', 'עצור את ההדרכה'])
    check('cancel "' + t + '": refused', await ok1(t, 'cancel'));
  for (const e of ['👎', '🙅', '😡', '❌'])
    check('reaction ' + e + ' after his request: refused', !(await ok1('תכין לי רענון למלגזנים', '', { after: [{ id: 'r1', ts: ago(1e3), event_type: 'owner_react', channel: 'whatsapp', emoji: e }] })));
  check('reaction 👍 after his request: still goes out', await ok1('תכין לי רענון למלגזנים', '', { after: [{ id: 'r1', ts: ago(1e3), event_type: 'owner_react', channel: 'whatsapp', emoji: '👍' }] }));
  check('his request forwarded: refused', await ok1('תכין לי רענון למלגזנים', 'forwarded', { extra: { forwarded: 'true' } }));
  check('an office line newer than his request: refused', await ok1('תכין לי רענון למלגזנים', 'office', { after: [{ id: 'o1', ts: ago(1e3), event_type: 'owner_in', channel: 'office', text: 'הדרכה' }] }));
  check('an office line with an old wa_ts but a new ts: still refused', await ok1('תכין לי רענון למלגזנים', 'office', { after: [{ id: 'o1', ts: ago(1e3), wa_ts: ago(3600e3), event_type: 'owner_in', channel: 'office', text: 'הדרכה' }] }));
  check('not recorded and newer than the record (a manager made it): no_ask', await ok1('תכין לי רענון למלגזנים', 'no_ask', { made: [] }));
  check('edited in the app since (newer ts): no_ask', await ok1('תכין לי רענון למלגזנים', 'no_ask', { talks: [sdraft({ ts: '2026-11-29T20:40:00+00:00' })] }));
  check('a draft made before the record existed (vid-20261129-it72): goes out on his request', await ok1('שלח קישור להדרכה', '', { talks: [sdraft({ ts: '2026-11-29T16:00:00.5+00:00' })], made: [] }));
  check('his own app draft with a training request: still needs his "publish"', await ok1('תכין לי רענון למלגזנים', 'no_ask', { talks: [sdraft({ created_by: 'michael@x' })] }));
  reset({ owner: [msg('m1', 'שלח קישור להדרכה', 60e3)], talks: [sdraft()], made: MADE });
  await call(GOOD); talks[0].s = TALK_DRAFT; talks[0].trainer_signed_at = null; talks[0].trainer_sig_url = null; talks[0].ts = TS;
  r = await call(GOOD);
  check('one message of his = one training', !r.json.ok && r.json.why === 'used' && wrote().length === 1, r.json);
  check('a draft naming another trainer: not signed with his signature', await ok1('תכין לי רענון למלגזנים', 'trainer', { talks: [sdraft({ trainer: 'מדריך חיצוני' })] }));
  console.log('\n10. refutation 2 (29/11/2026): every path it proved');
  const GOV = () => [sdraft(), sdraft({ id: 'vid-20261129-bb22', title: 'עבודה בגובה' })];
  check('one draft waiting, he asks for another training: refused', await ok1('תכין לי הדרכה על עבודה בגובה', 'names_other'));
  check('two drafts, one shared word ("עבודה בחשמל" vs "עבודה בגובה"): refused', await ok1('תכין לי הדרכה על עבודה בחשמל', 'names_other', { talks: GOV(), body: { id: 'vid-20261129-bb22' }, made: [...MADE, rec('vid-20261129-bb22')] }));
  check('his word longer than the title word ("חומרים" vs "חומר נפץ"): refused', await ok1('תכין הדרכה על חומרים מסוכנים', 'names_other', { talks: [sdraft(), sdraft({ id: 'vid-20261129-cc33', title: 'חומר נפץ' })], body: { id: 'vid-20261129-cc33' }, made: [...MADE, rec('vid-20261129-cc33')] }));
  check('"שלח קישור לאחראי חשמל להדרכה עובד חדשה" still opens the electricity one', await ok1('שלח קישור לאחראי חשמל להדרכה עובד חדשה', '', { talks: ELECD(), body: { id: 'vid-20261129-cd34' } }));
  for (const t of ['יש הדרכה למלגזנים?', 'ההדרכה למלגזנים מוכנה?', 'מה עם ההדרכה למלגזנים?'])
    check('a question "' + t + '": refused', await ok1(t, 'question'));
  for (const t of ['דני פספס את ההדרכה למלגזנים', 'ההדרכה למלגזנים של שנה שעברה הייתה חלשה', 'רשמתי את ההדרכה למלגזנים ביומן'])
    check('a remark "' + t + '": refused', !(await ok1(t, '', { quiet: true })));
  check('a file he sent ("📎 הדרכה למלגזנים.pdf"): refused', await ok1('📎 הדרכה למלגזנים.pdf', 'file', { extra: { media_id: 'm123' } }));
  check('a file line with no media id: refused', await ok1('📎 קישור.docx', 'file'));
  for (const t of ['תכין הדרכה למלגזנים ותשלח לי לבדיקה', 'ההדרכה למלגזנים גרועה, תתקן אותה', 'תגנוז את ההדרכה למלגזנים', 'תכין הדרכה למלגזנים ואני אעבור עליה', 'תכין הדרכה למלגזנים עד שאני מאשר', 'תכין הדרכה למלגזנים לשבוע הבא', 'תכין הדרכה למלגזנים לראשון', 'תשלח הדרכה למלגזנים בעוד שעה', 'תחליף את הסרטון בהדרכה למלגזנים'])
    check('hold "' + t + '": refused', !(await ok1(t, '', { quiet: true })));
  for (const t of ['לאאא תשלח הדרכה למלגזנים', 'ל​א תשלח הדרכה למלגזנים', 'ל—א תשלח הדרכה למלגזנים', 'נו באמת, תשלח הדרכה למלגזנים 🤦'])
    check('cancel "' + t + '": refused', await ok1(t, 'cancel'));
  check('pure: legacy only for that evening: an old ts is not', !talkPubStanding(sdraft({ ts: '2020-01-01T00:00:00Z' }), SB, []));
  check('pure: legacy only for that evening: a non-ISO ts is not', !talkPubStanding(sdraft({ ts: 'Sat Nov 28 2026' }), SB, []) && !talkPubStanding(sdraft({ ts: '1' }), SB, []));
  check('pure: legacy only for an id of that day', !talkPubStanding(sdraft({ id: 'mgr1', ts: '2026-11-29T10:00:00+00:00' }), SB, []));
  check('pure: a video path with ../ is not', !talkPubStanding(sdraft({ video_url: SB + '/storage/v1/object/public/incidents-photos/talkvid-../../evil.mp4' }), SB, MADE));
  check('pure: an office reaction after his request ends it', talkStandWhy([msg('m1', 'שלח קישור להדרכה', 60e3), { id: 'r', ts: ago(1e3), event_type: 'owner_react', channel: 'office', emoji: '👍' }], 'x', [], Date.now(), []).why === 'later_message');
  check('pure: forwarded "True" is forwarded', talkStandWhy([msg('m1', 'שלח קישור להדרכה', 60e3, { forwarded: 'True' })], 'x', [], Date.now(), []).why === 'forwarded');
  check('pure: a channel other than whatsapp or chat is refused', talkStandWhy([msg('m1', 'שלח קישור להדרכה', 60e3, { channel: 'Office' })], 'x', [], Date.now(), []).why === 'office');

  // dev-20261201075202-gcsi (01/12/2026): "X" is wholly inside "X - team"; his ask for X picks X, never the other way
  const EL1 = 'בטיחות בחשמל וסיכוני המפעל', EL2 = 'בטיחות בחשמל וסיכוני המפעל - צוות החשמל';
  for (const t of ['קישור חשמל ומפעל', 'שלח קישור להדרכה בטיחות בחשמל וסיכוני המפעל', 'שלח קישור להדרכת החשמל'])
    check('subset: "' + t + '" picks the shorter title', talkStandWhy([msg('m1', t, 1e3)], EL1, [], Date.now(), [EL2]).why === '');
  check('subset: the same ask on the longer one is still ambiguous', talkStandWhy([msg('m1', 'קישור חשמל ומפעל', 1e3)], EL2, [], Date.now(), [EL1]).why === 'ambiguous');
  check('subset: "קישור צוות החשמל" picks the longer one', talkStandWhy([msg('m1', 'קישור צוות החשמל', 1e3)], EL2, [], Date.now(), [EL1]).why === '' && talkStandWhy([msg('m1', 'קישור צוות החשמל', 1e3)], EL1, [], Date.now(), [EL2]).why === 'names_other');
  check('subset: two titles not inside each other stay ambiguous', talkStandWhy([msg('m1', 'קישור חשמל', 1e3)], 'חשמל במחסן', [], Date.now(), ['חשמל בייצור']).why === 'ambiguous');
  check('subset: "שלח קישור להדרכה" (no content word) with both: ambiguous', talkStandWhy([msg('m1', 'שלח קישור להדרכה', 1e3)], EL1, [], Date.now(), [EL2]).why === 'ambiguous');

  console.log('\n10. his tap on "sign and publish?" (01/12/2026, talk_publish_ask -> wa-hook -> talk_publish as wa-hook)');
  {
    const TS = '2026-12-01T09:51:00.000Z';
    const callIn = async (body, internal) => {
      const res = await onRequest({ request: new Request('https://internal/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV, internal });
      return { status: res.status, json: await res.json() };
    };
    const FP = talkPubFp(draft({ ts: TS, dur: 'שעה' }));
    const TAP = { op: 'talk_publish', agent: 'wa-hook', why: 'Michael: publish the forklift training', id: 'vid-20261129-ab12', ts: TS, fp: FP };
    reset({ owner: [], talks: [draft({ ts: TS, dur: 'שעה' })] });
    let r = await call(TAP);
    check('as wa-hook from HTTP (not internal): 403, nothing written', r.status === 403 && !wrote().length, r.json);
    reset({ owner: [], talks: [draft({ ts: TS, dur: 'שעה' })] });
    r = await callIn({ ...TAP, ts: undefined }, true);
    check('internal but no ts: 403', r.status === 403 && !wrote().length, r.json);
    reset({ owner: [], talks: [draft({ ts: TS, dur: 'שעה' })] });
    r = await callIn(TAP, true);
    check('his tap (internal, the same ts), with no message of his: published and signed', r.json.ok === true && wrote().length === 1 && talks[0].s === TALK_PUB, r.json);
    check('the answer carries the workers link and the one-day group link', /^https:/.test(r.json.url || '') && /[?&]g=1/.test(r.json.group_url || ''), r.json);
    check('the audit line says it was his tap', calls.some((c) => c.method === 'POST' && c.url.includes('audit_log') && JSON.parse(c.body).source === 'talk_publish_tap'));
    reset({ owner: [], talks: [draft({ ts: '2026-12-01T10:10:00.000Z', dur: 'שעה' })] });
    r = await callIn(TAP, true);
    check('the draft changed after he was asked (another ts): refused, nothing written', !r.json.ok && r.json.why === 'changed' && !wrote().length, r.json);
    reset({ owner: [], talks: [draft({ ts: TS, dur: 'שעה', subjects: 'נושא אחר' })] });
    r = await callIn(TAP, true);
    check('the content changed with the same ts (no trigger moves ts): refused, nothing written', !r.json.ok && r.json.why === 'changed' && !wrote().length, r.json);
    reset({ owner: [], talks: [draft({ ts: TS, dur: 'שעה', trainer_signed_at: '2026-12-01T09:00:00Z' })] });
    r = await callIn(TAP, true);
    check('already signed: refused, nothing written', !r.json.ok && !wrote().length, r.json);
    // 30/12/2026 (Michael: "I do not want my name to appear on the quality form"): his tap signs the main trainer only
    const QT = { name: 'מדריכה ב', qual: 'מנהלת איכות', sig_url: null, at: null };
    const J = (o) => draft({ ts: TS, dur: 'שעה', title: 'ניסיון - הדרכה שנתית משותפת', subjects: 'כיבוי אש\nאיכות סביבה\nאלרגנים', qa_tr: QT, ...o });
    const go = async (o) => { reset({ owner: [], talks: [J(o)] }); return (await callIn({ ...TAP, fp: talkPubFp(talks[0]) }, true)).json; };
    r = await go();
    check('a joint training that names its quality trainer: published before she signed, and nothing of his is written on her form', r.ok && talks[0].s === TALK_PUB && !!talks[0].trainer_sig_url && JSON.stringify(talks[0].qa_tr) === JSON.stringify(QT) && !wrote().some((c) => /qa_tr/.test(String(c.body))), [r, talks[0].qa_tr]);
    for (const q of [null, { name: '', qual: 'x' }, { name: 'מדריכה ב', qual: '' }]) { r = await go({ qa_tr: q }); check('no name or qualification of the quality trainer: refused, also in a trial', !r.ok && /quality trainer/.test(r.error) && !wrote().length, r); }
    const askT = talkPubAskText(J(), { trainer: OWNER }, 'k');
    check('the question says what his tap signs, and that the quality form is hers and still empty', askT.includes('החתימה שלך: רק על בטיחות ואיכות סביבה. טופס האיכות על שם מדריכה ב') && /ריק עד/.test(askT) && /וכבר חתום/.test(talkPubAskText(J({ qa_tr: { ...QT, sig_url: 'u', at: 'z', subj: 'אלרגנים' } }), { trainer: OWNER }, 'k')) && !/טופס האיכות/.test(talkPubAskText(draft(), { trainer: OWNER }, 'k')), askT);
    check('the quality trainer changed between the question and the tap: the draft changed', talkPubFp(J()) !== talkPubFp(J({ qa_tr: { ...QT, name: 'אחר' } })));
    check('the note on an outside trainer is in the question, and a change of it is a changed draft', talkPubAskText(J({ trainer_note: 'גם מדריך חיצוני' }), { trainer: OWNER }, 'k').includes('הערה בטופס: גם מדריך חיצוני') && talkPubFp(J()) !== talkPubFp(J({ trainer_note: 'x' })));
    const sl = async (o) => { reset({ owner: [], talks: [J(o)] }); return (await call({ op: 'talk_sign_link', agent: 'claude-code', id: TAP.id })).json; };
    r = await sl(); check('talk_sign_link gives her personal link, also for a draft, and not the workers\' link yet', r.ok && /\/api\/talk\?q=/.test(r.qa_url || '') && r.quality_signed === false && !r.worker_url, r);
    r = await sl({ qa_tr: { ...QT, sig_url: 'u', at: 'z', subj: 'אלרגנים' } }); check('...and none after she signed', r.ok && r.qa_url === null && r.quality_signed === true, r);
  }

  console.log('\n10d. his tap through wa-hook and the real talk_publish, with the answer cut after the write (security review 24/12/2026)');
  {
    const TS = '2026-12-01T09:51:00.000Z', K = 'ab12cd34', real = globalThis.fetch;
    // the ask row, kept apart from the one state of this file, with the version check
    let row, cut = false;
    globalThis.fetch = async (url, opt = {}) => {
      const m = opt.method || 'GET', js = (x) => new Response(JSON.stringify(x), { status: 200 });
      if (String(url).includes('server_state') && String(url).includes('eq.talk_pub_ask')) { if (m === 'GET') return js([row]); row = JSON.parse(opt.body); return js([row]); }
      const r = await real(url, opt);
      if (cut && m === 'PATCH' && String(url).includes('toolbox_talks')) throw new Error('The operation was aborted due to timeout');
      return r;
    };
    const begin = (o) => { reset({ owner: [], talks: [draft({ ts: TS, dur: 'שעה' })] }); row = { value: JSON.stringify({ k: K, id: talks[0].id, ts: TS, fp: talkPubFp(talks[0]), why: 'Michael: publish', at: new Date().toISOString() }), updated_at: 't0' }; cut = !!(o && o.cut); if (o && o.sig) sigStatus = o.sig; };
    begin({ cut: true }); let a = await fastTalkPub(ENV, { id: K, yes: true });
    check('written and then cut: he is told it is published, one write, nothing waits', talks[0].s === TALK_PUB && a === TALK_PUB_ALREADY && wrote().length === 1 && row.value === 'null', { a, row });
    begin({ sig: 503 }); a = await fastTalkPub(ENV, { id: K, yes: true });
    const kept = JSON.parse(row.value); sigStatus = 200; const b = await fastTalkPub(ENV, { id: K, yes: true });
    check('the signature could not be read: kept; the second tap publishes once, not refused as used', a && a.ref === 'talkpub:' + K && kept.k === K && !kept.busy && typeof b === 'string' && b.includes('https:') && talks[0].s === TALK_PUB && wrote().length === 1, { a, b });
    begin(); state = JSON.stringify([{ ask: 'tap:' + talks[0].id + ':' + TS, id: talks[0].id, at: new Date().toISOString() }]);
    a = await fastTalkPub(ENV, { id: K, yes: true }); const c = await fastTalkPub(ENV, { id: K, yes: true });
    check('a run that marked the tap and died before the signature: kept, and the next tap publishes', a && a.ref === 'talkpub:' + K && typeof c === 'string' && c.includes('https:') && talks[0].s === TALK_PUB && wrote().length === 1, { a, c });
    globalThis.fetch = real;
  }

  console.log('\n10b. a question asked at night waits for the morning tap, and is not asked twice in 30 minutes (24/12/2026)');
  {
    const now = Date.parse('2026-12-24T00:00:00Z'), row = draft({}), fp = talkPubFp(row), v = (min, o) => JSON.stringify({ k: 'ab12cd34', id: row.id, fp, at: new Date(now - min * 60000).toISOString(), ...o });
    check('a question of 22:00 still holds at 07:00', TALK_PUB_ASK_MS >= 9 * 3600e3 && TALK_PUB_ASK_MS <= 12 * 3600e3);
    check('the same draft, asked 5 minutes ago: waiting', talkPubWaiting(v(5), row.id, fp, now) === true);
    check('31 minutes ago, another training, a changed draft, no question, broken: asked', [talkPubWaiting(v(31), row.id, fp, now), talkPubWaiting(v(5, { id: 'x' }), row.id, fp, now), talkPubWaiting(v(5, { fp: 'y' }), row.id, fp, now), talkPubWaiting(null, row.id, fp, now), talkPubWaiting('{', row.id, fp, now)].every((x) => x === false));
  }

  console.log('\n10c. talk_close: only on his own words, never early without asking (24/12/2026)');
  {
    const F = { id: 'vid-20261223-id5b', kind: 'annual', d: '2026-12-23', s: TALK_PUB, video_url: 'v', title: 'נהיגה בטוחה במלגזה - הדרכה שנתית לשנת 2099', closed_at: null, form_at: null };
    const go = async (text, o, row) => { reset({ owner: text ? [{ ts: new Date().toISOString(), text }] : [], talks: [{ ...F, d: '2098-12-23', ...row }] }); return call({ op: 'talk_close', agent: 'routine-wa-assistant', why: 'מיכאל: תסגור', id: F.id, ...o }); };
    const wr = () => calls.some((c) => c.method === 'PATCH');
    let r = await go(null); check('no message of his: refused, nothing written', !r.json.ok && /no message/.test(r.json.error) && !wr(), r.json);
    r = await go('תסגור את המלגזה', { agent: 'claude-code' }); check('another agent: refused', r.status === 400 && !wr(), r.json);
    r = await go('תסגור את המלגזה', { id: 'x,closed_at.is.null)' }); check('a hostile id: refused before any read', r.status === 400 && !calls.some((c) => c.url.includes('toolbox_talks')), r.json);
    r = await go('תסגור את המלגזה'); check('a training for a later year: asks first, nothing written', r.json.early === true && !wr(), r.json);
    r = await go('תסגור את המלגזה', { early_ok: true }); check('his yes to an early close: goes on to the close', wr() && !r.json.early, r.json);
  }

  console.log('\n11. talk_publish_ask: only the question goes out, nothing is signed');
  {
    reset({ owner: [], talks: [draft({ ts: '2026-12-01T09:51:00.000Z', dur: 'שעה' })] });
    const r = await call({ op: 'talk_publish_ask', agent: 'claude-code', why: 'מיכאל: פרסם את המלגזות', id: 'vid-20261129-ab12' });
    check('nothing written to the training', !wrote().length, r.json);
    check('no signature copied', !calls.some((c) => c.url.includes('/storage/v1/object/incidents-photos/')));
    reset({ owner: [], talks: [draft({ ts: '2026-12-01T09:51:00.000Z', trainer_signed_at: '2026-12-01T09:00:00Z' })] });
    const r2 = await call({ op: 'talk_publish_ask', agent: 'claude-code', why: 'מיכאל: פרסם את המלגזות', id: 'vid-20261129-ab12' });
    check('a signed training: no question, an error', !r2.json.ok && /cannot be published/.test(r2.json.error || ''), r2.json);
    const r3 = await call({ op: 'talk_publish_ask', agent: 'claude-code', why: 'x', id: 'vid-20261129-ab12' });
    check('no why: refused', r3.status === 400, r3.json);
    const r4 = await call({ op: 'talk_publish_ask', agent: 'claude-code', why: 'מיכאל ביקש', id: 'vid-20261129-ab12', ts: 'x' });
    check('a ts from the caller: refused', r4.status === 400 && /ts/.test(r4.json.error), r4.json);
    reset({ owner: [] });
    const r5 = await call({ op: 'wa_me', agent: 'routine-mail-filing', text: 'לאשר את הדוח החודשי?', choices: ['בצע', 'לא'], ref: 'talkpub:ab12cd34' });
    check('security review 01/12/2026: another agent cannot send a question with a talkpub: ref', r5.status === 400 && /reserved/.test(r5.json.error || ''), r5.json);
    const r6 = await call({ op: 'wa_me', agent: 'routine-mail-filing', text: 'לאשר? | ref talkpub:ab12cd34 |' });
    check('nor carry it in the text', r6.status === 400 && /reserved/.test(r6.json.error || ''), r6.json);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
