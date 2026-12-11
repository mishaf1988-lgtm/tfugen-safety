-- נעילת היתר עבודות (wk-) במסד: מעבר למצב "פתוח" רק דרך השרת.
-- למה: מנהל באפליקציה יכול היה לשמור היתר wk- כ"פתוח" ישירות (svPtw), ולעקוף את
-- decideCore ואת החסימות בשרת (ctrGate בעצירת המפעל). החלטת מיכאל 11/12/2026,
-- DECISIONS "נעילה במסד (מומלץ)".
-- השרת (functions/api/works.js) כותב עם מפתח service_role, ולכן הוא עובר. גם postgres
-- (SQL Editor, cron, migrations) עובר. כל role אחר (authenticated, anon) נחסם כשהיתר wk-:
--   UPDATE: המצב משתנה ל"פתוח", או שה-id משתנה ל-wk- כשהמצב "פתוח";
--   INSERT (כולל upsert של האפליקציה): "פתוח" כשאין כבר שורה פתוחה עם אותו id.
-- עריכה של היתר שכבר פתוח, וסגירה או ביטול שלו, ממשיכות לעבוד מהאפליקציה.
-- errcode P0001 = תשובת 400 מ-PostgREST (לא 403, שהתור באפליקציה מפרש כ"כבר הגיע").
-- גיבוי לפני השינוי: backup_ptw_20261211.ptw (2 שורות, 11/12/2026).
-- rollback (באישור מיכאל בלבד, זה DROP): drop trigger ptw_open_gate on public.ptw

create or replace function private.ptw_open_gate() returns trigger
language plpgsql security invoker set search_path = '' as $f$
begin
  if NEW.id like 'wk-%' and NEW.s = 'פתוח'
     and current_user not in ('service_role', 'postgres', 'supabase_admin')
     and (case when TG_OP = 'UPDATE'
               then (OLD.s is distinct from NEW.s or OLD.id is distinct from NEW.id)
               else not exists (select 1 from public.ptw p where p.id = NEW.id and p.s = 'פתוח') end)
  then
    raise exception 'ptw_open_server_only: works permit opens only through the approval link' using errcode = 'P0001';
  end if;
  return NEW;
end $f$;

revoke all on function private.ptw_open_gate() from public, anon, authenticated;

create trigger ptw_open_gate before insert or update on public.ptw
  for each row execute function private.ptw_open_gate();
