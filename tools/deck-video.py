#!/usr/bin/env python3
"""Training video from a deck's scenes (20/11/2026, Michael: "do it: both, all the slides", boiler and induction,
after the work-at-height trial; DECISIONS 20/11/2026). The height video's index.html was written by hand; this tool
builds the same composition from scenes.json, so every deck gets the same look.

scenes.json: a list of scenes, each [kind, tag, title, lines, warn, narration, image?]
  kind 'title' (the cover), 'list', 'photo' (a list with image = [file, credit] above it), or 'anim' (a list with a
  moving drawing above it, x[6] = a name from tools/deck_anim.py NAMES; 21/11/2026).
  narration: 4-300 characters (tts_probe), numbers in words.

Usage:
  python3 tools/deck-video.py tts  <scenes.json> <workdir>      narration per scene -> <workdir>/audio/<i>.wav (skips existing)
  python3 tools/deck-video.py html <scenes.json> <workdir>      -> <workdir>/index.html, timed by the audio lengths
  python3 tools/deck-video.py html <scenes.json> <workdir> --wide  -> <workdir>/index-wide.html, 1920x1080 for a computer
  python3 tools/deck-video.py split <scenes.json> <workdir> <video.mp4>
        the narration back out of a video this tool built -> <workdir>/audio/<i>.wav, no recording (30/11/2026)
Wide (30/11/2026, Michael in the questionnaire: "do it: a lying version for the computer, a standing one for the phone";
DECISIONS 30/11/2026): the same scenes, the same timing and the same voice, laid out 16:9: the list beside the photo or
the drawing, short lines in two columns. The talk page shows it on a computer, the standing one on a phone.
Then, in a hyperframes project (project-files/decks/video/README.md): copy index.html, audio/, logo.jpg and the
images, and render.
"""
import base64, html, json, os, re, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import deck_anim  # noqa: E402
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 25/12/2026)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BY = 'הוכן על ידי: מיכאל פרייליך, ממונה בטיחות ואיכות הסביבה'
PAD, LEAD = 1.2, 0.4   # a scene = its narration + 1.2 s; the voice starts 0.4 s in (as the height video)

CSS = '''*{margin:0;padding:0;box-sizing:border-box} html,body{width:1080px;height:1920px;overflow:hidden;background:#0b2545}
#root{width:1080px;height:1920px;position:relative;font-family:"Liberation Sans","DejaVu Sans",sans-serif;direction:rtl}
.scene{position:absolute;inset:0;padding:150px 80px 120px;background:linear-gradient(180deg,#0b2545 0%,#13315c 100%);color:#fff;text-align:right}
.logo{display:block;margin:220px auto 80px;width:420px;border-radius:24px;background:#fff;padding:20px}
.big{font-size:110px;font-weight:700;text-align:center;color:#ffc300;line-height:1.15} .sub{font-size:54px;text-align:center;margin-top:40px;line-height:1.3}
.foot2{font-size:40px;text-align:center;margin-top:180px;color:#cfd8e3}
.tag{display:inline-block;background:#d62828;color:#fff;font-size:38px;padding:10px 28px;border-radius:12px;margin-bottom:30px}
.h{font-size:78px;font-weight:700;color:#ffc300;margin-bottom:56px;line-height:1.15}
ul{list-style:none} li{font-size:54px;line-height:1.35;margin-bottom:42px;padding-right:56px;position:relative}
ul.sm li{font-size:46px;margin-bottom:30px} ul.xs li{font-size:41px;margin-bottom:24px}
li:before{content:"";position:absolute;right:0;top:22px;width:26px;height:26px;border-radius:50%;background:#ffc300}
.warn{margin-top:40px;background:#d62828;font-size:50px;font-weight:700;padding:30px 36px;border-radius:20px;text-align:center}
.anim{display:block;width:100%;height:auto;margin-bottom:40px}
.photo{display:block;width:100%;height:520px;object-fit:cover;border-radius:20px;margin-bottom:6px} .credit{font-size:26px;color:#cfd8e3;margin-bottom:40px}
.by{position:absolute;right:80px;left:80px;bottom:96px;font-size:28px;color:#cfd8e3;text-align:center}
.num{position:absolute;left:80px;top:70px;font-size:32px;color:#cfd8e3}
.bar{position:absolute;left:80px;right:80px;bottom:70px;height:10px;background:rgba(255,255,255,.2);border-radius:5px} .fill{margin-left:auto;height:100%;background:#ffc300;border-radius:5px}'''

