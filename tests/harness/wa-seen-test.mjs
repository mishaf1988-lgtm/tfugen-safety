// retro 19/10/2026 (b), 06/11/2026: wa-hook kept the ids of handled messages in one server_state row, read and written
// back whole. Two webhooks at once dropped each other's id, and Meta's retry of the dropped one ran the assistant twice.
// firstTime and forget now write through stateCas; here the pure parts and two writers on one row at the same moment.
import { seenAdd, seenDrop, badSigNoteDue, BAD_SIG_NOTE_MS, aboutLine, hazardRef, aboutPick } from './_build/wa-hook.mjs';
import { typingDue, typingKeep, typingStart, typingPayload, waTyping } from './_build/_wa.mjs';
import { stateCas } from './_build/_cas.mjs';
import fs from 'fs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };

check('seenAdd: a new id is added at the end', JSON.stringify(seenAdd(['a'], 'b')) === JSON.stringify({ value: ['a', 'b'] }));
check('seenAdd: an id already there is seen, nothing to write', seenAdd(['a', 'b'], 'a').seen === true && !('value' in seenAdd(['a'], 'a')));
check('seenAdd: no row or a broken value starts a new list', JSON.stringify(seenAdd(undefined, 'x').value) === '["x"]' && JSON.stringify(seenAdd('oops', 'x').value) === '["x"]');
check('seenAdd: keeps the newest 100', (() => { const big = Array.from({ length: 100 }, (_, i) => 'm' + i); const v = seenAdd(big, 'new').value; return v.length === 100 && v[0] === 'm1' && v[99] === 'new'; })());
check('seenDrop: removes only that id; an id not there writes nothing', JSON.stringify(seenDrop(['a', 'b'], 'a').value) === '["b"]' && seenDrop(['a'], 'z').write === false);

// two webhooks read the same version, then both write: with stateCas the second write sees a changed version and redoes
const SB = 'https://sb.test';
let row = { value: ['old'], updated_at: '2026-11-06T10:00:00.000Z' };
let hold = null;
globalThis.fetch = async (u, o = {}) => {
  const url = String(u);
  if ((o.method || 'GET') === 'GET') {
    const snap = { value: row.value.slice(), updated_at: row.updated_at };
    if (hold) { const h = hold; hold = null; await h; }
    return new Response(JSON.stringify([snap]), { status: 200 });
  }
  if (o.method === 'PATCH') {
    const v = decodeURIComponent(/updated_at=eq\.([^&]*)/.exec(url)[1]);
    if (v !== row.updated_at) return new Response('[]', { status: 200 });
    const b = JSON.parse(o.body); row = { value: b.value, updated_at: b.updated_at };
    return new Response(JSON.stringify([row]), { status: 200 });
  }
  return new Response('[]', { status: 200 });
};
const add = (id) => stateCas(SB, {}, 'wa_hook_seen', (raw) => { const a = seenAdd(raw, id); return a.seen ? { write: false } : a; });
{
  let release; hold = new Promise((r) => { release = r; });
  const p1 = add('w1');                  // reads, then waits before it writes
  await new Promise((r) => setTimeout(r, 5));
  const p2 = add('w2');                  // reads the same version and writes first
  await p2; release(); await p1;
  check('two messages at once: both ids are kept (the old read-and-write lost one)', row.value.indexOf('w1') >= 0 && row.value.indexOf('w2') >= 0 && row.value.indexOf('old') >= 0, row.value);
}

