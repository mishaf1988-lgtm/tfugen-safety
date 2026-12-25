#!/usr/bin/env python3
# Ceiling on the assistant's core (19/12/2026, Michael in the questionnaire: "50,000 (מומלץ)"). The core grew from 41,484
# (12/12/2026, cut and then reverted) to 54,937 in a week; a longer core means more tokens on every WhatsApp message and a
# worse chance that a rule is followed (Anthropic, "Unhobbling agent harnesses"). Fails above CAP characters.
# Over the cap: move dated parentheses without code to project-files/wa-core-history.md, or move a rare rule to a
# wa-topics file. Never raise the cap without asking Michael, and never cut a safety rule (CLAUDE.md rule 9) to fit.
import os, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
sys.stdout.reconfigure(encoding="utf-8")
CAP = 50000
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
n = len(open(internal_path("project-files/routine-wa-core.md"), encoding="utf-8").read())
ok = n <= CAP
print(("  ✓ " if ok else "  ✗ ") + "routine-wa-core.md: %d characters, cap %d" % (n, CAP))
print("%d passed, %d failed" % (1 if ok else 0, 0 if ok else 1))
sys.exit(0 if ok else 1)
