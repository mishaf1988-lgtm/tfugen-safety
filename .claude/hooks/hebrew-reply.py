#!/usr/bin/env python3
"""Stop hook: Claude's reply to Michael is in Hebrew (CLAUDE.md, lesson 13).

Lesson 13 was text only, and it recurred on 01/10/2026: short replies while
waiting on CI went out in English, and Michael had to say "it's a rule".
A rule that recurs needs code, so this reads the last assistant turn from the
transcript before the reply goes out. Code (``` blocks and `spans`), URLs and
paths are ignored. If what is left has a real amount of Latin text and little
Hebrew, the stop is blocked with a reason, and Claude writes it again in Hebrew.

Each text block is judged on its own (02/10/2026, recurred twice): four short
English progress lines in one turn passed, because the long Hebrew summary at
the end outweighed them when the turn was judged as one text.

Never blocks twice in a row (stop_hook_active), so it cannot loop.

Test:  python3 tests/harness/hebrew-reply-test.py
"""
import json, re, sys
sys.stdin.reconfigure(encoding="utf-8")  # Claude Code sends UTF-8; Windows reads cp1255 (05/10/2026)
sys.stdout.reconfigure(encoding="utf-8")  # the date and dash reasons are Hebrew (12/12/2026, lesson 57)

MIN_LATIN = 40      # a short line like "PR #1018 merged" is not judged
HEB_SHARE = 0.25    # Hebrew letters / (Hebrew + Latin) below this = English reply


def strip(text):
    text = re.sub(r"```.*?```", " ", text, flags=re.S)
    text = re.sub(r"`[^`]*`", " ", text)
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"\S*[/\\]\S*", " ", text)          # paths
    text = re.sub(r"\S+\.(js|mjs|py|md|html|json|sql|yml)\b", " ", text)
    # identifiers written without backticks (09/12/2026, false positive twice): hook-coverage,
    # domain_load, hebrew-reply-test, isoFlowRoots. A real English sentence has none of these.
    text = re.sub(r"\b[A-Za-z0-9]+(?:[-_.][A-Za-z0-9]+)+\b", " ", text)
    text = re.sub(r"\b[a-z]+[A-Z][A-Za-z0-9]*\b", " ", text)
    return text


# 12/12/2026 (Michael in the questionnaire: "do it: the answer checker and the second brain trimmed"; research
# project-files/research/harness-audit-2026-12-12.md): the long dash and a date not in DD/MM/YYYY were two of the eight
# rules of the model checker (the Stop prompt hook), which reads every reply. A regex does it for free.
DASH = "\u2014"
ISO_DATE = re.compile(r"(?<![\w/])(?<![A-Za-z0-9]-)20\d\d-[01]\d-[0-3]\d(?![\w/-])")
EN_MONTH = re.compile(r"\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}\b")


# 31/12/2026 (lesson 450): yesterday's "tomorrow" and "within two hours" were read out to Michael as current.
HEB = "\u05d0-\u05ea"
REL_DAY = re.compile("(?<![" + HEB + "])[\u05d5\u05e9\u05db\u05de]{0,2}(?<!\u05e8\u05e9\u05d9\u05de\u05ea )(?:\u05de\u05d7\u05e8|\u05de\u05d7\u05e8\u05ea\u05d9\u05d9\u05dd|\u05d0\u05ea\u05de\u05d5\u05dc|\u05e9\u05dc\u05e9\u05d5\u05dd)(?![" + HEB + "])")
REL_HOURS = re.compile("(?:\u05ea\u05d5\u05da|\u05d1\u05e2\u05d5\u05d3) (?:\u05e9\u05e2\u05d4|\u05e9\u05e2\u05ea\u05d9\u05d9\u05dd|\d+ \u05e9\u05e2\u05d5\u05ea)(?![" + HEB + "])")
QUOTED = re.compile('(?<![' + HEB + '])"[^"\n]{0,300}"')
FULL_DATE = re.compile(r"\d{1,2}/\d{1,2}/\d{4}")
CLOCK = re.compile(r"\d{1,2}/\d{1,2}/\d{4}|\d{1,2}:\d{2}")


def relative_time(t):
    """The first relative time word with no date (hours: no date or clock) within 30 characters, else ''."""
    t = re.sub(r"(?s)```.*?```|`[^`]*`|https?://\S+", " ", t)
    t = QUOTED.sub(" ", re.sub(r"(?m)^\s*>.*$", " ", t))
    for words, anchor in ((REL_DAY, FULL_DATE), (REL_HOURS, CLOCK)):
        for m in words.finditer(t):
            if not anchor.search(t[max(0, m.start() - 30):m.end() + 30]):
                return m.group(0)
    return ""


