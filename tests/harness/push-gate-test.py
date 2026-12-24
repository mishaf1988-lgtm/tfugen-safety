#!/usr/bin/env python3
# .claude/hooks/push-gate.py (lesson 41): a push with a changed lessons file runs the format test first.
import json, os, subprocess, sys, tempfile
HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.claude', 'hooks', 'push-gate.py')
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print('  ✓ ' + label)
    else: failed += 1; print('  ✗ ' + label + ('  -> ' + str(detail) if detail is not None else ''))
def fake(rc):
    fd, p = tempfile.mkstemp(suffix='.py'); os.write(fd, ('import sys; print("  ✗ file is over"); sys.exit(%d)' % rc).encode()); os.close(fd); return p
def hook(cmd, changed, rc=0, **extra):
    env = dict(os.environ, PUSH_GATE_CHANGED=changed, PUSH_GATE_TEST=fake(rc), PUSH_GATE_MERGED_NAME='', **extra)
    r = subprocess.run([sys.executable, HOOK], input=json.dumps({'tool_name': 'Bash', 'tool_input': {'command': cmd}}), capture_output=True, text=True, timeout=60, env=env)
    try: return (json.loads(r.stdout or '{}').get('hookSpecificOutput') or {})
    except Exception: return {'bad': r.stdout + r.stderr}
L = '.claude/skills/tfugen-lessons/SKILL.md'
check('not a push: passes', hook('git status', L) == {})
check('push, lessons unchanged: passes', hook('git push -u origin x', 'index.html,STATUS.md') == {})
check('push, DECISIONS.md changed, test red: denied (07/11/2026, #2617)', hook('git push origin x', 'DECISIONS.md', 1).get('permissionDecision') == 'deny')
check('push, a wa-topics file changed, test red: denied (03/12/2026, #3297: _domains.js not rebuilt)', hook('git push origin x', 'project-files/wa-topics/maps.md', 1).get('permissionDecision') == 'deny')
check('push, a wa-topics csv (not .md): passes', hook('git push origin x', 'project-files/wa-topics/a.csv', 1) == {})
check('push, DECISIONS.md changed, test green: passes', hook('git push origin x', 'DECISIONS.md', 0) == {})
check('push, lessons changed, test green: passes', hook('git push -u origin x', L + ',STATUS.md', 0) == {})
# Windows (05/10/2026): a piped stdout is cp1255, so a green test that prints a check mark crashed and every push was denied
check('push, test green but the console is cp1255: passes', hook('git push origin x', L, 0, PYTHONIOENCODING='cp1255') == {})
o = hook('git push -q origin x', L, 1)
check('push, lessons changed, test red: denied with the reason', o.get('permissionDecision') == 'deny' and 'lessons-format' in o.get('permissionDecisionReason', '') and 'file is over' in o.get('permissionDecisionReason', ''), o)
check('a push inside a longer command is still a push', hook('git add -A && git commit -q -m x && git push origin x', L, 1).get('permissionDecision') == 'deny')
# the real test, from a subdirectory: the hook must find the repo root itself
env = dict(os.environ, PUSH_GATE_CHANGED=L); env.pop('PUSH_GATE_TEST', None); env.pop('CLAUDE_PROJECT_DIR', None)
r = subprocess.run([sys.executable, HOOK], input=json.dumps({'tool_name': 'Bash', 'tool_input': {'command': 'git push origin x'}, 'cwd': os.path.dirname(os.path.abspath(__file__))}), capture_output=True, text=True, timeout=120, env=env)
check('from tests/harness as cwd the real format test is found and run (no "No such file")', 'No such file' not in r.stdout + r.stderr, r.stdout[-300:])
# retro 18/10/2026 (STATUS 112 a): options between git and the subcommand still count
check('git -C <dir> push: still checked', hook('git -C /home/user/tfugen-safety push origin x', L, 1).get('permissionDecision') == 'deny')
check('git -c k=v push: still checked', hook('git -c http.extraHeader=x push origin x', L, 1).get('permissionDecision') == 'deny')
check('git --no-pager -C d push: still checked', hook('git --no-pager -C d push origin x', L, 1).get('permissionDecision') == 'deny')
check('git -C <dir> commit on main: denied', hook('git -C /home/user/tfugen-safety commit -m x', 'STATUS.md', 0, PUSH_GATE_BRANCH='main').get('permissionDecision') == 'deny')
for c in ['git -P push origin x', 'git --git-dir .git push origin x', 'git --work-tree . push origin x', 'git -C "/a b" push origin x',
          'git -c "a.b=c d" push origin x', '/usr/bin/git push origin x']:
    check('still a push (review 04/11/2026): ' + c, hook(c, L, 1).get('permissionDecision') == 'deny')