# 1920x1080 (30/11/2026): the bottom 190px stay clear for the captions (tools/deck-video-subs.py --wide). The content sits in
# .in, centred in height: the render sets the scene's own display (a flex .scene came out top-aligned in the video, 30/11/2026)
CSS_WIDE = '''*{margin:0;padding:0;box-sizing:border-box} html,body{width:1920px;height:1080px;overflow:hidden;background:#0b2545}
#root{width:1920px;height:1080px;position:relative;font-family:"Liberation Sans","DejaVu Sans",sans-serif;direction:rtl}
.scene{position:absolute;inset:0;background:linear-gradient(180deg,#0b2545 0%,#13315c 100%);color:#fff;text-align:right}
.in{position:absolute;top:70px;right:110px;bottom:190px;left:110px;display:flex;flex-direction:column;justify-content:center}
.logo{display:block;margin:0 auto 40px;width:360px;border-radius:20px;background:#fff;padding:16px}
.big{font-size:110px;font-weight:700;text-align:center;color:#ffc300;line-height:1.15} .sub{font-size:52px;text-align:center;margin-top:24px;line-height:1.3}
.foot2{font-size:34px;text-align:center;margin-top:50px;color:#cfd8e3}
.tag{align-self:flex-start;background:#d62828;color:#fff;font-size:32px;padding:8px 24px;border-radius:10px;margin-bottom:20px}
.h{font-size:74px;font-weight:700;color:#ffc300;margin-bottom:40px;line-height:1.15}
.row{display:flex;gap:60px;align-items:center} .txt{flex:1;min-width:0} .media{flex:0 0 800px}
ul{list-style:none} li{font-size:52px;line-height:1.3;margin-bottom:26px;padding-right:50px;position:relative;break-inside:avoid}
ul.two{column-count:2;column-gap:90px}
ul.sm li{font-size:46px;margin-bottom:20px} ul.xs li{font-size:40px;margin-bottom:14px}
li:before{content:"";position:absolute;right:0;top:.42em;width:.46em;height:.46em;border-radius:50%;background:#ffc300}
.warn{margin-top:26px;background:#d62828;font-size:48px;font-weight:700;padding:22px 34px;border-radius:18px;text-align:center}
.anim{display:block;width:800px;height:auto}
.photo{display:block;width:800px;height:540px;object-fit:cover;border-radius:18px;margin-bottom:6px} .credit{font-size:22px;color:#cfd8e3}
.pw .photo{height:470px} .pw2 .photo{height:400px}
.by{position:absolute;right:110px;left:110px;bottom:34px;font-size:22px;color:#cfd8e3;text-align:center}
.num{position:absolute;left:110px;top:26px;font-size:26px;color:#cfd8e3}
.bar{position:absolute;left:110px;right:110px;bottom:18px;height:8px;background:rgba(255,255,255,.2);border-radius:4px} .fill{margin-left:auto;height:100%;background:#ffc300;border-radius:4px}'''


def load(p):
    s = json.load(open(p, encoding='utf-8'))
    for i, x in enumerate(s):
        if x[0] not in ('title', 'list', 'photo', 'anim'): raise SystemExit('scene %d: kind %r' % (i, x[0]))
        if not 4 <= len(x[5] or '') <= 300: raise SystemExit('scene %d: narration %d characters (4-300)' % (i, len(x[5] or '')))
        if x[0] == 'photo' and (len(x) < 7 or not x[6]): raise SystemExit('scene %d: photo with no image' % i)
        if x[0] == 'anim' and (len(x) < 7 or x[6] not in deck_anim.NAMES): raise SystemExit('scene %d: anim %r (one of %s)' % (i, x[6] if len(x) > 6 else None, ', '.join(deck_anim.NAMES)))
    return s


