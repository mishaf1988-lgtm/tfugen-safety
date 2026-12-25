// Where the internal documents live (STATUS.md, DECISIONS.md, project-files/...) for the .mjs tests.
// 16/12/2026, private-repo-plan.md step 4, phase A: the helper only, no test uses it yet.
// Order: INTERNAL_DIR, then <repo>/.internal, then the repo root. Same rule as tools/_internal.py.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export function internalDir(root = ROOT, env = process.env) {
  const d = String(env.INTERNAL_DIR || '').trim();
  if (d) return path.isAbsolute(d) ? d : path.join(root, d);
  const dot = path.join(root, '.internal');
  return fs.existsSync(dot) && fs.statSync(dot).isDirectory() ? dot : root;
}

export function internalPath(rel, root = ROOT, env = process.env) {
  // 25/12/2026: the name of a document only, never a way out of the documents' folder
  const r = String(rel), parts = r.replace(/\\/g, '/').split('/');
  if (!r.trim() || path.isAbsolute(r) || /^[\/\\]/.test(r) || /^[A-Za-z]:/.test(r) || parts.includes('..')) throw new Error("internalPath: a relative path inside the documents' folder is needed, got " + JSON.stringify(r));
  return path.join(internalDir(root, env), ...String(rel).split('/'));
}
