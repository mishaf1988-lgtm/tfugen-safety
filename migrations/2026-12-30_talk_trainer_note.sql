-- 30/12/2026: הערה על המדריכים, בתא "שם המדריך" בטופסי 08.01 שהמדריך הראשי חתום עליהם (לא בטופס האיכות). DECISIONS 30/12/2026;
-- מיכאל: "תרשום שבהערות שגם אני הדרכתי וגם מדריך חיצוני, אבל חתימה שלי שתהיה".
-- הוספה בלבד. גיבוי לפני: backup_talks_20261230b.toolbox_talks.
create schema if not exists backup_talks_20261230b;
create table if not exists backup_talks_20261230b.toolbox_talks as table public.toolbox_talks;
revoke all on schema backup_talks_20261230b from public, anon, authenticated;
revoke all on all tables in schema backup_talks_20261230b from public, anon, authenticated;
alter table public.toolbox_talks add column if not exists trainer_note text;