def dur(wav):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav],
                         capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def tts(scenes, work):
    os.makedirs(os.path.join(work, 'audio'), exist_ok=True)
    for i, x in enumerate(scenes):
        f = os.path.join(work, 'audio', '%d.wav' % i)
        if os.path.exists(f) and os.path.getsize(f) > 1000: continue
        body = json.dumps({'op': 'tts_probe', 'agent': 'deck-video', 'text': x[5], 'model': 'gemini', 'send': False, 'b64': True},
                          ensure_ascii=False)
        for attempt in range(4):
            r = subprocess.run(['bash', internal_path('project-files/routine-db.sh', ROOT), body], capture_output=True, text=True)
            try:
                m = json.loads(r.stdout)['models'][0]
            except Exception:
                m = {'error': (r.stdout or r.stderr)[:200]}
            if m.get('b64'): break
            print('scene %d: %s (try %d)' % (i, m.get('error'), attempt + 1), file=sys.stderr)
            if 'per day' in str(m.get('error')):   # 100 recordings a day (20/11/2026): retrying only burns the day
                raise SystemExit('scene %d: voice quota per day reached' % i)
            if '429' in str(m.get('error')): time.sleep(60)   # the voice allows 10 requests a minute (20/11/2026)
        else:
            raise SystemExit('scene %d: no audio' % i)
        open(f, 'wb').write(base64.b64decode(m['b64']))
        print('scene %d: %.2f s' % (i, dur(f)))


