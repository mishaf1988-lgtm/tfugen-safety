-- נעילת היתר wk-, גרסה 3: היתר שכבר אושר שומר את מה שאושר.
-- ממצא 3 של סקירת האבטחה (PR 3445): בהיתר wk- מאושר, מנהל באפליקציה יכול היה לשנות קבלן, מקום, עובדים,
-- סוגי עבודה, תיאור ותאריכים בלי אישור חדש (למשל להעביר עבודה מאושרת לתוך ימי העצירה, שם ctrGate בודק
-- קבלן וחתימות רק ברגע האישור). מיכאל 11/12/2026, בשאלון: "בצע: לנעול שדות מהותיים (מומלץ)".
-- למי שאינו השרת, בהיתר wk- שהמצב שלו (לפני העדכון) מאושר: השדות האלה נשארים כמו שהיו, בשקט (לא שגיאה,
-- כדי שסגירה או ביטול מהאפליקציה, ששולחים את כל השורה, לא ייתקעו בתור). האפליקציה לא שולחת אותם ומודיעה.
-- סגירה, ביטול, אחראי, טלפון וחתימות הסגירה ממשיכים לעבוד. כל השאר מגרסה 2 בלי שינוי.
-- אין שינוי בנתונים ובטבלה (רק גוף הפונקציה). הגיבוי של הטבלה מאותו יום: backup_ptw_20261211.ptw.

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
    if OLD.s is not null and not (OLD.s = any(na)) then
      NEW.con := OLD.con;
      NEW.area := OLD.area;
      NEW.location_id := OLD.location_id;
      NEW.dep := OLD.dep;
      NEW.types := OLD.types;
      NEW."desc" := OLD."desc";
      NEW.ds := OLD.ds;
      NEW.de := OLD.de;
      NEW.ts := OLD.ts;
      NEW.te := OLD.te;
      NEW.wkr := OLD.wkr;
    end if;
  end if;
  return NEW;
end $f$;
