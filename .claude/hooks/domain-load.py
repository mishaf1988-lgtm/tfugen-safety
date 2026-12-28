#!/usr/bin/env python3
"""UserPromptSubmit: a word of a work branch in Michael's message = the branch file goes into Claude's context
(01/11/2026, Michael: "split all our work into branches, each with its rules, its documents ... so you do not forget").
The words: project-files/domains/index.json (the same list the server gives the assistant, functions/_domains.js).
Prints the branch checklist and only the lines of the branch and its rules that share words with the message
(02/11/2026, branch_text), so it is read before the first step, not after a mistake. No match = nothing.

Test:  python3 tests/harness/domains-test.py
"""
import json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "tools"))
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


def main():
    try:
        d = json.load(sys.stdin)
    except Exception:
        print("{}"); return
    text = str(d.get("prompt") or "").lower()
    root = os.environ.get("CLAUDE_PROJECT_DIR") or d.get("cwd") or "."
    try:
        idx = json.load(open(internal_path("project-files/domains/index.json", root), encoding="utf-8"))
    except Exception:
        print("{}"); return
    # 01/11/2026: with 12 branches one long message (or an agent's report) matched many and loaded 25KB. A system
    # notification is not Michael's task: nothing. Otherwise the two branches with the most word hits load their head;
    # any other match is named in one line, to read if it is relevant.
    if "system notification" in text or "<task-notification>" in text or "[subagent hand-back]" in text:
        print("{}"); return
    hits = [(-n, k, v) for k, v, n in dm.branches(text, idx)]
    hits.sort(key=lambda x: (x[0], x[1]))
    out = []
    sp = _state_path(d)
    st = _load_state(sp) if sp else {}
    shown = set(st.get("heads") or [])
    for i, (_, k, v) in enumerate(hits):
        if i >= 2:
            out.append("ענף נוסף שנגעו בו: " + v["name"] + " (" + v["file"] + ")")
            continue
        out.append(branch_text(root, k, v, text, k in shown))
        shown.add(k)
    if not out:
        print("{}"); return
    common = common_rules(root) if not st.get("common") else ""
    if common:
        out.append(common)
    if sp:
        try:
            json.dump({"heads": sorted(shown), "common": True}, open(sp, "w", encoding="utf-8"))
        except OSError:
            pass
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": "\n\n".join(out)}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
