#!/usr/bin/env python3
# The wide copy of a training video (30/11/2026, Michael in the questionnaire: "do it: a lying version for the computer,
# a standing one for the phone"; DECISIONS 30/11/2026). tools/deck-video.py html --wide lays the same scenes out at
# 1920x1080 with the same timing; split takes the narration back out of a video already built, so the wide copy needs
# no new recording (100 a day); deck-video-subs.py --wide puts the same captions in the wide frame; deck-video-run.py
# builds both and names the wide one "<name> (wide).mp4". Fails on the code before 30/11/2026 (no --wide, no split).
import base64, importlib.util, json, os, re, subprocess, sys, tempfile
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOOL = os.path.join(ROOT, "tools", "deck-video.py")
def mod(name, f):
    spec = importlib.util.spec_from_file_location(name, os.path.join(ROOT, "tools", f))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print("  ✓ " + label)
    else: failed += 1; print("  ✗ " + label + ("  -> " + str(detail)[:300] if detail is not None else ""))
def sh(*a): return subprocess.run(list(a), capture_output=True, text=True)

dv = mod("dv", "deck-video.py")
subs = mod("subs", "deck-video-subs.py")
run = mod("run", "deck-video-run.py")

print("1. the list's columns (pure)")
check("beside a photo: no two columns, smaller type for a long text", dv.wide_cls(["א" * 40] * 2, 80, True) == "" and dv.wide_cls(["א" * 40] * 6, 240, True) == "xs")
check("alone, five short lines or more: two columns", "two" in dv.wide_cls(["א" * 30] * 5, 150, False).split())
check("alone, a line over 45 characters: one column", "two" not in dv.wide_cls(["א" * 30] * 4 + ["א" * 50], 170, False).split())
check("alone, a very long text: the smallest type", "xs" in dv.wide_cls(["א" * 70] * 5, 350, False).split())

import shutil
FF = shutil.which("ffmpeg") and shutil.which("ffprobe")
print("2. html --wide: the same scenes and timing in 1920x1080" + ("" if FF else " (no ffmpeg here: 2 and 3 skipped)"))
tmp = tempfile.mkdtemp()
if FF:
    sc = json.load(open(internal_path("project-files/decks/video/electric/scenes.json"), encoding="utf-8"))
    os.makedirs(os.path.join(tmp, "audio"))
    for i in range(len(sc)):
        sh("ffmpeg", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "%.2f" % (2 + i % 3), os.path.join(tmp, "audio", "%d.wav" % i))
    p = internal_path("project-files/decks/video/electric/scenes.json")
    r1 = sh(sys.executable, TOOL, "html", p, tmp); r2 = sh(sys.executable, TOOL, "html", p, tmp, "--wide")
    check("both build", r1.returncode == 0 and r2.returncode == 0, r1.stderr + r2.stderr)
    tall = open(os.path.join(tmp, "index.html"), encoding="utf-8").read() if not r1.returncode else ""
    wide = open(os.path.join(tmp, "index-wide.html"), encoding="utf-8").read() if not r2.returncode else ""
    check("the standing one stays 1080x1920", 'data-width="1080" data-height="1920"' in tall and "width:1080px;height:1920px" in tall)
    check("the wide one is 1920x1080", 'data-width="1920" data-height="1080"' in wide and "width:1920px;height:1080px" in wide and "width=1920, height=1080" in wide)
    t_times = re.findall(r'data-start="([\d.]+)" data-duration="([\d.]+)"', tall)
    w_times = re.findall(r'data-start="([\d.]+)" data-duration="([\d.]+)"', wide)
    check("the same scenes and the same voice times (so the same recording fits)", t_times and t_times == w_times, (len(t_times), len(w_times)))
    check("every line, title and warning of every scene is in the wide one", all(('id="s%d_t"' % i) in wide for i in range(len(sc))) and wide.count("<li ") == tall.count("<li ") and wide.count('class="warn"') == tall.count('class="warn"'))
    check("a photo scene: the list beside the photo", '<div class="row"><div class="txt">' in wide and '<div class="media"><img class="photo"' in wide)
    check("the logo on the cover and the author line on every scene", wide.count('class="logo"') == 1 and wide.count('class="by"') == len(sc))
    check("the bottom strip stays clear for the captions", ".in{position:absolute;top:70px;right:110px;bottom:190px;left:110px" in wide)
    check("every scene's content is in a centred box of its own, not the scene (the render sets the scene's display)", wide.count('<div class="in">') == len(sc) and "justify-content:center" in wide.split(".in{")[1].split("}")[0] and "display:flex" not in wide.split(".scene{")[1].split("}")[0])
    bad = sh(sys.executable, TOOL, "html", p, tmp, "--wid")
    check("a wrong flag is refused", bad.returncode != 0)

    print("3. split: the narration back out of a video, by the progress bar")
    vid = os.path.join(tmp, "v.mp4")
    # three scenes starting at 0, 3.0 and 6.5, 9.0 s in all; the bar fills from the right as in the composition
    W, H = 216, 384
    wexp = "if(lt(t,3),t/3,if(lt(t,6.5),(t-3)/3.5,(t-6.5)/2.5))*%d" % W
    # a yellow strip slid in from the right edge, per frame (drawbox has no time variable; overlay does)
    r = sh("ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x0b2545:s=%dx%d:r=30:d=9" % (W, H), "-f", "lavfi", "-i", "color=c=0xffc300:s=%dx4:r=30:d=9" % W,
           "-f", "lavfi", "-i", "sine=f=440:r=24000:d=9",
           "-filter_complex", "[0][1]overlay=x='%d-(%s)':y=%d:eval=frame[v]" % (W, wexp, round(H * 1845 / 1920) - 2),
           "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", vid)
    check("test video made", r.returncode == 0, r.stderr)
    three = sc[:3]
    sp = os.path.join(tmp, "three.json"); json.dump(three, open(sp, "w", encoding="utf-8"), ensure_ascii=False)
    out = os.path.join(tmp, "split")
    r = sh(sys.executable, TOOL, "split", sp, out, vid)
    check("split finds the three scenes", r.returncode == 0, r.stdout + r.stderr)
    lens = [dv.dur(os.path.join(out, "audio", "%d.wav" % i)) for i in range(3)] if r.returncode == 0 else []
    want = [3.0 - 1.6, 3.5 - 1.6, 2.5 - 1.6]
    check("each narration = its scene less PAD and LEAD (within a frame)", lens and all(abs(a - b) < 0.08 for a, b in zip(lens, want)), (lens, want))
    r = sh(sys.executable, TOOL, "split", internal_path("project-files/decks/video/electric/scenes.json"), os.path.join(tmp, "s2"), vid)
    check("split refuses when the video has a different number of scenes", r.returncode != 0 and "scenes" in (r.stdout + r.stderr), r.stderr[-200:])

