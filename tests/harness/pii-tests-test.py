#!/usr/bin/env python3
"""The real details that sat in the test files do not come back (25/12/2026, Michael in the questionnaire: "do it: the
details in the test file"; the repo is public). Real mail addresses of people, an ID-like number, a company number and
phone numbers in tests/ were replaced by made-up ones (worker1@..., example.co.il, 011111119, 519999999, 054-0000073).
pii-md-test.py guards the .md files; this one guards tests/.

The values themselves are not written here, only the first 16 hex digits of their sha256: an address in lower case, a
number as its digits (separators dropped; a longer run is also checked by its last 9 digits, so 972... and 0... are one).
A hit: use a made-up value (example.com / example.co.il, 050-0000000, an ID that keeps only the check digit you need).
KEPT: what production itself holds, in the tests that pin it: the owner's signature in the site settings (one number, two
tests; the test of the paste guard, a hook that blocks that same number, writes it in two halves and is not seen here), and the address an action card fires on (two addresses in the two action-card tests). Git history is not rewritten (Michael: "leave it as decided")."""
import hashlib, os, re, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ok = bad = 0
def check(label, cond, detail=None):
    global ok, bad
    if cond: ok += 1; print("  ✓ " + label)
    else: bad += 1; print("  ✗ " + label + ("  -> " + str(detail) if detail not in (None, []) else ""))

EMAIL = re.compile(r"[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
GONE_MAIL = {"0afa5680613e8b97", "0b3caf1685470090", "0c50e96d495740fc", "17846346b540cd38", "20eb5916365e292b", "54b26193d51ece51",
             "584842a0a30b26a3", "58f9764f33a98b9a", "5d7b197f6a5edcc6", "5e42aaa15b5c9cf4", "707dd2e1e775a121", "7d5dceeed23456f5",
             "8e3ed93da0c5a82f", "8f89d57e07efdc96", "a828cc2778d2715f", "c6e5d0e3f3a7a1e4", "c821ee3e56e73303", "d9d4958e79111455",
             "da0f2d96b96aec5d", "de82155cd4ab44e9", "f18983ce2c4cac15", "f7e6dbe0abd39cc2"}
# three mobile numbers and one more (each by its last 9 digits), the ID-like number with and without its leading 0, the company number
GONE_NUM = {"368d4e105760f269", "ce65c2af66de05a1", "e5a95736d98b2bd1", "df246518306c5f7f", "b1c3ff454d34dab8", "99a0aa8a605a8d2f", "adf8a06408eb3459"}
KEPT = {"368d4e105760f269": ("tests/harness/routine-db-test.mjs", "tests/harness/hazard-report-test.mjs"),
        # the action cards: a card of project-files/action-cards.md fires on the address itself, and the two tests send it one
        "58f9764f33a98b9a": ("tests/harness/action-cards-server-test.mjs", "tests/harness/action-cards-test.py"),
        "a828cc2778d2715f": ("tests/harness/action-cards-server-test.mjs",)}
h16 = lambda x: hashlib.sha256(x.encode()).hexdigest()[:16]


def old_values(text):
    out = set(h16(m.group(0).lower()) for m in EMAIL.finditer(text)) & GONE_MAIL
    for run in re.findall(r"\d{8,}", re.sub(r"(?<=\d)[- .()]{1,2}(?=\d)", "", text)):
        out |= {h16(run), h16(run[-9:])} & GONE_NUM
    return out


print("the detector")
MADE_UP = "050-0000000 972500000000 +972 54-000-0073 011111119 011-111-119 519999999 vendor" + "@" + "example.co.il worker1" + "@" + "example.com"
check("made-up values are not reported", not old_values(MADE_UP), old_values(MADE_UP))
check("the lists are whole (22 addresses, 7 numbers, 16 hex digits each)", len(GONE_MAIL) == 22 and len(GONE_NUM) == 7 and all(re.fullmatch(r"[0-9a-f]{16}", x) for x in GONE_MAIL | GONE_NUM))
# the detector on a value it must find, built here so that no real value is written: the lists get one made-up entry for the check
GONE_NUM.add(h16("500000001")); GONE_MAIL.add(h16("nobody" + "@" + "example.org"))
forms = ["0500000001", "050-0000001", "050 000 0001", "050.000.0001", "(050)0000001", "972500000001", "+972 50-000-0001", "972(0)500000001"]
check("a number is found however it is written (8 ways)", all(old_values("call " + f + " now") for f in forms), [f for f in forms if not old_values("call " + f + " now")])
check("an address is found in any letter case", old_values("To: NoBody" + "@" + "Example.ORG;") and not old_values("somebody" + "@" + "example.org"))
GONE_NUM.discard(h16("500000001")); GONE_MAIL.discard(h16("nobody" + "@" + "example.org"))

print("\nthe test files (every tracked file under tests/)")
files = [f for f in subprocess.run(["git", "ls-files", "tests/"], cwd=ROOT, capture_output=True, text=True).stdout.split("\n") if f]
check("git ls-files works", len(files) > 300, len(files))
back, seen = [], {}
for f in files:
    try: t = open(os.path.join(ROOT, f), encoding="utf-8").read()
    except Exception: continue
    for x in sorted(old_values(t)):
        seen.setdefault(x, []).append(f)
        if f not in KEPT.get(x, ()): back.append(f + ": " + x)
check("no replaced value is back in a test file (the list is of hashes, not of the values)", not back, back[:10])
check("KEPT is still needed: a kept value that left its files should leave the list", all(set(seen.get(k, [])) == set(fs) for k, fs in KEPT.items()), {k: seen.get(k, []) for k in KEPT})
print("\n%d passed, %d failed" % (ok, bad))
sys.exit(1 if bad else 0)
