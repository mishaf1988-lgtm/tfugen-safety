#!/usr/bin/env python3
"""A branch file points to a decision by its date and heading, not by a line number (28/12/2026, Michael's file
project-fixes, part B 5). DECISIONS.md grows at both ends, so "(3427)" soon pointed at another decision: 203 of 206
such references in project-files/domains were wrong when this was written.
Forms: DECISIONS DD/MM/YYYY "words of the heading"; and in the section "## החלטות": DD/MM/YYYY ("words", "words"),
where a later ("words") in the same line takes the last date before it. The words must be in one heading of that date.
Test:  python3 tests/harness/decision-refs-test.py
"""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
import glob, re
from _common import check, done

DATE = r"\d\d/\d\d/\d{4}"
GROUP = re.compile(r'(?:(?<=\d{4} )|(?<=[.;:,] ))\((?=(?:%s )?")((?:(?:%s )?"[^"]+"(?:, )?)+)\)' % (DATE, DATE))
TOKEN = re.compile(r'(%s)|"([^"]+)"' % DATE)
REPLACES = re.compile(r'(?:את|גם) (%s) "([^"]+)"' % DATE)  # "(מחליף את 28/09/2026 "words")"
DIRECT = re.compile(r'(%s) "([^"]+)"' % DATE)
AFTER_DECISIONS = re.compile(r'DECISIONS((?:,? %s "[^"]+")+)' % DATE)
# a line number: (3427) or (3427, 3419) in the decisions section; "DECISIONS 3427", "DECISIONS.md:3427" or "שורה 3427" anywhere
NUM_SECTION = re.compile(r"\((\d{2,4}(?:, \d{2,4})*)\)")
NUM_ANY = re.compile(r"DECISIONS(?:\.md)?`?[:,]? ?(\d{2,4})(?![\d/-])|\d\d/\d\d(?:/\d{4})?,? (?:שורה|שורות) (\d{2,4})(?!\d)")


def headings(text):
    out = {}
    for l in text.splitlines():
        m = re.match(r"#{2,3} (?:(\d\d)/(\d\d)/(\d{4})|(\d{4})-(\d\d)-(\d\d))(.*)", l)
        if m:
            d = "%s/%s/%s" % ((m[1], m[2], m[3]) if m[1] else (m[6], m[5], m[4]))
            out.setdefault(d, []).append(m[7])
    return out


def refs(text):
    """(line, date, words) of every reference, and (line, number) of every reference by line number."""
    found, nums, sec = [], [], False
    for i, l in enumerate(text.splitlines(), 1):
        if l.startswith("## "):
            sec = l.strip() == "## החלטות"
        nums += [(i, m[1] or m[2]) for m in NUM_ANY.finditer(l)]
        found += [(i, d, w) for m in AFTER_DECISIONS.finditer(l) for d, w in DIRECT.findall(m[1])]
        if not sec:
            continue
        nums += [(i, m[1]) for m in NUM_SECTION.finditer(l)]
        found += [(i, d, w) for d, w in REPLACES.findall(l)]
        for m in GROUP.finditer(l):
            before = re.findall(DATE, l[:m.start()])
            day = before[-1] if before else ""
            for t in TOKEN.finditer(m[1]):
                if t[1]:
                    day = t[1]
                else:
                    found.append((i, day, t[2]))
    return found, nums


def bad(text, heads):
    found, nums = refs(text)
    wrong = ["%d: %s \"%s\" (%d headings)" % (i, d, w, n) for i, d, w in found
             for n in [sum(w in h for h in heads.get(d, []))] if n != 1]
    return wrong + ["%d: line number %s" % x for x in nums], len(found)


heads = headings(open(internal_path("DECISIONS.md"), encoding="utf-8").read())
base = internal_path("project-files/domains")
total = 0
for f in sorted(glob.glob(os.path.join(base, "*.md")) + glob.glob(os.path.join(base, "rules", "*.md"))):
    b, n = bad(open(f, encoding="utf-8").read(), heads)
    total += n
    check("%s: every decision reference is one real heading (%d)" % (os.path.relpath(f, base), n), not b, b[:5])
check("the references are really read (not an empty pass)", total > 150, total)

# the checker itself, on made-up lines
H = headings("## 28/10/2026: בודק התוקף השבועי\n### 28/10/2026: בדיקת תוקף מלאה\n## 2026-04-18 — דף ציוד\n")
S = "## החלטות\n- "
ok = lambda t: not bad(t, H)[0]
check("a right reference passes, also a continuation and an old date form", ok(S + '28/10/2026 ("בודק התוקף"): א. ("בדיקת תוקף"): ב. 18/04/2026 ("דף ציוד"): ג'))
check("words of another decision fail", not ok(S + '28/10/2026 ("דף ציוד"): א'))
check("the right words with a wrong date fail", not ok(S + '27/10/2026 ("בודק התוקף"): א'))
check("words that fit two decisions fail", not ok(S + '28/10/2026 ("תוק"): א'))
check("the second of two references is checked too", not ok(S + '28/10/2026 ("בודק התוקף", "אין כזה"): א'))
check("a reference by line number fails, in each form", not any(ok(t) for t in
      [S + "28/10/2026 (3427): א", S + "28/10/2026 (3427, 3419): א", "x (DECISIONS 3427)", "x (DECISIONS 28/10/2026, שורה 3427)", "x `DECISIONS.md:3427`"]))
check("a reference outside the section is checked", ok('(DECISIONS 28/10/2026 "בודק התוקף")') and not ok('(DECISIONS 28/10/2026 "אין כזה")'))
check("a decision that this one replaces is checked", ok(S + '01/11/2026: א (מחליף את 28/10/2026 "בודק התוקף")') and not ok(S + '01/11/2026: א (מחליף את 28/10/2026 "אין כזה")'))
check("a plain date, a quote and a form number are left alone", ok(S + '28/10/2026 (מיכאל: "כן"): א (DECISIONS 28/10/2026), DECISIONS 2026-10-28, טופס 146.03, בהחלטת מיכאל ("לא להוסיף"), ועדות 8, 9, שורה 40'))
done()