print("4. the captions in the wide frame")
a = subs.ass([(0.4, 3.0, "שלום.")], subs.WIDE)
check("wide captions: PlayRes 1920x1080, inside the bottom strip", "PlayResX: 1920" in a and "PlayResY: 1080" in a and ",%d,177" % subs.WIDE["margin"] in a and subs.WIDE["margin"] + 2 * subs.WIDE["size"] * 1.3 < 190 + 30)
long = 'אמוניה היא גז רעיל. בדליפה: לובשים מנ"פ, מתרחקים נגד כיוון הרוח, ומדווחים למנהל המשמרת מיד.'
check("wide caption lines are longer, none over the wide limit", all(len(x) <= subs.WIDE["maxc"] for x in subs.chunks(long, subs.WIDE["maxc"])) and len(subs.chunks(long, subs.WIDE["maxc"])) < len(subs.chunks(long)))
check("the standing captions as before", "PlayResX: 1080" in subs.ass([(0.4, 3.0, "שלום.")]) and ",%d,177" % subs.MARGIN_V in subs.ass([(0.4, 3.0, "שלום.")]))

print("5. the queue builds both, the wide one named \"(wide)\"")
check("wide file name: the same name, \" (רחב)\" before .mp4", run.wide_name("2026-11-20 - סרטון הדרכה - מלגזה.mp4") == "2026-11-20 - סרטון הדרכה - מלגזה (רחב).mp4")
check("the same suffix as the server looks for (routine-db TALK_WIDE_SUFFIX)", "' (\\u05e8\\u05d7\\u05d1).mp4'" in open(os.path.join(ROOT, "functions/api/routine-db.js"), encoding="utf-8").read())
src = open(os.path.join(ROOT, "tools/deck-video-run.py"), encoding="utf-8").read()
check("the queue: split when no recordings, html --wide, the fit check, the wide upload", "'split'" in src and "'--wide'" in src and "deck-video-fit.mjs" in src and "wide_name(" in src)
print("6. an upload that timed out but reached the folder is saved, not a stop (30/11/2026, nh3 wide)")
_size = 1234
_f = os.path.join(os.environ.get("TMPDIR", "/tmp"), "dv-save-test.mp4"); open(_f, "wb").write(b"x" * _size)
_calls = {"list": 0}
def _lst(seq):
    def f():
        _calls["list"] += 1
        return seq[min(_calls["list"] - 1, len(seq) - 1)]
    return f
