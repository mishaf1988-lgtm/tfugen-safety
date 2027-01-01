#!/usr/bin/env python3
"""A NEW controlled document on the factory's design template 13.07 (14/12/2026, dev-20261214050231-jg4q: three cyber
drafts for toxin permit 70011). 13.07 is a design source only, never the document number (DECISIONS 24/10/2026, lesson 149).

Usage: python3 tools/doc-1307.py --template <13.07.docx> --spec <spec.json> --out <dir/name-without-ext>

The template = '15_תיק ניהול הבטיחות ונהלים/נהלים - מערכת ניהול משולבת 2025/13.07 - פריסת גלאי אמוניה - 28.04.2026.docx'
fetched as it is (tools/od-get.sh). Its default header (header2.xml: logo, title table, "עמוד PAGE מתוך NUMPAGES",
update date) is used on every page; the body is replaced.

spec.json:
  "header": {"proc": "<procedure / area>", "title": "<document name>", "doc_no": "<number or a pending text>",
             "date": "DD/MM/YYYY"}   replaces the four texts of the template's header table.
  "need": ["<text>"]   optional texts that must be in the file (a name, a date).
  "blocks": [ {"h": "<heading>"} | {"p": "<paragraph>", "bold": false} |
              {"table": {"head": [...], "rows": [[...], ...], "widths": [twips, ...]}} ]   first column = RIGHTMOST.

Content that must not be public (a cyber gap list, people) stays OUT of this repo (it is public): keep the spec in the
server state (routine-db state_set) or in the scratchpad, like tools/investigation-doc.py keeps its JSON.

Writes <out>.docx and, when soffice exists, <out>.pdf (LibreOffice, for the check only; the PDF to FILE is Microsoft's:
od_put_pdf the .docx, then op od_pdf). Exits 1 when the logo or the page field is lost, or a paragraph has bidi with
jc=right (Word shows it on the left, lesson 317). Prints one JSON line."""
import argparse, importlib.util, json, os, re, shutil, subprocess, sys, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pydeps  # noqa: E402
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 25/12/2026)
pydeps.ensure((('lxml', 'lxml'), ('docx', 'python-docx')))
from rtl_ooxml import p_xml, tbl_xml  # noqa: E402

ACCEPT = internal_path('project-files/doc-review/accept_docx.py')
OLD = {  # the texts of the 13.07 header table (28/04/2026) -> spec.header keys
    'proc': 'מכשור לניטור מדידה ובקרה',
    'title': 'פריסת אמצעי גילוי',
    'doc_no': 'תיעוד 13.07',
    'date': 'ת. עדכון',
}
DATE_LABEL = 'ת. עדכון: '
P_RE = re.compile(r'<w:p\b[^>]*>.*?</w:p>', re.S)
T_RE = re.compile(r'(<w:t(?:\s[^>]*)?>)(.*?)(</w:t>)', re.S)
SLOT = '\u0000SLOT\u0000'


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def set_par_text(par, new):
    """The whole visible text of one paragraph -> new, kept in its first w:t (its run keeps the font)."""
    first = [True]

    def sub(m):
        if first[0]:
            first[0] = False
            return m.group(1).replace('<w:t>', '<w:t xml:space="preserve">') + esc(new) + m.group(3)
        return m.group(1) + m.group(3)
    return T_RE.sub(sub, par)


def par_text(par):
    return ''.join(m.group(2) for m in T_RE.finditer(par))


def fix_header(xml, hdr):
    done = set()

    def one(m):
        par = m.group(0)
        txt = par_text(par).strip()
        for k, old in OLD.items():
            if k in done or k not in hdr or old not in txt:
                continue
            done.add(k)
            return set_par_text(par, DATE_LABEL + hdr[k] if k == 'date' else hdr[k])
        return par
    out = P_RE.sub(one, xml)
    missing = [k for k in hdr if k not in done]
    if missing:
        raise SystemExit('header: not found in the template: %s' % missing)
    return out


