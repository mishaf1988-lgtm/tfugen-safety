// 30/12/2026, design tips Michael sent: one display form for dates (DD/MM/YYYY, with HH:MM in Israel) and a short
// font-size scale on screens. Screen markup and the stylesheet only; printed documents keep their own sizes.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };

const line = src.split('\n').find((l) => l.startsWith('function fdt('));
ok(!!line, 'fdt exists');
if (line) {
  const fdt = vm.runInNewContext(line + ';fdt', {});
  ok(fdt('2026-12-31T22:30:00Z') === '01/01/2027 00:30', 'fdt: Israel day and time, got ' + fdt('2026-12-31T22:30:00Z'));
  ok(fdt('nonsense') === '-', 'fdt: invalid is -');
  ok(/^\d\d\/\d\d\/\d{4} \d\d:\d\d$/.test(fdt()), 'fdt: empty means now');
}

const bad = src.match(/toLocale(Date)?String\('he-IL'(?![^)]*month:'long')[^)]*\)/g) || [];
ok(bad.length === 0, "no D.M.YYYY dates (he-IL): " + bad.slice(0, 3).join(' | '));

// the stylesheet without its print rules, and the markup up to the main script
let ui = src.slice(0, src.indexOf('<script id="app-main">'));
for (let i; (i = ui.search(/@media print\s*\{/)) >= 0;) {
  let d = 1, j = ui.indexOf('{', i) + 1;
  while (d && j < ui.length) { d += ui[j] === '{' ? 1 : ui[j] === '}' ? -1 : 0; j++; }
  ui = ui.slice(0, i) + ui.slice(j);
}
const SCALE = ['11', '12', '13', '14', '16', '18', '22', '28', '36', '48'];
const off = [...ui.matchAll(/font-size:\s*([0-9.]+)px/g)].map((m) => m[1]).filter((v) => !SCALE.includes(v));
ok(off.length === 0, 'screen font sizes off the scale: ' + [...new Set(off)].join(','));

console.log(`display-form: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
