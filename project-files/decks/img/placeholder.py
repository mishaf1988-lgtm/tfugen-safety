#!/usr/bin/env python3
"""A general picture made in code: a framed grey rectangle with a caption (25/12/2026).

The decks are in a public repository, so a photo taken inside the factory is not kept here; the slide that showed
one shows this instead. Usage:
    python3 project-files/decks/img/placeholder.py <out.jpg> <width> <height> "<caption>" ["<second line>"]
The two tank pictures (img/cleaning, img/confined) were made with:
    placeholder.py <dir>/tank-placeholder.jpg 720 860 "מיכל פתוח" "איור כללי"
"""
import sys

from PIL import Image, ImageDraw, ImageFont, features

FONTS = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
         '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']


def _font(size):
    for p in FONTS:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            pass
    raise SystemExit('placeholder.py: no font with Hebrew letters found (' + ', '.join(FONTS) + ')')


def _heb(t):
    """Hebrew runs right to left: libraqm lays it out; without it the letters are put in visual order by hand."""
    return t if features.check('raqm') else t[::-1]


def make(out, w, h, lines):
    im = Image.new('RGB', (w, h), (255, 255, 255))
    d = ImageDraw.Draw(im)
    m = max(8, min(w, h) // 18)
    d.rectangle([m, m, w - m, h - m], fill=(228, 233, 238), outline=(110, 125, 140), width=max(3, m // 6))
    sizes = [max(18, w // 9)] + [max(14, w // 16)] * (len(lines) - 1)
    gap = max(10, h // 40)
    boxes = []
    for t, s in zip(lines, sizes):
        f = _font(s)
        kw = {'direction': 'rtl'} if features.check('raqm') else {}
        bb = d.textbbox((0, 0), _heb(t), font=f, **kw)
        boxes.append((t, f, bb, kw))
    total = sum(b[2][3] - b[2][1] for b in boxes) + gap * (len(boxes) - 1)
    y = (h - total) / 2
    for i, (t, f, bb, kw) in enumerate(boxes):
        d.text(((w - (bb[2] - bb[0])) / 2 - bb[0], y - bb[1]), _heb(t), fill=(45, 60, 75) if i == 0 else (95, 110, 125), font=f, **kw)
        y += bb[3] - bb[1] + gap
    im.save(out, quality=88)


if __name__ == '__main__':
    if len(sys.argv) < 5:
        raise SystemExit(__doc__)
    make(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:])
