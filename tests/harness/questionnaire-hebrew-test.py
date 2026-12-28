#!/usr/bin/env python3
"""questionnaire-hebrew.py: an English questionnaire is denied, every time;
a Hebrew one with English names in it (Opus, Cloudflare, `code`) passes."""
from _common import run, check, done


def ask(q, opts):
    return {"tool_name": "AskUserQuestion", "tool_input": {"questions": [
        {"question": q, "header": "x", "multiSelect": False,
         "options": [{"label": l, "description": d} for l, d in opts]}]}}


ENG = ask("Every WhatsApp message you send already runs in a new, clean session. Should they run on Opus?",
          [("Do it: Opus for messages (recommended)", "Change the model only on the trigger for messages."),
           ("Stay on Sonnet", "No change.")])
HEB = ask("כל הודעת וואטסאפ רצה בשיחה חדשה. היום על Sonnet. להעביר ל-Opus?",
          [("בצע: Opus להודעות (מומלץ)", "שינוי המודל רק בטריגר של ההודעות, `trig_01Tofq`."),
           ("להישאר על Sonnet", "בלי שינוי. ASSISTANT2_FIRE_TOKEN נשאר ב-Cloudflare.")])

out = run("questionnaire-hebrew.py", ENG)
check("English questionnaire: denied with lesson 13", '"deny"' in out and "לקח 13" in out, out)
check("the same English questionnaire again: denied again (no one-time pass)", '"deny"' in run("questionnaire-hebrew.py", ENG))
check("Hebrew with English names: passes", run("questionnaire-hebrew.py", HEB) == "{}", run("questionnaire-hebrew.py", HEB))
check("short English (a few names): passes", run("questionnaire-hebrew.py", ask("Opus?", [("Yes", ""), ("No", "")])) == "{}")
# 28/12/2026: a project session asks with a card (request_decision), not with AskUserQuestion.
def card(q, opts, name="mcp__hearthbot__request_decision", **kw):
    return {"tool_name": name, "tool_input": dict({"question": q, "options": [{"label": l, "consequence": c} for l, c in opts], "recommended": 0, "update_type": "needs_you"}, **kw)}


EN = [("Do it: Opus for messages (recommended)", "Change the model only on the trigger for messages."), ("Stay on Sonnet", "No change.")]
HE = [("בצע: Opus להודעות (מומלץ)", "שינוי המודל רק בטריגר של ההודעות."), ("להישאר על Sonnet", "בלי שינוי.")]
check("English card in a project: denied", '"deny"' in run("questionnaire-hebrew.py", card("Should the messages run on Opus from now on?", EN)))
check("only the consequences in English: denied", '"deny"' in run("questionnaire-hebrew.py", card("להעביר?", [("בצע", "Change the model only on the trigger for messages, right now."), ("לא", "Nothing changes and everything stays on Sonnet as before.")])))
check("only the reason in English: denied", '"deny"' in run("questionnaire-hebrew.py", card("להעביר?", [("בצע", "כן"), ("לא", "לא")], reason="The larger model gives better answers on long messages, and the cost is still small.")))
check("Hebrew card: passes", run("questionnaire-hebrew.py", card("להעביר את ההודעות ל-Opus?", HE, reason="התשובות טובות יותר.")) == "{}")
check("another tool of the project: not checked", run("questionnaire-hebrew.py", card("Should the messages run on Opus from now on?", EN, name="mcp__hearthbot__post_message")) == "{}")
check("options as plain English texts: denied", '"deny"' in run("questionnaire-hebrew.py", {"tool_name": "mcp__hearthbot__request_decision", "tool_input": {"question": "להעביר?", "options": ["Change the model only on the trigger for messages, right now", "Nothing changes and everything stays as before"]}}))
for bad in ({"question": None, "options": None}, {"options": "x"}, {"options": ["a", 3]}, "text", None):
    check("a malformed card does not crash: %r" % (bad,), run("questionnaire-hebrew.py", {"tool_name": "mcp__hearthbot__request_decision", "tool_input": bad}) == "{}")
check("bad input: nothing, no crash", run("questionnaire-hebrew.py", {}) == "{}")
done()