def format_issue(text):
    """'' when fine, else the Hebrew reason: a long dash, or a date in the text written as YYYY-MM-DD or "October 27".
    Code, `spans`, URLs, paths and file names are skipped (dates there are fine, CLAUDE.md rule 7)."""
    t = re.sub(r"```.*?```", " ", text, flags=re.S)
    t = re.sub(r"`[^`]*`", " ", t)
    t = re.sub(r"https?://\S+", " ", t)
    t = re.sub(r"\S*[/\\]\S*", " ", t)
    t = re.sub(r"\S+\.(js|mjs|py|md|html|json|sql|yml|txt|pdf|docx|xlsx)\b", " ", t)
    if DASH in t:
        return "\u05d1\u05ea\u05e9\u05d5\u05d1\u05d4 \u05de\u05e7\u05e3 \u05d0\u05e8\u05d5\u05da (" + DASH + "). \u05dc\u05db\u05ea\u05d5\u05d1 \u05e9\u05d5\u05d1 \u05e2\u05dd \u05e4\u05e1\u05d9\u05e7, \u05e0\u05e7\u05d5\u05d3\u05ea\u05d9\u05d9\u05dd \u05d0\u05d5 \u05de\u05e7\u05e3 \u05e7\u05e6\u05e8 (-)."
    m = ISO_DATE.search(t) or EN_MONTH.search(t)
    if m:
        return ("\u05ea\u05d0\u05e8\u05d9\u05da \u05d1\u05d8\u05e7\u05e1\u05d8 \u05dc\u05de\u05d9\u05db\u05d0\u05dc \u05dc\u05d0 \u05d1-DD/MM/YYYY: '" + m.group(0) +
                "'. \u05dc\u05db\u05ea\u05d5\u05d1 \u05e9\u05d5\u05d1 (CLAUDE.md \u05d7\u05d5\u05e7 7). \u05d1\u05e7\u05d5\u05d3, \u05e9\u05dd \u05e7\u05d5\u05d1\u05e5 \u05d0\u05d5 branch \u05d6\u05d4 \u05d1\u05e1\u05d3\u05e8: \u05d1\u05ea\u05d5\u05da `...`.")
    w = relative_time(text)  # the whole text: the path filter above drops dates
    if w:
        return "(לקח 450) '" + w + "' בלי תאריך: הודעה נקראת ומצוטטת גם אחר כך. לכתוב תאריך DD/MM/YYYY (ולשעות גם שעה) במקום המילה או לידה, אחרי בדיקה מה התאריך היום."
    return ""


def last_turn_text(path):
    """Text of the assistant messages after the last real user message."""
    return "\n".join(last_turn_blocks(path))


def last_turn_blocks(path):
    """Each assistant text block after the last real user message."""
    texts = []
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
                # a tool result is not the user speaking
                if isinstance(content, list) and all(isinstance(c, dict) and c.get("type") == "tool_result" for c in content):
                    continue
                texts = []
            elif role == "assistant":
                if isinstance(content, str):
                    texts.append(content)
                elif isinstance(content, list):
                    texts += [c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") == "text"]
    return texts


def verdict(text):
    t = strip(text)
    heb = len(re.findall(r"[֐-׿]", t))
    lat = len(re.findall(r"[A-Za-z]", t))
    if lat < MIN_LATIN:
        return True, heb, lat
    return heb / float(heb + lat) >= HEB_SHARE, heb, lat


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
    try:
        blocks = last_turn_blocks(path)
    except Exception:
        sys.exit(0)
    bad = [v for v in (verdict(b) for b in blocks) if not v[0]]
    if not bad:
        why = format_issue("\n".join(blocks))
        if why:
            print(json.dumps({"decision": "block", "reason": why}, ensure_ascii=False))
        sys.exit(0)
    ok, heb, lat = bad[0]
    print(json.dumps({"decision": "block", "reason":
        "The reply to Michael is in English (%d Latin letters, %d Hebrew). CLAUDE.md and lesson 13: "
        "always Hebrew, also short waiting messages. Write the same reply again in Hebrew." % (lat, heb)}))
    sys.exit(0)


if __name__ == "__main__":
    main()
