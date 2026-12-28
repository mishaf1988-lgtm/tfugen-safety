#!/usr/bin/env python3
"""routine-validity.md 8c: procedure dates from project-files/iso-forms-index.md, no 365 reads.
usage: python3 tools/old-procs.py [YYYY-MM-DD]   prints {"cutoff","procs","old","no_date"}
A procedure's date is the OLDEST header date of its rows (never hides an old one); text in
parentheses (file name date, site copy date) is ignored. old = more than 3 years before today.
"""
import datetime, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 28/12/2026)
INDEX = internal_path('project-files/iso-forms-index.md')


def parse(text):
    dates, no_date, col = {}, set(), None
    for line in text.splitlines():
        if not line.startswith('|'):
            col = None
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if '\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e0\u05d5\u05d4\u05dc' in cells:  # the header of a procedures table
            col = cells.index('\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e0\u05d5\u05d4\u05dc')
            continue
        if col is None or len(cells) <= col or set(cells[0]) <= set('-: '):
            continue
        cell = cells[col - 1]
        num = re.match(r'(?:\u05d4\u05d5"\u05e2 )?\d{2,3}\b', cell)
        key = num.group(0) if num else re.sub(r'\s*\(.*?\)', '', cell)
        m = re.search(r'(\d{2})/(\d{2})/(\d{4})', re.sub(r'\(.*?\)', '', cells[col]))
        if not m:
            no_date.add(key)
            continue
        iso = '%s-%s-%s' % (m.group(3), m.group(2), m.group(1))
        dates[key] = min(iso, dates.get(key, iso))
    return dates, sorted(no_date - set(dates))


def report(text, today):
    dates, no_date = parse(text)
    cutoff = today.replace(year=today.year - 3, day=min(today.day, 28) if today.month == 2 else today.day).isoformat()
    return {'cutoff': cutoff, 'procs': dates, 'old': sorted(k for k, v in dates.items() if v < cutoff), 'no_date': no_date}


if __name__ == '__main__':
    day = datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else datetime.date.today()
    with open(INDEX, encoding='utf-8') as f:
        out = report(f.read(), day)
    if not out['procs']:
        sys.exit('old-procs: no procedure dates found in the index')
    print(json.dumps(out, ensure_ascii=False))
