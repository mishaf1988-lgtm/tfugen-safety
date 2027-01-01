#!/usr/bin/env python3
"""A sample of the new, clearer permit (06/12/2026, dev-20261206061134-wjk5, Michael by voice: "maybe build a new form
that includes my signature and all the points more clearly, easier to read both when you open the permit and when you
close it"; and dev-20261206060927-d4rb: "it is not clear where it says the permit was closed").

One controlled form "work and safety permit" instead of the two old forms printed one after the other: the factory's
own Word file is the base (its header part with the logo and its footer with the certificates are kept byte for byte,
the header gets the form number and "page X of Y"), and the body is new, in tables:
  a status bar on top (approved / closed, with the closing time, the 30-minute check and who closed)
  1. the work's details   2. the kinds of work (all eight, the work's marked X)   3. the measures of each kind of the work
  as a checklist, the fire watch and the officer's conditions   4. the general rules   5. the approval, the officer's
  signature in its own cell (a hidden marker there, so the signature is drawn in a fixed, visible place)
  6. closing the permit: end date and time, the 30-minute check, the fire watch, who closed, a signature.

Only a SAMPLE for Michael's approval; the live permit (functions/_permit.js) does not change until he says "do it".
Usage: python3 tools/permit-sample.py <base.docx (a filled old permit, for its header, footer and logo)> <out-dir>
       [--sig sig.png] writes sample-open.docx / sample-closed.docx (and, with soffice, a preview PDF of each).
"""
import os
import re
import shutil
import subprocess
import sys
import zipfile
from xml.sax.saxutils import escape

MARK = 'qzxSgq'  # functions/_permit.js SIGN_MARK
FORM_NO = '18.01'
FORM_NAME = 'הרשאת עבודה ובטיחות'
NAVY, LIGHT, GREEN, GREY = '1F3864', 'DEEAF6', 'E2EFDA', 'D9D9D9'
W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
WIDTH = 9921  # A4 minus the template's margins (1134 + 851 twips)

# ---- the work (WK-0412-1 as the database and the closed permit of 04/12/2026 have it) ----
WORK = {
    'num': 'WK-0412-1', 'who': 'emp', 'con': 'עובדי המפעל',
    'wkr': 'ויטלי', 'sup': 'נחום', 'ph': '',
    'area': 'גג', 'dep': 'ייצור טוגנים',
    'ds': '04/12/2026', 'de': '04/12/2026', 'ts': '', 'te': '15:00',
    'desc': 'ריתוך צינור בגג',
    'cats': ['hot', 'rof'],
    'chk': {'hot': [1, 2, 5, 6], 'rof': [2]},
    'fw': 'ימונה על ידי האחראי נחום לפני תחילת הריתוך',
    'cond': [],
    'okd': '03/12/2026', 'owner': 'מיכאל פרייליך',
    'close': {'date': '04/12/2026', 'end': '15:00', 'c30': '15:30', 'by': 'נחום'},
}
# functions/api/works.js CATS (the kinds and their measures, in the app's own words)
CATS = [
    ('hot', 'עבודות חמות', ['היתר עבודה בחום', 'הרחקת חומרים דליקים לרדיוס 10 מטר או כיסוי בשמיכת ריתוך', 'מטף כיבוי באתר', 'עבודה בזוגות', 'בדיקת האזור בסיום העבודה', 'ציוד מגן אישי', 'בדיקה סופית 30 דקות אחרי הסיום', 'הציוד תקין', 'בידוד האזור']),
    ('hgt', 'עבודה בגובה', []),
    ('elc', 'עבודות חשמל', []),
    ('eng', 'ניתוק אנרגיה', []),
    ('lft', 'עבודות הנפה', []),
    ('chm', 'קרבת כימיקלים', []),
    ('cnf', 'חלל מוקף', []),
    ('rof', 'עבודה על גגות', ['שילוט', 'קו חיים תקין', 'אין עבודה לבד', 'הדרכה', 'הערכת סיכונים', 'עבודה לפי ההסמכה ותקנות העבודה על גגות']),
]
# the general rules of the old forms, shortened to one line each
RULES = [
    'להישמע להוראות הבטיחות של המפעל ולהשתמש בציוד מגן אישי לפי הסיכונים כל זמן העבודה. איסור עישון במבנה.',
    'אין לחסום מעברים, דרכי מילוט ואמצעי כיבוי.',
    'עבודה במתקנים ובמכונות רק אחרי הדרכה והוראות הפעלה. הרמה במכשיר הרמה רק על ידי מוסמך.',
    'לפני עבודה על מכונה או לוח חשמל: ניתוק, נעילה ותיוג (LOTO) ובדיקת אפס אנרגיה.',
    'לפני פתיחת קו, משאבה או מיכל שהכיל כימיקלים: לשחרר לחץ, לנקז ולשטוף לפי גיליון SDS של החומר.',
    'לשהות באזור העבודה בלבד. אין להזיז ציוד או להתחבר למקור אנרגיה בלי אישור נציג המפעל.',
]