check('git -C <dir> status: passes', hook('git -C /home/user/tfugen-safety status', L, 1) == {})
check('git push only inside a heredoc body: passes (05/10/2026)', hook("cat > t.py <<'EOF'\necho; git push origin b\nEOF\npython3 t.py", L, 1) == {})
check('a real push after a heredoc: still checked', hook("cat > t <<'EOF'\nx\nEOF\ngit push origin x", L, 1).get('permissionDecision') == 'deny')
# 14/10/2026: a changed server file runs graph-writes-test.py (PR #1502 went red on a new mail call site)
o = hook('git push origin x', 'functions/api/hazard-report.js,index.html', 1)
check('push, a functions/ file changed, test red: denied, names graph-writes', o.get('permissionDecision') == 'deny' and 'graph-writes-test.py' in o.get('permissionDecisionReason', ''), o)
check('push, a functions/ file changed, test green: passes', hook('git push origin x', 'functions/_onedrive.js', 0) == {})
check('push, only index.html changed: no server check', hook('git push origin x', 'index.html,tests/harness/x.js', 1) == {})
env = dict(os.environ, PUSH_GATE_CHANGED='functions/api/hazard-report.js'); env.pop('PUSH_GATE_TEST', None)
r = subprocess.run([sys.executable, HOOK], input=json.dumps({'tool_name': 'Bash', 'tool_input': {'command': 'git push origin x'}}), capture_output=True, text=True, timeout=120, env=env)
check('the real graph-writes test runs and is green on this tree', r.returncode == 0 and (json.loads(r.stdout or '{}') == {}), r.stdout[-300:] + r.stderr[-300:])
# 17/10/2026 (lesson 2): a changed hook runs hook-utf8-test.py, a changed settings.json runs settings-test.py
o = hook('git push origin x', '.claude/hooks/paste-guard.py', 1)
check('push, a hook changed, test red: denied, names hook-utf8', o.get('permissionDecision') == 'deny' and 'hook-utf8-test.py' in o.get('permissionDecisionReason', ''), o)
o = hook('git push origin x', '.claude/settings.json', 1)
check('push, settings.json changed, test red: denied, names settings-test', o.get('permissionDecision') == 'deny' and 'settings-test.py' in o.get('permissionDecisionReason', ''), o)
check('push, a hook README changed only: no hook check', hook('git push origin x', '.claude/hooks/README.md', 1) == {})
env = dict(os.environ, PUSH_GATE_CHANGED='.claude/hooks/push-gate.py,.claude/settings.json'); env.pop('PUSH_GATE_TEST', None)
r = subprocess.run([sys.executable, HOOK], input=json.dumps({'tool_name': 'Bash', 'tool_input': {'command': 'git push origin x'}}), capture_output=True, text=True, timeout=120, env=env)
check('the real hook-utf8 and settings tests run and are green on this tree', r.returncode == 0 and (json.loads(r.stdout or '{}') == {}), r.stdout[-300:] + r.stderr[-300:])
# 18/10/2026: a commit on the local main is refused (lesson 110), unless the command branches first.
B = lambda cmd, br: hook(cmd, '', 0, PUSH_GATE_BRANCH=br)
check('commit on main: denied', B('git add -A && git commit -qm x', 'main').get('permissionDecision') == 'deny')
check('commit on a routine branch: passes', B('git commit -qm x', 'routine/x-2026-10-18') == {})
check('git -C <dir> checkout -B then commit, while still on main: passes (retro 05/11/2026)', B('git -C /home/user/tfugen-safety checkout -q -B routine/x origin/main && git -C /home/user/tfugen-safety commit -qm x', 'main') == {})
check('checkout -B then commit, while still on main: passes', B('git checkout -q -B routine/x origin/main; git add -A; git commit -qm x', 'main') == {})
check('checkout -b chained with && then commit: passes', B('git checkout -q -b routine/x && git commit -qm x', 'main') == {})
check('checkout -b then ; commit (the -b can fail on an existing branch): denied', 'deny' in json.dumps(B('git checkout -b routine/x 2>/dev/null; git commit -qm x', 'main')))
check('commit only inside a heredoc body on main: passes', B("cat > t <<'EOF'\ngit commit -m x\nEOF\nls", 'main') == {})
env = dict(os.environ, PUSH_GATE_CHANGED='functions/_wa.js'); env.pop('PUSH_GATE_TEST', None)
r = subprocess.run([sys.executable, HOOK], input=json.dumps({'tool_name': 'Bash', 'tool_input': {'command': 'git push origin x'}}), capture_output=True, text=True, timeout=120, env=env)
check('21/10/2026: a functions/ change runs the real rule1-hebrew test (node) and it is green on this tree', r.returncode == 0 and json.loads(r.stdout or '{}') == {}, r.stdout[-300:] + r.stderr[-300:])
# 31/10/2026: a draft waiting for Michael is not pushed to the public repo
o = hook('git push -u origin x', 'DECISIONS.md,project-files/business/ncr-writing-skill/README.md')
check('a business draft: denied, with the file named', o.get('permissionDecision') == 'deny' and 'business' in o.get('permissionDecisionReason', ''), o)
check('a SKILL.md outside .claude/skills: denied', hook('git push origin x', 'tools/x/ncr/SKILL.md').get('permissionDecision') == 'deny')
check('a repo skill: passes', hook('git push origin x', '.claude/skills/tfugen-dev/SKILL.md,project-files/claude-ai-skill/a/SKILL.md') == {})
check('a drafts folder: denied', hook('git push origin x', 'project-files/drafts/a.md').get('permissionDecision') == 'deny')
check('DRAFTS_TEXT in a file name is not a folder: passes', hook('git push origin x', 'functions/api/drafts-text.js', 0) == {})

