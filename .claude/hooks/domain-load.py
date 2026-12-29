#!/usr/bin/env python3
"""UserPromptSubmit: a word of a work branch in Michael's message = the branch file goes into Claude's context
(01/11/2026, Michael: "split all our work into branches, each with its rules, its documents ... so you do not forget").
The words: project-files/domains/index.json (the same list the server gives the assistant, functions/_domains.js).
Prints the branch checklist and only the lines of the branch and its rules that share words with the message
(02/11/2026, branch_text), so it is read before the first step, not after a mistake. No match = nothing.

In a session of a Claude project (29/12/2026, Michael's fix list): the message that opens the session never reaches this
hook. The harness delivers it as background (shouldQuery false), and the prompt here is only the wake that follows it
("thread-computer-status"), with no word of Michael's. So on the first prompt without a message of a person, the hook asks
for one read_thread call, and the same file runs again as PostToolUse on that tool: the message is in its answer, and the
branch files arrive with it. A session the project's manager opened has no message of Michael's: its opening message is
only the title, and the task is in a note that read_thread does not return. Then the title is used, and
the hook also gives a command that loads by the words of the note: domain-load.py --text "<words of the task>". Nothing local holds the message (transcript_path is empty there, lesson 425).

Test:  python3 tests/harness/domains-test.py
"""
import html, json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "tools"))
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from _project import in_project  # noqa: E402
import domain_match as dm  # tools/domain_match.py: the branch match, typo tolerance and BM25 (02/11/2026)
sys.stdout.reconfigure(encoding="utf-8")  # Windows writes cp1255; Claude Code reads UTF-8 (05/10/2026)
sys.stdin.reconfigure(encoding="utf-8")
try:  # the internal documents: INTERNAL_DIR, or the repo root (28/12/2026, private-repo-plan.md step 4)
    sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
    from _internal import internal_path
except ImportError:
    def internal_path(rel, root=None): return os.path.join(root or ".", *rel.split("/"))

# 02/11/2026 (Michael in the questionnaire: "do it: precise retrieval from the branch"): not the first 40 lines of the
# branch, but its checklist (the top, up to "## תיקיות") and only the lines of the branch file and of rules/<key>.md that
# hold words of this message, the best RELEVANT_MAX by how many of its words they share. The whole file stays one Read away.
RELEVANT_MAX = 12


# 09/12/2026 (Michael, from Microsoft's Freehand: "do it: measure what is injected into every message"): the branch
# checklist and the rules for all branches were sent again with every message that named the branch, up to 7.4KB a
# message. Now once per session; later messages get only the lines that match. A compaction clears the state
# (session-start.py clear_action_cards), so they come back after it. No session id = the old behaviour.
def _state_path(d):
    import tempfile
    sess = "".join(ch for ch in str(d.get("session_id") or "") if ch.isalnum() or ch in "-_")[:80]
    return os.path.join(os.environ.get("ACTION_CARD_STATE") or tempfile.gettempdir(), "domain-load-" + sess + ".json") if sess else None


def _load_state(path):
    try:
        v = json.load(open(path, encoding="utf-8"))
        return v if isinstance(v, dict) else {}
    except Exception:
        return {}


def branch_text(root, k, v, text, seen=False):
    try:
        lines = open(internal_path(v["file"], root), encoding="utf-8").read().split("\n")
    except Exception:
        return "ענף " + v["name"] + " (" + v["file"] + "): (הקובץ חסר)"
    cut = next((i for i, l in enumerate(lines) if l.startswith("## ") and i > 3 and "לפני שמכינים" not in l), min(len(lines), 15))
    head, rest = lines[:cut], lines[cut:]
    rules_path = "project-files/domains/rules/" + k + ".md"
    try:
        rules = open(internal_path(rules_path, root), encoding="utf-8").read().split("\n")
    except Exception:
        rules = []
    toks = dm.tokens(text)
    cand = [(src, l.strip()) for src, ls in ((v["file"], rest), (rules_path, rules)) for l in ls if l.strip().startswith("- ")]
    # 02/11/2026 (Michael: "do it: smart ranking and spelling mistakes"): BM25, a rare word weighs more, one letter off still counts
    scored = [(-sc, i, cand[i][0], t) for sc, i, t in dm.rank([t for _, t in cand], toks)]
    picked = scored[:RELEVANT_MAX]
    body = ("(רשימת הבדיקה של הענף כבר נשלחה בשיחה הזו)" if seen else "\n".join(head).rstrip())
    if picked:
        body += "\n\nמה שקשור למשימה (" + str(len(picked)) + " מתוך " + str(len(scored)) + " שורות עם מילים מההודעה, מהתיק ומ-" + rules_path + "):\n" + "\n".join(t for _, _, _, t in picked)
    body += "\n\nהתיק המלא: " + v["file"] + " (תיקיות, טפסים, חקיקה, החלטות, לקחים); כל הכללים: " + rules_path + ". לקרוא כולו כשמכינים מסמך, או כשהשורות כאן לא עונות."
    return "ענף " + v["name"] + " (" + v["file"] + "):\n" + body