# ---- OOXML in schema order (tools/rtl_ooxml.py rules: bidi, Arial, no left/right jc) ----
def run(text, bold=False, size=20, color=None, mark=False):
    b = '<w:b/><w:bCs/>' if bold else ''
    c = '<w:color w:val="%s"/>' % ('FFFFFF' if mark else color) if (color or mark) else ''
    sz = 16 if mark else size
    return ('<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>%s%s<w:sz w:val="%d"/><w:szCs w:val="%d"/><w:rtl/></w:rPr>'
            '<w:t xml:space="preserve">%s</w:t></w:r>') % (b, c, sz, sz, escape(text))


def para(runs, center=False, before=0, after=0, keep=False):
    kn = '<w:keepNext/>' if keep else ''
    jc = '<w:jc w:val="center"/>' if center else ''
    return ('<w:p><w:pPr>%s<w:bidi/><w:spacing w:before="%d" w:after="%d" w:line="240" w:lineRule="auto"/>%s<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:pPr>%s</w:p>'
            % (kn, before, after, jc, ''.join(runs)))


def cell(content, w, fill=None, span=1, center=False, valign='center', borders=None):
    gs = '<w:gridSpan w:val="%d"/>' % span if span > 1 else ''
    bd = ''
    if borders:
        bd = '<w:tcBorders>' + ''.join('<w:%s w:val="single" w:sz="%d" w:space="0" w:color="%s"/>' % (s, borders[0], borders[1]) for s in ['top', 'start', 'bottom', 'end']) + '</w:tcBorders>'
    shd = '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>' % fill if fill else ''
    paras = content if isinstance(content, list) else [content]
    body = ''.join(p if p.startswith('<w:p>') or p.startswith('<w:tbl>') else para([p], center=center) for p in paras) or para([])
    return ('<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>%s%s%s<w:vAlign w:val="%s"/></w:tcPr>%s</w:tc>' % (w, gs, bd, shd, valign, body))


def row(cells, height=None, exact=False, header=False, cant_split=True):
    tr = ''
    if height or header or cant_split:
        tr = '<w:trPr>%s%s%s</w:trPr>' % ('<w:cantSplit/>' if cant_split else '',
                                         '<w:trHeight w:val="%d" w:hRule="%s"/>' % (height, 'exact' if exact else 'atLeast') if height else '',
                                         '<w:tblHeader/>' if header else '')
    return '<w:tr>%s%s</w:tr>' % (tr, ''.join(cells))


def table(widths, rows, border='808080', bsz=4):
    grid = ''.join('<w:gridCol w:w="%d"/>' % w for w in widths)
    bd = ''.join('<w:%s w:val="single" w:sz="%d" w:space="0" w:color="%s"/>' % (s, bsz, border) for s in ['top', 'start', 'bottom', 'end', 'insideH', 'insideV'])
    return ('<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="%d" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>%s</w:tblBorders>'
            '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="28" w:type="dxa"/><w:start w:w="85" w:type="dxa"/><w:bottom w:w="28" w:type="dxa"/><w:end w:w="85" w:type="dxa"/></w:tblCellMar>'
            '<w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr>'
            '<w:tblGrid>%s</w:tblGrid>%s</w:tbl>') % (sum(widths), bd, grid, ''.join(rows))


def gap(twips=100):
    return '<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0" w:line="%d" w:lineRule="exact"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:pPr></w:p>' % twips


def heading(n, text, new_page=False):
    """A section title: one full-width navy row, kept with what follows; new_page = a page break before it."""
    t = table([WIDTH], [row([cell(para([run('%d. %s' % (n, text), True, 22, 'FFFFFF')], keep=True), WIDTH, NAVY)], cant_split=True)], NAVY)
    return ('<w:p><w:pPr><w:pageBreakBefore/><w:bidi/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:pPr></w:p>' + t) if new_page else t


def box(on):
    """A tick box as a bordered cell: X when ticked, empty when not (keyboard characters only)."""
    return cell(para([run('X' if on else ' ', True, 22, NAVY)], center=True), 340, 'FFFFFF' if not on else LIGHT, borders=(8, NAVY))


