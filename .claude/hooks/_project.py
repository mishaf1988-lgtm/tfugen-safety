"""Shared by the hooks: is this a session of a Claude project, and what does a question to Michael look like there.
No hook of its own (28/12/2026, the project's fix list, part A).

in_project(): Claude Code sets CLAUDE_CODE_PROJECTS_SESSION=1 in a project session, and the hooks get it too (measured in
a PostToolUse hook, 28/12/2026). There is no main chat there: the project's manager opens a session for each task.

questions_of(data): AskUserQuestion does not exist in a project session. The question goes out as a card,
mcp__hearthbot__request_decision: {question, options: [{label, consequence}], recommended, reason, context}. It comes back
here in the shape of AskUserQuestion, so live-check.py and questionnaire-hebrew.py check both the same way. "note" is the
rest of the text Michael reads on the card (context, reason).
"""
import os

ASK = "AskUserQuestion"
CARD = "mcp__hearthbot__request_decision"


def in_project():
    return os.environ.get("CLAUDE_CODE_PROJECTS_SESSION", "").lower() in ("1", "true", "yes")


def questions_of(data):
    """The tool input as {"questions": [...]}; {} for any other tool."""
    name, inp = (data or {}).get("tool_name"), (data or {}).get("tool_input")
    if not isinstance(inp, dict):
        return {}
    if name == ASK:
        return inp
    if name != CARD:
        return {}
    raw = inp.get("options")
    # a plain text option is still text Michael would read
    opts = [o if isinstance(o, dict) else {"label": str(o)} for o in (raw if isinstance(raw, list) else [raw] if raw else [])]
    return {"questions": [{
        "question": inp.get("question"),
        "note": "\n".join(str(inp.get(k)) for k in ("context", "reason") if inp.get(k)),
        "options": [{"label": o.get("label"), "description": o.get("consequence")} for o in opts]}]}
