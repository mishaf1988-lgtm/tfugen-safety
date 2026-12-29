#!/usr/bin/env python3
"""The second brain (31/10/2026, Michael: "I want a second and a third brain so we never get confused", and in the
questionnaire: "second = checker, third = critic", "on me and on the assistant").

A Stop hook, no model and no quota. Before a reply reaches Michael it looks at the reply and at the tool calls of the
same turn, for the two mistakes of 31/10/2026:
  1. "does not work / failed / missing / cannot" said with no check in the turn (client errors were called broken
     before the browser queue was looked at; they worked).
  2. A proposal that looks like a part that already exists on the system map (project-files/system-map/card.md),
     with no look at it in the turn (Twilio was sent to Chrome though the assistant had run on 08-6808365 for five
     days; an automatic fix was offered though the immediate developer existed).
  3. (28/12/2026, Michael: "a critical mistake to learn from") A list of what is open, expired or urgent, with no look at a
     source in the turn: a list pasted from another chat was ranked by urgency, and most of its items were already done.
Blocks once (stop_hook_active), names what to check. The third brain is the quality checker's morning step
(routine-quality.md, "critic").
"""
import importlib.util
import json
import os
import re
import sys

sys.stdin.reconfigure(encoding="utf-8")   # Claude Code sends UTF-8; Windows reads cp1255
sys.stdout.reconfigure(encoding="utf-8")  # the reason is Hebrew
try:  # the internal documents: INTERNAL_DIR, or the repo root (28/12/2026, private-repo-plan.md step 4)
    sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
    from _internal import internal_path
except ImportError:
    def internal_path(rel, root=None): return os.path.join(root or ".", *rel.split("/"))

HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location("live_check", os.path.join(HERE, "live-check.py"))
_lc = importlib.util.module_from_spec(_s)
_s.loader.exec_module(_lc)
words = _lc.words

# a claim that something is broken, missing or impossible
NEG = re.compile("|".join([
    "לא עובד",            # לא עובד
    "לא מגיע",            # לא מגיע
    "לא נשלח",            # לא נשלח
    "נכשל",                          # נכשל
    "שבור",                          # שבור
    "אי אפשר",            # אי אפשר
    "מנהל מערכת",  # מנהל מערכת
    "אין רישום",  # אין רישום
]))
# 12/12/2026 (Michael in the questionnaire: "do it: the answer checker and the second brain trimmed"; research
# project-files/research/harness-audit-2026-12-12.md, 5 blocks in one day): a negative claim blocks only when it is about
# live state, not when its sentence reports a test, a CI run or a PR ("the tests failed", "the deliberate break failed").
TEST_ONLY = re.compile("|".join([
    "\u05d1\u05d3\u05d9\u05e7",                           # בדיק (בדיקה, בדיקות)
    "\\bCI\\b", "\\bPR\\b", "harness", "\u05e9\u05d1\u05d9\u05e8\u05d4 \u05de\u05db\u05d5\u05d5\u05e0\u05ea",  # שבירה מכוונת
]))


def live_claim(plain):
    """The first negative claim not about a test, CI or a PR, or None. Sentences are split on . ! ? and new lines."""
    for sent in re.split(r"[.!?\n]+", plain):
        m = NEG.search(sent)
        if m and not TEST_ONLY.search(sent):
            return m
    return None


# a proposal to build or connect something
PROP = re.compile("|".join([
    "אפשר לבנות",  # אפשר לבנות
    "אפשר לחבר",        # אפשר לחבר
    "מציע",                                  # מציע
    "הצעה",                                  # הצעה
    "צריך לבנות",  # צריך לבנות
]))
# tools that count as having looked (the data, the logs, the files, the code)
LOOK_TOOLS = ("execute_sql", "query_logs", "read_resource", "sharepoint_search", "ArtifactData", "Grep", "Read",
              "list_triggers", "get_trigger", "get_job_logs")


# 28/12/2026: a list of open / expired / urgent items. Files (STATUS.md, a handoff) do not count as a look: they are
# exactly what goes stale. Only the live sources do: the database, the mailbox, OneDrive, the calendar.
OPEN = re.compile("|".join([
    "מחכה לך", "מחכה למיכאל", "מחכים לך", "לפי דחיפות", "מהדחוף", "הכי דחוף", "פג תוק[פף]", "פגו? ב-\\d", "פגה ב-\\d",
]))
# "nothing waits for you" under a list of what was done is not a list of open items (a real project reply, 28/12/2026).
# Only a closed sentence: "nothing waits for you except these:" opens a list, and so does "I did not check what waits".
_NOW = "(?: (?:כאן|כרגע|עכשיו))?"
NOTHING = re.compile("(?<![\u05d0-\u05ea])(?:לא מחכה לך" + _NOW + "(?: (?:כלום|דבר|שום דבר))?"
                     "|אין" + _NOW + " (?:שום )?(?:דבר|כלום|משהו) שמחכה לך)" + _NOW + "[*_ ]*(?:[.!]|$)", re.M)
