#!/usr/bin/env python3
"""PostToolUse: every 20 tool steps one short line to Claude only: the session's tokens so far and its context size
(09/12/2026, Michael, from Microsoft's Freehand: "do it: only for you, once every 20 steps"). Freehand shows the model
its own cost after every turn, so it trims. Michael gave up a meter he sees (DECISIONS 05/10/2026), so nothing here
reaches him: the line is additionalContext of a tool result. Tokens, not dollars: the price list is not in the repo,
and a guessed price is worse than none.

State per session (the bytes of the transcript already read, the steps and the token sums), so each call reads only
what was added. Any error = nothing (a meter must never stop a tool).

Test:  python3 tests/harness/cost-meter-test.py
"""
import json, os, sys, tempfile

EVERY = 20
sys.stdout.reconfigure(encoding="utf-8")
sys.stdin.reconfigure(encoding="utf-8")


def _state_path(d):
    sess = "".join(ch for ch in str(d.get("session_id") or "") if ch.isalnum() or ch in "-_")[:80]
    return os.path.join(os.environ.get("ACTION_CARD_STATE") or tempfile.gettempdir(), "cost-meter-" + sess + ".json") if sess else None


def scan(path, st):
    """Reads the transcript from st['off'] on. Counts tool_use blocks of assistant messages, sums the usage of each
    message id once, and keeps the last message's context (input + cache read + cache creation)."""
    seen = set(st.get("ids") or [])
    with open(path, "rb") as f:
        f.seek(st.get("off", 0))
        data = f.read()
    end = data.rfind(b"\n") + 1  # a line still being written is read next time
    for raw in data[:end].split(b"\n"):
        if not raw.strip():
            continue
        try:
            e = json.loads(raw)
        except Exception:
            continue
        m = e.get("message") if isinstance(e, dict) else None
        if not isinstance(m, dict) or m.get("role") != "assistant":
            continue
        for b in m.get("content") or []:
            if isinstance(b, dict) and b.get("type") == "tool_use":
                st["steps"] = st.get("steps", 0) + 1
        u, mid = m.get("usage") or {}, m.get("id") or ""
        if not u:
            continue
        ctx = int(u.get("input_tokens") or 0) + int(u.get("cache_read_input_tokens") or 0) + int(u.get("cache_creation_input_tokens") or 0)
        st["ctx"] = ctx
        if mid and mid in seen:
            continue
        if mid:
            seen.add(mid)
        st["in"] = st.get("in", 0) + ctx
        st["out"] = st.get("out", 0) + int(u.get("output_tokens") or 0)
    st["off"] = st.get("off", 0) + end
    st["ids"] = sorted(seen)[-400:]
    return st


def k(n):
    return str(round(n / 1000)) + "K" if n < 1e6 else str(round(n / 1e6, 1)) + "M"


def main():
    try:
        d = json.load(sys.stdin)
        sp, tp = _state_path(d), d.get("transcript_path")
        if not sp or not tp or not os.path.isfile(tp):
            return
        try:
            st = json.load(open(sp, encoding="utf-8"))
        except Exception:
            st = {}
        last = st.get("shown", 0)
        st = scan(tp, st)
        line = None
        if st.get("steps", 0) // EVERY > last // EVERY:
            st["shown"] = st["steps"]
            line = ("מונה (רק ל-Claude, פעם ב-" + str(EVERY) + " צעדים): " + str(st["steps"]) + " צעדים, " + k(st.get("in", 0))
                    + " טוקני קלט ו-" + k(st.get("out", 0)) + " טוקני פלט עד עכשיו, הקשר נוכחי " + k(st.get("ctx", 0))
                    + ". לקצר: לא לקרוא שוב מה שכבר נקרא, grep צר, לא לחזור על פלט.")
        json.dump(st, open(sp, "w", encoding="utf-8"))
        if line:
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": line}}, ensure_ascii=False))
    except Exception:
        return


if __name__ == "__main__":
    main()
