// thz_photo_add (01/01/2027): a photo Michael sent from the field becomes one tour finding with that photo, only after his
// "do it", only a photo of his own from the last days, once per photo. A refusal writes nothing.
import { onRequest, thzPhotoRow } from './_build/routine-db.mjs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SB = 'https://znhjtpcltrxxyfjczgvw.supabase.co';
const ENV = { ROUTINE_KEY: 'k-123', SUPABASE_SERVICE_ROLE_KEY: 'srv', META_ACCESS_TOKEN: 't' };
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]), PDF = new TextEncoder().encode('%PDF-1.4 x');
const DO = '\u05d1\u05e6\u05e2';
let state = {}, ownerIn = [], mine = [], rows = [], uploads = [], file = JPG, mime = 'image/jpeg', upStatus = 200, seq = 0;
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
globalThis.fetch = async (u, opt = {}) => {
  const url = String(u), method = opt.method || 'GET';
  if (url.startsWith('https://graph.facebook.com/')) return json({ url: 'https://lookaside.fbsbx.com/m', mime_type: mime, file_size: file.length });
  if (url.startsWith('https://lookaside.fbsbx.com/')) return new Response(file, { status: 200 });
  if (url.startsWith(SB + '/storage/v1/object/incidents-photos/')) { uploads.push({ url, type: (opt.headers || {})['Content-Type'] }); return new Response('{}', { status: upStatus }); }
  if (url.startsWith(SB + '/rest/v1/notifications_log')) {
    if (url.includes('payload->>media_id=eq.')) return json(mine.filter((m) => url.includes('media_id=eq.' + m.id + '&')));
    return json(url.includes('event_type=eq.owner_in') ? ownerIn : []);
  }
  if (url.startsWith(SB + '/rest/v1/server_state')) {
    if (method === 'GET') { const k = decodeURIComponent((/key=eq\.([^&]*)/.exec(url) || [])[1] || ''); return json(k in state ? [{ key: k, value: state[k].v, updated_at: state[k].at }] : []); }
    const b = JSON.parse(opt.body);
    if (method === 'PATCH') { const k = decodeURIComponent(/key=eq\.([^&]*)/.exec(url)[1]); state[k] = { v: b.value, at: b.updated_at }; return json([{ key: k, value: b.value }]); }
    const out = []; for (const r of Array.isArray(b) ? b : [b]) { state[r.key] = { v: r.value, at: r.updated_at }; out.push(r); } return json(out, 201);
  }
  if (url.startsWith(SB + '/rest/v1/tour_hazards')) {
    if (method === 'POST') { const r = JSON.parse(opt.body); rows.push(r); return json([r], 201); }
    const ref = /src_ref=eq\.([^&]*)/.exec(url);
    if (ref) return json(rows.filter((r) => r.src_ref === decodeURIComponent(ref[1])));
    return json(rows.map((r) => ({ n: r.n })).sort((a, b) => b.n - a.n).slice(0, 1));
  }
  return json([]);
};
const call = async (body) => { const r = await onRequest({ request: new Request('https://x/api/routine-db', { method: 'POST', headers: { 'x-routine-key': 'k-123', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: ENV }); return { status: r.status, json: await r.json() }; };
const BODY = { op: 'thz_photo_add', agent: 'routine-wa-assistant', why: 'Michael sent a photo of a hazard', approved: DO, media_id: '123456789',
  dept: '', descr: '\u05db\u05d1\u05dc \u05d7\u05e9\u05de\u05dc \u05d7\u05e9\u05d5\u05e3 \u05dc\u05d9\u05d3 \u05de\u05db\u05d5\u05e0\u05d4', action: '\u05dc\u05d4\u05d7\u05dc\u05d9\u05e3 \u05d0\u05ea \u05d4\u05db\u05d1\u05dc', sev: '\u05d2\u05d1\u05d5\u05d4\u05d4' };
const approve = () => { ownerIn = [{ ts: new Date(Date.now() - 1000 + (++seq)).toISOString(), channel: 'whatsapp', ctx: null, choice: null, text: DO, title: null, voice: null, forwarded: null, media_id: null }]; };
const fresh = () => { state = {}; rows = [{ n: 40, src_ref: 'x' }]; uploads = []; file = JPG; mime = 'image/jpeg'; upStatus = 200; mine = [{ id: '123456789', ts: new Date(Date.now() - 60000).toISOString() }]; approve(); };

const { SITE } = await import('./_build/_shared.mjs');
BODY.dept = SITE.depts[0];
const T = '2027-01-01';
check('pure: a good body makes one open finding with no src, the due day by the severity', (() => { const c = thzPhotoRow(BODY, T, 'abcd1234', SITE.depts); return c.row && c.row.src === null && c.row.src_ref === 'photo|123456789' && c.row.due === '2027-01-04' && c.row.tour_no === null; })());
for (const [label, patch] of [['no "do it"', { approved: 'ok' }], ['an unknown department', { dept: 'zzz' }], ['a chat line id', { media_id: 'chabc123456' }], ['a field not in the list', { photo_url: 'https://evil.example/a.jpg' }], ['a training', { action: '\u05d4\u05d3\u05e8\u05db\u05d4 \u05dc\u05e2\u05d5\u05d1\u05d3\u05d9\u05dd' }], ['hidden characters', { descr: 'abcdefghij\u202e' }]]) check('pure: refused, ' + label, !!thzPhotoRow(Object.assign({}, BODY, patch), T, 'abcd1234', SITE.depts).error);

// the media id pattern on real shapes: WhatsApp ids pass; a chat line id, a path and a short number do not
const idOk = (id) => !thzPhotoRow(Object.assign({}, BODY, { media_id: id }), T, 'abcd1234', SITE.depts).error;
check('media_id: three WhatsApp ids pass', ['12345', '123456789012345', '987654321098765432'].every(idOk));
check('media_id: a chat line, a path and a short number are refused', !['chabc123456', '123456/../x', '1234'].some(idOk));

fresh();
let x = await call(BODY);
const r = rows[1];
check('added: number 41, the photo stored and linked', x.json.ok && rows.length === 2 && r.n === 41 && uploads.length === 1 && /\/storage\/v1\/object\/public\/incidents-photos\/thz-[0-9a-f]{8}-\d+\.jpg$/.test(r.photo_url) && uploads[0].type === 'image/jpeg', { x: x.json, r });
approve(); x = await call(BODY);
check('the same photo again = dup, no second row or upload', x.json.ok && x.json.dup && rows.length === 2 && uploads.length === 1, x.json);
fresh(); ownerIn = []; x = await call(BODY);
check('no real "do it" of his = refused, nothing stored', !x.json.ok && rows.length === 1 && !uploads.length, x.json);
fresh(); mine = []; x = await call(BODY);
check('a media id that is not a photo of his = refused', !x.json.ok && /not a photo Michael sent/.test(x.json.error) && rows.length === 1 && !uploads.length, x.json);
fresh(); file = PDF; mime = 'application/pdf'; x = await call(BODY);
check('a PDF is not attached', !x.json.ok && rows.length === 1 && !uploads.length, x.json);
fresh(); file = PDF; x = await call(BODY);
check('a PDF that calls itself a picture is not attached either', !x.json.ok && rows.length === 1 && !uploads.length, x.json);
fresh(); upStatus = 500; x = await call(BODY);
check('the photo not saved = no finding', !x.json.ok && rows.length === 1, x.json);
fresh(); await call(BODY); mine.push({ id: '999999999', ts: new Date(Date.now() - 60000).toISOString() }); x = await call(Object.assign({}, BODY, { media_id: '999999999' }));
check('one "do it" opens one finding only', !x.json.ok && rows.length === 2, x.json);
fresh(); mine = [{ id: '123456789', ts: new Date(Date.now() + 60000).toISOString() }]; x = await call(BODY);
check('a "do it" written before the photo arrived opens nothing', !x.json.ok && rows.length === 1 && !uploads.length, x.json);
fresh(); mine[0].forwarded = 'true'; mine[0].ts = new Date(Date.now() - 60000).toISOString(); x = await call(BODY);
check('a forwarded photo is marked on the finding', x.json.ok && rows[1].notes.includes('\u05de\u05d5\u05e2\u05d1\u05e8\u05ea'), x.json);
fresh(); upStatus = 500; await call(BODY); upStatus = 200; approve(); x = await call(BODY);
check('after a failed upload the next "do it" works at once', x.json.ok && rows.length === 2, x.json);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
