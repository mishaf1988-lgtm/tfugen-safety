#!/usr/bin/env python3
"""Second reading engine for scans (11/12/2026, Michael: double check of every scan in two engines).

Workers AI (ocr_txt, first text in "_<scan text folder>") may invent a document. This tool reads the same PDF with
Tesseract + the Rivok Hebrew model 2.2.0 (CC BY-SA 4.0, credit: Rivok Labs, tesseract-heb-rivok) and posts the text to
routine-db op ocr_cross, which compares dates and numbers and writes "[unverified: ...]" or "[checked in two engines: N]"
as the first line of the txt. The text of this engine is not kept anywhere (not in OneDrive, not in the repo).

Usage:
  python3 tools/ocr-second.py --setup                      # once per container: apt tesseract-ocr + pip model 2.2.0
  python3 tools/ocr-second.py --todo                       # every inbox PDF of the last days with no second reading yet
  python3 tools/ocr-second.py '<path under the safety folder>.pdf' [...]   # given PDFs (the txt must exist: ocr_txt first)
  python3 tools/ocr-second.py --text-only file.pdf         # print the Tesseract text, post nothing (measurements)
Environment: ROUTINE_KEY (like routine-db.sh). Exit 0 = every file done; 1 = a file failed; 2 = usage; 3 = setup missing.
Model licence: ONLY version 2.2.0 (2.0.x and 2.1.x are not allowed for commercial use); --setup pins ==2.2.0 and
this tool refuses to run on any other version.
"""
import json, os, shutil, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 25/12/2026)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MODEL_VERSION = "2.2.0"
LANG = "heb_rivok"
MAX_PAGES = 20
MAX_CHARS = 190000


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def setup():
    if not shutil.which("tesseract"):
        run(["apt-get", "update", "-q"])
        r = run(["apt-get", "install", "-y", "-q", "tesseract-ocr", "poppler-utils"])
        if r.returncode:
            print("apt failed: " + r.stderr[-300:], file=sys.stderr)
            return 3
    r = run([sys.executable, "-m", "pip", "install", "-q", "tesseract-heb-rivok==" + MODEL_VERSION])
    if r.returncode:
        print("pip failed: " + r.stderr[-300:], file=sys.stderr)
        return 3
    return 0


def tessdata():
    """The folder of the pinned model; None when it is missing or not 2.2.0 (the licence)."""
    try:
        from importlib.metadata import version
        import tesseract_heb_rivok
    except Exception:
        return None
    if version("tesseract-heb-rivok") != MODEL_VERSION:
        return None
    d = os.path.join(os.path.dirname(tesseract_heb_rivok.__file__), "tessdata")
    return d if os.path.exists(os.path.join(d, LANG + ".traineddata")) else None


def read_pdf(pdf, tdir):
    """Tesseract text of a PDF, pages joined; the same '--- page N ---' lines as the first engine."""
    with tempfile.TemporaryDirectory() as w:
        r = run(["pdftoppm", "-r", "200", "-gray", "-png", "-l", str(MAX_PAGES), pdf, os.path.join(w, "p")])
        if r.returncode:
            raise RuntimeError("pdftoppm: " + r.stderr[-200:])
        pages = sorted(f for f in os.listdir(w) if f.endswith(".png"))
        out = []
        for i, f in enumerate(pages, 1):
            t = run(["tesseract", os.path.join(w, f), "-", "--tessdata-dir", tdir, "-l", LANG])
            if t.returncode:
                raise RuntimeError("tesseract: " + t.stderr[-200:])
            out.append("--- page %d ---\n%s" % (i, t.stdout.strip()))
        return "\n\n".join(out)


def rdb(body):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False)
        name = f.name
    try:
        r = run(["bash", internal_path("project-files/routine-db.sh", ROOT), "@" + name])
    finally:
        os.unlink(name)
    if r.returncode:
        raise RuntimeError("routine-db exit %d: %s" % (r.returncode, (r.stdout + r.stderr)[-300:]))
    return json.loads(r.stdout.strip().splitlines()[0] if r.stdout.strip().startswith("{") else r.stdout[r.stdout.index("{"):])


def one(rel, tdir, post=True):
    with tempfile.TemporaryDirectory() as w:
        pdf = os.path.join(w, "in.pdf")
        g = run(["bash", os.path.join(HERE, "od-get.sh"), rel, pdf])
        if g.returncode:
            raise RuntimeError("od-get: " + (g.stderr or g.stdout)[-200:])
        text = read_pdf(pdf, tdir)
    if not post:
        return text
    res = rdb({"op": "ocr_cross", "agent": "ocr-second", "why": "second reading of a scan", "path": rel, "second": text[:MAX_CHARS]})
    return res


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    if argv[0] == "--setup":
        return setup()
    text_only = argv[0] == "--text-only"
    tdir = tessdata()
    if not tdir or not shutil.which("tesseract") or not shutil.which("pdftoppm"):
        print("missing tesseract / pdftoppm / model %s: run --setup first" % MODEL_VERSION, file=sys.stderr)
        return 3
    if text_only:
        print(read_pdf(argv[1], tdir))
        return 0
    paths = argv
    if argv[0] == "--todo":
        t = rdb({"op": "ocr_cross", "agent": "ocr-second", "todo": True})
        paths = t.get("todo") or []
        print("todo: %d" % len(paths))
    bad = 0
    for rel in paths:
        try:
            r = one(rel, tdir)
            line = "%s: verified=%s matched=%s missing=%s angle=%s" % (rel, r.get("verified"), r.get("matched"), r.get("missing"), r.get("angle"))
            if not r.get("ok"):
                bad += 1
                line += " ERROR " + str(r.get("error"))
            print(line)
        except Exception as e:
            bad += 1
            print("%s: failed: %s" % (rel, e), file=sys.stderr)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
