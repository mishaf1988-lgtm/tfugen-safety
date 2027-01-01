// 01/01/2027: a 5-Why answer in Hebrew takes 550-650 tokens on Llama 3.3, and a 600 cap
// cut the fifth answer (the root cause) in the middle of a word. Both 5-Why buttons keep room.
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '../../index.html'), 'utf8');
let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };
for (const name of ['_incFiveWhyGenerate', '_ncrFiveWhyAI']) {
  const at = src.search(new RegExp('(function ' + name + '\\b|' + name + '\\s*=\\s*function)'));
  const m = at >= 0 && src.slice(at).match(/max_tokens:(\d+)/);
  ok(!!m && Number(m[1]) >= 1200, name + ' asks for at least 1200 tokens (got ' + (m && m[1]) + ')');
}
const t = src.search(/_toolboxAI\s*=\s*function|function _toolboxAI\b/);
const tm = t >= 0 && src.slice(t).match(/max_tokens:(\d+)/);
ok(!!tm && Number(tm[1]) >= 800, '_toolboxAI asks for at least 800 tokens (got ' + (tm && tm[1]) + ')');
console.log(failed ? failed + ' failed' : '3 passed, 0 failed');
process.exit(failed ? 1 : 0);
