-- נעילת היתר wk-, גרסה 2 (אותו יום, אחרי סקירת האבטחה של PR 3445).
-- שני ממצאים של הסוקר:
-- 1. השרת (works.js NOT_APPROVED) מחשיב "מאושר" כל מצב שאינו ממתין/נדחה/מבוטל/סגור, כולל "בביצוע"
--    וריק. גרסה 1 חסמה רק "פתוח", ולכן "בביצוע" ידני עקף. עכשיו: כל מעבר ממצב לא-מאושר (או ריק, או
--    שורה חדשה) למצב מאושר (או ריק) נחסם למי שאינו השרת.
-- 2. עריכה ידנית דרסה את safety, שבו השרת שומר את שורות "חסר לאישור" (בדיקת גז, צופה אש), התנאים
--    וההרשאה, ו-decideCore אישר אחר כך בלי לראות אותן. עכשיו: ב-wk- רק השרת משנה את safety.
-- ועוד: שורה חדשה עם id של wk- נוצרת רק בשרת (קישור האחזקה). האפליקציה לא יוצרת שורות כאלה.
-- עריכה רגילה של היתר wk-, סגירה וביטול ממשיכות לעבוד. היתר שאינו wk- לא מושפע.
-- הגיבוי לפני השינוי: backup_ptw_20261211.ptw (גרסה 1). אין שינוי בנתונים.

create or replace function private.ptw_open_gate() returns trigger
language plpgsql security invoker set search_path = '' as $f$
declare
  na text[] := array['ממתין לאישור', 'נדחה', 'מבוטל', 'סגור'];
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return NEW;
  end if;
  if TG_OP = 'INSERT' then
    if NEW.id like 'wk-%' and not exists (select 1 from public.ptw p where p.id = NEW.id) then
      raise exception 'ptw_open_server_only: works permit rows are created only by the server' using errcode = 'P0001';
    end if;
    return NEW;
  end if;
  if NEW.id like 'wk-%' or OLD.id like 'wk-%' then
    if OLD.id is distinct from NEW.id then
      raise exception 'ptw_open_server_only: works permit id cannot change' using errcode = 'P0001';
    end if;
    NEW.safety := OLD.safety;
    if (NEW.s is null or not (NEW.s = any(na))) and (OLD.s is null or OLD.s = any(na)) then
      raise exception 'ptw_open_server_only: works permit opens only through the approval link' using errcode = 'P0001';
    end if;
  end if;
  return NEW;
end $f$;
