#!/usr/bin/env python3
"""PreToolUse on AskUserQuestion (lesson 61, recurred 4 times by 08/10/2026):
a plan put to Michael leaned on something "existing" that was not live (the
mail scan off since 27/09, a public bucket that was private, a Routine bound to
another session). The rule in text did not stop it, so the first questionnaire
whose text says a thing already exists or already works is denied once, with
the instruction to check it against the live system (DB, token scopes, Graph,
get_trigger) and then ask again. The same question asked again passes: one
pause per question, never a loop.

Second check (lesson 15, recurred 4th time 16/10/2026): a questionnaire asked Michael
to approve `received_at`, built and verified the day before; a stale BACKLOG line said
it was open. A specific identifier in the question (snake_case, rare: at most 6 hits)
that already appears in DECISIONS.md or the STATUS archive denies once too, with where.

Third check (lesson 10, recurred 10th time 17/10/2026): a questionnaire asked whether to make
the repo private, decided that morning ("## ... ה-repo נשאר ציבורי"), in plain Hebrew with no
identifier. A DECISIONS.md heading sharing 3 or more content words with the question, and at
least a quarter of its own content words (18/10/2026), denies once. Measured on that day's six questionnaires: the one repeat caught, the other five pass.

Fourth check (27/10/2026, Michael: "בצע"): an upgrade offered with "בצע" already existed (the
responsible person in the morning brief, closed in the archive on 21/10). A "בצע" option sharing 4+
content words, and two thirds of its own, with one closed item of STATUS-archive.md denies once.
Measured on 80 "בצע" options of 27/10/2026: that one caught, the other 79 pass. A grep of the same
words in the code itself was measured too and dropped: 19 of 80 stopped, almost all on everyday words.

Since 28/12/2026 also the question card of a project session (mcp__hearthbot__request_decision, _project.py).

Test:  echo '{"tool_name":"AskUserQuestion","session_id":"t","tool_input":{"questions":[{"question":"סריקת המייל הקיימת?","options":[]}]}}' | python3 .claude/hooks/live-check.py
"""
import hashlib, json, os, re, sys, tempfile
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)
sys.stdout.reconfigure(encoding="utf-8")  # the reason is Hebrew; Windows prints cp1255
try:  # the internal documents: INTERNAL_DIR, or the repo root (28/12/2026, private-repo-plan.md step 4)
    sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
    from _internal import internal_path
except ImportError:
    def internal_path(rel, root=None): return os.path.join(root or ".", *rel.split("/"))

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from _project import questions_of  # noqa: E402

# "existing", "already exists", "already works/runs/connected" (Hebrew forms).
CLAIM = re.compile(r"(הקיי(ם|מת|מים|מות)\b|כבר (קיי[םמ]|עובד|רץ|רצה|מחובר))")


def text_of(inp, descriptions=True):
    parts = []
    for q in (inp or {}).get("questions") or []:
        parts.append(str(q.get("question") or ""))
        if descriptions and q.get("note"):
            parts.append(str(q["note"]))
        for o in q.get("options") or []:
            parts.append(str(o.get("label") or ""))
            if descriptions:
                parts.append(str(o.get("description") or ""))
    return "\n".join(parts)


IDENT = re.compile(r"\b[a-z][a-z0-9]*_[a-z0-9_]{2,}\b")


def decided(t):
    """Rare identifiers of the question already in a decision or a closed item: ['x: DECISIONS.md:12']."""
    root = os.environ.get("LIVE_CHECK_ROOT") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    files = {}
    for rel in ("DECISIONS.md", "project-files/STATUS-archive.md"):
        try:
            with open(internal_path(rel, root), encoding="utf-8") as f:
                files[os.path.basename(rel)] = f.read().split("\n")
        except OSError:
            pass
    out = []
    for w in sorted(set(IDENT.findall(t))):
        hits = [(n, i + 1) for n, lines in files.items() for i, l in enumerate(lines) if re.search(r"\b" + re.escape(w) + r"\b", l)]
        if 0 < len(hits) <= 6:
            out.append(w + ": " + hits[0][0] + ":" + str(hits[0][1]))
    return out


