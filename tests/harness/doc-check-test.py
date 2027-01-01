#!/usr/bin/env python3
"""tools/doc-check.py (01/01/2027): the text of Word, PowerPoint and Excel comes out in reading order for the
doc-checker agent, a Word file with a Hebrew fault fails, a clean one passes, and the card that sends a saved
document to the check fires. Usage: python3 tests/harness/doc-check-test.py"""
import importlib.util, os, sys, tempfile, zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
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
        print('  \u2717 ' + name + ' ' + str(info)[:400])


tool = load('dc', 'tools/doc-check.py')
tmp = tempfile.mkdtemp()


def zipped(name, part, xml):
    path = os.path.join(tmp, name)
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr(part, xml)
    return path


W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'


def word(name, rpr):
    return zipped(name, 'word/document.xml', '<w:document %s><w:body><w:p><w:r><w:rPr>%s</w:rPr><w:t>%s</w:t></w:r><w:r><w:t> 2</w:t></w:r></w:p></w:body></w:document>' % (W, rpr, HEB))


bad = tool.check(word('bad.docx', '<w:b/>'), os.path.join(tmp, 'bad'))
check('Word with bold without bCs: not ok, named', not bad['ok'] and any('bCs' in x for x in bad['problems']), bad)
good = tool.check(word('good.docx', ''), os.path.join(tmp, 'good'))
check('the runs of one paragraph come out as one line', (HEB + ' 2') in open(good['text'], encoding='utf-8').read().split('\n'), good)
A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
p = zipped('s.pptx', 'ppt/slides/slide1.xml', '<s %s><a:p><a:r><a:t>%s</a:t></a:r></a:p></s>' % (A, HEB))
check('PowerPoint text is read', HEB in tool.office_text(p, '.pptx'))
x = zipped('x.xlsx', 'xl/sharedStrings.xml', '<sst><si><t>%s</t></si></sst>' % HEB)
check('Excel strings are read', HEB in tool.office_text(x, '.xlsx'))
check('a .doc is refused, not passed', tool.main([os.path.join(tmp, 'a.doc'), '--out', os.path.join(tmp, 'd')]) == 2)
cards = load('ac', 'tools/action-cards.py')
allc = cards.parse()
hit = lambda cmd: any(c['id'] == 'doc-check' for c in cards.for_action(allc, 'Bash', {'command': cmd}))
put = lambda f: 'bash project-files/routine-db.sh \'{"op":"od_put_pdf","agent":"project-x","why":"y","dir":"z","name":"%s","b64":"AA"}\'' % f
check('saving a Word file fires the doc-check card', hit(put('a.docx')), put('a.docx'))
check('saving a picture does not', not hit(put('a.jpg')))
print('\ndoc-check-test: %d passed, %d failed' % (passed, len(fails)))
sys.exit(1 if fails else 0)
