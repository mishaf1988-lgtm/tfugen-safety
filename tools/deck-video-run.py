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
HD copies (30/11/2026, Michael: "the quality of the video is not so good"; DECISIONS 30/11/2026): the 8MB above made the
standing copy 540x960 at about 34 kbps. Beside each copy also "<name> (HD).mp4", the full render (1080x1920 / 1920x1080,
CRF 28, 15 fps, AAC 96k, under 50MB), uploaded in pieces with od_put_video; talk_video_draft puts them in Storage and the
workers' page plays them. An older video gets its standing HD from a new render of its own voice (split), like its wide one.
Work files stay in ~/.deck-video (audio already made is reused the next day).
"""
import base64, datetime as dt, json, os, re, secrets, shutil, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 25/12/2026)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.expanduser('~/.deck-video')
DIR = '11_הדרכות/04_מצגות וחומרי הדרכה'
DAY = '2026-11-20'   # the file name date: the day Michael asked for the videos
MAX = 8 * 1024 * 1024
# 30/11/2026: electric and forklift first (their wide copies are in use), and boiler, confined and induction joined so
# their wide copies are built too (height stays out: its composition was written by hand, kind "ladder").
QUEUE = ['forklift-safety', 'electric', 'forklift', 'nh3', 'hotwork', 'hazmat', 'emergency', 'machines', 'manual', 'ppe-noise',
         'contractors', 'managers', 'trustees', 'cleaning', 'coldrooms', 'hotoil', 'environment', 'lab', 'yard',
         'boiler', 'confined', 'induction', 'electric-safety']
WIDE_PER_RUN = 3   # wide copies of older videos a run (each is a render of 5-15 minutes)
# The file name after "סרטון הדרכה - ": the cover title up to ':' unless named here.
# 01/12/2026 (Michael: the electrician's video "is built on questions, not as a safety training"): electric-safety is the
# same topics as electric, written as teaching, plus the plant's risks; its file carries the day it was made.
# forklift-safety (01/12/2026, Michael: the forklift drivers' video "in the same form", mostly safety and not what happens in the plant):
# the same facts as forklift, written as teaching, the plant's cases only as a few examples.
DAYS = {'electric-safety': '2026-12-01', 'forklift-safety': '2026-12-23'}
NAMES = {'electric-safety': 'בטיחות בחשמל וסיכוני המפעל', 'forklift-safety': 'נהיגה בטוחה במלגזה, הכללים והחוק', 'nh3': 'אמוניה', 'hotwork': 'עבודה באש', 'forklift': 'מלגזה', 'machines': 'מכונה עובדת, לא מכניסים יד',
         'boiler': 'מפעילי דודי קיטור', 'induction': 'קליטת עובד חדש'}


def sh(args, **kw):
    return subprocess.run(args, capture_output=True, text=True, **kw)


def rdb(body):
    r = sh(['bash', internal_path('project-files/routine-db.sh', ROOT), json.dumps(body, ensure_ascii=False)])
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
    return '%s - סרטון הדרכה - %s.mp4' % (DAYS.get(topic, DAY), n)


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


HD_MAX = 50 * 1024 * 1024   # Storage's limit for a talk video (routine-db TALK_VID_MAX)
HD_CHUNK = 20 * 327680      # routine-db OD_VID_CHUNK: one piece of od_put_video


def hd_name(name):
    """The HD copy beside a file (30/11/2026): "<name> (HD).mp4"; routine-db looks for exactly this (TALK_HD_SUFFIX)."""
    return re.sub(r'\.mp4$', '', name) + ' (HD).mp4'


def compress_hd(src, out):
    """The full render at CRF 28, 15 fps (still slides), a keyframe every 20 seconds, the index at the start so the
    page starts playing before the whole file arrived; a higher CRF only if it is over HD_MAX."""
    for crf in ('28', '31', '34'):
        sh(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-c:v', 'libx264', '-crf', crf, '-preset', 'slow', '-tune', 'stillimage',
            '-r', '15', '-g', '300', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', out])
        if os.path.exists(out) and 0 < os.path.getsize(out) <= HD_MAX: return True
    return False


def upload_hd(path, name):
    """od_put_video piece by piece (the server keeps the upload session); {ok, done} or the first error."""
    data = open(path, 'rb').read()
    os.makedirs(W, exist_ok=True)
    off, r, tries = 0, {'ok': False, 'error': 'empty'}, 0
    while off < len(data):
        body = {'op': 'od_put_video', 'agent': 'deck-video', 'why': 'עותק HD לדף העובדים, מיכאל: האיכות לא טובה, 30/11/2026',
                'name': name, 'size': len(data), 'offset': off, 'b64': base64.b64encode(data[off:off + HD_CHUNK]).decode()}
        f = os.path.join(W, 'up.json'); json.dump(body, open(f, 'w'), ensure_ascii=False)
        x = sh(['curl', '-sS', '--max-time', '180', '-X', 'POST', 'https://tapugan-safety.pages.dev/api/routine-db',
                '-H', 'x-routine-key: ' + os.environ.get('ROUTINE_KEY', ''), '-H', 'content-type: application/json', '--data', '@' + f])
        os.remove(f)
        try: r = json.loads(x.stdout)
        except Exception:
            # not JSON = the server never answered this piece (05/12/2026: "error code: 1102", Cloudflare stopped the
            # Worker on its resource limit, and machines HD was skipped): the session still waits for this offset, so
            # the same piece is sent again, at most twice, 15 seconds apart
            tries += 1
            if tries <= 2: time.sleep(15); continue
            return {'ok': False, 'error': (x.stdout or x.stderr)[:200]}
        tries = 0
        if not r.get('ok'): return r
        off = r.get('next') if not r.get('done') else len(data)
    return r


def save_hd(out, name):
    """The HD copy of a render: compress, upload, check the folder listing ('' = saved)."""
    mp4 = os.path.join(W, 'hd.mp4')
    if not compress_hd(out, mp4): return 'HD over %d MB' % (HD_MAX // 1048576)
    u = upload_hd(mp4, hd_name(name))
    if not u.get('ok'): return 'HD upload ' + str(u.get('error'))[:120]
    if listing().get(hd_name(name)) != os.path.getsize(mp4): return 'HD not in the folder listing after upload'
    return ''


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
    img = internal_path('project-files/decks/img/' + t, ROOT)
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
    error is a failure only when the file with this exact size is not in the folder after about 90 seconds (waits 30, 60, 90)."""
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


