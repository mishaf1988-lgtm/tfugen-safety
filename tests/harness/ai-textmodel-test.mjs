// The text buttons' model (DeepSeek on Workers AI, 01/01/2027): the answer shape, thinking off,
// no long dashes, one retry for a broken letter, and llama as the fallback. Runs the REAL claude.js.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };
const src = fs.readFileSync(path.join(ROOT, 'functions/api/claude.js'), 'utf8')
  .replace(/from '\.\.\/(_[a-z]+)\.js'/g, (m, mod) => "from '" + pathToFileURL(path.join(ROOT, 'functions/' + mod + '.js')).href + "'");
const ai = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(src));
globalThis.fetch = async () => new Response(JSON.stringify({ id: 'u1', email: 'admin@tfugen.local', is_anonymous: false }), { status: 200 });
const DS = ai.TEXT_MODEL;
const chat = (t, why) => ({ choices: [{ message: { content: t }, finish_reason: why || 'stop' }] });
const call = async (answers) => {
  const seen = [];
  const env = { SUPABASE_SERVICE_ROLE_KEY: 'svc', AI: { run: async (model, input) => { seen.push({ model, input }); const a = answers[seen.length - 1]; if (a instanceof Error) throw a; return a; } } };
  const r = await ai.onRequest({ env, request: new Request('https://tapugan-safety.pages.dev/api/claude', { method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://tapugan-safety.pages.dev', Authorization: 'Bearer admin.jwt' },
    body: JSON.stringify({ model: DS, max_tokens: 300, messages: [{ role: 'user', content: 'x' }] }) }) });
  return { seen, status: r.status, j: await r.json() };
};
let t = await call([chat('א \u2014 ב')]);
check('answer read from choices', t.status === 200 && t.j.content[0].text === 'א - ב', t.j);
check('thinking off', t.seen[0].input.reasoning_effort === 'none', t.seen[0].input);
t = await call([chat('שלו\ufffd'), chat('שלום')]);
check('broken letter: asked once more', t.seen.length === 2 && t.j.content[0].text === 'שלום', t.j);
t = await call([chat('חלק', 'length')]);
check('a cut answer says max_tokens', t.j.stop_reason === 'max_tokens', t.j);
for (const [name, first] of [['error', new Error('model gone')], ['empty answer', chat('')]]) {
  t = await call([first, { response: 'גיבוי' }]);
  check(name + ': llama answers and says so', t.j.content[0].text === 'גיבוי' && /llama/.test(t.seen[1].model) && t.j.fallback_from.model === DS, t.j);
}
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('the app asks for the new model and no button is left on llama', html.split(DS).length - 1 >= 15 && html.indexOf('llama-3.3-70b') < 0);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