def checklist(items, ticked, cols=2):
    """items in a grid of cols x (box, label); the first item is the rightmost."""
    lw = (WIDTH - 340 * cols) // cols
    widths = [340, lw] * cols
    rows = []
    for i in range(0, len(items), cols):
        cs = []
        for j in range(cols):
            k = i + j
            if k < len(items):
                cs += [box(k in ticked), cell(run(items[k], k in ticked, 19), lw)]
            else:
                cs += [cell('', 340), cell('', lw)]
        rows.append(row(cs, 330))
    return table(widths, rows, 'BFBFBF')


def label_rows(pairs, lw=1900):
    """label | value | label | value rows; a pair with span=True takes the whole row."""
    vw = (WIDTH - 2 * lw) // 2
    rows = []
    for p in pairs:
        if len(p) == 2:
            rows.append(row([cell(run(p[0], True, 19), lw, LIGHT), cell(run(p[1], False, 20), WIDTH - lw, span=3)], 380))
        else:
            rows.append(row([cell(run(p[0], True, 19), lw, LIGHT), cell(run(p[1], False, 20), vw),
                             cell(run(p[2], True, 19), lw, LIGHT), cell(run(p[3], False, 20), WIDTH - 2 * lw - vw)], 380))
    return table([lw, vw, lw, WIDTH - 2 * lw - vw], rows, 'BFBFBF')


