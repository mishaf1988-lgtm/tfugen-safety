// A new worker's training in a field (01/12/2026, Michael: "a training for one worker ... a new worker in a certain field
// who starts"; questionnaire: "11_trainings/new worker training in a field/<field>/<year>"). Kind 'field' is signed like an
// annual training, but its form 08.01 is filed in the field's folder; annual and quality keep their folders.
import { f0801Base, f0801Folder, F0801_ROOT, F0801_FIELD, F0801_SUB, KIND_FIELD, TYPED_KINDS, PERM_KINDS, FIELD_LIST, partsOf, isTrialTalk } from './_build/talk.mjs';
import { talkVideoDraftCheck, TALK_PUB_KINDS } from './_build/routine-db.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d) : '')); } };

console.log('\n1. the folder');
check('field training: <root>/new worker training in a field/<field>/<year>', f0801Folder({ kind: KIND_FIELD, dept: 'חשמל', d: '2026-12-01' }, '2026-12-01') === F0801_ROOT + '/' + F0801_FIELD + '/חשמל/2026', f0801Folder({ kind: KIND_FIELD, dept: 'חשמל', d: '2026-12-01' }));
check('the folder name is the one Michael chose', F0801_FIELD === 'הדרכת עובד חדש בתחום');
check('field training with no field: a general folder, never the annual one', f0801Folder({ kind: KIND_FIELD, d: '2026-12-01' }).endsWith('/' + F0801_FIELD + '/כללי/2026'));
check('a field name with a slash cannot open another folder', f0801Folder({ kind: KIND_FIELD, dept: '../הדרכה שנתית', d: '2026-12-01' }).split('/').length === f0801Folder({ kind: KIND_FIELD, dept: 'חשמל', d: '2026-12-01' }).split('/').length);
check('annual stays in the annual folder (everyone signs there)', f0801Folder({ kind: 'annual', d: '2026-12-01' }) === F0801_ROOT + '/' + F0801_SUB.annual + '/2026');
check('annual with a department stays in the annual folder too', f0801Folder({ kind: 'annual', dept: 'אחזקה וחשמל', d: '2026-11-29' }) === F0801_ROOT + '/' + F0801_SUB.annual + '/2026');
const yr = (title, d, kind) => f0801Folder({ kind: kind || 'annual', title, d }).split('/').pop();
check('24/12/2026: "for the year 2027" in the title files under 2027 (4 that match)', yr('מלגזות (לשנת 2027)', '2026-12-23') === '2027' && yr('נהיגה בטוחה במלגזה: הכללים והחוק - הדרכה שנתית לשנת 2027', '2026-12-23') === '2027' && yr('לשנת 2027: מלגזות', '2026-12-30') === '2027' && yr('איכות לשנת 2026', '2026-05-01', 'quality') === '2026');
check('no year, a far year, a longer number, a plain date: the training date (4 that do not)', yr('עדכון 23/12/2027', '2026-12-23') === '2026' && yr('לשנת 2035', '2026-12-23') === '2026' && yr('לשנת 20271', '2026-12-23') === '2026' && yr('הדרכה 2027', '2026-12-23') === '2026');
check('a weekly or field training ignores the title', yr('בטיחות לשנת 2027', '2026-12-23', 'weekly') === '2026' && yr('חשמל לשנת 2027', '2026-12-23', KIND_FIELD) === '2026');
check('a trial training, and each of its forms, is filed in a folder of its own', (() => { const t = { kind: 'annual', title: 'ניסיון - הדרכה שנתית לשנת 2027', d: '2026-12-30', subjects: 'חשמל\nשפכים\nHACCP' }; return [t, ...partsOf(t).map((p) => p.talk)].length === 4 && [t, ...partsOf(t).map((p) => p.talk)].every((x) => f0801Folder(x, '2026-12-30') === F0801_ROOT + '/ניסיון') && isTrialTalk({ title: 'נסיון - הדרכה' }) && !isTrialTalk({ title: 'הדרכת ניסיון' }) && !isTrialTalk({ title: 'ניסיונות' }); })());
check('quality stays', f0801Folder({ kind: 'quality', d: '2027-01-03' }) === F0801_ROOT + '/' + F0801_SUB.quality + '/2027');
check('a field not on the list ("..", free text): the general folder (security review 01/12/2026)', f0801Folder({ kind: KIND_FIELD, dept: '..', d: '2026-12-01' }).endsWith('/' + F0801_FIELD + '/כללי/2026') && f0801Folder({ kind: KIND_FIELD, dept: 'מחסן', d: '2026-12-01' }).endsWith('/כללי/2026'));
check('the year from the training date, else the day', f0801Folder({ kind: KIND_FIELD, dept: 'אריזה' }, '2027-02-02').endsWith('/אריזה/2027'));

