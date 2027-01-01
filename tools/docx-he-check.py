#!/usr/bin/env python3
"""Checks a Hebrew Word file for what Word shows differently than asked (01/01/2027).
Word reads Hebrew with the complex-script settings: <w:bCs/> for bold and <w:szCs> for size. A run that has only <w:b/>
or <w:sz> looks right in code and in some previews, and comes out thin or in the default size in Word. Also: an RTL
paragraph with jc=right (shows on the LEFT, lesson 317), <w:bidi/> written after spacing/ind/jc (Word ignores it), and
(warning only, many factory forms are built this way on purpose) a Hebrew table without <w:bidiVisual/>.
Only settings written on the run, paragraph or table itself are read, not what a style gives.
Real factory forms already carry some of these, so for a filled form pass the template: only what is new is counted.
form-fill.py, talk-0801.py and doc-1307.py run gate() on every file they build; "need" in their spec.json = texts
that must be in the file (an update date, a name).
Usage: python3 tools/docx-he-check.py [--base template.docx] [--need TEXT]... file.docx [...]   exit 1 = errors (warnings alone exit 0)"""
import re, sys, zipfile
from collections import Counter
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
HE = re.compile('[\u0590-\u05ff]')
MAX_PART = 20_000_000
PARTS = re.compile(r'word/(document|header\d*|footer\d*)\.xml$')


def on(el):
    return el is not None and el.get(W + 'val', 'true') not in ('0', 'false', 'off', 'none')


def text_of(el):
    return ''.join(t.text or '' for t in el.iter(W + 't'))


def check_xml(data, part):
    errors, warnings = [], []
    root = ET.fromstring(data)
    say = lambda out, what, el: out.append('%s: %s: "%s"' % (part, what, text_of(el)[:40]))
    for r in root.iter(W + 'r'):
        rpr = r.find(W + 'rPr')
        if rpr is None or not HE.search(text_of(r)):
            continue
        if on(rpr.find(W + 'b')) != on(rpr.find(W + 'bCs')) and on(rpr.find(W + 'b')):
            say(errors, 'bold without bCs, Word shows it thin', r)
        sz, cs = rpr.find(W + 'sz'), rpr.find(W + 'szCs')
        if sz is not None and (cs is None or cs.get(W + 'val') != sz.get(W + 'val')):
            say(errors, 'size %s but szCs %s (missing = the style decides), Word shows the other size' % (sz.get(W + 'val'), None if cs is None else cs.get(W + 'val')), r)
    for p in root.iter(W + 'p'):
        ppr = p.find(W + 'pPr')
        if ppr is None or not on(ppr.find(W + 'bidi')) or not HE.search(text_of(p)):
            continue
        jc = ppr.find(W + 'jc')
        if jc is not None and jc.get(W + 'val') == 'right':
            say(errors, 'RTL paragraph with jc=right, Word shows it on the left', p)
        tags = [c.tag for c in ppr]
        if any(t in tags[:tags.index(W + 'bidi')] for t in (W + 'spacing', W + 'ind', W + 'jc', W + 'rPr')):
            say(errors, 'bidi written after spacing/ind/jc, Word ignores it', p)
    for tbl in root.iter(W + 'tbl'):
        pr = tbl.find(W + 'tblPr')
        if HE.search(text_of(tbl)) and (pr is None or not on(pr.find(W + 'bidiVisual'))):
            say(warnings, 'table without bidiVisual, the first column is the LEFT one', tbl)
    return errors, warnings


def check_file(path):
    errors, warnings = [], []
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if PARTS.match(name):
                if z.getinfo(name).file_size > MAX_PART:
                    errors.append(name + ': too large to check')
                    continue
                e, w = check_xml(z.read(name), name)
                errors += e
                warnings += w
    return errors, warnings


def kind(line):
    """'word/header1.xml: size 32 ...: "text"' -> 'size 32 ...': the same problem in another part or on other text."""
    return line.split(': ', 1)[-1].rsplit(': "', 1)[0]


def new_only(found, base):
    """What the file has beyond its template, counted by kind of problem: filling a value changes the quoted text of a
    problem the form already had, so the texts are not compared. The ones with unseen text are reported first."""
    had = Counter(kind(x) for x in base)
    extra = Counter(kind(x) for x in found) - had
    out = []
    for x in sorted(found, key=lambda x: x in base):
        if extra[kind(x)] > 0:
            extra[kind(x)] -= 1
            out.append(x)
    return out


def missing_texts(path, need):
    """The texts (update date, name) that appear in no paragraph of the body, a header or a footer."""
    lines = []
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if re.match(r'word/(document|header[\w-]*|footer[\w-]*)\.xml$', name) and z.getinfo(name).file_size <= MAX_PART:
                lines += [text_of(p) for p in ET.fromstring(z.read(name)).iter(W + 'p')]
    return [t for t in need if not any(t in line for line in lines)]


def gate(template, path, need=(), fresh=()):
    """For the tools that build a Word file: (errors, warnings) of what the file adds to its template, plus every text
    of `need` that is missing. A part named in `fresh` was written anew, so the template's problems there do not count."""
    base = check_file(template) if template else ([], [])
    base = tuple([x for x in b if x.split(': ', 1)[0] not in fresh] for b in base)
    errors, warnings = (new_only(f, b) for f, b in zip(check_file(path), base))
    # a value written into a factory form takes the form's own formatting: when the form already has that very problem,
    # more of it is a warning (the real 08.01 has size 24 without szCs on every label, 01/01/2027)
    had = {kind(x) for x in base[0]}
    warnings = ['same as the form: ' + x for x in errors if kind(x) in had] + warnings
    errors = [x for x in errors if kind(x) not in had]
    errors += ['missing text / \u05d7\u05e1\u05e8 \u05d1\u05de\u05e1\u05de\u05da: "%s"' % t for t in missing_texts(path, need)]
    return errors, warnings


def main(argv):
    template, need = None, []
    while len(argv) > 1 and argv[0] in ('--base', '--need'):
        if argv[0] == '--base':
            template = argv[1]
        else:
            need.append(argv[1])
        argv = argv[2:]
    if not argv:
        print(__doc__)
        return 2
    bad = 0
    for path in argv:
        errors, warnings = gate(template, path, need)
        bad += len(errors)
        print('%s: %d errors, %d warnings' % (path, len(errors), len(warnings)))
        for line in errors[:20]:
            print('  ERROR ' + line)
        for line in warnings[:5]:
            print('  warn  ' + line)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
