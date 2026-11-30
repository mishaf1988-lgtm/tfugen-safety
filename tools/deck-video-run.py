#!/usr/bin/env python3
"""The training-video queue (20/11/2026, Michael: "do more videos", then in the questionnaire "do it: 4 riskiest" and
"do it: videos for the 15 decks left"). The voice allows 100 recordings a day, so a video of 30-50 scenes is about
half a day's quota: this runs once a day and builds what fits, in QUEUE order, until the quota ends.

For each topic whose project-files/decks/video/<topic>/scenes.json exists and whose video is not yet in the decks
folder on OneDrive: narration (tools/deck-video.py tts, stops the whole run at the daily limit), composition,
8 still frames for review, render (hyperframes), compress under the 8MB upload limit, upload with od_put_pdf, and
check the folder listing. One agent_report line per run (agent "deck-video").

Usage: python3 tools/deck-video-run.py [--dry] [--only=electric,forklift]
       (--dry: print what would be built, touch nothing; --only: these topics, with no limit on wide copies)
Wide copies (30/11/2026, DECISIONS 30/11/2026): every topic also gets "<name> (wide).mp4", 1920x1080 for a computer, from
the same voice: a new video from its fresh recordings, an older one from its own video (download and split), at most
WIDE_PER_RUN older ones a run; a wide copy whose scene does not fit (tools/deck-video-fit.mjs) is skipped, not uploaded.
Work files stay in ~/.deck-video (audio already made is reused the next day).
"""
import base64, datetime as dt, json, os, re, secrets, shutil, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.expanduser('~/.deck-video')
DIR = '11_הדרכות/04_מצגות וחומרי הדרכה'
DAY = '2026-11-20'   # the file name date: the day Michael asked for the videos
MAX = 8 * 1024 * 1024
# 30/11/2026: electric and forklift first (their wide copies are in use), and boiler, confined and induction joined so
# their wide copies are built too (height stays out: its composition was written by hand, kind "ladder").
QUEUE = ['electric', 'forklift', 'nh3', 'hotwork', 'hazmat', 'emergency', 'machines', 'manual', 'ppe-noise',
         'contractors', 'managers', 'trustees', 'cleaning', 'coldrooms', 'hotoil', 'environment', 'lab', 'yard',
         'boiler', 'confined', 'induction']
WIDE_PER_RUN = 3   # wide copies of older videos a run (each is a render of 5-15 minutes)
# The file name after "סרטון הדרכה - ": the cover title up to ':' unless named here.
NAMES = {'nh3': 'אמוניה', 'hotwork': 'עבודה באש', 'forklift': 'מלגזה', 'machines': 'מכונה עובדת, לא מכניסים יד',
         'boiler': 'מפעילי דודי קיטור', 'induction': 'קליטת עובד חדש'}


def sh(args, **kw):
    return subprocess.run(args, capture_output=True, text=True, **kw)


def rdb(body):
    r = sh(['bash', os.path.join(ROOT, 'project-files', 'routine-db.sh'), json.dumps(body, ensure_ascii=False)])
    try: return json.loads(r.stdout)
    except Exception: return {'ok': False, 'error': (r.stdout or r.stderr)[:200]}


def listing():
    """Names in the decks folder, with a one-off raw token (as tools/od-get.sh)."""
    tok = secrets.token_hex(24)
    now = dt.datetime.now(dt.timezone.utc)
    rdb({'op': 'state_set', 'key': 'od_raw_token', 'value': tok})
    rdb({'op': 'state_set', 'key': 'od_raw_exp', 'value': (now + dt.timedelta(minutes=5)).strftime('%Y-%m-%dT%H:%M:%SZ')})
    try:
        r = sh(['curl', '-sS', '--max-time', '60', '-X', 'POST', 'https://tapugan-safety.pages.dev/api/od-read',
                '-H', 'x-raw-token: ' + tok, '-H', 'content-type: application/json',
                '--data', json.dumps({'list': DIR, 'raw': True}, ensure_ascii=False)])
        d = json.loads(r.stdout)
    finally:
        rdb({'op': 'state_set', 'key': 'od_raw_exp', 'value': now.strftime('%Y-%m-%dT%H:%M:%SZ')})
    items = d.get('items') or d.get('files') or d.get('children')
    if not isinstance(items, list): raise SystemExit('listing failed: ' + str(d)[:200])
    return {x.get('name'): x.get('size') for x in items}