def report_line(done, stop, skipped, cap=300):
    """Pure: the agent_report line. The reason first (04/12/2026: the line was cut at 300 after five long file names,
    the "skipped" part never reached the log, and the failure could not be read), then what was saved, cut to fit."""
    head = ''.join(x for x in (('נעצר: ' + stop + '. ') if stop else '', ('skipped: ' + ', '.join(skipped) + '. ') if skipped else ''))
    head = head[:cap - 60]
    saved = 'נשמרו %d: ' % len(done) + ', '.join(done) if done else 'נשמרו: אין'
    line = head + saved
    return line if len(line) <= cap else line[:cap - 3] + '...'


def main():
    dry = '--dry' in sys.argv
    only = next((a.split('=', 1)[1].split(',') for a in sys.argv[1:] if a.startswith('--only=')), None)
    have = listing()
    todo = []
    for t in QUEUE:
        if only and t not in only: continue
        p = internal_path('project-files/decks/video/' + t + '/scenes.json', ROOT)
        if not os.path.exists(p): continue
        sc = json.load(open(p, encoding='utf-8'))
        name = fname(t, sc)
        # the four copies (30/11/2026): standing, its HD, wide, its HD; any missing one puts the topic on the list
        miss = [n for n in (name, hd_name(name), wide_name(name), hd_name(wide_name(name))) if n not in have]
        if miss: todo.append((t, p, sc, name not in have, miss))
    print('to build: ' + ', '.join('%s (%d%s)' % (t, len(sc), '' if new else ', ' + '/'.join(n[-12:] for n in miss)) for t, _, sc, new, miss in todo))
    if dry or not todo: return
    hf = setup()
    done, skipped, stop = [], [], ''
    wides = 0
    for t, p, sc, new, miss in todo:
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
            err = save_hd(out, name)
            if err: skipped.append(t + ' HD: ' + err)
            else: done.append(hd_name(name)); print('saved: ' + hd_name(name))
        else:
            # an older video: its missing copies from its own voice. A few a run, so the daily run stays short (about 10
            # minutes of rendering a video).
            if not only and wides >= WIDE_PER_RUN: continue
            if len([f for f in os.listdir(os.path.join(work, 'audio'))] if os.path.isdir(os.path.join(work, 'audio')) else []) != len(sc):
                err = voice_from_video(p, work, name)
                if err: skipped.append(t + ' wide: ' + err); continue
            if hd_name(name) in miss:
                # its standing HD (30/11/2026): the 8MB file in the folder is too soft to re-encode, so a new render
                if sh([sys.executable, os.path.join(ROOT, 'tools/deck-video.py'), 'html', p, work]).returncode: skipped.append(t + ' HD: html')
                else:
                    out, log = render(project(hf, t, work, 'index.html', ''), t, '')
                    err = save_hd(out, name) if out else 'render ' + log[-80:]
                    if err: skipped.append(t + ' HD: ' + err)
                    else: done.append(hd_name(name)); print('saved: ' + hd_name(name))
        wides += 1
        if wide_name(name) not in miss and hd_name(wide_name(name)) not in miss: continue
        # the wide copy for a computer (30/11/2026): same scenes, timing and voice; refused when a scene does not fit
        if sh([sys.executable, os.path.join(ROOT, 'tools/deck-video.py'), 'html', p, work, '--wide']).returncode: skipped.append(t + ' wide: html'); continue
        proj = project(hf, t, work, 'index-wide.html', '-wide')
        groot = sh(['npm', 'root', '-g']).stdout.strip()   # playwright, installed globally as for the tests
        fit = sh(['node', os.path.join(ROOT, 'tools/deck-video-fit.mjs'), proj], env=dict(os.environ, NODE_PATH=os.environ.get('NODE_PATH') or groot))
        if fit.returncode: skipped.append(t + ' wide: ' + (fit.stdout.strip().splitlines() or ['fit check failed'])[0][:120]); continue
        out, log = render(proj, t, '-wide')
        if not out: skipped.append(t + ' wide: render ' + log[-80:]); continue
        if wide_name(name) in miss:
            mp4 = os.path.join(W, t + '-wide.mp4')
            if not compress(out, mp4, wide=True): skipped.append(t + ' wide (%d MB)' % (os.path.getsize(out) // 1048576)); continue
            err = save(mp4, wide_name(name))
            if err: stop = t + ' wide: ' + err; break
            done.append(wide_name(name))
            print('saved: ' + wide_name(name))
        if hd_name(wide_name(name)) in miss:
            err = save_hd(out, wide_name(name))
            if err: skipped.append(t + ' wide HD: ' + err)
            else: done.append(hd_name(wide_name(name))); print('saved: ' + hd_name(wide_name(name)))
    line = report_line(done, stop, skipped)
    rdb({'op': 'agent_report', 'agent': 'deck-video', 'ok': (not stop or 'per day' in stop) and not skipped, 'line': line, 'learned': 'אין'})
    print(line)


if __name__ == '__main__':
    main()