# 18/11/2026 (Michael: "put it into the branches as a permanent work rule"): the section "חוקי עבודה לכל הענפים" of
# domains/README.md goes with every branch that loads, once, so a rule for all branches is written in one place.
def common_rules(root):
    try:
        lines = open(internal_path("project-files/domains/README.md", root), encoding="utf-8").read().split("\n")
    except Exception:
        return ""
    head = "## \u05d7\u05d5\u05e7\u05d9 \u05e2\u05d1\u05d5\u05d3\u05d4 \u05dc\u05db\u05dc \u05d4\u05e2\u05e0\u05e4\u05d9\u05dd"
    if head not in lines:
        return ""
    sec = []
    for l in lines[lines.index(head) + 1:]:
        if l.startswith("## "):
            break
        if l.strip().startswith("- "):
            sec.append(l.strip())
    return (head[3:] + " (project-files/domains/README.md):\n" + "\n".join(sec)) if sec else ""


# 29/12/2026: over 10,000 characters Claude Code saves a hook's text to a file and shows only its first 2KB, so a long
# message with two branches lost most of its rules. Long lines are cut, each cut is marked, until the whole fits.
OUT_MAX = 9000
CUT_MARK = " (...ההמשך בקובץ)"


def fit(text, limit=OUT_MAX):
    for cap in (700, 450, 300, 220, 150):
        if len(text) <= limit:
            return text
        text = "\n".join(l if len(l) <= cap else l[:cap - len(CUT_MARK)].replace(CUT_MARK, "").rstrip() + CUT_MARK for l in text.split("\n"))
    return text if len(text) <= limit else text[:limit - len(CUT_MARK)] + CUT_MARK


# A system notification is not Michael's task: nothing (01/11/2026). Only where such a message starts (29/12/2026): a
# message of Michael's that quoted the words "system notification" was dropped whole, without a trace.
NOTICE = re.compile(r"\[?system notification|<task-notification>|\[subagent hand-back\]")


def is_notice(text):
    return NOTICE.search(text[:120]) is not None


def plain(text):
    """The words of a project message without its wrapper: no tags, no notes of the harness."""
    if not re.match(r"\s*<(wake|relay|coordinator-relay|system-note)\b", text):
        return text
    text = re.sub(r"<system-note>.*?</system-note>", " ", text, flags=re.S)
    return html.unescape(re.sub(r"</?[a-z][\w-]*(\s[^<>]*)?>", " ", text)).strip()


ASK_OPENING = ("כללי ענף: ההודעה שפתחה את השיחה לא עוברת דרך הבדיקה הזו, ולכן כללי הענף שלה עוד לא נטענו. "
               "עכשיו, יחד עם הפעולה הראשונה: mcp__hearthbot__read_thread עם order=oldest_first ו-limit=1, בלי thread_id. "
               "כללי הענף יגיעו לבד עם התשובה, ולקרוא אותם לפני שמתחילים במשימה.")
BY_WORDS = ("כללי ענף: מנהל הפרויקט פתח את השיחה, ומה שנקרא הוא רק הכותרת (\"{t}\"). המשימה עצמה כתובה בהערה שלו, "
            "ולכן עכשיו, לפני שמתחילים, לטעון גם לפיה: python3 {p} --text \"<המשימה כמו שהיא כתובה בהערה>\"")


