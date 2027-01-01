#!/usr/bin/env python3
"""Checks a Hebrew Word file for what Word shows differently than asked (01/01/2027).
Word reads Hebrew with the complex-script settings: <w:bCs/> for bold and <w:szCs> for size. A run that has only <w:b/>
or <w:sz> looks right in code and in some previews, and comes out thin or in the default size in Word. Also: an RTL
paragraph with jc=right (shows on the LEFT, lesson 317), <w:bidi/> written after spacing/ind/jc (Word ignores it), and
(warning only, many factory forms are built this way on purpose) a Hebrew table without <w:bidiVisual/>.
Only settings written on the run, paragraph or table itself are read, not what a style gives.
Real factory forms already carry some of these, so for a filled form pass the template: only what is new is counted.
Usage: python3 tools/docx-he-check.py [--base template.docx] file.docx [...]   exit 1 = errors (warnings alone exit 0)"""
import re, sys, zipfile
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


def new_only(found, base):
    left = list(base)
    return [x for x in found if not (x in left and not left.remove(x))]


def main(argv):
    base = ([], [])
    if argv[:1] == ['--base'] and len(argv) > 2:
        base, argv = check_file(argv[1]), argv[2:]
    if not argv:
        print(__doc__)
        return 2
    bad = 0
    for path in argv:
        errors, warnings = (new_only(f, b) for f, b in zip(check_file(path), base))
        bad += len(errors)
        print('%s: %d errors, %d warnings' % (path, len(errors), len(warnings)))
        for line in errors[:20]:
            print('  ERROR ' + line)
        for line in warnings[:5]:
            print('  warn  ' + line)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
