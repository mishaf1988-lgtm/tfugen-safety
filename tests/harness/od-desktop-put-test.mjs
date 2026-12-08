// od_put_pdf dest:'desktop' (08/12/2026, Michael: "I allow you to write anywhere on this computer", "a permanent option"):
// ONE new file into an existing folder under the OneDrive desktop, outside the safety folder. What is still refused:
// the safety folder itself (its own rules apply through the default dest), old-versions / to-delete / ARCHIVE folders,
// hidden folders, path tricks, another dest, a bad file signature, an oversize file. Replacing is refused by the handler
// (name check + conflictBehavior fail), checked below on the source text.
import { odPutPdfCheck, odDesktopPutCheck, OD_DESKTOP, OD_ROOT, OD_PUT_MAX, OD_MKDIR_DEPTH } from './_build/routine-db.mjs';
import { logLine, logDetails } from './_build/_claudelog.mjs';
import fs from 'node:fs';
import path from 'node:path';
let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 400) : '')); } };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const A = { agent: 'main-chat', why: 'test of the desktop write', dest: 'desktop' };
const pdf = Buffer.from('%PDF-1.4 test').toString('base64');
const put = (o) => odPutPdfCheck({ ...A, name: 'a.pdf', b64: pdf, ...o });

const ok = put({ dir: 'חיים בן חמו' });
check('an ordinary desktop folder passes', !ok.error && ok.desktop === true && ok.dir === OD_DESKTOP + 'חיים בן חמו' && ok.name === 'a.pdf', ok);
check('a sub folder passes', !put({ dir: 'חיים בן חמו/2026' }).error);
check('pptx, jpg and png pass by their own signature', !put({ dir: 'x', name: 'a.pptx', b64: Buffer.from('PK\u0003\u0004zz', 'latin1').toString('base64') }).error && !put({ dir: 'x', name: 'a.jpg', b64: Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2]).toString('base64') }).error && !put({ dir: 'x', name: 'a.png', b64: Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0]).toString('base64') }).error);
check('docx and xlsx pass by their own signature', !put({ dir: 'x', name: 'a.docx', b64: Buffer.from('PK\u0003\u0004zz', 'latin1').toString('base64') }).error && !put({ dir: 'x', name: 'a.xlsx', b64: Buffer.from('PK\u0003\u0004zz', 'latin1').toString('base64') }).error);
check('the default dest is unchanged (a safety folder dir, no desktop flag)', (() => { const r = odPutPdfCheck({ agent: 'main-chat', why: 'default dest check', dir: '08_x', name: 'a.pdf', b64: pdf }); return !r.error && !r.desktop && r.dir === OD_ROOT + '08_x'; })());

const refused = {
  'the safety folder itself': 'ניהול בטיחות',
  'inside the safety folder': 'ניהול בטיחות/08_x',
  'an old-versions folder': 'x/_גרסאות קודמות',
  'a to-delete folder': 'למחיקה',
  'an ARCHIVE folder': 'x/ARCHIVE/y',
  'a hidden folder': '.hidden',
  'a parent step': 'x/../ניהול בטיחות',
  'an empty dir': '',
  'a trailing dot (a spelling of the safety folder)': 'ניהול בטיחות.',
  'a trailing dot on a protected name': 'x/ARCHIVE.',
  'a trailing space': 'x ',
  'a zero-width space inside': 'ניהול\u200b בטיחות',
  'a right-to-left mark': 'x\u200f',
  'a bidi override': 'x\u202ey',
};
for (const [l, dir] of Object.entries(refused)) check('refused: ' + l, !!put({ dir }).error, put({ dir }));
check('refused: a name with a slash', !!put({ dir: 'x', name: 'a/b.pdf' }).error);
check('refused: a hidden file name', !!put({ dir: 'x', name: '.a.pdf' }).error);
check('refused: a bad extension', !!put({ dir: 'x', name: 'a.exe' }).error);
check('refused outside the safety folder: .doc, .xls (OLE, may carry a macro) and .mp4', ['a.doc', 'a.xls', 'a.mp4'].every((n) => !!put({ dir: 'x', name: n, b64: Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 1, 2, 3, 4, 5, 6]).toString('base64') }).error));
check('refused: a file name with an invisible character', !!put({ dir: 'x', name: 'a\u200b.pdf' }).error);
check('the safety folder default dest still takes .doc / .xls', !odPutPdfCheck({ agent: 'main-chat', why: 'default dest keeps its kinds', dir: '08_x', name: 'a.doc', b64: Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 1, 2, 3, 4, 5, 6]).toString('base64') }).error);
check('refused: a pdf that is not a pdf', !!put({ dir: 'x', b64: Buffer.from('hello').toString('base64') }).error);
check('refused: another dest', odPutPdfCheck({ ...A, dest: 'elsewhere', dir: 'x', name: 'a.pdf', b64: pdf }).error === 'bad dest');
check('refused: no why', !!odDesktopPutCheck({ ...A, why: 'x', dir: 'x', name: 'a.pdf' }).error);
check('refused: too deep', !!put({ dir: Array(OD_MKDIR_DEPTH + 3).fill('d').join('/') }).error);
check('refused: over the size limit', !!put({ dir: 'x', b64: Buffer.alloc(OD_PUT_MAX + 1, 0x41).toString('base64') }).error);

const src = fs.readFileSync(path.join(ROOT, 'functions/api/routine-db.js'), 'utf8');
const h = src.slice(src.indexOf("if (body.op === 'od_put_pdf')"), src.indexOf("if (body.op === 'od_put_video')"));
check('the handler checks the name first and sends conflictBehavior=fail (never replaces)', /taken\.status !== 404/.test(h) && /conflictBehavior=fail/.test(h));
check('the handler allows the dest field and keeps the field whitelist', /'b64', 'dest'\]/.test(h));

const row = logLine({ op: 'od_put_pdf', agent: 'main-chat', why: 'desktop write', dest: 'desktop', dir: 'חיים בן חמו', name: 'a.pdf', b64: 'QUJD'.repeat(50) }, '2026-12-08T10:00:00Z');
check('the Claude Log line says it was the desktop and never carries the bytes', !!row && /dest: desktop/.test(row[3]) && !/QUJD/.test(row[3]), row);
check('logDetails lists dest first', logDetails({ dest: 'desktop', dir: 'x' }).startsWith('dest: desktop'));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
