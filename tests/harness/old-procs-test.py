#!/usr/bin/env python3
# routine-validity 8c (dev-20261227044803-42ah): procedure dates come from the forms index in one command.
import datetime, importlib.util, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')); from docs import doc_path  # noqa: E401,E402  INTERNAL_DIR (28/12/2026)

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
spec = importlib.util.spec_from_file_location('old_procs', os.path.join(root, 'tools', 'old-procs.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
ok = bad = 0


def check(name, cond):
    global ok, bad
    ok, bad = ok + bool(cond), bad + (not cond)
    if not cond:
        print('FAIL', name)


H = '| a | b | proc | \u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e0\u05d5\u05d4\u05dc | c |'
H = '| n | \u05e0\u05d5\u05d4\u05dc | \u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e0\u05d5\u05d4\u05dc | c |'
T = '\n'.join([H, '|---|---|---|---|',
               '| 1 | 07 x | 16/04/2025 (10/01/2018) | - |',
               '| 2 | 08 y | 19/04/2026 | - |',
               '| 3 | 08 | 01/02/2020 | - |',
               '| 4 | 13 (z) | ? | - |',
               '', '| other | table | 01/01/2001 | x |'])
r = m.report(T, datetime.date(2026, 12, 27))
check('parentheses ignored', r['procs']['07'] == '2025-04-16')
check('oldest row wins', r['procs']['08'] == '2020-02-01' and r['old'] == ['08'])
check('no date listed', r['no_date'] == ['13'])
check('other tables ignored', len(r['procs']) == 2)
check('leap day', m.report(T, datetime.date(2028, 2, 29))['cutoff'] == '2025-02-28')
with open(doc_path('project-files/iso-forms-index.md'), encoding='utf-8') as f:
    real = m.report(f.read(), datetime.date(2026, 12, 27))
check('real index parsed', len(real['procs']) >= 18 and real['procs'].get('32') == '2024-04-04')
with open(doc_path('project-files/routine-validity.md'), encoding='utf-8') as f:
    md = f.read()
check('routine runs the tool before section 1', 'tools/old-procs.py' in md.split('\n1. **')[0])
print('%d passed, %d failed' % (ok, bad))
sys.exit(1 if bad else 0)