def fname(topic, scenes):
    n = NAMES.get(topic) or scenes[0][2].split(':')[0].strip()
    n = re.sub(r'[<>:"|?*\\/\x00-\x1f]', '', n).strip()  # 24/11/2026: a '?' in the machines cover title made the folder refuse the name ('bad name')
    return '%s - סרטון הדרכה - %s.mp4' % (DAY, n)


def setup():
    hf = os.path.join(W, 'hf')
    gsap = os.path.join(hf, 'proj', 'gsap.min.js')
    if os.path.exists(gsap): return hf
    os.makedirs(hf, exist_ok=True)
    if sh(['npm', 'install', '--ignore-scripts', 'hyperframes@0.9.19'], cwd=hf).returncode: raise SystemExit('npm install failed')
    if sh(['npx', 'hyperframes', 'init', 'proj', '-e', 'blank', '--non-interactive', '--skip-transcribe'], cwd=hf).returncode:
        raise SystemExit('hyperframes init failed')
    # the composition loads gsap.min.js locally, and init does not copy it (20/11/2026: render stopped at 25%, 404)
    shutil.copy(os.path.join(hf, 'node_modules/hyperframes/dist/vendor/npm/gsap@3.15.0/dist/gsap.min.js'), gsap)
    return hf


def duration(path):
    r = sh(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
    try: return float(r.stdout.strip())
    except ValueError: return 0.0


def compress(src, out, wide=False):
    """Under MAX. Two fixed-quality tries first (they fit a deck of up to about 30 scenes), then a bitrate computed
    from the length (21/11/2026: the ammonia video, 52 scenes, was over 8MB even at 540p and stopped the whole queue).
    wide (30/11/2026): the widths of a computer screen, 1280 then 960, so the text stays sharp at full screen."""
    for scale, crf in ((('1280', '34'), ('960', '36')) if wide else (('720', '34'), ('540', '36'))):
        sh(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-c:v', 'libx264', '-crf', crf, '-preset', 'slow', '-tune', 'stillimage',
            '-vf', 'scale=%s:-2' % scale, '-c:a', 'aac', '-b:a', '48k', '-ac', '1', out])
        if os.path.exists(out) and 0 < os.path.getsize(out) <= MAX: return True
    sec = duration(src)
    if sec <= 0: return False
    for scale, abr in ((('960', 32), ('854', 24)) if wide else (('540', 32), ('480', 24))):
        # 15% for the container: at 30 fps the mp4 index alone was 1MB of a 15-minute video (measured 21/11/2026),
        # so this path also drops to 15 fps (still slides) with a keyframe every 20 seconds
        vbr = int(MAX * 8 * 0.85 / sec / 1000) - abr
        if vbr < 25: continue
        log = os.path.join(os.path.dirname(out) or '.', 'x264pass')
        base = ['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-c:v', 'libx264', '-b:v', '%dk' % vbr, '-maxrate', '%dk' % (vbr * 2),
                '-bufsize', '%dk' % (vbr * 4), '-preset', 'slow', '-tune', 'stillimage', '-vf', 'scale=%s:-2' % scale, '-r', '15', '-g', '300', '-passlogfile', log]
        sh(base + ['-pass', '1', '-an', '-f', 'mp4', os.devnull])
        sh(base + ['-pass', '2', '-c:a', 'aac', '-b:a', '%dk' % abr, '-ac', '1', out])
        if os.path.exists(out) and 0 < os.path.getsize(out) <= MAX: return True
    return False