def body(w, closed):
    D = w
    blank = '_____________'
    out = []
    # the status bar: a big title and four cells under it (a label above each value)
    if closed:
        c = D['close']
        title, fg, bg, edge = '\u05d4\u05d4\u05e8\u05e9\u05d0\u05d4 \u05e0\u05e1\u05d2\u05e8\u05d4', 'FFFFFF', '404040', '404040'
        facts = [('\u05ea\u05d0\u05e8\u05d9\u05da \u05e1\u05d9\u05d5\u05dd', c['date']), ('\u05e9\u05e2\u05ea \u05e1\u05d9\u05d5\u05dd', c['end']),
                 ('\u05d1\u05d3\u05d9\u05e7\u05ea 30 \u05d3\u05e7\u05d5\u05ea', c['c30'] or '-'), ('\u05e0\u05e1\u05d2\u05e8\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9', c['by'])]
    else:
        title, fg, bg, edge = '\u05de\u05d0\u05d5\u05e9\u05e8\u05ea \u05dc\u05d1\u05d9\u05e6\u05d5\u05e2', '375623', GREEN, '548235'
        facts = [('\u05d0\u05d5\u05e9\u05e8\u05d4 \u05d1\u05ea\u05d0\u05e8\u05d9\u05da', D['okd']), ('\u05ea\u05d0\u05e8\u05d9\u05da \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', D['ds']),
                 ('\u05e2\u05d3 \u05d4\u05e9\u05e2\u05d4', D['te'] or '-'), ('\u05d1\u05e1\u05d9\u05d5\u05dd \u05d4\u05e2\u05d1\u05d5\u05d3\u05d4', '\u05dc\u05e1\u05d2\u05d5\u05e8 \u05d1\u05de\u05e7\u05d8\u05e2 6')]
    q = WIDTH // 4
    qs = [q, q, q, WIDTH - 3 * q]
    out.append(table(qs, [
        row([cell(para([run(title, True, 32, fg)], center=True), WIDTH, bg, span=4)], 560),
        row([cell([para([run(k, False, 16, fg)], center=True), para([run(v, True, 22, fg)], center=True)], qs[i], bg) for i, (k, v) in enumerate(facts)], 560),
    ], edge, 12))
    out.append(gap(140))
    # 1. details
    out.append(heading(1, 'פרטי העבודה'))
    who = D['con'] if D['who'] == 'ctr' else 'עובדי אחזקה של המפעל'
    out.append(label_rows([
        ('מספר הרשאה', D['num'], 'מבצע', who),
        ('שמות העובדים', D['wkr'], 'אחראי בשטח', D['sup'] + (' | ' + D['ph'] if D['ph'] else '')),
        ('מקום: אזור', D['area'], 'מחלקה', D['dep']),
        ('תאריכים', D['ds'] + (' עד ' + D['de'] if D['de'] and D['de'] != D['ds'] else ''), 'שעות', (D['ts'] or blank) + ' עד ' + (D['te'] or blank)),
        ('תיאור העבודה', D['desc']),
    ]))
    out.append(gap(140))
    # 2. kinds
    out.append(heading(2, 'סוגי העבודה (מסומן X = יש בעבודה הזו)'))
    kinds = [t for k, t, _ in CATS]
    out.append(checklist(kinds, {i for i, (k, _, _) in enumerate(CATS) if k in D['cats']}, 4))
    out.append(gap(140))
    # 3. measures per kind of the work
    out.append(heading(3, 'אמצעי הבטיחות הנדרשים (X = נדרש ואושר)'))
    for k, t, items in CATS:
        if k not in D['cats']:
            continue
        out.append(table([WIDTH], [row([cell(para([run(t, True, 20, NAVY)], keep=True), WIDTH, LIGHT)], 300)], 'BFBFBF'))
        out.append(checklist(items, set(D['chk'].get(k, []))))
        if k == 'hot':
            out.append(label_rows([('צופה האש', D['fw'] or blank)]))
    if D['cond']:
        out.append(label_rows([('תנאי ממונה הבטיחות', ' | '.join('%d. %s' % (i + 1, x) for i, x in enumerate(D['cond'])))]))
    out.append(gap(140))
    # 4. general rules
    out.append(heading(4, new_page=True, text='כללי בטיחות לכל עבודה'))
    out.append(table([WIDTH], [row([cell([para([run('%d. %s' % (i + 1, r), False, 18)], after=20) for i, r in enumerate(RULES)], WIDTH)])], 'BFBFBF'))
    out.append(gap(140))
    # 5. approval: the signature in its own cell
    out.append(heading(5, 'אישור ההרשאה'))
    sw = 3000
    lw, vw = 1900, WIDTH - 1900 - sw
    sig_cell = cell([para([run('חתימת ממונה הבטיחות', True, 16, '7F7F7F')], center=True),
                     para([run(MARK, mark=True)], center=True)], sw, valign='top', borders=(8, NAVY))
    out.append(table([lw, vw, sw], [
        row([cell(run('הוגשה על ידי', True, 19), lw, LIGHT), cell(run(D['sup'] + ' (אחראי בשטח)', False, 20), vw), sig_cell.replace('<w:tcPr>', '<w:tcPr><w:vMerge w:val="restart"/>', 1)], 500),
        row([cell(run('אושרה על ידי', True, 19), lw, LIGHT), cell(run(D['owner'] + ', ממונה הבטיחות', True, 20), vw), '<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/><w:vMerge/></w:tcPr><w:p><w:pPr><w:bidi/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:pPr></w:p></w:tc>' % sw], 500),
        row([cell(run('תאריך האישור', True, 19), lw, LIGHT), cell(run(D['okd'], False, 20), vw), '<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/><w:vMerge/></w:tcPr><w:p><w:pPr><w:bidi/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:pPr></w:p></w:tc>' % sw], 500),
    ], 'BFBFBF'))
    out.append(para([run('הצהרת המבצע: קיבלתי, קראתי והבנתי את הנחיות הבטיחות, קיבלתי הדרכה ואשגיח על העובדים.', False, 17)], before=60, after=40, keep=True))
    lw2 = 1900
    vw2 = (WIDTH - 3 * lw2) // 3
    out.append(table([lw2, vw2, lw2, vw2, lw2, WIDTH - 3 * lw2 - 2 * vw2], [
        row([cell(run('שם המבצע', True, 18), lw2, LIGHT), cell('', vw2), cell(run('תאריך', True, 18), lw2, LIGHT), cell('', vw2), cell(run('חתימה', True, 18), lw2, LIGHT), cell('', WIDTH - 3 * lw2 - 2 * vw2)], 420),
        row([cell(run('מנהל מחלקה/אחזקה', True, 18), lw2, LIGHT), cell('', vw2), cell(run('תאריך', True, 18), lw2, LIGHT), cell('', vw2), cell(run('חתימה', True, 18), lw2, LIGHT), cell('', WIDTH - 3 * lw2 - 2 * vw2)], 420),
    ], 'BFBFBF'))
    out.append(gap(140))
    # 6. closing
    out.append(heading(6, 'סגירת ההרשאה' + (' (נסגרה)' if closed else ' (ממלאים בסיום העבודה)')))
    c = D['close'] if closed else {'date': '', 'end': '', 'c30': '', 'by': ''}
    hot = 'hot' in D['cats']
    fill = GREY if closed else None
    pairs = [
        ('תאריך סיום', c['date'], 'שעת סיום', c['end']),
        ('בדיקת 30 דקות אחרי הסיום', (c['c30'] and 'בוצעה בשעה ' + c['c30']) if hot else 'לא נדרשת (אין עבודה חמה)',
         'צופה האש', ''),
        ('נסגרה על ידי', c['by'], 'חתימה', ''),
    ]
    lw3 = 2100
    vw3 = (WIDTH - 2 * lw3) // 2
    rows = []
    for a, b, x, y in pairs:
        rows.append(row([cell(run(a, True, 19), lw3, LIGHT), cell(run(b, True, 21), vw3, fill if b else None),
                         cell(run(x, True, 19), lw3, LIGHT), cell(run(y, True, 21), WIDTH - 2 * lw3 - vw3, fill if y else None)], 460))
    out.append(table([lw3, vw3, lw3, WIDTH - 2 * lw3 - vw3], rows, NAVY, 8))
    out.append(para([run('הסוגר מאשר: העבודה הסתיימה, המקום נקי ובטוח, הנעילות הוסרו והציוד חזר לשירות.', False, 17)], before=60))
    return ''.join(out)