# Words that say nothing about the subject, and names on every heading.
STOP = {"מיכאל", "מומלץ", "שאלון", "בשאלון", "אחרי", "לפני", "עכשיו", "היום", "אותו", "להוסיף",
        "לעשות", "חדשה", "שלך", "האם", "הכל", "כלומר", "יכול", "אחד", "פעם",
        "claude", "tfugen", "safety", "tapugan", "https",
        # 17/10/2026: tools and everyday words of this work matched a passkeys decision on three of
        # them (Supabase, phone, sign-in) for a question about test runs. They name no subject.
        "supabase", "cloudflare", "github", "preview", "טלפון", "כניסה", "שיחה", "פריט", "בדיקה",
        "בדיקות", "בדיקת", "פתוח", "עודכן", "הלאה",
        # 22/10/2026: a question on reading scanned permits was stopped twice on a decision about the weekly
        # assistant mail ("קריאה, מייל, בלבד, העוזר"). Words of every task here, they name no subject.
        "קריאה", "קריאת", "בלבד", "מייל", "עוזר"}


def words(s):
    """Content words: Hebrew of 4+ letters with one prefix letter off (from 5), Latin parts of 4+."""
    out = set()
    for w in re.findall(r"[\u05d0-\u05ea]+|[A-Za-z][A-Za-z0-9_-]*", s):
        if re.match(r"[A-Za-z]", w):
            out.update(p for p in w.lower().split("-") if len(p) >= 4 and p not in STOP)
            continue
        if w in STOP:
            continue  # before the prefix comes off: "מומלץ" would become "ומלץ" and pass
        if len(w) >= 5 and w[0] in "\u05d5\u05d4\u05d1\u05dc\u05de\u05e9\u05db":
            w = w[1:]
        if len(w) >= 4 and w not in STOP:
            out.add(w)
    return out


def heading_hits(t):
    """DECISIONS.md headings that share 3+ content words with the question: ['DECISIONS.md:12 ...']."""
    root = os.environ.get("LIVE_CHECK_ROOT") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    try:
        with open(internal_path("DECISIONS.md", root), encoding="utf-8") as f:
            lines = f.read().split("\n")
    except OSError:
        return []
    q = words(t)
    # 18/10/2026: three plain questions were stopped on 3 everyday words out of a long heading
    # ("עבודה, עובדים, שיטה" of 23 in a heading about the researcher). A repeat shares a good part of
    # the heading, so the 3 shared words must also be at least a quarter of the heading's words.
    hits = []
    for i, l in enumerate(lines):
        if l.startswith("## "):
            hw = words(l)
            c = len(q & hw)
            if c >= 3 and c * 4 >= len(hw):
                hits.append((c, i + 1, l[3:].strip()))
    return ["DECISIONS.md:" + str(n) + " " + h[:80] for c, n, h in sorted(hits, reverse=True)][:2]


def archived(inp):
    """A "בצע" option that matches a closed item: 'STATUS-archive.md:12 <title>', or ''."""
    root = os.environ.get("LIVE_CHECK_ROOT") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    try:
        with open(internal_path("project-files/STATUS-archive.md", root), encoding="utf-8") as f:
            done = [(i + 1, l) for i, l in enumerate(f.read().split("\n")) if l.lstrip().startswith("- [x]")]
    except OSError:
        return ""
    for q in (inp or {}).get("questions") or []:
        for o in q.get("options") or []:
            label = str(o.get("label") or "")
            if not label.startswith("\u05d1\u05e6\u05e2"):  # בצע
                continue
            ow = words(label[3:] + " " + str(o.get("description") or ""))
            if len(ow) < 4:
                continue
            for n, l in done:
                c = len(ow & words(l))
                if c >= 4 and c * 3 >= len(ow) * 2:
                    t = re.search(r"\*\*(.+?)\*\*", l)
                    return "STATUS-archive.md:" + str(n) + " " + (t.group(1) if t else l)[:80]
    return ""


def map_hits(inp):
    """Parts of the system (project-files/system-map/card.md) that a "do it" option looks like: ['card.md:12 name']."""
    root = os.environ.get("LIVE_CHECK_ROOT") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    try:
        with open(internal_path("project-files/system-map/card.md", root), encoding="utf-8") as f:
            parts = [(i + 1, l[2:]) for i, l in enumerate(f.read().split("\n")) if l.startswith("- ")]
    except OSError:
        return []
    hits = []
    for q in (inp or {}).get("questions") or []:
        for o in q.get("options") or []:
            label = str(o.get("label") or "")
            if not label.startswith("\u05d1\u05e6\u05e2"):  # בצע
                continue
            ow = words(label[3:] + " " + str(o.get("description") or ""))
            for n, l in parts:
                pw = words(l)
                c = len(ow & pw)
                if c >= 3 and c * 3 >= len(pw):
                    hits.append((c, n, l.split(":")[0]))
    seen, out = set(), []
    for c, n, name in sorted(hits, reverse=True):
        if name not in seen:
            seen.add(name)
            out.append("card.md:" + str(n) + " " + name[:60])
    return out[:3]


