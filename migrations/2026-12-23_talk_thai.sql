-- 23/12/2026: תאית בדף ההדרכה (DECISIONS 23/12/2026, project-files/talk-thai-plan.md; מיכאל: "להוסיף, עם בדיקת דובר").
-- body_th = התרגום. th_ok = צילום של מה שדובר תאית אישר {by, at, body, quiz}; בלעדיו הדף לא מציג תאית.
-- הוספה בלבד. גיבוי לפני: backup_talks_20261223.toolbox_talks.
create schema if not exists backup_talks_20261223;
create table if not exists backup_talks_20261223.toolbox_talks as table public.toolbox_talks;
revoke all on schema backup_talks_20261223 from anon, authenticated;
revoke all on all tables in schema backup_talks_20261223 from anon, authenticated;
alter table public.toolbox_talks add column if not exists body_th text;
alter table public.toolbox_talks add column if not exists th_ok jsonb;
