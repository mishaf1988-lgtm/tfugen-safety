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
        sys.exit(0)
    ok, heb, lat = bad[0]
    print(json.dumps({"decision": "block", "reason":
        "The reply to Michael is in English (%d Latin letters, %d Hebrew). CLAUDE.md and lesson 13: "
        "always Hebrew, also short waiting messages. Write the same reply again in Hebrew." % (lat, heb)}))
    sys.exit(0)


if __name__ == "__main__":
    main()
