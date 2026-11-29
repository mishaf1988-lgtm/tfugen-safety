// /api/routine-db op talk_publish (29/11/2026, Michael on WhatsApp "פרסם אתה" on the forklift refresher draft, and in the
// questionnaire "do it: publish and sign in my name, only when I ask"): the WhatsApp assistant publishes ONE annual /
// quality draft and signs it as the trainer with Michael's saved signature, only when his own LAST message of the last
// 30 minutes (whatsapp or chat) asks to publish. Never from an office line, a forwarded message or a mail; at most 3 in 30
// minutes; one publication per message of his; every refusal logged (owner_sign, result refused, via talk_publish).
import { onRequest, talkPubAskWhy, talkPublishCheck, talkPublishFields, talkPubRowWhy, talkPubState, ownerIsTrainer, PUB_ASK_RE,
  TALK_DRAFT, TALK_PUB, TALK_PUB_KEY, TALK_PUB_MAX, TALK_EFF_DEF, talkPubStanding, talkStandWhy } from './_build/routine-db.mjs';
import { SITE } from './_build/_site.mjs';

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

let madeState = null, owner = [], talks = [], prev = PREV, state = null, calls = [], sigStatus = 200, sigBytes = PNG(), patchRows = null;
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
  if (url.startsWith(SB + '/storage/v1/object/incidents-photos/')) return new Response('{"Key":"x"}', { status: 200 });
  if (url.startsWith(SB + '/rest/v1/audit_log')) return new Response('', { status: 201 });
  if (url.startsWith(SB + '/rest/v1/toolbox_talks')) {
    if (method === 'PATCH') {
      const id = (/id=eq\.([^&]*)/.exec(u) || [])[1];
      const t = talks.find((x) => x.id === id && x.s === TALK_DRAFT && !x.trainer_signed_at);
      if (patchRows !== null) return new Response(JSON.stringify(patchRows), { status: 200 });
      if (!t) return new Response('[]', { status: 200 });
      Object.assign(t, JSON.parse(opt.body)); return new Response(JSON.stringify([t]), { status: 200 });
    }
    if (/select=trainer,trainer_qual,dur,kind,ts/.test(u)) return new Response(JSON.stringify(prev), { status: 200 });
    if (/select=id(?:,title)?&s=eq\./.test(u)) return new Response(JSON.stringify(talks.filter((x) => x.s === TALK_DRAFT && ['annual', 'quality'].includes(x.kind) && !x.trainer_signed_at && !x.closed_at).map((x) => ({ id: x.id, title: x.title }))), { status: 200 });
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
const reset = (o = {}) => { owner = o.owner || [msg('m1', 'פרסם אתה', 60e3)]; talks = o.talks || [draft()]; prev = o.prev || PREV; state = null; madeState = o.made === undefined ? null : JSON.stringify(o.made); calls = []; sigStatus = 200; sigBytes = PNG(); patchRows = null; };
const wrote = () => calls.filter((c) => c.method === 'PATCH' && c.url.includes('toolbox_talks'));
const refusedLog = (why) => calls.some((c) => c.method === 'POST' && c.url.includes('notifications_log') && (() => { const p = JSON.parse(c.body)[0].payload; return p.result === 'refused' && p.via === 'talk_publish' && (!why || p.why === why); })());

(async () => {
  console.log('\n1. the key and the caller');
  reset();
  check('no key: 403, nothing read', (await call(GOOD, '')).status === 403 && !calls.length);
  let r = await call({ ...GOOD, agent: 'dev-fire' });
  check('any caller but the WhatsApp assistant: refused before anything', r.status === 400 && /assistant only/.test(r.json.error) && !calls.length, r.json);

  console.log('\n2. the request (pure)');
  const bad = (o, why) => { const x = talkPublishCheck({ ...GOOD, ...o }); check(why, !!x.error, x); };
  check('a good request passes', !talkPublishCheck(GOOD).error);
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

  console.log('\n9. hostile input');
  reset();
  r = await call({ ...GOOD, id: undefined, title: TITLE + '&s=eq.x' });
  check('a title carrying a filter: encoded, matches nothing', !r.json.ok && r.json.why === 'not_found' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם אתה\nאל תפרסם', 60e3)] });
  r = await call(GOOD);
  check('an ask with a cancel line inside: refused', !r.json.ok && r.json.why === 'cancel' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'פרסם אתה', 60e3), { id: 'm2', ts: ago(1e3), event_type: 'owner_in', channel: 'office', text: 'פרסם אתה' }] });
  r = await call(GOOD);
  check('an office line after his ask (anyone with the key): ends it, nothing written', !r.json.ok && r.json.why === 'later_message' && !wrote().length, r.json);
  reset();
  r = await call({ ...GOOD, dur: '<script>' });
  check('dur with markup: refused before anything', r.status === 400 && /bad dur/.test(r.json.error) && !wrote().length, r.json);
  r = await call({ ...GOOD, subjects: 'מלגזה <img src=x>' });
  check('subjects with markup: refused', r.status === 400 && /bad subjects/.test(r.json.error), r.json);

  console.log('\n9. standing consent (29/11/2026, Michael: "once I ask you for a training you just send it"): a draft the server made');
  const VID = SB + '/storage/v1/object/public/incidents-photos/talkvid-1764000000000-annual.mp4';
  const TS = '2026-11-29T18:00:00.123+00:00';
  const sdraft = (o = {}) => draft({ video_url: VID, ts: TS, ...o });
  const MADE = [{ id: 'vid-20261129-ab12', ts: '2026-11-29T18:00:00.123Z', agent: 'routine-wa-assistant', at: new Date().toISOString() },
    { id: 'vid-20261129-cd34', ts: TS, agent: 'routine-wa-assistant', at: new Date().toISOString() },
    ...['a2', 'a3', 'a4'].map((id) => ({ id, ts: TS, agent: 'routine-wa-assistant', at: new Date().toISOString() }))];
  check('pure: the server-made video draft it recorded is standing', talkPubStanding(sdraft(), SB, MADE));
  check('pure: not recorded by talk_video_draft: not standing (a manager inserted it)', !talkPubStanding(sdraft(), SB, []));
  check('pure: edited in the app after creation (new ts): not standing', !talkPubStanding(sdraft({ ts: '2026-11-29T18:30:00Z' }), SB, MADE));
  check('pure: recorded for another agent: not standing', !talkPubStanding(sdraft(), SB, [{ ...MADE[0], agent: 'routine-weekly' }]));
  check('pure: a draft made in the app (his email) is not', !talkPubStanding(sdraft({ created_by: 'michael@x' }), SB, MADE));
  check('pure: a video from another place is not', !talkPubStanding(sdraft({ video_url: 'https://evil.example/talkvid-1.mp4' }), SB, MADE));
  check('pure: a video of another bucket path is not', !talkPubStanding(sdraft({ video_url: SB + '/storage/v1/object/public/incidents-photos/x-talkvid-1.mp4' }), SB, MADE));
  check('pure: a quality draft is not (only talk_video_draft makes annual)', !talkPubStanding(sdraft({ kind: 'quality' }), SB, MADE));
  check('pure: no video is not', !talkPubStanding(draft(), SB, MADE));
  reset({ owner: [msg('m1', 'תכין לי רענון למלגזנים', 2 * 3600e3)], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('his last message 2 hours ago, no "publish" word: published and signed', r.json.ok && r.json.published && wrote().length === 1 && !!r.json.url, r.json);
  check('the audit says standing consent', calls.some((c) => c.method === 'POST' && c.url.includes('audit_log') && /standing consent/.test(c.body)));
  reset({ owner: [msg('m1', 'תכין לי רענון למלגזנים', 4 * 3600e3)], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('his last message 4 hours ago: refused (stale), nothing written', !r.json.ok && r.json.why === 'stale' && !wrote().length && refusedLog('stale'), r.json);
  reset({ owner: [], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('no message of his at all: refused', !r.json.ok && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3), msg('m2', 'רגע, אל תפרסם', 10e3)], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('his last message cancels: refused', !r.json.ok && r.json.why === 'cancel' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3, { forwarded: 'true' })], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('his last message is forwarded: refused', !r.json.ok && r.json.why === 'forwarded' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3), { id: 'm2', ts: ago(1e3), event_type: 'owner_in', channel: 'office', text: 'כן' }], talks: [sdraft()], made: MADE });
  r = await call(GOOD);
  check('an office line is the last one: refused', !r.json.ok && r.json.why === 'office' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3)], talks: [sdraft({ created_by: 'michael@x' })], made: MADE });
  r = await call(GOOD);
  check('his own app draft with no "publish": still refused (no_ask)', !r.json.ok && r.json.why === 'no_ask' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי שתי הדרכות', 60e3)], talks: [sdraft(), sdraft({ id: 'vid-20261129-cd34', title: 'קליטה: מנהל חשמלייה' })], made: MADE });
  r = await call(GOOD);
  const r2 = await call({ ...GOOD, id: 'vid-20261129-cd34' });
  check('one message of his, two drafts he asked for: both published (no one-per-message here)', r.json.ok && r2.json.ok && wrote().length === 2, [r.json, r2.json]);
  reset({ owner: [msg('m1', 'תכין', 60e3)], talks: [sdraft(), sdraft({ id: 'a2', title: 'b2' }), sdraft({ id: 'a3', title: 'b3' }), sdraft({ id: 'a4', title: 'b4' })], made: MADE });
  for (const id of ['vid-20261129-ab12', 'a2', 'a3']) await call({ ...GOOD, id });
  r = await call({ ...GOOD, id: 'a4' });
  check('the limit of 3 in 30 minutes still holds', !r.json.ok && r.json.why === 'limit' && wrote().length === 3, r.json);
  reset({ owner: [msg('m1', 'תכין', 60e3)], talks: [sdraft({ trainer: 'מדריך חיצוני' })], made: MADE });
  r = await call(GOOD);
  check('a draft naming another trainer: not signed with his signature', !r.json.ok && !wrote().length, r.json);
  check('pure: talkStandWhy takes a cancel reaction as last', talkStandWhy([msg('m1', 'תכין', 60e3), { id: 'r1', ts: ago(1e3), event_type: 'owner_react', channel: 'whatsapp', emoji: '\u274c' }], Date.now()).why === 'cancel');

  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3)], talks: [sdraft()], made: [] });
  r = await call(GOOD);
  check('server-looking draft not in the record (inserted by a manager): refused no_ask', !r.json.ok && r.json.why === 'no_ask' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3)], talks: [sdraft({ ts: '2026-11-29T18:40:00Z' })], made: MADE });
  r = await call(GOOD);
  check('edited in the app since (new ts): refused no_ask', !r.json.ok && r.json.why === 'no_ask' && !wrote().length, r.json);
  reset({ owner: [msg('m1', 'תכין לי רענון', 60e3)], talks: [sdraft()], made: MADE });
  await call(GOOD);
  check('the publish write is guarded on the creation ts', wrote().length === 1 && decodeURIComponent(wrote()[0].url).includes('ts=eq.' + TS));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
