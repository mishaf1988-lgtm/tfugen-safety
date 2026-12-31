#!/usr/bin/env python3
"""31/12/2026 (DECISIONS "separating web reading from internal data"): the agents that read web pages
(regulation radar, inventor, Nevo versions) must not get an instruction back to read Microsoft 365 or to
connect to Supabase. Radar and inventor also read no rows from the database. Nevo is the exception: it
reads the law list and places a law touches, and writes only the key nevo_versions.
This checks the written instructions only; it cannot stop a run that ignores them."""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2] / 'project-files'
SEP = '\u05d4\u05e4\u05e8\u05d3\u05d4 \u05d1\u05d9\u05df \u05d0\u05d9\u05e0\u05d8\u05e8\u05e0\u05d8'  # the separation line
OUT = re.compile(r'execute_sql|sharepoint_|outlook_|read_resource|mcp__(Microsoft_365|Supabase)|api\.supabase', re.I)
ROWS = re.compile(r'"op"\s*:\s*"(?!agent_report|agent_log_since|state_get)\w+"|\bselect\b[^\n]{0,80}\bfrom\b|\bselect\b[^\n]{0,40}limit', re.I)
STATE_SET = re.compile(r'"op"\s*:\s*"state_set"\s*,\s*"key"\s*:\s*"(\w+)"')
AGENTS = {'routine-radar.md': False, 'routine-inventor.md': False, 'routine-nevo-versions.md': True}  # True = may read the DB
NEEDS_LINE = ('routine-inventor.md', 'routine-nevo-versions.md')  # radar never read internal data

def problems(name, text):
    may_read, out = AGENTS[name], []
    if name in NEEDS_LINE and SEP not in text:
        out.append('the separation line is gone')
    for n, line in enumerate(text.split('\n'), 1):
        if SEP in line:
            continue  # the ban itself names what is banned
        if OUT.search(line):
            out.append('line %d: Microsoft 365 or Supabase' % n)
        if not may_read and ROWS.search(line):
            out.append('line %d: reads or writes database rows' % n)
    out += ['state_set of another key: ' + k for k in STATE_SET.findall(text) if k != 'nevo_versions']
    return out

fails = 0
total = 0
def check(label, ok, extra=''):
    global fails, total
    total += 1
    print(('  ok  ' if ok else 'FAIL  ') + label + ('' if ok else ' ' + str(extra)))
    fails += 0 if ok else 1

texts = {n: (ROOT / n).read_text(encoding='utf-8') for n in AGENTS}
for n, t in texts.items():
    check(n + ' keeps the separation', not problems(n, t), problems(n, t))
# the check itself, broken on purpose
inv, nevo, radar = texts['routine-inventor.md'], texts['routine-nevo-versions.md'], texts['routine-radar.md']
check('a row read back in the inventor is caught', problems('routine-inventor.md', inv + '\nselect one row with limit=1 from each table'))
check('a select op in the radar is caught', problems('routine-radar.md', radar + '\nroutine-db.sh \'{"op":"select","table":"inc"}\''))
check('execute_sql back in Nevo is caught', problems('routine-nevo-versions.md', nevo + '\nexecute_sql: insert'))
check('a folder search back in Nevo is caught', problems('routine-nevo-versions.md', nevo + '\nsharepoint_search'))
check('another state key in Nevo is caught', problems('routine-nevo-versions.md', nevo + '\n{"op":"state_set","key":"other"}'))
check('a removed separation line is caught', problems('routine-inventor.md', inv.replace(SEP, '')))
print('%d passed, %d failed' % (total - fails, fails))
sys.exit(1 if fails else 0)
