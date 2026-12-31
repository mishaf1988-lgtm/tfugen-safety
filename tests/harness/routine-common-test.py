# Every Routine prompt kept in the repo opens with step 0: read project-files/agent-common.md
# (09/10/2026, Michael: "self-development and shared knowledge for all the agents").
# A new routine-*.md written without it would run without the shared knowledge and
# without writing its learning line. A file marked "הוחלף, לא נחוץ" is skipped.
import glob, os, sys
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from docs import internal_path, doc_path, doc_rel, own_tree  # noqa: E401,E402  INTERNAL_DIR (25/12/2026)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print('  ✓ ' + label)
    else: failed += 1; print('  ✗ ' + label + ('  -> ' + str(detail) if detail is not None else ''))

# 31/12/2026: a word-for-word copy of a prompt that lives only inside its trigger (Michael asked to keep it in a file). The
# trigger does not read the file, so adding step 0 here would only make the copy untrue. By name, and only while it says so.
COPIES = {'routine-quota.md'}
COPY_MARK = '**זה עותק.**'

def problems(name, text):
    if 'הוחלף, לא נחוץ' in text: return []
    if name in COPIES and COPY_MARK in text: return []
    lines = text.split('\n')
    marks = [i for i, l in enumerate(lines) if l == '---']
    if len(marks) < 2: return [name + ': the prompt needs an opening and a closing ---']
    prompt = lines[marks[0] + 1:marks[1]]
    if not (prompt and prompt[0].startswith('0. ') and 'agent-common.md' in prompt[0]):
        return [name + ': the first prompt line is not step 0 with agent-common.md']
    return []

files = sorted(glob.glob(internal_path('project-files/routine-*.md'))) + [internal_path('project-files/retro-prompt.md')]
real = [p for f in files for p in problems(os.path.basename(f), open(f, encoding='utf-8').read())]
check('every Routine prompt in the repo opens with step 0 (agent-common.md)', real == [], real)

ok = 'x\n---\n0. ידע משותף: קרא את project-files/agent-common.md.\nצעד 1\n---\n'
check('a prompt with step 0 passes', problems('a', ok) == [])
check('a prompt without step 0 fails', len(problems('a', 'x\n---\n1. צעד\n---\n')) == 1)
check('step 0 that is not the first line fails', len(problems('a', 'x\n---\n1. צעד\n0. agent-common.md\n---\n')) == 1)
check('a prompt with no closing --- fails', len(problems('a', 'x\n---\n0. agent-common.md\n')) == 1)
check('a replaced Routine is skipped', problems('a', '**הוחלף, לא נחוץ**\n---\n1. צעד\n---\n') == [])
no0 = '---\n1. צעד\n---\n'
check('a named copy passes only while it says it is a copy', problems('routine-quota.md', COPY_MARK + '\n' + no0) == [] and len(problems('routine-quota.md', no0)) == 1)
check('another file that calls itself a copy still fails', len(problems('routine-x.md', COPY_MARK + '\n' + no0)) == 1)
# Completeness check (12/11/2026, Michael in a questionnaire in the assistant chat: "בצע: בדיקת שלמות בסוף כל
# עבודה (מומלץ)"): every agent that works in batches or on a list reports todo/done/left (and left_what), and
# starts from the previous run's left_what. partial_check (quality checker) only sees what is reported.
BATCH = ['routine-mail-filing.md', 'routine-validity.md', 'routine-od-scan.md', 'routine-supplier-followup.md']
def batch_problems(name, text):
    lines = text.split('\n'); marks = [i for i, l in enumerate(lines) if l == '---']
    prompt = '\n'.join(lines[marks[0] + 1:marks[1]]) if len(marks) >= 2 else ''
    return [name + ': ' + w for w in ('"todo"', '"done"', '"left"', 'left_what', 'agent_log') if w not in prompt]
real = [p for b in BATCH for p in batch_problems(b, open(os.path.join(internal_path('project-files'), b), encoding='utf-8').read())]
check('every batch agent reports todo/done/left/left_what and reads its last agent_log', real == [], real)
check('a batch prompt without left_what fails', len(batch_problems('a', 'x\n---\n"todo" "done" "left" agent_log\n---\n')) == 1)
# asked-before (18/11/2026, quality checker: repeated twice): before a question in for_michael every agent greps
# DECISIONS.md and the notebook (item_card) and writes the answer instead; a question with no decision stays.
def asked_problems(text):
    i = text.find('לפני שאלה ב-`for_michael`')
    if i < 0: return ['no asked-before rule']
    rule = text[i:i + 900]
    return [w for w in ('DECISIONS.md', 'item_card', 'learned', 'השאלה נשארת ב-`for_michael`') if w not in rule]
common = open(internal_path('project-files/agent-common.md'), encoding='utf-8').read()
check('agent-common: grep DECISIONS and the notebook before a question in for_michael', asked_problems(common) == [], asked_problems(common))
check('the rule keeps a new question (no decision) in for_michael', 'השאלה נשארת ב-`for_michael`' in common)
check('a rule without the notebook check fails', asked_problems('לפני שאלה ב-`for_michael`: DECISIONS.md, השאלה נשארת ב-`for_michael`') != [])
print('%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