# 17/11/2026, four test rules (4): three red CI rounds in a row on the branch = no push until Michael answered
o = hook('git push -u origin x', 'index.html', PUSH_GATE_CI_FAILS='3')
check('three reds in a row: the push is denied and names --continue', o.get('permissionDecision') == 'deny' and '--continue' in o.get('permissionDecisionReason', ''), o)
check('two reds: the push passes', hook('git push -u origin x', 'index.html', PUSH_GATE_CI_FAILS='2') == {})
check('three reds, not a push: passes', hook('git status', 'index.html', PUSH_GATE_CI_FAILS='3') == {})
fd = tempfile.mkdtemp(); open(os.path.join(fd, 'mishaf1988-lgtm_tfugen-safety_routine_y'), 'w').write('a\nb\nc\n')
check('the real count file of the pushed branch is read (ci-wait.sh --count)', hook('git push -u origin routine/y', 'index.html', CI_FAILS_DIR=fd).get('permissionDecision') == 'deny')
check('...another branch is not blocked by it', hook('git push -u origin routine/z', 'index.html', CI_FAILS_DIR=fd) == {})
# 28/11/2026: a push to a branch name origin already has, merged into main, is a new task on an old name (real git, temp repos)
def git(cwd, *a):
    return subprocess.run(['git', '-C', cwd] + list(a), capture_output=True, text=True, timeout=60)
