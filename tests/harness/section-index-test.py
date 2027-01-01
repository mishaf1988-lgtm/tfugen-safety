# tools/section-index.py (10/12/2026, Michael: section key for procedures and standards): the key holds numbers and headings
# only, finds the page, and says when the file is not the one it was built from.
import glob, importlib.util, os, shutil, subprocess, sys, tempfile
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
import docx
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TOOL = os.path.join(ROOT, 'tools', 'section-index.py')
spec = importlib.util.spec_from_file_location('si', TOOL)
si = importlib.util.module_from_spec(spec); spec.loader.exec_module(si)
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print('  ✓ ' + label)
    else: failed += 1; print('  ✗ ' + label + ('  -> ' + repr(detail)[:300] if detail is not None else ''))
def run(*a):
    return subprocess.run([sys.executable, '-I', TOOL] + list(a), capture_output=True, text=True)

td = tempfile.mkdtemp()
f = os.path.join(td, 'toy.docx')
d = docx.Document()
for t in ['1. כללי', '1.1 פעולה ראשונה.', '- נקודה', 'כותרת בלי מספר', '2. סיום']:
    if t.startswith('2.'): d.add_page_break()
    d.add_paragraph(t)
d.save(f)
s = si.sections(f)
check('numbered lines and an unnumbered heading come out, a bullet does not', [x[0] for x in s] == ['1', '1.1', '1.1+', '2'], s)
tsv = os.path.join(td, 'k.tsv')
if shutil.which('soffice') and shutil.which('pdftotext'):
    r = run('build', f, '--doc', 'T1', '--path', 'x/y.docx', '--out', tsv)
    check('build runs and writes the key', r.returncode == 0 and os.path.exists(tsv), r.stderr)
    rows = [l.split('\t') for l in open(tsv, encoding='utf-8').read().split('\n') if l and not l.startswith('#')]
    check('page found for a heading', bool(rows) and rows[0][3] == '1' and rows[-1][3] == '2', rows)
else:
    print('  - soffice or pdftotext missing here: build and page checks skipped (they run where both exist)')
    open(tsv, 'w', encoding='utf-8').write('# x\n# file=x | sha256=%s | file_date=x\n' % si.sha(f))
check('check: same file passes', run('check', f, tsv).returncode == 0)
d.add_paragraph('3. נוסף'); d.save(f)
bad = run('check', f, tsv)
check('check: a changed file is stale (exit 1)', bad.returncode == 1 and 'STALE' in bad.stdout, bad.stdout)

# 01/01/2027: Word auto-numbering is not in the paragraph text, so the numbers come from the LibreOffice text export
t = si.from_text(['\ufeff    1. מטרה', '        1.1. להגדיר', '• נקודה', '15.4.2025 תאריך', '2026. שנה', '      כותרת'])
check('from_text: numbered lines of the export, not bullets, dates or years', [x[0] for x in t] == ['1', '1.1', '15.4.2025'][:2], t)
out = os.path.join(td, 'all.docx')
r = run('bundle', tsv, '--out', out)
check('bundle: one Word file with the keys and their file line', r.returncode == 0 and any('sha256=' in p.text for p in docx.Document(out).paragraphs), r.stderr)

keys = sorted(glob.glob(internal_path('project-files/section-index/*.tsv')))
check('the procedure keys 26.03 and 26.04 are in the repo', [os.path.basename(k) for k in keys][:2] == ['26.03.tsv', '26.04.tsv'], keys)
for k in keys:
    ls = open(k, encoding='utf-8').read().split('\n')
    body = [l for l in ls[2:] if l]
    n = os.path.basename(k)
    check(n + ': header with sha256, 4 columns per line', 'sha256=' in ls[1] and all(len(l.split('\t')) == 4 for l in body), ls[:2])
    check(n + ': at most 5 percent without a page', sum(1 for l in body if l.endswith('\t?')) <= max(1, len(body) // 20), len(body))
    check(n + ': headings, not paragraphs (title up to 70)', all(len(l.split('\t')[2]) <= 70 for l in body))
print('%d passed, %d failed' % (passed, failed)); sys.exit(1 if failed else 0)
