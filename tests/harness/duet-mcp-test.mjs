// Claude Duet connector (13/12/2026): /api/duet-mcp?k=<token> is a remote MCP server with one tool, routine_db,
// that hands the request to routine-db inside the worker. ROUTINE_KEY never leaves the server.
import { onRequest, duetHandle, duetToken, DUET_TOOL, DUET_RULES, DUET_OUT_MAX } from './_build/duet-mcp.mjs';
import fs from 'fs';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const ENV = { ROUTINE_KEY: 'rk-secret-0123456789', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
const URL0 = 'https://tapugan-safety.pages.dev/api/duet-mcp';
const rq = (k, body, method) => onRequest({ request: new Request(URL0 + (k === null ? '' : '?k=' + encodeURIComponent(k)), { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body) }), env: ENV, waitUntil: () => {} });

(async () => {
  console.log('1. the token');
  const tok = await duetToken(ENV);
  check('a token is made from ROUTINE_KEY and is not ROUTINE_KEY itself', tok.length === 40 && tok !== ENV.ROUTINE_KEY && !tok.includes(ENV.ROUTINE_KEY));
  check('another salt = another token (a leaked URL is replaced by changing the salt)', (await duetToken(Object.assign({}, ENV, { DUET_MCP_SALT: 'duet-mcp-2' }))) !== tok);
  check('DUET_MCP_TOKEN wins when set (32 or more)', (await duetToken(Object.assign({}, ENV, { DUET_MCP_TOKEN: 'a'.repeat(32) }))) === 'a'.repeat(32));
  check('a short DUET_MCP_TOKEN is refused, not used', (await duetToken(Object.assign({}, ENV, { DUET_MCP_TOKEN: 'abc' }))) === '');
  check('no ROUTINE_KEY and no token: empty (every call refused)', (await duetToken({})) === '');

  console.log('\n2. the door');
  const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } } };
  check('no token: 404', (await rq(null, init)).status === 404);
  check('a wrong token: 404', (await rq('x' + tok.substring(1), init)).status === 404);
  check('ROUTINE_KEY itself as the token: 404', (await rq(ENV.ROUTINE_KEY, init)).status === 404);
  check('no ROUTINE_KEY on the server: even an empty token is refused', (await onRequest({ request: new Request(URL0 + '?k=', { method: 'POST', body: '{}' }), env: {} })).status === 404);
  check('GET with the token: 405 (no event stream)', (await rq(tok, null, 'GET')).status === 405);
  const r1 = await rq(tok, init); const j1 = await r1.json();
  check('initialize: 200, tools capability, the rules as instructions', r1.status === 200 && j1.result.protocolVersion === '2025-06-18' && j1.result.capabilities.tools && j1.result.instructions === DUET_RULES, j1);
  check('a notification: 202 with no body', (await rq(tok, { jsonrpc: '2.0', method: 'notifications/initialized' })).status === 202);
  const l = await (await rq(tok, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
  check('tools/list: one tool, routine_db, body required', l.result.tools.length === 1 && l.result.tools[0].name === 'routine_db' && l.result.tools[0].inputSchema.required[0] === 'body', l);
  check('a batch is refused', (await (await rq(tok, [init])).json()).error.code === -32600);

  console.log('\n3. a call goes to routine-db with the server key, never with the URL token');
  const c = await (await rq(tok, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'routine_db', arguments: { body: { op: 'no_such_op' } } } })).json();
  const txt = c.result && c.result.content[0].text;
  check('routine-db answered past its key check (not 403 forbidden)', !!txt && !/^HTTP 403/.test(txt), c);
  check('the answer never holds ROUTINE_KEY', !JSON.stringify(c).includes(ENV.ROUTINE_KEY));
  let seen = null;
  await duetHandle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'routine_db', arguments: { body: { op: 'select' } } } }, async (b) => { seen = b; return { status: 200, text: '{}' }; });
  check('agent "duet" is added when the request names none', seen && seen.agent === 'duet' && seen.op === 'select', seen);
  await duetHandle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'routine_db', arguments: { body: { op: 'select', agent: 'x' } } } }, async (b) => { seen = b; return { status: 200, text: '{}' }; });
  check('an agent named in the request is replaced by duet (security review: wa-hook would pass talk_publish)', seen.agent === 'duet');
  const rdb = fs.readFileSync(new URL('../../functions/api/routine-db.js', import.meta.url), 'utf8');
  check('duet gets the second look before wa_me, like the assistant', /SECOND_CHECK_AGENTS = \[[^\]]*'duet'/.test(rdb));
  const bad = await duetHandle({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'routine_db', arguments: { body: [1] } } }, async () => ({ status: 200, text: '' }));
  check('a body that is not an object with op: an error result, nothing called', bad.result.isError === true);
  check('an unknown tool: -32602', (await duetHandle({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'x' } }, null)).error.code === -32602);
  const big = await duetHandle({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'routine_db', arguments: { body: { op: 'select' } } } }, async () => ({ status: 200, text: 'a'.repeat(DUET_OUT_MAX + 50) }));
  check('a long answer is cut', big.result.content[0].text.length < DUET_OUT_MAX + 100 && /cut at/.test(big.result.content[0].text));
  const err = await duetHandle({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'routine_db', arguments: { body: { op: 'select' } } } }, async () => { throw new Error('secret detail'); });
  check('a thrown error is not passed on in detail', err.result.isError && !/secret detail/.test(err.result.content[0].text));
  check('the rules: drafts only, no send, no delete, wait for the go word', /only a draft/.test(DUET_RULES) && /never send/.test(DUET_RULES) && /never delete/.test(DUET_RULES) && DUET_TOOL.description.includes(DUET_RULES));

  console.log('\n4. the wiring');
  const mw = fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8');
  check('the country gate lets the connector through (Duet calls from abroad)', /MACHINE_PATHS = \[[^\]]*'\/api\/duet-mcp'/.test(mw));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