run.time.sleep = lambda s: None
run.upload = lambda p, n: {"ok": False, "error": "The operation was aborted due to timeout"}
run.listing = _lst([{}, {"a.mp4": _size}])
check("timeout, file appears on the second listing: saved", run.save(_f, "a.mp4") == "" and _calls["list"] == 2)
_calls["list"] = 0; run.listing = _lst([{}])
check("timeout, file never appears: still a stop with the upload error", run.save(_f, "a.mp4").startswith("upload The operation") and _calls["list"] == 4)
_calls["list"] = 0; run.listing = _lst([{"a.mp4": _size - 1}])
check("timeout, a different size in the folder: not saved", run.save(_f, "a.mp4") != "")
_calls["list"] = 0; run.upload = lambda p, n: {"ok": True}; run.listing = _lst([{}])
check("ok upload but not in the listing: one listing, the old message", run.save(_f, "a.mp4") == "not in the folder listing after upload" and _calls["list"] == 1)
os.remove(_f)
print("7. HD copies (30/11/2026, Michael: \"the quality of the video is not so good\")")
check("HD name: \" (HD)\" before .mp4, for both copies", run.hd_name("a - b.mp4") == "a - b (HD).mp4" and run.hd_name(run.wide_name("a.mp4")) == "a (רחב) (HD).mp4")
check("the same suffix as the server (routine-db TALK_HD_SUFFIX) and the same piece size (OD_VID_CHUNK)", "TALK_HD_SUFFIX = ' (HD).mp4'" in open(os.path.join(ROOT, "functions/api/routine-db.js"), encoding="utf-8").read() and "OD_VID_CHUNK = 20 * 327680" in open(os.path.join(ROOT, "functions/api/routine-db.js"), encoding="utf-8").read() and run.HD_CHUNK == 20 * 327680)
check("HD encode: full size (no scale), CRF 28, 15 fps, AAC 96k, faststart, under 50MB", "'-crf', crf" in src and "('28', " in src and "'96k'" in src and "+faststart" in src and run.HD_MAX == 50 * 1024 * 1024 and "scale" not in src[src.index("def compress_hd"):src.index("def upload_hd")])
check("the queue: an HD copy for each of the four", src.count("save_hd(") >= 4 and "hd_name(wide_name(name))" in src)
_f = os.path.join(os.environ.get("TMPDIR", "/tmp"), "dv-hd-test.mp4"); _n = run.HD_CHUNK * 2 + 5; open(_f, "wb").write(b"x" * _n)
_sent = []
class _R: pass
def _sh(args, **kw):
    b = json.load(open(args[args.index("--data") + 1][1:], encoding="utf-8")); _sent.append((b["offset"], len(base64.b64decode(b["b64"])), b["size"], b["name"], b["op"]))
    r = _R(); end = b["offset"] + len(base64.b64decode(b["b64"])); r.stdout = json.dumps({"ok": True, "done": end == b["size"], "next": end}); r.stderr = ""; return r
_old = run.sh; run.sh = _sh
_u = run.upload_hd(_f, "a (HD).mp4")
check("upload_hd: three pieces in order, the last the rest, op od_put_video", _u.get("done") and [s[:2] for s in _sent] == [(0, run.HD_CHUNK), (run.HD_CHUNK, run.HD_CHUNK), (2 * run.HD_CHUNK, 5)] and all(s[2] == _n and s[3] == "a (HD).mp4" and s[4] == "od_put_video" for s in _sent), _sent)
_sent.clear(); run.sh = lambda args, **kw: (lambda r: (setattr(r, "stdout", json.dumps({"ok": False, "error": "no upload waits"})), setattr(r, "stderr", ""), r)[2])(_R())
check("upload_hd: the first error stops it", run.upload_hd(_f, "a (HD).mp4").get("error") == "no upload waits")
_sent.clear(); _bad = [2]; _ts = []
def _sh2(args, **kw):
    if _bad[0]: _bad[0] -= 1; r = _R(); r.stdout = "error code: 1102"; r.stderr = ""; return r
    return _sh(args, **kw)
run.sh = _sh2; _osl = run.time.sleep; run.time.sleep = _ts.append
_u = run.upload_hd(_f, "a (HD).mp4")
check("upload_hd: a piece the server never answered (1102, not JSON) is sent again, twice at most (05/12/2026)", _u.get("done") and [s[0] for s in _sent] == [0, run.HD_CHUNK, 2 * run.HD_CHUNK] and _ts == [15, 15], (_sent, _ts))
_sent.clear(); _bad[0] = 3; _ts.clear()
check("upload_hd: a third answer that is not JSON stops it with the server's text", run.upload_hd(_f, "a (HD).mp4").get("error") == "error code: 1102" and _ts == [15, 15] and not _sent, _ts)
run.time.sleep = _osl
run.sh = _old; os.remove(_f)
print("8. the report line and a photo with a warning (04/12/2026, the deck-video fault: hazmat wide skipped, reason cut off)")
_long = ["2026-11-20 - סרטון הדרכה - תנועה בטוחה בחצר (רחב) (HD).mp4"] * 5
_l = run.report_line(_long, "", ["hazmat wide: does not fit: s15: warn bottom 928 > 894"])
check("the skip reason is first and whole, the line at most 300", _l.startswith("skipped: hazmat wide: does not fit: s15") and len(_l) <= 300, _l)
check("nothing saved, a stop: the stop and 'none'", run.report_line([], "nh3: tts", []) == "נעצר: nh3: tts. נשמרו: אין")
check("saved only: the count and the names", run.report_line(["a.mp4", "b.mp4"], "", []) == "נשמרו 2: a.mp4, b.mp4")
_dv = open(TOOL, encoding="utf-8").read()
check("wide: a photo scene with a warning or a two-line title gets the shorter photo (.pw)", ".pw .photo{height:470px}" in _dv and ".pw2 .photo{height:400px}" in _dv and "'row pw2' if warn and len(warn) > 58" in _dv and "'row pw' if warn or len(title) > 40" in _dv)
print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)
