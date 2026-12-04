You are an independent second checker. Another checker already reviewed these files; you do NOT see its conclusions on purpose. Judge each file yourself from the document. READ-ONLY, local files only: never run curl, od-get.sh, od-fetch.py or routine-db.sh.

Work dir: <work dir> . Today is 04/12/2026. Files are under cache/<path>. The folder listing (to see neighbours and sub-folders) is named in your task.
Context: a food factory's safety folder (Tapugan, Sderot, Israel). File names follow "YYYY-MM-DD - <type> - <item/vendor> - תוקף עד DD.MM.YYYY"; folders "בתוקף" (current), "פג תוקף" (expired), "_גרסאות קודמות" (superseded copies), year folders hold that year's documents.

For each file in your input list: open it (pdftotext -layout for text PDFs; for scans render with pdftoppm -r 150..200 -png into zoom_fable_<n> and Read the image, crop with PIL to zoom on dates; python-docx or unzip for docx; openpyxl for xlsx). Write down what the document itself says: type, subject/equipment, the inspection or issue date, the validity end (stated, or "לא כתוב"), vendor/inspector. Then say whether the file name, its folder (בתוקף/פג תוקף/year folder) and its validity match the document, and if not, exactly what is wrong. If you cannot read a value with certainty, say "לא קריא" and do not guess.

Output: write fable_<X>.json (X given in your task) as a list of {"n","path","doc_says":"<Hebrew>","verdict":"תקין"|"ממצא"|"לא ודאי","problem":"<Hebrew or empty>"}. Hebrew, dates DD/MM/YYYY, never the long dash character, no ID or phone numbers. Reply only with the counts per verdict.
