# .github/scripts/monthly-metrics.py: the monthly learning metrics. Pure functions only, no network.
import datetime, importlib.util, os, sys
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.github', 'scripts', 'monthly-metrics.py')
spec = importlib.util.spec_from_file_location('mm', P); mm = importlib.util.module_from_spec(spec); spec.loader.exec_module(mm)
passed = failed = 0
def check(label, cond, detail=None):
    global passed, failed
    if cond: passed += 1; print('  ✓ ' + label)
    else: failed += 1; print('  ✗ ' + label + ('  -> ' + str(detail) if detail is not None else ''))

# rounds until green: the #1006 shape (three failures, then green) as GitHub returned it on 01/10/2026
check('#1006: failed first, 4 rounds', mm.rounds_until_green(['failure', 'failure', 'failure', 'success']) == (True, 4))
check('green on first try', mm.rounds_until_green(['success']) == (False, 1))
check('commits without a run are not rounds', mm.rounds_until_green([None, 'failure', None, 'success']) == (True, 2))
check('never green', mm.rounds_until_green(['failure', 'failure']) == (True, None))
check('no runs at all', mm.rounds_until_green([None]) == (False, None))

check('previous month of 01/10/2026 is 2026-09', mm.previous_month(datetime.date(2026, 10, 1)) == '2026-09')
check('previous month of January is December', mm.previous_month(datetime.date(2027, 1, 1)) == '2026-12')
s, e = mm.month_range('2026-12')
check('December ends on 01/01 next year', e == datetime.datetime(2027, 1, 1, tzinfo=datetime.timezone.utc) and s.month == 12)

check('retro "אין" found nothing', not mm.retro_found('x\nרטרו: אין'))
check('retro with text found something', mm.retro_found('רטרו: playwright שונה ב-GitHub'))
check('no retro line found nothing', not mm.retro_found('just text'))

LES = '''**1. a (01/10/2026, #994).**
חזר: 0
**2. b (30/09/2026).**
חזר: 2
**3. c (05/10/2026, #1020).**
חזר: 1
'''
check('lessons: new counts by month', mm.lesson_stats(LES, '2026-10')[0] == 2 and mm.lesson_stats(LES, '2026-09')[0] == 1, mm.lesson_stats(LES, '2026-10'))
check('lessons: recurred counts entries above 0', mm.lesson_stats(LES, '2026-10')[1] == 2)
# Michael, 03/10/2026: the summary names the lessons.
dg = mm.lessons_digest(LES, '2026-10')
check('digest: the new lessons of the month by number and title', '- 1. a' in dg and '- 3. c' in dg and '- 2. b' not in dg[:dg.index([l for l in dg if 'שחזרו' in l][0])], dg)
check('digest: recurring lessons, most recurred first', [l for l in dg if ': חזר ' in l] == ['- 2. b: חזר 2', '- 3. c: חזר 1'], dg)
check('digest: an empty month says אין', mm.lessons_digest(LES, '2026-07')[3] == 'אין.', mm.lessons_digest(LES, '2026-07'))
check('render puts the digest inside the detail block', 'לקחים חדשים ב-10/2026' in mm.render('', '| 10/2026 | 1 | - | - | 0 | 0 | 0 | 0 |', [], '2026-10', datetime.datetime(2026, 11, 1, tzinfo=datetime.timezone.utc), dg).split(mm.DETAIL_START)[1])
real = mm.read_lessons()
import re
heads = re.findall(r'^\*\*\d+\. .*$', real, re.M)
months = sorted({'%s-%s' % (d.group(2), d.group(1)) for d in (re.search(r'\b\d\d/(\d\d)/(\d{4})\b', h) for h in heads) if d})
check('the real lessons file: every lesson counted in some month', len(heads) >= 16 and sum(mm.lesson_stats(real, m)[0] for m in months) == len(heads), (len(heads), months))
only_skill = open(mm.LESSONS, encoding='utf-8').read()
check('read_lessons includes the archive (more lessons than the skill file alone)', len(heads) > len(re.findall(r'^\*\*\d+\. .*$', only_skill, re.M)), len(heads))