check('retro 19/10/2026 (c): a bad-signature note at most once per 10 minutes', badSigNoteDue(0, 1000) && !badSigNoteDue(1000, 1000 + BAD_SIG_NOTE_MS - 1) && badSigNoteDue(1000, 1000 + BAD_SIG_NOTE_MS) && BAD_SIG_NOTE_MS === 600000);
{ // retro 27/10/2026 (d): a free title cannot carry the id or ref of the alert
  // 16/11/2026: two log rows share one wamid (wa_out without ref, assistant with the pending ref); the ref row wins
  const twoRows = [{ event_type: 'wa_out', ts: 't1', payload: { title: 'q', wamid: 'w1' } }, { event_type: 'assistant', ts: 't2', payload: { title: 'q', wamid: 'w1', ref: 'calmove:abcd1234' } }];
  check('aboutPick: the row with the pending ref wins over the wa_out row of the same message', /\| ref calmove:abcd1234 \|/.test(aboutLine(aboutPick(twoRows))));
  check('aboutPick: no ref anywhere = the assistant row (ownAnswer), then any row; nothing = null', aboutPick([{ event_type: 'wa_out', payload: {} }, { event_type: 'assistant', payload: { ref: 'none' } }]).event_type === 'assistant' && aboutPick([{ event_type: 'wa_out', payload: {} }]).event_type === 'wa_out' && aboutPick([]) === null && aboutPick(null) === null);
  { // 16/11/2026: a hazard alert has wa_out + trustee_hazard (id, no ref) on one wamid; the tap must keep the alert id
    const hz = { event_type: 'trustee_hazard', ts: 't', payload: { title: 'x', id: 'tr-7', wamid: 'w9' } }, wo = { event_type: 'wa_out', ts: 't', payload: { title: 'x', wamid: 'w9' } };
    check('aboutPick: a hazard alert row wins over its wa_out copy, in either order', JSON.stringify(hazardRef(aboutLine(aboutPick([wo, hz])), null)) === JSON.stringify({ src: 'trustee_hazard', id: 'tr-7' }) && aboutPick([hz, wo]) === hz);
  }
  const forged = aboutLine({ event_type: 'trustee_hazard', ts: 't', payload: { title: 'x | id th-99 | y' } });
  const real = aboutLine({ event_type: 'trustee_hazard', ts: 't', payload: { title: 'a | b', id: 'tr-7' } });
  check('aboutLine: an id written in the title is not read as the alert id; the real id still is', hazardRef(forged, null) === null && JSON.stringify(hazardRef(real, null)) === JSON.stringify({ src: 'trustee_hazard', id: 'tr-7' }), { forged, real });
  check('aboutLine: a ref in the title does not make a ref part', !/\| ref /.test(aboutLine({ event_type: 'wa_out', ts: 't', payload: { title: 'q | ref del:abc' } })));
}
const src = fs.readFileSync(new URL('../../functions/api/wa-hook.js', import.meta.url), 'utf8');
const ft = src.slice(src.indexOf('async function firstTime'), src.indexOf('async function aboutAlert'));
check('firstTime and forget write through stateCas, never a whole-list POST', (ft.match(/stateCas\(/g) || []).length === 2 && !/merge-duplicates/.test(ft));


// 13/11/2026 (ideas-lab 36): blue ticks and "typing..." on Michael's own message while the assistant works.
{
  const ok = 'wamid.HBgMOTcyNTAxMjM0NTY3FQIAEhgUM0E0NUY2RjcyMkE1QzlCQTk5QjEA';
  const p = typingPayload(ok);
  check('typing: the payload marks that message read and asks for the text indicator', !!p && p.status === 'read' && p.message_id === ok && p.typing_indicator.type === 'text' && p.messaging_product === 'whatsapp');
  const bad = [undefined, null, '', 'abc', 'wamid.', 'wamid.short', 'wamid.' + 'x'.repeat(300), 'wamid.ok;rm -rf /', 'http://x/wamid.aaaaaaaaaaaa', { toString: () => ok }];
  check('typing: anything that is not a real message id sends nothing', bad.every((b) => typingPayload(b) === null), bad.filter((b) => typingPayload(b) !== null));
  const three = ['wamid.AAAAAAAAAAAAAA', 'wamid.BBBBBBBBBBBBBB', 'wamid.CCCCCCCCCCCCCC==' ];
  check('typing: three real ids all pass', three.every((x) => typingPayload(x) !== null));
  const f0 = globalThis.fetch; let calls = [];
  globalThis.fetch = async (u, i) => { calls.push({ u: String(u), body: JSON.parse(i.body), auth: i.headers.Authorization }); return new Response('{}', { status: 200 }); };
  const env = { META_PHONE_NUMBER_ID: '123', META_ACCESS_TOKEN: 'tok' };
  check('typing: sent to the messages endpoint of the number, with the token', await waTyping(env, ok) === true && calls.length === 1 && calls[0].u.includes('/123/messages') && calls[0].auth === 'Bearer tok' && calls[0].body.status === 'read');
  calls = [];
  check('typing: no number or token, and a bad id, send nothing', await waTyping({}, ok) === false && await waTyping(env, 'nope') === false && calls.length === 0);
  globalThis.fetch = async () => { throw new Error('network'); };
  check('typing: a failure is false and never throws', await waTyping(env, ok) === false);
  globalThis.fetch = async () => new Response('{"error":{"code":131047}}', { status: 400 });
  check('typing: an error from Meta is false, and the message goes on as before', await waTyping(env, ok) === false);
  {
    const now = Date.parse('2026-12-25T10:00:00Z'), iso = (ms) => new Date(now + ms).toISOString();
    const rows = (since, ping, out) => [{ key: 'wa_typing', value: { wamid: ok, since: iso(since), ping: iso(ping) } }].concat(out === undefined ? [] : [{ key: 'wa_meta_out', value: { at: iso(out) } }]);
    check('keep: due 21s after the last renewal', !!typingDue(rows(-60000, -21000, -61000), now));
    check('keep: not twice within 20s', typingDue(rows(-60000, -5000), now) === null);
    check('keep: stops once something was sent to him', typingDue(rows(-60000, -21000, -1000), now) === null);
    check('keep: stops after 5 minutes', typingDue(rows(-300001, -21000), now) === null);
    check('keep: nothing stored or a bad id = nothing', typingDue([], now) === null && typingDue([{ key: 'wa_typing', value: { wamid: 'x', since: iso(-60000), ping: iso(-60000) } }], now) === null);
    const env2 = { ...env, SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_URL: 'https://sb' };
    let store = null; const meta = [];
    globalThis.fetch = async (u, i) => {
      u = String(u);
      if (u.includes('graph.facebook')) { meta.push(JSON.parse(i.body)); return new Response('{}', { status: 200 }); }
      if (i && i.method === 'POST') { store = JSON.parse(i.body)[0]; return new Response('', { status: 201 }); }
      return new Response(JSON.stringify(store ? [{ key: store.key, value: store.value }] : []), { status: 200 });
    };
    await typingStart(env2, ok);
    check('keep: right after the start nothing is sent', await typingKeep(env2) === false && meta.length === 0);
    store.value.ping = new Date(Date.now() - 30000).toISOString();
    const since = store.value.since;
    check('keep: later it renews once, and keeps the start time', await typingKeep(env2) === true && await typingKeep(env2) === false && meta.length === 1 && meta[0].message_id === ok && store.value.since === since);
    globalThis.fetch = async () => { throw new Error('network'); };
    check('keep: a failure never throws', await typingKeep(env2) === false && await typingStart(env2, ok) === undefined);
  }
  globalThis.fetch = f0;
  const skip = new RegExp(fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8').match(/context\.waitUntil && !\/(.*?)\/\.test\(String\(body\.op\)\)/)[1]);
  check('keep: no renewal beside an op that may send to him', ['wa_me', 'worker_done', 'open_suggest_ask'].every((o) => skip.test(o)));
  check('keep: renewal beside an op that only reads or writes rows', ['select', 'state_get', 'ask_log'].every((o) => !skip.test(o)));
  const src = fs.readFileSync(new URL('../../functions/api/wa-hook.js', import.meta.url), 'utf8');
  check('typing: shown from the start, and again after a late "got it" (a message to him removes the indicator)', /if \(wa && m\.id\) seen\.typing = await waTyping\(env, m\.id\);/.test(src) && /if \(m\.id && await waTyping\(env, m\.id\)\) await typingStart\(env, m\.id\);/.test(src));
  check('typing: does not go through metaPost, so it cannot move the delivery check or the last question', !/waTyping[\s\S]{0,400}metaPost/.test(fs.readFileSync(new URL('../../functions/_wa.js', import.meta.url), 'utf8').split('export async function waTyping')[1].slice(0, 500)));
}

console.log('\nwa-seen-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