tmp = tempfile.mkdtemp(); bare = os.path.join(tmp, 'o.git'); work = os.path.join(tmp, 'w')
subprocess.run(['git', 'init', '-q', '--bare', '-b', 'main', bare], check=True)
subprocess.run(['git', 'clone', '-q', bare, work], capture_output=True)
for k, v in (('user.email', 't@t'), ('user.name', 't')): git(work, 'config', k, v)
git(work, 'checkout', '-q', '-B', 'main'); open(os.path.join(work, 'a'), 'w').write('1'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'one'); git(work, 'push', '-q', '-u', 'origin', 'main')
git(work, 'checkout', '-q', '-B', 'routine/old'); open(os.path.join(work, 'b'), 'w').write('1'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'old task'); git(work, 'push', '-q', '-u', 'origin', 'routine/old')
git(work, 'checkout', '-q', 'main'); git(work, 'merge', '-q', '--squash', 'routine/old'); git(work, 'commit', '-qm', 'old task (#1)'); git(work, 'push', '-q', 'origin', 'main')  # a squash merge: the old tip stays out of main
def real(cmd, branch_setup):
    branch_setup()
    env = dict(os.environ, CLAUDE_PROJECT_DIR=work, PUSH_GATE_CHANGED='x.md')
    env.pop('PUSH_GATE_MERGED_NAME', None)
    r = subprocess.run([sys.executable, HOOK], input=json.dumps({'tool_name': 'Bash', 'tool_input': {'command': cmd}}), capture_output=True, text=True, timeout=120, env=env, cwd=work)
    try: return (json.loads(r.stdout or '{}').get('hookSpecificOutput') or {})
    except Exception: return {'bad': r.stdout + r.stderr}
def new_task_on_old_name():
    git(work, 'fetch', '-q', 'origin'); git(work, 'checkout', '-q', '-B', 'routine/old', 'origin/main'); open(os.path.join(work, 'c'), 'w').write('1'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'new task')
o = real('git push -u origin routine/old', new_task_on_old_name)
check('a new task on the name of a squash-merged branch (origin has commits this one lacks): denied, names the branch and a new name (28/11/2026)', o.get('permissionDecision') == 'deny' and 'routine/old' in o.get('permissionDecisionReason', '') and 'git branch -m routine/old2' in o.get('permissionDecisionReason', ''), o)
check('...the same push forced is left to git', real('git push --force-with-lease origin routine/old', lambda: None) == {})
def fresh_name():
    git(work, 'checkout', '-q', '-B', 'routine/brand-new', 'origin/main'); open(os.path.join(work, 'd'), 'w').write('1'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'x')
check('a branch name origin does not have (the normal first push): passes', real('git push -u origin routine/brand-new', fresh_name) == {})
def same_task_ff():
    git(work, 'push', '-q', '-u', 'origin', 'routine/brand-new'); open(os.path.join(work, 'e'), 'w').write('1'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'more')
check('a second push of the same task (fast-forward, not merged): passes', real('git push origin routine/brand-new', same_task_ff) == {})

# 23/12/2026: the description gate on `gh api .../pulls` (pr-gate.py from here; the MCP create tool is not the way PRs open)
def rest(body, cmd):
    fd, path = tempfile.mkstemp(); os.write(fd, body.encode()); os.close(fd)
    return hook(cmd % path, 'a.txt', PR_GATE_CHANGED='a.txt')
REST = 'gh api repos/o/tfugen-safety/pulls -f title=t -f head=routine/x -f base=main -F body=@%s'
check('gh api create with a body missing the lines: refused', rest('x', REST).get('permissionDecision') == 'deny')
check('gh api PATCH of a PR body missing the lines: refused', rest('x', 'gh api -X PATCH repos/o/tfugen-safety/pulls/12 -F body=@%s').get('permissionDecision') == 'deny')
good = chr(10).join(['x', chr(1512) + chr(1496) + chr(1512) + chr(1493) + ': ' + chr(1488) + chr(1497) + chr(1503), 'skill: ' + chr(1488) + chr(1497) + chr(1503)])
check('gh api with a complete body: passes', rest(good, REST) == {}, rest(good, REST))
check('gh api split over lines: refused', rest('x', 'gh api repos/o/tfugen-safety/pulls -f title=t -f head=routine/x -f base=main \\\n -F body=@%s').get('permissionDecision') == 'deny')
check('gh api with an escaped quote in the title: refused', rest('x', 'gh api repos/o/tfugen-safety/pulls -f title="a\\"b" -f head=routine/x -f base=main -F body=@%s').get('permissionDecision') == 'deny')
check('gh api with & inside a quoted title: refused', rest('x', 'gh api repos/o/tfugen-safety/pulls -f title="a & b" -f head=routine/x -f base=main -F body=@%s').get('permissionDecision') == 'deny')
check('a merge call under pulls/N/merge is not a description', rest('x', 'gh api -X PUT repos/o/tfugen-safety/pulls/12/merge -F body=@%s') == {})

print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