prs = [
    {'number': 1006, 'title': 'Tests on GitHub', 'body': 'רטרו: שלושה הבדלי סביבה', 'conclusions': ['failure', 'failure', 'failure', 'success']},
    {'number': 1012, 'title': 'Lessons enforced', 'body': 'רטרו: אין', 'conclusions': ['success']},
    {'number': 1008, 'title': 'Fix: xlsm', 'body': '', 'conclusions': ['success', 'success']},
]
row, detail = mm.summarize(prs, LES, '2026-10')
cells = [c.strip() for c in row.split('|')[1:-1]]
check('row: month as MM/YYYY', cells[0] == '10/2026', cells)
check('row: 3 merged, 1 failed first (33%)', cells[1] == '3' and cells[2] == '1/3 (33%)', cells)
check('row: average rounds (4+1+1)/3 = 2.0', cells[3] == '2.0', cells)
check('row: 1 fix PR, 1 retro finding', cells[4] == '1' and cells[5] == '1', cells)
check('detail lists #1006 with 4 rounds', len(detail) == 1 and '#1006' in detail[0] and '4' in detail[0], detail)
row_old, _ = mm.summarize(prs + [{'number': 990, 'title': 'before tests existed', 'body': '', 'conclusions': [None, None]}], LES, '2026-10')
check('PRs from before `tests` existed are not in the percent', [c.strip() for c in row_old.split('|')[1:-1]][1:3] == ['4', '1/3 (33%)'], row_old)
check('empty month: no division by zero', mm.summarize([], '', '2026-11')[0].startswith('| 11/2026 | 0 | - | - |'))

now = datetime.datetime(2026, 11, 1, 5, 0, tzinfo=datetime.timezone.utc)
doc = mm.render('', row, detail, '2026-10', now)
check('render: header and row present', mm.HEADER in doc and row in doc)
check('render: Israel time DD/MM/YYYY (05:00 UTC = 07:00 in November)', '01/11/2026 07:00' in doc, doc[:400])
check('render: no long dash', '—' not in doc)
row9 = mm.summarize(prs[:1], LES, '2026-09')[0]
doc2 = mm.render(doc, row9, [], '2026-09', now)
check('render: second month added, newest first', doc2.index('| 10/2026') < doc2.index('| 09/2026'))
row10b = mm.summarize(prs[1:], LES, '2026-10')[0]
doc3 = mm.render(doc2, row10b, [], '2026-10', now)
check('render: same month replaced, not duplicated', doc3.count('| 10/2026') == 1 and row10b in doc3 and doc3.count('| 09/2026') == 1)
row12 = mm.summarize([], LES, '2026-12')[0]
row01 = mm.summarize([], LES, '2027-01')[0]
doc4 = mm.render(mm.render(doc3, row12, [], '2026-12', now), row01, [], '2027-01', now)
# 14/10/2026 retro: last month's row sits on the unmerged metrics/auto branch; main lacks it.
carry = mm.render(doc, row9, [], '2026-09', now)  # the branch: 10/2026 and 09/2026
main_doc = mm.render('', row10b, [], '2026-10', now)  # main: only 10/2026 (a newer value)
row11 = '| 11/2026 | 2 | - | - | 0 | 0 | 0 | 0 |'
doc5 = mm.table_rows(mm.render(main_doc, row11, [], '2026-11', now, carry=carry))
check('carry keeps the unmerged month and does not override a merged one', [l.split('|')[1].strip() for l in doc5] == ['11/2026', '10/2026', '09/2026'] and row10b in doc5, doc5)
check('no carry: as before', mm.table_rows(mm.render(main_doc, row11, [], '2026-11', now)) == [row11, row10b])
check('render: year boundary sorts 01/2027 before 12/2026', doc4.index('| 01/2027') < doc4.index('| 12/2026') < doc4.index('| 10/2026'))
check('render: detail block replaced, not appended', doc4.count(mm.DETAIL_START) == 1)

# Agents' shared learning (09/10/2026)
LOG = ('09/10/2026 | routine-quotes (הקמה) | הוקם | למדתי: לחפש מזהה ישן\n'
       '12/10/2026 | routine-researcher | גרסה 50 | למדתי: אין\n'
       '13/10/2026 | routine-researcher | גרסה 51 | למדתי: נבו מחזיר 403 בלילה\n'
       '14/10/2026 | retro | 2 ממצאים | למדתי: אין | עזר: routine-db.sh יוצא ב-4 | הטעה: live-check - גם functions\n'
       '15/10/2026 | routine-quotes | הצעה | למדתי: אין | עזר: grep על המזהה הישן\n'
       '01/11/2026 | routine-compliance | דוח | למדתי: אין\n')
