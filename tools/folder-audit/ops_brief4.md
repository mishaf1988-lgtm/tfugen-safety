You turn verified filing findings into a list of OneDrive operations. LOCAL ONLY: do not run any network command, routine-db.sh, curl or od-*.py. Work dir: <work dir> . Today 08/12/2026. The owner approved in the questionnaire (08/12/2026): "בצע: לפי כל ההצעות".

Input: the findings files named in your task (findings_<code>.json (merged: each entry has path, verdict, what_doc_says, problem, fix, and "fable" = the second checker's verdict and problem when it checked the file). Folder listings: t_<code>.json for each top folder (03, 04, 06, 07, 08, 11, 12, 13, 19, 20, 24, 99, 99s). Raw files under cache/<path>.
Decision rule (owner, 03/12/2026): when "fable" exists, Fable's verdict decides. Act only on entries whose deciding verdict is "ממצא" and whose correction is concrete. "לא ודאי", "למיכאל", "(פער)" = skip() with a short Hebrew reason (these go to the owner as questions).

Write mkops_<K>.py that does `from opslib import *` and calls, numbering n = 1.. in the order of the findings you act on or skip:
- rename / move: mv(fo, n, from_dir, from_name, new_name, why, to=other_dir_or_None). Same extension. Target folder must already exist in t_<K>.json (or be created first with mk()). New names follow the date and type in the document ("YYYY-MM-DD - <type> - <subject>" where the folder already uses that style; otherwise keep the folder's style and only fix the wrong part).
- superseded version: ar(fo, n, path, replaced_by_name, why). replaced_by = the file name (same folder) of the version that replaces it; it must exist there. No such file in the same folder = skip.
- byte-identical duplicate (compute md5 of BOTH files under cache/ yourself; equal md5 required): tr(fo, n, path, why), keeping the copy that is in the right place. Same text but different bytes = ar() not tr().
- skip(fo, n, path, reason) for everything else.
Never: an operation on anything inside "_היסטוריה", "_גרסאות קודמות", "גרסאות קודמות", "למחיקה", "ARCHIVE"; renaming or moving these protected files: "13.07 - פריסת גלאי אמוניה - 28.04.2026.docx", "תיק מפעל - 31.03.2026.pdf", "הוראות עבודה אחזקה - מהדורה C - 08.10.2026.pdf", "נוהל עבודה במחסן ולכידת עובד.doc", "תוכנית ניהול בטיחות 2026 - מרץ 2026 (49 עמ) - מתוקן 17.11.2026.pdf". A file that contains personal employee data: skip with reason (owner decides), never copy the data. No long dash character anywhere. "why" in short Hebrew.
fo = the top folder name (first path segment). End the script with validate([<all t_*.json files of the folders you touch>], 'ops_<K>.json') and run it with python3 until it prints "errors 0". Reply with: counts per op type, and the list of skips with reasons (one line each).

Round 4 additions:
- Protected (never move or rename, they are linked from the app database): every path listed in protect4.json, and nothing at all inside "12_תאונות ואירועים/תאונות עבודה/" (accident folders linked by folder, with workers' personal and medical documents): skip those with reason "מקושר מהאפליקציה / תיק תאונה: למיכאל".
- Folder 11 contractor folders ("03_הדרכות קבלני חוץ"): workers' certificates with ID data. Renames and moves of a certificate to a "פג תוקף" sub-folder are allowed (create it with mk() inside the same contractor folder); never copy ID numbers into names or "why".
- A fix that says "למיכאל" anywhere, or a finding about content (blank form, wrong translation, missing signature, missing document) = skip.
- "ללמחיקה" only when md5 of both files under cache/ is equal (compute it). Otherwise, if the fix says delete because the same text: ar() to "_גרסאות קודמות" when the kept copy is in the same folder, else skip.
- A move "to the 2023 folder" etc. only if that folder exists in the listing or you create it with mk() (parent must exist).
- 20_שילוט בטיחות: identical signs in several category folders are by design, never tr() them.
