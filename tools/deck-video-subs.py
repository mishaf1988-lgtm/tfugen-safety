#!/usr/bin/env python3
"""Hebrew captions on a training video (21/11/2026, Michael in the questionnaire, after a screenshot of video skills:
"do it: captions on one video"): a worker can watch on the floor with no sound. The captions are the narration
itself (scenes.json, field 5), timed from the recordings the video was built from, and burned into the picture with
ffmpeg (libass), nothing leaves the machine.

  python3 tools/deck-video-subs.py <scenes.json> <work-dir with audio/N.wav> <in.mp4> <out.mp4> [--wide]

--wide (30/11/2026, the lying copy for a computer, DECISIONS 30/11/2026): the same captions at the same times, laid out
for 1920x1080 (PlayRes, longer lines, in the bottom strip tools/deck-video.py --wide keeps clear).

A scene lasts its narration + PAD and the voice starts LEAD into it (tools/deck-video.py). A narration is cut into
captions of at most MAXC characters at sentence ends, then at commas, then at spaces; each caption gets a share of
the scene's voice time by its length. Two lines to a caption."""
import json, os, re, subprocess, sys

PAD, LEAD = 1.2, 0.4      # as tools/deck-video.py
MAXC = 34                 # characters in one caption line at 1080 wide, font size 54
MARGIN_V = 170            # above the author line at the bottom
# the wide copy (30/11/2026): 1920x1080, font 44, about 56 characters a line, in the 190px strip above the author line
WIDE = {'x': 1920, 'y': 1080, 'maxc': 56, 'size': 44, 'margin': 64, 'side': 160}
TALL = {'x': 1080, 'y': 1920, 'maxc': MAXC, 'size': 54, 'margin': MARGIN_V, 'side': 40}


def dur(wav):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav],
                                capture_output=True, text=True, check=True).stdout.strip())


def chunks(text, maxc=MAXC):
    """Pure: the narration as caption lines, none longer than maxc unless one word is."""
    out = []
    for sent in re.split(r'(?<=[.!?])\s+', text.strip()):
        parts = [sent]
        for sep in (r'(?<=[,;:])\s+', r'\s+'):
            nxt = []
            for p in parts:
                if len(p) <= maxc: nxt.append(p); continue
                cur = ''
                for w in re.split(sep, p):
                    if cur and len(cur) + 1 + len(w) > maxc: nxt.append(cur); cur = w
                    else: cur = (cur + ' ' + w).strip()
                if cur: nxt.append(cur)
            parts = nxt
        out.extend(p for p in parts if p)
    return out


def cues(scenes, durs, maxc=MAXC):
    """Pure: [(start, end, text)] over the whole video."""
    res, t = [], 0.0
    for x, d in zip(scenes, durs):
        ls = chunks(x[5], maxc)
        cs = [' \\N'.join(ls[k:k + 2]) for k in range(0, len(ls), 2)]   # two lines a caption: no one-word caption left alone
        total = sum(len(c) for c in cs) or 1
        s = t + LEAD
        for c in cs:
            e = s + d * len(c) / total
            res.append((round(s, 2), round(e, 2), c)); s = e
        t += d + PAD
    return res


def stamp(sec):
    h = int(sec // 3600); m = int(sec % 3600 // 60); s = sec % 60
    return '%d:%02d:%05.2f' % (h, m, s)


def rtl(t):
    """Pure: a right-to-left mark around every line, or libass puts the closing full stop or colon on the right."""
    return ' \\N'.join('\u200f' + l.strip() + '\u200f' for l in t.replace('\n', ' ').split('\\N'))


def ass(cs, lay=TALL):
    head = '''[Script Info]
ScriptType: v4.00+
PlayResX: %(x)d
PlayResY: %(y)d
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: cap,Liberation Sans,%(size)d,&H00FFFFFF,&H00FFFFFF,&HC0000000,&HC0000000,1,0,0,0,100,100,0,0,3,10,0,2,%(side)d,%(side)d,%(margin)d,177

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
''' % lay
    return head + ''.join('Dialogue: 0,%s,%s,cap,,0,0,0,,%s\n' % (stamp(s), stamp(e), rtl(t)) for s, e, t in cs)


def main():
    a = [x for x in sys.argv[1:] if x != '--wide']
    if len(a) != 4 or len(sys.argv) - 1 - len(a) > 1: raise SystemExit(__doc__)
    lay = WIDE if '--wide' in sys.argv else TALL
    scenes = json.load(open(a[0], encoding='utf-8'))
    work, src, out = a[1], a[2], a[3]
    durs = [dur(os.path.join(work, 'audio', '%d.wav' % i)) for i in range(len(scenes))]
    cs = cues(scenes, durs, lay['maxc'])
    f = os.path.join(work, 'captions-wide.ass' if lay is WIDE else 'captions.ass'); open(f, 'w', encoding='utf-8').write(ass(cs, lay))
    r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-vf', 'ass=' + f.replace(':', r'\:'), '-c:a', 'copy', out])
    if r.returncode or not os.path.exists(out): raise SystemExit('ffmpeg failed')
    print('%d captions, last ends %.1f s, %s' % (len(cs), cs[-1][1], out))


if __name__ == '__main__':
    main()