COM = '# x\n## ידע משותף (נבדק)\n- כלי א (09/10/2026).\n- כלי ב (20/10/2026, #1).\n- ישן (30/09/2026).\n'
ad = mm.agents_digest(LOG, COM, '2026-10', {'routine-quotes', 'routine-researcher', 'retro'})
check('agents: runs and learned per agent, the "(הקמה)" suffix dropped', '- routine-researcher: 2 ריצות, 1 עם "למדתי"' in ad and '- routine-quotes: 2 ריצות, 1 עם "למדתי"' in ad, ad)
check('agents: another month is not counted', not any('routine-compliance' in l and 'ריצות' in l for l in ad), ad)
check('agents: feedback after the learned text is not a "learned" (אין | עזר: ...)', '- retro: 1 ריצות, 0 עם "למדתי"' in ad and '- routine-quotes: 2 ריצות, 1 עם "למדתי"' in ad, ad)
check('agents: feedback on the shared knowledge is counted', 'משוב על הידע המשותף: 2 "עזר", 1 "הטעה".' in ad, ad)
ad0 = mm.agents_digest(LOG.replace('14/10/2026 | retro', '14/09/2026 | retro'), COM, '2026-10', {'routine-quotes', 'routine-researcher', 'retro'})
check('agents: an agent with no line is named', 'סוכנים בלי אף שורה: retro.' in ad0, ad0)
check('agents: shared knowledge lines dated in the month', 'שורות שנוספו לידע המשותף: 2.' in ad, ad)
check('agents: an empty log says so', 'אין שורות.' in mm.agents_digest('', '', '2026-10', set()))
LOGV = ''.join('%02d/10/2026 | routine-quotes | ריצה | למדתי: אין\n' % d for d in (1, 2, 3, 4)) + ''.join('%02d/10/2026 | routine-inventor | ריצה | למדתי: אין\n' % d for d in (1, 2, 3, 4))
adv = mm.agents_digest(LOGV, COM, '2026-10', set(), [{'head': 'routine/inventor-2026-10-16'}, {'head': 'routine/retro-2026-10-02'}])
check('cost manager: PRs counted by the agent branch prefix', '- routine-inventor: 4 ריצות, 0 עם "למדתי", 1 PRs שמוזגו' in adv, adv)
check('cost manager: 4 runs, nothing learned, no PR = a candidate; one with a PR is not', 'מועמדים לדילול או לאיחוד (4 ריצות ומעלה, בלי "למדתי" ובלי PR): routine-quotes.' in adv, adv)
check('cost manager: without PRs given, every agent has 0 and the digest still renders', '0 PRs שמוזגו' in '\n'.join(mm.agents_digest(LOGV, COM, '2026-10', set())))
real_agents = mm.routine_agents()
check('agents: the real routine files name their agents (step 0)', {'routine-quotes', 'routine-compliance', 'retro', 'routine-researcher'} <= real_agents, real_agents)

# 01/12/2026: conclusions from the runs of tests.yml (one call per 100 runs, not two per commit)
R = [
    {'head_branch': 'b1', 'head_sha': 'a', 'created_at': '2026-11-02T10:00:00Z', 'conclusion': 'failure'},
    {'head_branch': 'b1', 'head_sha': 'b', 'created_at': '2026-11-02T11:00:00Z', 'conclusion': 'failure'},
    {'head_branch': 'b1', 'head_sha': 'b', 'created_at': '2026-11-02T11:30:00Z', 'conclusion': 'success'},
    {'head_branch': 'b1', 'head_sha': 'c', 'created_at': '2026-11-02T12:00:00Z', 'conclusion': None},
    {'head_branch': 'b1', 'head_sha': 'c0', 'created_at': '2026-11-02T09:59:30Z', 'conclusion': 'cancelled'},
    {'head_branch': 'b1', 'head_sha': 'z', 'created_at': '2026-11-20T12:00:00Z', 'conclusion': 'failure'},
    {'head_branch': 'b2', 'head_sha': 'd', 'created_at': '2026-11-02T10:30:00Z', 'conclusion': 'success'},
]
pr1 = {'head': 'b1', 'created_at': '2026-11-02T09:59:00Z', 'merged_at': '2026-11-02T13:00:00Z'}
check('runs: per commit, re-run = last result, unfinished and cancelled skipped', mm.conclusions_from_runs(pr1, R) == ['failure', 'success'], mm.conclusions_from_runs(pr1, R))
check('runs: same branch name after the merge is another PR', 'z' not in str(mm.conclusions_from_runs(pr1, R)) and mm.conclusions_from_runs(pr1, R).count('failure') == 1)
check('runs: rounds from runs', mm.rounds_until_green(mm.conclusions_from_runs(pr1, R)) == (True, 2))
check('runs: other branch only', mm.conclusions_from_runs({'head': 'b2', 'created_at': '2026-11-01T00:00:00Z', 'merged_at': '2026-11-03T00:00:00Z'}, R) == ['success'])
check('runs: no run = empty', mm.conclusions_from_runs({'head': 'none', 'created_at': '', 'merged_at': ''}, R) == [])

print('%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