def build(scenes, work, wide=False):
    e = html.escape  # for attributes (file names)
    # 25/11/2026: numbers and Latin runs ("5.22", "27/07/2026", "88 dBA") inside right-to-left text came out jumbled in the red source tag and in
    # the noise levels; 10/12/2026: also thousands (1,700) and degrees (100\u00b0C) in the boiler video came out as 700,1; each run is an isolated left-to-right piece, so its characters stay in order and the Hebrew around it keeps its own order.
    ltr = re.compile(r'[0-9A-Za-z]+(?:[.\-/:,\u00b0][0-9A-Za-z]+)*%?')
    def b(txt):
        txt, out, last = str(txt), [], 0
        for m in ltr.finditer(txt):
            out.append(e(txt[last:m.start()])); out.append('<bdi dir="ltr">%s</bdi>' % e(m.group(0))); last = m.end()
        out.append(e(txt[last:]))
        return ''.join(out)
    n = len(scenes)
    secs, auds, tl = [], [], []
    t = 0.0
    for i, x in enumerate(scenes):
        kind, tag, title, lines, warn = x[0], x[1], x[2], x[3] or [], x[4]
        a = dur(os.path.join(work, 'audio', '%d.wav' % i))
        d = round(a + PAD + LEAD, 2)
        body = []
        if kind == 'title':
            body.append('<img class="logo" src="logo.jpg"><div class="big" id="s%d_t">%s</div>' % (i, b(title)))
            for k, l in enumerate(lines): body.append('<div class="sub" id="s%d_l%d">%s</div>' % (i, k, b(l)))
            body.append('<div class="foot2" id="s%d_w">%s</div>' % (i, b(warn or BY)))
            tl.append('tl.from("#s%d_t",{y:60,opacity:0,duration:0.8,ease:"power3.out"},%.2f);' % (i, t + 0.3))
            for k in range(len(lines)): tl.append('tl.from("#s%d_l%d",{opacity:0,duration:0.6},%.2f);' % (i, k, t + 1.2 + 0.6 * k))
            tl.append('tl.from("#s%d_w",{opacity:0,duration:0.6},%.2f);' % (i, t + 1.2 + 0.6 * len(lines)))
        else:
            if tag: body.append('<div class="tag">%s</div>' % b(tag))
            body.append('<div class="h" id="s%d_t">%s</div>' % (i, b(title)))
            media = ''
            if kind == 'photo':
                media = '<img class="photo" src="%s"><div class="credit">%s</div>' % (e(x[6][0]), e(x[6][1]))
            if kind == 'anim':
                media, atl = deck_anim.anim(x[6], i, t, d)
                tl.extend(atl)
            chars = sum(len(l) for l in lines) + (len(warn) if warn else 0)
            items = ''.join('<li id="s%d_l%d">%s</li>' % (i, k, b(l)) for k, l in enumerate(lines))
            if wide:
                # beside a photo or a drawing the text column is about 900px wide; alone, short lines go in two columns
                cls = wide_cls(lines, chars, bool(media))
                ul = '<ul%s>%s</ul>' % (' class="%s"' % cls if cls else '', items)
                # a photo with a warning below the row, or a title over 40 characters (two lines at 74px): a shorter photo
                # (04/12/2026: hazmat s15 34px, managers s17 and trustees s11 14px into the captions strip); a warning
                # over 58 characters is two lines at 48px: shorter again (lab s2, s7, s21: 26px with the first one)
                row = 'row' if kind != 'photo' else ('row pw2' if warn and len(warn) > 58 else ('row pw' if warn or len(title) > 40 else 'row'))
                body.append('<div class="%s"><div class="txt">%s</div><div class="media">%s</div></div>' % (row, ul, media) if media else ul)
            else:
                body.append(media)
                chars += 500 if media else 0
                cls = ' class="xs"' if chars > 330 else (' class="sm"' if chars > 220 or len(lines) > 5 else '')
                body.append('<ul%s>%s</ul>' % (cls, items))
            if warn: body.append('<div class="warn" id="s%d_w">%s</div>' % (i, b(warn)))
            tl.append('tl.from("#s%d_t",{x:80,opacity:0,duration:0.6,ease:"power3.out"},%.2f);' % (i, t + 0.2))
            step = (d - 2.0) / max(1, len(lines) + (1 if warn else 0))
            for k in range(len(lines)): tl.append('tl.from("#s%d_l%d",{x:60,opacity:0,duration:0.5},%.2f);' % (i, k, t + 0.8 + step * k))
            if warn: tl.append('tl.from("#s%d_w",{scale:0.8,opacity:0,duration:0.5,ease:"back.out(2)"},%.2f);' % (i, t + 0.8 + step * len(lines)))
        if wide: body = ['<div class="in">%s</div>' % ''.join(body)]
        body.append('<div class="by">%s</div><div class="num">%d/%d</div><div class="bar"><div class="fill" id="s%d_bar"></div></div>' % (BY, i + 1, n, i))
        tl.append('tl.fromTo("#s%d_bar",{width:"0%%"},{width:"100%%",duration:%.2f,ease:"none"},%.2f);' % (i, d, t))
        secs.append('<section class="clip scene" id="s%d" data-start="%.2f" data-duration="%.2f" data-track-index="0">%s</section>'
                    % (i, t, d, ''.join(body)))
        auds.append('<audio class="clip" id="a%d" src="audio/%d.wav" data-start="%.2f" data-duration="%.2f" data-track-index="1" data-volume="1"></audio>'
                    % (i, i, t + LEAD, a))
        t = round(t + d, 2)
    w, hh = (1920, 1080) if wide else (1080, 1920)
    page = ('<!doctype html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=%d, height=%d">\n' % (w, hh)
            + '<script src="gsap.min.js"></script><style>\n' + (CSS_WIDE if wide else CSS) + '\n</style></head><body>\n'
            '<div id="root" data-composition-id="main" data-start="0" data-duration="%.2f" data-width="%d" data-height="%d" data-fps="30">\n' % (t, w, hh)
            + ''.join(secs) + ''.join(auds) + '\n</div><script>const tl=gsap.timeline({paused:true});' + ''.join(tl)
            + 'window.__timelines["main"]=tl;tl.seek(0);</script></body></html>')
    out = 'index-wide.html' if wide else 'index.html'
    open(os.path.join(work, out), 'w', encoding='utf-8').write(page)
    print('%s: %d scenes, %.1f s' % (out, n, t))


