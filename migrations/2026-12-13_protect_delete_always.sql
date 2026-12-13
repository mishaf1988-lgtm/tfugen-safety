-- חסימת המחיקה על ncr, ncr_ai ו-trustee_reports פועלת תמיד (13/12/2026, מיכאל בשאלון: "בצע: להחמיר את החסימה (מומלץ)").
-- הרקע: Claude Duet אישר שהחיבור שלו ל-Supabase הוא מלא (execute_sql, apply_migration). הטריגרים protect_delete_row
-- ו-protect_delete_stmt היו במצב ENABLE (origin), ולכן לא פעלו בחיבור עם session_replication_role = replica.
-- ENABLE ALWAYS מפעיל אותם גם שם. לא משנה נתונים ולא מוחק. גיבוי לפני: backup_ops_20261213.
-- חזרה: אותן פקודות עם ENABLE TRIGGER במקום ENABLE ALWAYS TRIGGER.
create schema if not exists backup_ops_20261213;
create table if not exists backup_ops_20261213.ncr_ai as select * from public.ncr_ai;
create table if not exists backup_ops_20261213.trustee_reports as select * from public.trustee_reports;
revoke all on schema backup_ops_20261213 from public, anon, authenticated;
alter table public.ncr enable always trigger protect_delete_row;
alter table public.ncr enable always trigger protect_delete_stmt;
alter table public.ncr_ai enable always trigger protect_delete_row;
alter table public.ncr_ai enable always trigger protect_delete_stmt;
alter table public.trustee_reports enable always trigger protect_delete_row;
alter table public.trustee_reports enable always trigger protect_delete_stmt;