def upload(path, name):
    body = {'op': 'od_put_pdf', 'agent': 'deck-video', 'why': 'סרטון הדרכה מהמצגת, מיכאל: עשה עוד סרטנים, 20/11/2026',
            'dir': DIR, 'name': name, 'b64': base64.b64encode(open(path, 'rb').read()).decode()}
    f = os.path.join(W, 'up.json'); json.dump(body, open(f, 'w'), ensure_ascii=False)
    r = sh(['curl', '-sS', '--max-time', '240', '-X', 'POST', 'https://tapugan-safety.pages.dev/api/routine-db',
            '-H', 'x-routine-key: ' + os.environ.get('ROUTINE_KEY', ''), '-H', 'content-type: application/json', '--data', '@' + f])
    os.remove(f)
    try: return json.loads(r.stdout)
    except Exception: return {'ok': False, 'error': (r.stdout or r.stderr)[:200]}


def wide_name(name):
    """The wide copy beside the standing one (30/11/2026): "<name> (wide).mp4"; routine-db talk_video_draft and
    talk_video_wide look for exactly this name (TALK_WIDE_SUFFIX)."""
    return re.sub(r'\.mp4$', '', name) + ' (רחב).mp4'


def project(hf, t, work, index, tag):
    """A hyperframes project with the composition, the audio, the logo and the topic's images."""
    proj = os.path.join(hf, 'p_' + t + tag)
    shutil.rmtree(proj, ignore_errors=True); shutil.copytree(os.path.join(hf, 'proj'), proj)
    shutil.copy(os.path.join(work, index), os.path.join(proj, 'index.html'))
    shutil.copytree(os.path.join(work, 'audio'), os.path.join(proj, 'audio'))
    shutil.copy(os.path.join(ROOT, 'logo.jpg'), proj)
    img = os.path.join(ROOT, 'project-files/decks/img', t)
    if os.path.isdir(img):
        for f in os.listdir(img):
            if f.endswith(('.jpg', '.png')): shutil.copy(os.path.join(img, f), proj)
    return proj


def render(proj, t, tag):
    sh(['npx', 'hyperframes', 'snapshot', '--frames', '8', '-o', os.path.join(W, 'shots', t + tag)], cwd=proj, timeout=600)
    r = sh(['npx', 'hyperframes', 'render', '-o', 'out.mp4', '-q', 'standard'], cwd=proj, timeout=3600)
    out = os.path.join(proj, 'out.mp4')
    return None if r.returncode or not os.path.exists(out) else out, r.stdout[-160:]


def save(mp4, name, waits=(0, 30, 60, 90)):
    """Upload, then the folder listing is the judge (30/11/2026: the wide ammonia copy was saved while curl reported
    "The operation was aborted due to timeout", and the run stopped the whole queue on a file that was there). An upload
    error is a failure only when the file with this exact size is not in the folder after about 3 minutes."""
    u = upload(mp4, name)
    size = os.path.getsize(mp4)
    for i, w in enumerate(waits if not u.get('ok') else (0,)):
        if w: time.sleep(w - (waits[i - 1] if i else 0))
        try: got = listing().get(name)
        except SystemExit: got = None
        if got == size: return ''
    if not u.get('ok'): return 'upload ' + str(u.get('error'))[:120]
    return 'not in the folder listing after upload'


def voice_from_video(p, work, name):
    """The narration of a video already in the folder (30/11/2026): download it (od-get.sh, raw .mp4) and split it,
    so the wide copy of an old video uses no recording from the day's 100."""
    src = os.path.join(W, 'src', re.sub(r'[^A-Za-z0-9_-]', '_', os.path.basename(work)) + '.mp4')
    r = sh(['bash', os.path.join(ROOT, 'tools/od-get.sh'), DIR + '/' + name, src])
    if r.returncode: return 'download ' + (r.stderr.strip().splitlines() or ['failed'])[-1][:120]
    r = sh([sys.executable, os.path.join(ROOT, 'tools/deck-video.py'), 'split', p, work, src])
    return '' if not r.returncode else 'split ' + (r.stderr.strip().splitlines() or ['failed'])[-1][:120]