def wide_cls(lines, chars, media):
    """Pure: the list's classes in the wide layout. Beside a photo or drawing: smaller type as the text grows. Alone:
    five lines or more, none over 45 characters, in two columns."""
    if media:
        return 'xs' if chars > 230 or len(lines) > 5 else ('sm' if chars > 150 or len(lines) > 4 else '')
    two = len(lines) >= 5 and max(len(l) for l in lines) <= 45
    size = 'xs' if chars > 330 else ('sm' if chars > 230 or len(lines) > 6 else '')
    return ' '.join(c for c in (('two' if two else ''), size) if c)


def split(scenes, work, video):
    """The narration back out of a video this tool built (30/11/2026): the progress bar at the bottom fills from 0 to
    100% over each scene and starts again at the next one, so every drop of the bar is a scene's start. Scene i lasts
    its narration + PAD + LEAD and the voice starts LEAD into it, so audio/i.wav = [start+LEAD, next start-PAD]: the
    same recording, the same lengths, so html (and --wide) gives the same timing. Refuses when the count is wrong."""
    pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate',
                         '-of', 'csv=p=0', video], capture_output=True, text=True, check=True).stdout.strip().split(',')
    vw, vh, (fn, fd) = int(pr[0]), int(pr[1]), pr[2].split('/')
    fps = float(fn) / float(fd)
    total = dur(video)
    wide = vw > vh
    y = round(vh * ((1080 - 22) / 1080.0 if wide else (1920 - 75) / 1920.0)) // 2 * 2
    # two rows (a 4:2:0 video cannot be cropped to one), the first one read
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-an', '-vf', 'crop=%d:2:0:%d' % (vw, y), '-vsync', 'passthrough',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    row = vw * 3
    fill = []
    for f in range(len(raw) // (2 * row)):
        px = raw[2 * f * row:(2 * f + 1) * row]
        fill.append(sum(1 for k in range(0, row, 3) if px[k] > 190 and px[k + 1] > 150 and px[k + 2] < 110))
    top = max(fill) or 1
    starts = [0.0] + [f / fps for f in range(1, len(fill)) if fill[f - 1] - fill[f] > top * 0.5]
    if len(starts) != len(scenes):
        raise SystemExit('split: found %d scenes in the video, scenes.json has %d' % (len(starts), len(scenes)))
    os.makedirs(os.path.join(work, 'audio'), exist_ok=True)
    ends = starts[1:] + [total]
    for i, (a, z) in enumerate(zip(starts, ends)):
        ln = z - a - PAD - LEAD
        if ln < 0.5: raise SystemExit('split: scene %d is %.2f s long' % (i, z - a))
        f = os.path.join(work, 'audio', '%d.wav' % i)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', '%.3f' % (a + LEAD), '-i', video, '-t', '%.3f' % ln, '-vn', '-ac', '1',
                        '-ar', '24000', f], check=True)
    print('split: %d scenes, %.1f s, %s' % (len(starts), total, os.path.join(work, 'audio')))


if __name__ == '__main__':
    a = sys.argv[1:]
    ok = (len(a) == 3 and a[0] in ('tts', 'html')) or (len(a) == 4 and a[0] == 'html' and a[3] == '--wide') or (len(a) == 4 and a[0] == 'split')
    if not ok: raise SystemExit(__doc__)
    sc = load(a[1])
    if a[0] == 'tts': tts(sc, a[2])
    elif a[0] == 'split': split(sc, a[2], a[3])
    else: build(sc, a[2], wide='--wide' in a)