def header_xml(old):
    """The factory header: logo (the template's own image, rId1) on the right, the form's name in the middle,
    form number and page X of Y on the left. Keeps the root element and its namespaces of the original header."""
    root_open = re.match(r'[\s\S]*?<w:hdr\b[^>]*>', old).group(0)
    fld = lambda instr: ('<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>'
                         '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr><w:instrText xml:space="preserve"> %s </w:instrText></w:r>'
                         '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>'
                         '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr><w:t>1</w:t></w:r>'
                         '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>') % instr
    cx, cy = int(118 * 12700), int(118 * 12700 * 321 / 630)
    logo = ('<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="%d" cy="%d"/><wp:docPr id="901" name="logo"/>'
            '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="901" name="logo"/><pic:cNvPicPr/></pic:nvPicPr>'
            '<pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="%d" cy="%d"/></a:xfrm>'
            '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>') % (cx, cy, cx, cy)
    pg = ('<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>' + run('עמוד ', size=18) + fld('PAGE')
          + run(' מתוך ', size=18) + fld('NUMPAGES') + '</w:p>')
    widths = [2600, 4321, 3000]
    t = table(widths, [row([
        cell('<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>' + logo + '</w:p>', widths[0]),
        cell([para([run(FORM_NAME, True, 30, NAVY)], center=True),
              para([run('עבודות בסיכון גבוה', False, 18, '595959')], center=True)], widths[1]),
        cell([para([run('מספר טופס: ' + FORM_NO, True, 18)], center=True),
              para([run('מהדורה 1', False, 16)], center=True), para([run('ת. עדכון: 06/12/2026', False, 16)], center=True), pg], widths[2]),
    ], cant_split=True)], NAVY, 8)
    return root_open + t + '<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:pPr></w:p></w:hdr>'


def build(base, out, closed):
    zin = zipfile.ZipFile(base)
    files = {it.filename: zin.read(it.filename) for it in zin.infolist()}
    doc = files['word/document.xml'].decode('utf-8')
    sect = re.search(r'<w:sectPr\b[\s\S]*?</w:sectPr>', doc).group(0)
    # a margin for the new header table, no different-first-page header
    sect = re.sub(r'<w:pgMar [^>]*/>', '<w:pgMar w:top="2400" w:right="1134" w:bottom="1700" w:left="851" w:header="340" w:footer="340" w:gutter="0"/>', sect)
    start = doc.index('<w:body>') + len('<w:body>')
    new = doc[:start] + body(WORK, closed) + sect + '</w:body></w:document>'
    zout = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED)
    for it in zin.infolist():
        data = files[it.filename]
        if it.filename == 'word/document.xml':
            data = new.encode('utf-8')
        elif it.filename in ('word/header1.xml', 'word/header2.xml', 'word/header3.xml'):
            data = header_xml(files['word/header2.xml'].decode('utf-8')).encode('utf-8')
        elif it.filename in ('word/_rels/header1.xml.rels', 'word/_rels/header3.xml.rels'):
            data = files['word/_rels/header2.xml.rels']
        zout.writestr(it, data)
    for h in ('header1', 'header3'):
        if 'word/_rels/%s.xml.rels' % h not in files:
            zout.writestr('word/_rels/%s.xml.rels' % h, files['word/_rels/header2.xml.rels'])
    zout.close()


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    base, outdir = argv[0], argv[1]
    os.makedirs(outdir, exist_ok=True)
    for closed in (False, True):
        p = os.path.join(outdir, 'sample-%s.docx' % ('closed' if closed else 'open'))
        build(base, p, closed)
        print(p)
        if shutil.which('soffice'):
            subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', outdir, p], capture_output=True, timeout=180)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