def main():
    dry = '--dry' in sys.argv
    only = next((a.split('=', 1)[1].split(',') for a in sys.argv[1:] if a.startswith('--only=')), None)
    have = listing()
    todo = []
    for t in QUEUE:
        if only and t not in only: continue
        p = os.path.join(ROOT, 'project-files/decks/video', t, 'scenes.json')
        if not os.path.exists(p): continue
        sc = json.load(open(p, encoding='utf-8'))
        name = fname(t, sc)
        if name not in have or wide_name(name) not in have: todo.append((t, p, sc, name not in have))
    print('to build: ' + ', '.join('%s (%d%s)' % (t, len(sc), '' if new else ', wide only') for t, _, sc, new in todo))
    if dry or not todo: return
    hf = setup()
    done, skipped, stop = [], [], ''
    wides = 0
    for t, p, sc, new in todo:
        work = os.path.join(W, 'work', t)
        name = fname(t, sc)
        if new:
            r = sh([sys.executable, os.path.join(ROOT, 'tools/deck-video.py'), 'tts', p, work])
            if r.returncode:
                stop = t + ': ' + (r.stderr.strip().splitlines() or ['tts failed'])[-1][:160]
                break
            if sh([sys.executable, os.path.join(ROOT, 'tools/deck-video.py'), 'html', p, work]).returncode: stop = t + ': html'; break
            out, log = render(project(hf, t, work, 'index.html', ''), t, '')
            if not out: stop = t + ': render ' + log; break
            mp4 = os.path.join(W, t + '.mp4')
            if not compress(out, mp4):
                skipped.append(t + ' (%d MB)' % (os.path.getsize(out) // 1048576)); continue   # the next topic still runs
            err = save(mp4, name)
            if err: stop = t + ': ' + err; break
            done.append(name)
            print('saved: ' + name)
        else:
            # an older video: its wide copy from its own voice. A few a run, so the daily run stays short (about 10
            # minutes of rendering a video).
            if not only and wides >= WIDE_PER_RUN: continue
            if len([f for f in os.listdir(os.path.join(work, 'audio'))] if os.path.isdir(os.path.join(work, 'audio')) else []) != len(sc):
                err = voice_from_video(p, work, name)
                if err: skipped.append(t + ' wide: ' + err); continue
        # the wide copy for a computer (30/11/2026): same scenes, timing and voice; refused when a scene does not fit
        wides += 1
        if sh([sys.executable, os.path.join(ROOT, 'tools/deck-video.py'), 'html', p, work, '--wide']).returncode: skipped.append(t + ' wide: html'); continue
        proj = project(hf, t, work, 'index-wide.html', '-wide')
        groot = sh(['npm', 'root', '-g']).stdout.strip()   # playwright, installed globally as for the tests
        fit = sh(['node', os.path.join(ROOT, 'tools/deck-video-fit.mjs'), proj], env=dict(os.environ, NODE_PATH=os.environ.get('NODE_PATH') or groot))
        if fit.returncode: skipped.append(t + ' wide: ' + (fit.stdout.strip().splitlines() or ['fit check failed'])[0][:120]); continue
        out, log = render(proj, t, '-wide')
        if not out: skipped.append(t + ' wide: render ' + log[-80:]); continue
        mp4 = os.path.join(W, t + '-wide.mp4')
        if not compress(out, mp4, wide=True): skipped.append(t + ' wide (%d MB)' % (os.path.getsize(out) // 1048576)); continue
        err = save(mp4, wide_name(name))
        if err: stop = t + ' wide: ' + err; break
        done.append(wide_name(name))
        print('saved: ' + wide_name(name))
    line = ('סרטונים שנשמרו בתיקיית המצגות: ' + (', '.join(done) or 'אין')) + ('. נעצר: ' + stop if stop else '')
    if skipped: line += '. skipped: ' + ', '.join(skipped)
    rdb({'op': 'agent_report', 'agent': 'deck-video', 'ok': (not stop or 'per day' in stop) and not skipped, 'line': line[:300], 'learned': 'אין'})
    print(line)


if __name__ == '__main__':
    main()
