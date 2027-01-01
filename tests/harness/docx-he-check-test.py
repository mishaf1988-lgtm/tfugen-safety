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

def build(name, body, header=None):
    path = os.path.join(tmp, name)
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('word/document.xml', doc(body))
        if header:
            z.writestr('word/header1.xml', doc(header))
    return path


form = build('form.docx', para('<w:sz w:val="24"/>'), para(text='13.07'))
filled = build('filled.docx', para('<w:sz w:val="24"/>') + para('<w:sz w:val="24"/>', text=HEB + ' 2'))
e, w = tool.gate(form, filled)
check('a value in the form\'s own formatting: a warning, not an error', e == [] and len(w) == 1, (e, w))
e, w = tool.gate(form, build('thin.docx', para('<w:sz w:val="24"/>') + para('<w:b/>')))
check('a kind of problem the form did not have: an error', len(e) == 1 and 'bCs' in e[0], (e, w))
e, w = tool.gate(form, filled, fresh=('word/document.xml',))
check('a body written anew is not excused by the template body', len(e) == 2, (e, w))
DATE, NAME = '01/01/2027', '\u05de\u05d9\u05db\u05d0\u05dc'
dated = build('dated.docx', para(text=NAME), '<w:p><w:r><w:t>01/01/</w:t></w:r><w:r><w:t>2027</w:t></w:r></w:p>')
check('need: date split over two runs in the header and a name in the body are found', tool.missing_texts(dated, [DATE, NAME]) == [])
e, w = tool.gate(form, form, [DATE])
check('need: a missing date is an error', len(e) == 1 and DATE in e[0], (e, w))
check('main --need: exit 1 when missing, 0 when there', tool.main(['--need', DATE, form]) == 1 and tool.main(['--base', dated, '--need', DATE, dated]) == 0)

if rtl:
    d13 = load('d13', 'tools/doc-1307.py')
    labels = ''.join('<w:p><w:r><w:t>%s</w:t></w:r></w:p>' % t for t in d13.OLD.values())
    tpl13 = os.path.join(tmp, '1307.docx')
    with zipfile.ZipFile(tpl13, 'w') as z:
        z.writestr('word/document.xml', doc(para() + '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/></w:sectPr>').decode().replace(NS, NS + ' xmlns:r="urn:r"'))
        z.writestr('word/_rels/document.xml.rels', '<Relationships><Relationship Id="rId1" Target="header2.xml"/></Relationships>')
        z.writestr('word/header2.xml', doc(labels + '<w:p><w:r><w:t>PAGE NUMPAGES</w:t></w:r></w:p>').decode().replace('</w:body>', '<v:imagedata xmlns:v="urn:v"/></w:body>'))
    spec13 = {'header': {'date': DATE}, 'blocks': [{'p': HEB}], 'need': [DATE]}
    r = d13.build(tpl13, spec13, os.path.join(tmp, 'n13'))
    check('doc-1307: the gate runs and passes', r['ok'], r)
    r = d13.build(tpl13, dict(spec13, need=[NAME]), os.path.join(tmp, 'n13b'))
    check('doc-1307: a missing name fails the build', not r['ok'] and NAME in ' '.join(r['errors']), r)

print('\ndocx-he-check-test: %d passed, %d failed' % (passed, len(fails)))
sys.exit(1 if fails else 0)
