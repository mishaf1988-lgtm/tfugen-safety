#!/usr/bin/env python3
"""tools/docx-he-check.py (01/01/2027): 3 lines that must be caught, 3 that must not, and the Word that
tools/rtl_ooxml.py writes passes it. Usage: python3 tests/harness/docx-he-check-test.py"""
import importlib.util, os, sys, tempfile, zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
HEB = '\u05e9\u05dc\u05d5\u05dd'
passed, fails = 0, []


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, os.path.join(ROOT, path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def check(name, ok, info=''):
    global passed
    if ok:
        passed += 1
        print('  \u2713 ' + name)
    else:
        fails.append(name)
        print('  \u2717 ' + name + ' ' + str(info))


tool = load('dhc', 'tools/docx-he-check.py')


def doc(body):
    return ('<w:document %s><w:body>%s</w:body></w:document>' % (NS, body)).encode('utf-8')


def para(rpr='', ppr='', text=HEB):
    return '<w:p><w:pPr>%s</w:pPr><w:r><w:rPr>%s</w:rPr><w:t>%s</w:t></w:r></w:p>' % (ppr, rpr, text)


def errs(body):
    return tool.check_xml(doc(body), 'word/document.xml')


for name, body in [('bold without bCs', para('<w:b/>')),
                   ('size without szCs', para('<w:sz w:val="32"/>')),
                   ('jc=right on an RTL paragraph', para(ppr='<w:bidi/><w:jc w:val="right"/>')),
                   ('bidi after spacing', para(ppr='<w:spacing w:after="0"/><w:bidi/>'))]:
    check('caught: ' + name, len(errs(body)[0]) == 1, errs(body))
for name, body in [('bold and size with their complex-script twins', para('<w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/>', '<w:bidi/><w:spacing w:after="0"/><w:jc w:val="both"/>')),
                   ('English text with b and sz only', para('<w:b/><w:sz w:val="32"/>', text='Hello')),
                   ('bold switched off', para('<w:b w:val="0"/>'))]:
    check('clean: ' + name, errs(body) == ([], []), errs(body))
tbl = '<w:tbl><w:tblPr>%s</w:tblPr><w:tr><w:tc>' + para() + '</w:tc></w:tr></w:tbl>'
e, w = errs(tbl % '')
check('Hebrew table without bidiVisual: a warning, not an error', e == [] and len(w) == 1, (e, w))
check('...with bidiVisual: nothing', errs(tbl % '<w:bidiVisual/>') == ([], []))

try:
    rtl = load('rtl_ooxml', 'tools/rtl_ooxml.py')
except ImportError as ex:
    rtl = None
    print('  (python-docx missing, the generator check is skipped: %s)' % ex)
if rtl:
    body = rtl.p_xml(HEB, bold=True, size=28, justify=True) + rtl.tbl_xml([HEB], [[HEB]], [4000])
    path = os.path.join(tempfile.mkdtemp(), 'x.docx')
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('word/document.xml', doc(body))
    check('what rtl_ooxml.py writes passes, errors and warnings', tool.check_file(path) == ([], []), tool.check_file(path))
    check('main: exit 0 on a clean file', tool.main([path]) == 0)

tmp = tempfile.mkdtemp()
for fname, body in [('t.docx', para('<w:sz w:val="32"/>')), ('same.docx', para('<w:sz w:val="32"/>')), ('worse.docx', para('<w:sz w:val="32"/>') + para('<w:b/>'))]:
    with zipfile.ZipFile(os.path.join(tmp, fname), 'w') as z:
        z.writestr('word/document.xml', doc(body))
t, same, worse = (os.path.join(tmp, n) for n in ('t.docx', 'same.docx', 'worse.docx'))
check('--base: what the template already had is not counted', tool.main(['--base', t, same]) == 0)
check('--base: a new problem still fails', tool.main(['--base', t, worse]) == 1)
check('without --base the same file fails', tool.main([same]) == 1)

print('\ndocx-he-check-test: %d passed, %d failed' % (passed, len(fails)))
sys.exit(1 if fails else 0)
