-- 30/12/2026: המדריך של טופס האיכות בהדרכה שנתית משותפת (DECISIONS 30/12/2026; מיכאל בכרטיס: "בצע: מנהלת האיכות על האיכות").
-- qa_tr = {name, qual, sig_url, at}. ריק = המדריך של ההדרכה חתום על כל הטפסים, כמו קודם.
-- הוספה בלבד. גיבוי לפני: backup_talks_20261230.toolbox_talks.
create schema if not exists backup_talks_20261230;
create table if not exists backup_talks_20261230.toolbox_talks as table public.toolbox_talks;
revoke all on schema backup_talks_20261230 from public, anon, authenticated;
revoke all on all tables in schema backup_talks_20261230 from public, anon, authenticated;
alter table public.toolbox_talks add column if not exists qa_tr jsonb;