def _thread_answer(resp):
    """The JSON of read_thread's answer, which comes as text inside an untrusted-data wrapper."""
    if isinstance(resp, dict) and "messages" in resp:
        return resp
    if isinstance(resp, dict):
        resp = resp.get("content") or resp.get("text") or ""
    if isinstance(resp, list):
        resp = "\n".join(str(x.get("text") or "") if isinstance(x, dict) else str(x) for x in resp)
    resp = str(resp or "")
    i = resp.find('{"thread_id"')
    try:
        v = json.JSONDecoder().raw_decode(resp[i:])[0] if i >= 0 else {}
    except ValueError:
        return {}
    return v if isinstance(v, dict) else {}


def opening_text(d):
    """(the message that opened this session, is it Michael's own), from read_thread's answer; ("", False) for another
    thread or a page without it. Not his own = the manager's title."""
    if (d.get("tool_input") or {}).get("thread_id"):
        return "", False
    v = _thread_answer(d.get("tool_response"))
    for m in v.get("messages") or []:
        if isinstance(m, dict) and m.get("id") == v.get("thread_id"):
            return str(m.get("body") or ""), m.get("author") == "user"
    return "", False


def load(root, idx, text, st):
    """The context for the words of text ('' when no branch matches); marks in st what was sent."""
    # 01/11/2026: with 12 branches one long message (or an agent's report) matched many and loaded 25KB. The two branches
    # with the most word hits load their head; any other match is named in one line, to read if it is relevant.
    hits = [(-n, k, v) for k, v, n in dm.branches(text, idx)]
    hits.sort(key=lambda x: (x[0], x[1]))
    out, shown = [], set(st.get("heads") or [])
    for i, (_, k, v) in enumerate(hits):
        if i >= 2:
            out.append("ענף נוסף שנגעו בו: " + v["name"] + " (" + v["file"] + ")")
            continue
        out.append(branch_text(root, k, v, text, k in shown))
        shown.add(k)
    if not out:
        return ""
    common = common_rules(root) if not st.get("common") else ""
    if common:
        out.append(common)
    st["heads"], st["common"] = sorted(shown), True
    return "\n\n".join(out)


def by_words(text):
    """The command line: the branches of these words as plain text."""
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    idx = json.load(open(internal_path("project-files/domains/index.json", root), encoding="utf-8"))
    print(fit(load(root, idx, text.lower(), {})) or "אין ענף למילים האלה. הרשימה: project-files/domains/index.json")


def main():
    if sys.argv[1:2] == ["--text"]:
        by_words(" ".join(sys.argv[2:])); return
    try:
        d = json.load(sys.stdin)
    except Exception:
        print("{}"); return
    event = "PostToolUse" if d.get("hook_event_name") == "PostToolUse" else "UserPromptSubmit"
    raw = str(d.get("prompt") or "")
    root = os.environ.get("CLAUDE_PROJECT_DIR") or d.get("cwd") or "."
    try:
        idx = json.load(open(internal_path("project-files/domains/index.json", root), encoding="utf-8"))
    except Exception:
        print("{}"); return
    sp = _state_path(d)
    st = _load_state(sp) if sp else {}
    before = json.dumps(st, sort_keys=True)
    ask = ""
    if event == "PostToolUse":
        text, own = ("", False) if st.get("opening") == "read" else opening_text(d)
        if text:
            st["opening"] = "read"
            if not own:
                ask = BY_WORDS.format(t=" ".join(text.split())[:80], p=os.path.abspath(__file__))
    else:
        text = "" if is_notice(raw.lower()) else plain(raw)
        if sp and in_project() and "opening" not in st:
            # what the hook really got on the first prompt, to check a new session without guessing
            st["first"] = {"root": root, "prompt": raw[:300]}
            st["opening"] = "read" if 'from="human"' in raw else "asked"
            ask = ASK_OPENING if st["opening"] == "asked" else ""
    body = load(root, idx, text.lower(), st) if text else ""
    if sp and json.dumps(st, sort_keys=True) != before:
        try:
            json.dump(st, open(sp, "w", encoding="utf-8"), ensure_ascii=False)
        except OSError:
            pass
    if not body and not ask:
        print("{}"); return
    body = "\n\n".join(x for x in (ask, fit(body)) if x)
    print(json.dumps({"hookSpecificOutput": {"hookEventName": event, "additionalContext": body}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
