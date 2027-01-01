#!/usr/bin/env python3
"""Section key for a procedure (10/12/2026, Michael: "section key for procedures and standards").

Reads ONE Word file and writes one TSV line per section: doc, section, title, page, path, sha256 of the file, file date.
The key holds numbers and headings (for auto numbered internal procedures: the first words of the numbered line), never the text: the assistant finds the section here and reads it from the live
file (doc_read / pdf_read / ocr_txt), so a copy cannot go stale or leak a protected standard.

  python3 tools/section-index.py build <docx> --doc 26.03 --path "<path under the safety folder>" --out /tmp/keys/26.03.tsv   # internal procedures: never under the public repo
  python3 tools/section-index.py bundle <tsv>... --out keys.docx   # internal procedures: the keys live in OneDrive
  python3 tools/section-index.py check <docx> <tsv>        # exit 0 = the file is the one the key was built from, 1 = stale

Page = the page of a LibreOffice PDF of the file, so it can differ by one page from Word. The key says so (header line).
"""
import argparse, collections, datetime, hashlib, os, re, subprocess, sys, tempfile
import docx

BIDI = re.compile('[‎‏‪-‮⁦-⁩]')
NUM = re.compile(r'^(\d+(?:\.\d+)*)[.\s]+(\S.*)$')


def norm(s):
    return re.sub(r'\s+', ' ', re.sub('["\'\u05f4\u05f3\u201c\u201d]', '', BIDI.sub('', s))).strip()


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def sections(path):
    d = docx.Document(path)
    out, last = [], ''
    for p in d.paragraphs:
        t = norm(p.text)
        if not t:
            continue
        m = NUM.match(t)
        if m and len(m.group(1)) < 12:
            last = m.group(1)
            out.append((last, m.group(2)))
        elif len(t) <= 45 and not t.startswith('-') and not t.endswith('.') and last:
            out.append((last + '+', t))  # an unnumbered heading under section `last`
    return out


NUMBERED = re.compile(r'^(\d{1,2}(?:\.\d{1,3}){0,4})\.?\s+(\S.*)$')


def from_text(lines):
    """Sections of a file whose numbers are Word auto-numbering: the paragraphs hold no numbers, the LibreOffice
    text export does (01/01/2027: 16 of 17 procedures gave 0 sections)."""
    out = []
    for line in lines:
        m = NUMBERED.match(norm(line.lstrip('\ufeff')))
        if m and not m.group(1).split('.')[0] == '0' and int(m.group(1).split('.')[0]) <= 30:
            out.append((m.group(1), m.group(2)))
    return out


def exported(path):
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(['soffice', '--headless', '--convert-to', 'txt:Text (encoded):UTF8', '--outdir', td, path], check=True, capture_output=True, timeout=180)
        txt = os.path.join(td, os.path.splitext(os.path.basename(path))[0] + '.txt')
        return open(txt, encoding='utf-8-sig').read().split('\n')


def pages(path):
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', td, path], check=True, capture_output=True, timeout=180)
        pdf = os.path.join(td, os.path.splitext(os.path.basename(path))[0] + '.pdf')
        txt = subprocess.run(['pdftotext', pdf, '-'], check=True, capture_output=True, timeout=60).stdout.decode('utf-8')
    return [norm(x) for x in txt.split('\f') if x.strip()]


def build(a):
    secs, pg = sections(a.docx), pages(a.docx)
    lines = exported(a.docx)
    auto = from_text(lines)
    if len(auto) > 2 * len(secs):
        secs = auto
    if not secs:  # a file with headings that carry no number at all (the quality manual 01): the indented short lines
        secs = [('h%d' % i, t) for i, t in enumerate((norm(x) for x in lines if x.startswith('       ') and 2 < len(norm(x)) <= 45), 1)]
    cur, rows = 0, []
    for num, title in secs:
        found = None
        for n in (22, 12):  # a long key first, a short one when a line break or a quote broke the long one
            found = next((i for i in range(cur, len(pg)) if title[:n] in pg[i]), None)
            if found is not None:
                break
        if found is not None:
            cur = found
        rows.append((a.doc, num, title[:70], str(found + 1) if found is not None else '?'))
    mod = datetime.datetime.fromtimestamp(os.path.getmtime(a.docx)).strftime('%d/%m/%Y')
    core = docx.Document(a.docx).core_properties.modified
    fdate = core.strftime('%d/%m/%Y') if core else mod
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    with open(a.out, 'w', encoding='utf-8') as f:
        f.write('# section key %s | pages by a LibreOffice PDF of the file (Word may differ by one page) | numbers and headings only (N+ = an unnumbered heading after section N), read the text from the live file\n' % a.doc)
        f.write('# file=%s | sha256=%s | file_date=%s | built=%s | pages_total=%d\n' % (a.path, sha(a.docx), fdate, datetime.date.today().strftime('%d/%m/%Y'), len(pg)))
        for r in rows:
            f.write('\t'.join(r) + '\n')
    miss = [r for r in rows if r[3] == '?']
    print('%s: %d sections, %d pages, %d without a page' % (a.doc, len(rows), len(pg), len(miss)))
    return 0


def check(a):
    head = open(a.tsv, encoding='utf-8').read().split('\n')[1]
    m = re.search(r'sha256=(\w+)', head)
    ok = bool(m) and m.group(1) == sha(a.docx)
    print('same file' if ok else 'STALE: the file changed after the key was built; rebuild it')
    return 0 if ok else 1


def bundle(a):
    """One Word file of many keys, for OneDrive: the keys of internal procedures do not go into the public repo."""
    d = docx.Document()
    d.add_paragraph('\u05de\u05e4\u05ea\u05d7 \u05e1\u05e2\u05d9\u05e4\u05d9\u05dd \u05dc\u05e0\u05d4\u05dc\u05d9\u05dd | built=%s' % datetime.date.today().strftime('%d/%m/%Y'))
    d.add_paragraph('doc | section | title | page (a LibreOffice PDF, Word may differ by one page). Read the text from the live file, never quote from the key.')
    for k in sorted(a.tsv):
        lines = open(k, encoding='utf-8').read().split('\n')
        d.add_paragraph(lines[1])
        for line in lines[2:]:
            if line:
                d.add_paragraph(line.replace('\t', ' | '))
    d.save(a.out)
    print('%s: %d keys' % (a.out, len(a.tsv)))
    return 0


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd', required=True)
    b = sp.add_parser('build'); b.add_argument('docx'); b.add_argument('--doc', required=True); b.add_argument('--path', required=True); b.add_argument('--out', required=True)
    c = sp.add_parser('check'); c.add_argument('docx'); c.add_argument('tsv')
    m = sp.add_parser('bundle'); m.add_argument('tsv', nargs='+'); m.add_argument('--out', required=True)
    a = ap.parse_args()
    sys.exit({'build': build, 'check': check, 'bundle': bundle}[a.cmd](a))