LIST_LINE = re.compile(r"^\s*(?:[-*]|\d+[.)]|\|)\s*\S", re.M)
SOURCE_TOOLS = ("execute_sql", "outlook_email_search", "outlook_calendar_search", "sharepoint_search", "read_resource",
                "routine_db")


# 29/12/2026: only a reading op through routine-db.sh is a look (a list, not the writes). No visible op still counts.
READ_OP = re.compile(r"^(?:select|state_get|open_load|item_card|wa_review|agent_log_since)$|_(?:list|get|find|read|search|load|query|since)$")
OP = re.compile(r'\\*"op\\*"\s*:\s*\\*"(\w+)')


def live_look(cmd):
    ops = OP.findall(cmd)
    return "routine-db.sh" in cmd and (not ops or any(READ_OP.search(o) for o in ops))


def sourced(tools):
    return any(any(n.endswith(t) for t in SOURCE_TOOLS) or (n == "Bash" and live_look(i)) for n, i in tools)


def open_list(plain):
    """The words that make this text a list of open, expired or urgent items, or ''. Also used by post-check.py."""
    m = OPEN.search(NOTHING.sub(" ", plain))
    return m.group(0) if m and len(LIST_LINE.findall(plain)) >= 2 else ""


def turn(path):
    """(texts, tool calls) of the assistant after the last real user message."""
    texts, tools = [], []
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                e = json.loads(line)
            except Exception:
                continue
            msg = e.get("message") or {}
            role = msg.get("role") or e.get("type")
            content = msg.get("content")
            if role == "user":
                if isinstance(content, list) and all(isinstance(c, dict) and c.get("type") == "tool_result" for c in content):
                    continue
                texts, tools = [], []
            elif role == "assistant" and isinstance(content, list):
                for c in content:
                    if not isinstance(c, dict):
                        continue
                    if c.get("type") == "text":
                        texts.append(c.get("text", ""))
                    elif c.get("type") == "tool_use":
                        tools.append((str(c.get("name") or ""), json.dumps(c.get("input") or {}, ensure_ascii=False)))
            elif role == "assistant" and isinstance(content, str):
                texts.append(content)
    return texts, tools


def looked(tools):
    for name, inp in tools:
        if any(name.endswith(t) for t in LOOK_TOOLS):
            return True
        if name == "Bash" and re.search(r"routine-db\.sh|grep|sed -n|cat |run\.sh|-test\.", inp):
            return True
    return False


def card_parts(root):
    try:
        with open(internal_path("project-files/system-map/card.md", root), encoding="utf-8") as f:
            return [(i + 1, l[2:]) for i, l in enumerate(f.read().split("\n")) if l.startswith("- ")]
    except OSError:
        return []


def map_like(text, parts):
    """card.md lines the proposal shares 3+ content words with, a third of the part's words at least."""
    tw = words(text)
    hits = []
    for n, l in parts:
        pw = words(l)
        c = len(tw & pw)
        if c >= 3 and c * 3 >= len(pw):
            hits.append((c, n, l.split(":")[0]))
    return ["card.md:%d %s" % (n, name[:50]) for c, n, name in sorted(hits, reverse=True)[:3]]


def verdict(texts, tools, root):
    """'' when fine, else the reason to block."""
    text = "\n".join(texts)
    plain = re.sub(r"```.*?```", " ", text, flags=re.S)
    m = live_claim(plain)
    if m and not looked(tools):
        return ("המוח השני: התשובה אומרת '" + m.group(0) + "' ובתור הזה לא נבדק שום דבר (מסד, לוגים, קבצים, קוד). "
                "לבדוק עכשיו, ולכתוב בתשובה איך נבדק. אם בדקת בתור קודם, לכתוב מתי ובמה.")
    what = open_list(plain)
    if what and not sourced(tools):
        return ("המוח השני (לקח 423): רשימה של מה שפתוח, פג או דחוף ('" + what + "'), ובתור הזה לא נבדק אף מקור חי. "
                "STATUS, handoff, משימה פתוחה וסטטוס משיחה אחרת הם לא הוכחה. לבדוק כל סעיף במסד, במייל וב-OneDrive, "
                "להוריד מה שבוצע, ולכתוב אצל מי כל סעיף שנשאר.")
    if PROP.search(plain):
        hits = map_like(plain, card_parts(root))
        seen = any("card.md" in inp for _, inp in tools)
        if hits and not seen:
            return ("המוח השני: ההצעה דומה למה שכבר קיים במערכת (" + "; ".join(hits) + "). לקרוא את השורות ב-"
                    "project-files/system-map/card.md ולבדוק אם זה כבר עושה את מה שמוצע, ולתקן את התשובה.")
    return ""


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        sys.exit(0)
    if data.get("stop_hook_active"):
        sys.exit(0)
    path = data.get("transcript_path")
    if not path:
        sys.exit(0)
    root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    try:
        texts, tools = turn(path)
    except Exception:
        sys.exit(0)
    why = verdict(texts, tools, root)
    if why:
        print(json.dumps({"decision": "block", "reason": why}, ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()
