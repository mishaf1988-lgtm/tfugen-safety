#!/usr/bin/env python3
# "Dreaming" for the assistant's notebook (idea 64, DECISIONS 21/12/2026 "hypothesis and dreaming").
# Once a week the coach (project-files/routine-coach.md, step 5a) walks the notebook rules in file order, 10 at a time,
# and checks each against its source. This prints the next batch and, for every rule, the DECISIONS.md headings dated
# after the rule that share at least two distinctive words with it: the most likely place where the rule went stale.
# It only reads and prints. It never edits the notebook (that file is built by tools/notebook-build.py).
#
#   python3 tools/notebook-dream.py --last N [--count 10]
# N = the last rule number the previous run checked (from its agent-log line "dream: up to rule N"); 0 = start.
# After the last rule it wraps to rule 1. Output ends with the line "next: N" for the coach's closing line.
import argparse, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _internal import internal_path  # noqa: E402  (INTERNAL_DIR, 25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULE_RE = re.compile(r"^- \[(\d{2})(?:-\d{2})?/(\d{2})/(\d{4})\]\s*(.+)$")
HEAD_RE = re.compile(r"^## (\d{2})/(\d{2})/(\d{4}):?\s*(.+)$")
# Common words that say nothing about the subject of a rule.
STOP = set("""
לא כן את על של עם אם או גם רק כל לפני אחרי כמו בלי עוד אבל כי זה זו הוא היא הם מה מי איך למה כש שלא שהוא
כותבים לכתוב שולחים לשלוח מיכאל העוזר עוזר הודעה הודעות בהודעה תשובה שורה שורות קובץ קבצים מייל בוואטסאפ וואטסאפ
בצע תמיד אחד אחת שתי שני יום ימים היום מחר לבד צריך אפשר אסור חובה נבחר מומלץ בשאלון
""".split())


def words(text):
    out = set()
    for w in re.findall(r"`([^`]{3,40})`", text):
        out.add(w.lower())
    for w in re.findall(r"[\u05d0-\u05ea]{4,}", text):
        w = re.sub(r"^ו(?=[\u05d0-\u05ea]{4,})", "", w)
        if w not in STOP:
            out.add(w)
    for w in re.findall(r"\b\d{2}\.\d{2}\b|\b[a-z][a-z_]{3,}\b", text):
        if w.lower() not in STOP:
            out.add(w.lower())
    return out


def rules(path):
    out = []
    for line in open(path, encoding="utf-8"):
        m = RULE_RE.match(line.rstrip("\n"))
        if m:
            out.append({"date": m.group(3) + "-" + m.group(2) + "-" + m.group(1), "text": m.group(4)})
    return out


def decisions(path):
    out = []
    for line in open(path, encoding="utf-8"):
        m = HEAD_RE.match(line.rstrip("\n"))
        if m:
            out.append({"date": m.group(3) + "-" + m.group(2) + "-" + m.group(1), "title": m.group(4).strip()})
    return out


def batch(rs, last, count):
    if not rs:
        return [], 0
    start = last if 0 <= last < len(rs) else 0
    idx = [(start + i) % len(rs) for i in range(min(count, len(rs)))]
    return idx, idx[-1] + 1


def candidates(rule, decs, limit=3):
    rw = words(rule["text"])
    hits = []
    for d in decs:
        if d["date"] <= rule["date"]:
            continue
        shared = rw & words(d["title"])
        if len(shared) >= 2:
            hits.append((len(shared), d["date"], d, sorted(shared)))
    hits.sort(key=lambda h: (-h[0], h[1]))
    return hits[:limit]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--last", type=int, default=0)
    ap.add_argument("--count", type=int, default=10)
    ap.add_argument("--notebook", default=internal_path("project-files/wa-topics/notebook.md", ROOT))
    ap.add_argument("--decisions", default=internal_path("DECISIONS.md", ROOT))
    a = ap.parse_args()
    rs, decs = rules(a.notebook), decisions(a.decisions)
    idx, nxt = batch(rs, a.last, a.count)
    print("rules: %d, checking %d" % (len(rs), len(idx)))
    for i in idx:
        r = rs[i]
        d = r["date"].split("-")
        print("\n#%d [%s/%s/%s] %s" % (i + 1, d[2], d[1], d[0], r["text"][:300]))
        hs = candidates(r, decs)
        if not hs:
            print("  DECISIONS later: none sharing 2 words. Check the procedure or the table it names.")
        for n, _, h, shared in hs:
            hd = h["date"].split("-")
            print("  DECISIONS %s/%s/%s: %s  (shared: %s)" % (hd[2], hd[1], hd[0], h["title"][:120], ", ".join(shared[:5])))
    print("\nnext: %d" % nxt)


if __name__ == "__main__":
    main()
