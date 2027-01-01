#!/usr/bin/env python3
"""Prepares a finished document for the reading check (01/01/2027, Michael: "an agent or something that checks that
documents are laid out right after they are produced or fixed, in Hebrew, with no mistakes"). One command for Word,
Excel, PowerPoint or PDF: runs the machine checks there are (docx-he-check.py, pdf-visual-check.py), writes the text
in reading order to <out>/text.txt and, when soffice and poppler exist, renders the pages to <out>/page-*.png, so the
doc-checker agent (.claude/agents/doc-checker.md) can read both.
Usage: python3 tools/doc-check.py <file> --out <dir> [--base template.docx] [--need TEXT]...
Exit 0 = the machine checks passed (the reading is still to be done), 1 = they found errors, 2 = cannot read the file."""
import argparse, glob, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from xml.etree import ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
MAX_PART = 20_000_000
MAX_PAGES = 15
# zip parts holding the words a reader sees
TEXT_PARTS = {'.docx': r'word/(document|header[\w-]*|footer[\w-]*|footnotes)\.xml$',
              '.pptx': r'ppt/(slides/slide|notesSlides/notesSlide)\d+\.xml$',
              '.xlsx': r'xl/(sharedStrings|worksheets/sheet\d+)\.xml$'}


def local(tag):
    return tag.rsplit('}', 1)[-1]


def office_text(path, ext):
    """One line per paragraph (Word, PowerPoint) or per string (Excel)."""
    out = []
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if re.match(TEXT_PARTS[ext], n) and z.getinfo(n).file_size <= MAX_PART]
        for name in sorted(names, key=lambda n: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', n)]):
            # a sheet's cells hold numbers of shared strings; only its inline strings are text
            block = ('si', 'is') if ext == '.xlsx' else ('p',)
            lines = [''.join(t.text or '' for t in el.iter() if local(t.tag) == 't')
                     for el in ET.fromstring(z.read(name)).iter() if local(el.tag) in block]
            lines = [x for x in lines if x.strip()]
            if lines:
                out += ['== %s ==' % name] + lines
    return '\n'.join(out)


def run(args, timeout=300):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)


def check(path, out, base=None, need=()):
    ext = os.path.splitext(path)[1].lower()
    if ext not in TEXT_PARTS and ext != '.pdf':
        raise ValueError('only .docx .xlsx .pptx .pdf (a .doc: convert it first)')
    os.makedirs(out, exist_ok=True)
    problems, notes = [], []
    pdf = path if ext == '.pdf' else None
    text = '' if ext == '.pdf' else office_text(path, ext)
    if ext == '.docx':
        args = [sys.executable, '-I', os.path.join(HERE, 'docx-he-check.py')] + (['--base', base] if base else [])
        for t in need:
            args += ['--need', t]
        r = run(args + [path])
        problems += [x.strip() for x in r.stdout.splitlines() if x.strip().startswith('ERROR')]
        if r.returncode not in (0, 1):
            notes.append('the Word check did not run')
    exe = shutil.which('soffice') or shutil.which('libreoffice')
    if not pdf and exe:
        prof = tempfile.mkdtemp(prefix='lo-')
        run([exe, '-env:UserInstallation=file://' + prof, '--headless', '--convert-to', 'pdf', '--outdir', out, os.path.abspath(path)])
        shutil.rmtree(prof, ignore_errors=True)
        made = os.path.join(out, os.path.splitext(os.path.basename(path))[0] + '.pdf')
        pdf = made if os.path.exists(made) else None
    if not pdf:
        notes.append('no PDF here: the layout was NOT checked')
    else:
        if ext == '.pdf' and shutil.which('pdftotext'):
            text = run(['pdftotext', '-layout', pdf, '-']).stdout
        # the page rules (logo and page X of Y on every page) are for documents, not slides or sheets
        if ext in ('.docx', '.pdf'):
            r = run([sys.executable, '-I', os.path.join(HERE, 'pdf-visual-check.py'), pdf])
            problems += ['layout: ' + x for x in r.stderr.splitlines() if x.strip()][:30]
        if shutil.which('pdftoppm'):
            run(['pdftoppm', '-r', '70', '-png', '-l', str(MAX_PAGES), pdf, os.path.join(out, 'page')])
    with open(os.path.join(out, 'text.txt'), 'w', encoding='utf-8') as f:
        f.write(text)
    return {'ok': not problems, 'text': os.path.join(out, 'text.txt'), 'pages': sorted(glob.glob(os.path.join(out, 'page*.png'))),
            'problems': problems, 'notes': notes}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('file')
    ap.add_argument('--out', required=True)
    ap.add_argument('--base')
    ap.add_argument('--need', action='append', default=[])
    a = ap.parse_args(argv)
    try:
        r = check(a.file, a.out, a.base, a.need)
    except (ValueError, OSError, zipfile.BadZipFile, ET.ParseError, subprocess.SubprocessError) as e:
        print('cannot check: %s' % e, file=sys.stderr)
        return 2
    print(json.dumps(r, ensure_ascii=False))
    return 0 if r['ok'] else 1


if __name__ == '__main__':
    sys.exit(main())