def main():
    try:
        d = json.load(sys.stdin)
    except Exception:
        return
    inp = questions_of(d)
    if not inp:
        return
    t = text_of(inp)
    m = CLAIM.search(t)
    # 24/11/2026 (handoff 24/11, "לדייק את ה-hook"): a question was stopped on `gemini_ask`, a code name that sat only in an
    # option's description (context about the open item, not what is asked). Like the headings below, identifiers are matched
    # against the questions and the option labels only; the claim words above still read the descriptions.
    seen = [] if m else decided(text_of(inp, descriptions=False))
    # 28/10/2026 (Michael in the questionnaire: "do it: tighten"): four stops in one day on unrelated decisions, the
    # shared words all from option descriptions ("report, place, photos" against offline photos). A heading is
    # matched against the questions and the option labels only.
    # 28/11/2026 (Michael: "בצע: live-check יבדוק נושא"): a questionnaire with two questions was stopped on a heading about HR
    # intake forms, its three shared words coming from two different questions ("folder" from one, "worker, intake" from the
    # other). A subject is one question with its own options, so each question is matched alone.
    heads = []
    if not (m or seen):
        for q in inp.get("questions") or []:
            for h in heading_hits(text_of({"questions": [q]}, descriptions=False)):
                if h not in heads:
                    heads.append(h)
        heads = heads[:2]
    arch = "" if (m or seen or heads) else archived(inp)
    # 31/10/2026 (Michael: "do it: search the map before a question"): a "do it" that looks like a part that exists
    parts = [] if (m or seen or heads or arch) else map_hits(inp)
    if not m and not seen and not heads and not arch and not parts:
        return
    # 22/10/2026: the key is the questions alone, so a retry that reworded an option still passes.
    qs = "\n".join(str(q.get("question") or "") for q in (inp.get("questions") or []))
    key = hashlib.sha1((str(d.get("session_id") or "") + "\n" + qs).encode("utf-8")).hexdigest()[:16]
    mark = os.path.join(os.environ.get("LIVE_CHECK_STATE") or tempfile.gettempdir(), "live-check-" + key)
    if os.path.exists(mark):
        return  # asked again after the pause: let it through
    try:
        open(mark, "w").close()
    except OSError:
        return
    if arch:
        why = "live-check (לקח 10): הצעת \"בצע\" דומה לפריט שכבר נסגר (" + arch + "). לקרוא אותו ולבדוק בקוד אם זה כבר קיים, לפני שמציעים למיכאל לבנות. הצעה שבאמת חדשה עוברת בפעם השנייה, אבל רק באותו נוסח בדיוק של השאלות (ניסוח מחדש נחסם שוב)."
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": why}}, ensure_ascii=False))
        return
    if parts:
        why = "live-check (מפת המערכת): הצעת \"בצע\" דומה לרכיב שכבר קיים (" + "; ".join(parts) + "). לקרוא את השורה ב-project-files/system-map/card.md ולבדוק בקוד אם זה כבר עושה את מה שמוצע, ולומר את זה למיכאל בשאלה. הצעה שבאמת חדשה עוברת בפעם השנייה, אבל רק באותו נוסח בדיוק של השאלות (ניסוח מחדש נחסם שוב)."
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": why}}, ensure_ascii=False))
        return
    if heads:
        why = "live-check (לקח 10): לשאלה הזו כבר יש החלטה ב-DECISIONS (" + "; ".join(heads) + "). לקרוא אותה: אם היא עונה, לא לשאול שוב אלא לדווח מה הוחלט. שאלה שבאמת חדשה עוברת בפעם השנייה, אבל רק באותו נוסח בדיוק של השאלות (ניסוח מחדש נחסם שוב)."
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": why}}, ensure_ascii=False))
        return
    if not m:
        why = "live-check (לקח 15): מה שהשאלון שואל עליו כבר מופיע בהחלטה או בפריט שנסגר (" + ", ".join(seen[:3]) + "). לקרוא שם, ולבדוק בקוד ובמסד אם זה כבר נעשה, לפני שמבקשים ממיכאל לאשר. אותה שאלה בפעם השנייה עוברת."
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": why}}, ensure_ascii=False))
        return
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "deny",
        "permissionDecisionReason": "live-check (לקח 61): השאלון אומר שמשהו קיים או עובד ('" + m.group(0) + "'). לבדוק מול המערכת החיה (מסד, הרשאות הטוקן, Graph, get_trigger) שזה באמת פעיל, ורק אז לשאול שוב. אותה שאלה בפעם השנייה עוברת."}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