def body_xml(blocks):
    parts = []
    for b in blocks:
        if 'h' in b:
            parts.append(p_xml(b['h'], bold=True, size=24, before=160, after=80, keep=True, color='1F4E79'))
        elif 'p' in b:
            parts.append(p_xml(b['p'], bold=b.get('bold', False), size=b.get('size', 22), justify=b.get('justify', False)))
        elif 'table' in b:
            t = b['table']
            parts.append(tbl_xml(t['head'], t['rows'], t['widths']))
            parts.append(p_xml('', after=40))
    # strip the namespace declarations rtl_ooxml adds per element (the document root already declares w)
    return re.sub(r'\sxmlns:\w+="[^"]*"', '', ''.join(parts))


def he_gate(template, docx, need):
    s = importlib.util.spec_from_file_location('docx_he_check', os.path.join(HERE, 'docx-he-check.py'))
    he = importlib.util.module_from_spec(s)
    s.loader.exec_module(he)
    # the body is written anew here, so what the template's body already had does not excuse it
    return he.gate(template, docx, need or (), fresh=('word/document.xml',))


def build(template, spec, out):
    tmp = tempfile.mkdtemp(prefix='d1307-')
    clean = os.path.join(tmp, 'clean.docx')
    subprocess.run([sys.executable, '-I', ACCEPT, template, clean], check=True, capture_output=True)
    zin = zipfile.ZipFile(clean)
    files = {n: zin.read(n) for n in zin.namelist()}
    doc = files['word/document.xml'].decode('utf8')
    i, j = doc.index('<w:body>') + len('<w:body>'), doc.index('<w:sectPr')
    doc = doc[:i] + body_xml(spec['blocks']) + doc[j:]
    files['word/document.xml'] = doc.encode('utf8')
    rels = files['word/_rels/document.xml.rels'].decode('utf8')
    m = re.search(r'<w:headerReference w:type="default" r:id="(rId\d+)"', doc)
    hname = 'word/' + re.search(r'Id="%s"[^>]*Target="([^"]+)"' % m.group(1), rels).group(1)
    files[hname] = fix_header(files[hname].decode('utf8'), spec['header']).encode('utf8')
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with zipfile.ZipFile(out + '.docx', 'w', zipfile.ZIP_DEFLATED) as z:
        for n, data in files.items():
            z.writestr(n, data)
    h = files[hname].decode('utf8')
    bad = []
    if 'r:embed=' not in h and '<v:imagedata' not in h:
        bad.append('logo missing in the header')
    if 'PAGE' not in h or 'NUMPAGES' not in h:
        bad.append('page X of Y field missing')
    for par in P_RE.findall(doc):
        if '<w:bidi/>' in par and '<w:jc w:val="right"/>' in par:
            bad.append('a paragraph has bidi with jc=right')
            break
    he_errs, he_warns = he_gate(clean, out + '.docx', spec.get('need'))
    bad += he_errs
    pdf, pages = None, None
    exe = shutil.which('soffice') or shutil.which('libreoffice')
    if exe:
        prof = tempfile.mkdtemp(prefix='lo-')
        subprocess.run([exe, '-env:UserInstallation=file://' + prof, '--headless', '--convert-to', 'pdf', '--outdir',
                        os.path.dirname(os.path.abspath(out)), out + '.docx'], capture_output=True, timeout=180)
        shutil.rmtree(prof, ignore_errors=True)
        pdf = out + '.pdf'
        if os.path.exists(pdf) and shutil.which('pdfinfo'):
            info = subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout
            mm = re.search(r'Pages:\s+(\d+)', info)
            pages = int(mm.group(1)) if mm else None
    shutil.rmtree(tmp, ignore_errors=True)
    return {'ok': not bad, 'docx': out + '.docx', 'pdf': pdf, 'pages': pages, 'errors': bad, 'word_warnings': he_warns[:5]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--template', required=True)
    ap.add_argument('--spec', required=True)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    spec = json.load(open(a.spec, encoding='utf8'))
    r = build(a.template, spec, a.out)
    print(json.dumps(r, ensure_ascii=False))
    sys.exit(0 if r['ok'] else 1)


if __name__ == '__main__':
    main()