console.log('\n1b. the file name (01/12/2026, Michael: the worker name in the file name)');
const FT = { kind: KIND_FIELD, dept: 'חשמל', d: '2026-12-01', title: 'בטיחות בחשמל וסיכוני המפעל' };
check('field, one signer: the name before 08.01', f0801Base(FT, '2026-12-01', ['משה מועטי']) === '01-12-2026 - בטיחות בחשמל וסיכוני המפעל - משה מועטי - 08.01', f0801Base(FT, '2026-12-01', ['משה מועטי']));
check('field, two signers: both', f0801Base(FT, '2026-12-01', ['משה', 'דנה']) === '01-12-2026 - בטיחות בחשמל וסיכוני המפעל - משה ודנה - 08.01');
check('field, four signers: the first and how many more', f0801Base(FT, '2026-12-01', ['משה', 'דנה', 'יוסי', 'רון']) === '01-12-2026 - בטיחות בחשמל וסיכוני המפעל - משה ועוד 3 - 08.01');
check('a name with a slash stays one file name', f0801Base(FT, '2026-12-01', ['a/../b']).indexOf('/') < 0);
check('annual: no names, as before (everyone signs there)', f0801Base({ ...FT, kind: 'annual' }, '2026-12-01', ['משה מועטי']) === '01-12-2026 - בטיחות בחשמל וסיכוני המפעל - 08.01');
check('no names given: as before', f0801Base(FT, '2026-12-01') === '01-12-2026 - בטיחות בחשמל וסיכוני המפעל - 08.01');

console.log('\n2. signed like an annual training');
check('field is a typed kind (named trainer, ticked kinds, form 08.01)', TYPED_KINDS.indexOf(KIND_FIELD) >= 0);
check('field has the permanent link', PERM_KINDS.indexOf(KIND_FIELD) >= 0);
check('the assistant may publish it on Michael\'s ask, like annual', TALK_PUB_KINDS.indexOf(KIND_FIELD) >= 0);
check('the four fields Michael named', JSON.stringify(FIELD_LIST) === JSON.stringify(['ייצור', 'אריזה', 'חשמל', 'אחזקה']));

console.log('\n3. the assistant\'s draft (talk_video_draft)');
const GOOD = { op: 'talk_video_draft', agent: 'routine-wa-assistant', why: 'מיכאל ביקש הדרכה לחשמלאי חדש', title: 'בטיחות בחשמל לעובד חדש', video: 'x.mp4', quiz: [{ q: 'מי פותח לוח חשמל?', a: ['כל עובד', 'חשמלאי', 'מנהל', 'אף אחד'], c: 1 }] };
check('no field: annual as before (field null)', talkVideoDraftCheck(GOOD).field === null && !talkVideoDraftCheck(GOOD).error);
check('field חשמל: taken', talkVideoDraftCheck({ ...GOOD, field: 'חשמל' }).field === 'חשמל');
check('a field not on the list: refused', !!talkVideoDraftCheck({ ...GOOD, field: 'מחסן' }).error);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
