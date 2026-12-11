-- נעילת היתר wk-, גרסה 3: שינוי מהותי בהיתר שכבר אושר מחזיר אותו לאישור.
-- ממצא 3 של סקירת האבטחה (PR 3445): בהיתר wk- מאושר, מנהל באפליקציה יכול היה לשנות קבלן, מקום, עובדים,
-- סוגי עבודה, תיאור ותאריכים בלי אישור חדש (למשל להעביר עבודה מאושרת לתוך ימי העצירה, שם ctrGate בודק
-- קבלן וחתימות רק ברגע האישור). מיכאל 11/12/2026, בשאלון (פעמיים, ישירות וגם דרך הצ'אט הראשי):
-- "בצע: שינוי מחזיר לאישור (מומלץ)".
-- למי שאינו השרת, בהיתר wk- שהמצב שלו (לפני העדכון) מאושר: שינוי באחד מהשדות המהותיים (קבלן, מקום, מחלקה,
-- עובדים, סוגי עבודה, תיאור, תאריכים ושעות, ומספר ההיתר שמודפס בהיתר החתום) נשמר, והמצב חוזר ל"ממתין לאישור", כך שהאישור הבא עובר שוב
-- ב-decideCore וב-ctrGate עם הנתונים החדשים. ביטול ("מבוטל") נשאר ביטול. שינוי של אחראי, טלפון וחתימות
-- הסגירה לא מחזיר לאישור. ההשוואה מנרמלת רווחים, ריק מול null, וסדר של סוגי העבודה, כדי שסגירה רגילה
-- מהאפליקציה (ששולחת את כל השורה) לא תיחשב שינוי.
-- היתר סגור (ממצא שיפור של הסקירה השנייה): השדות המהותיים שלו נשארים כמו שהיו, כי השרת מפיק ממנו שוב
-- היתר חתום (permitRun מקבל גם "סגור").
-- אין שינוי בנתונים ובטבלה (רק גוף הפונקציה). הגיבוי של הטבלה מאותו יום: backup_ptw_20261211.ptw.

create or replace function private.ptw_open_gate() returns trigger
language plpgsql security invoker set search_path = '' as $f$
declare
  na text[] := array['ממתין לאישור', 'נדחה', 'מבוטל', 'סגור'];
  o_types text;
  n_types text;
  changed boolean;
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
    if OLD.s is null or not (OLD.s = any(na)) or OLD.s = 'סגור' then
      select coalesce(string_agg(btrim(t), ',' order by btrim(t)), '') into o_types
        from unnest(string_to_array(coalesce(OLD.types, ''), ',')) t where btrim(t) <> '';
      select coalesce(string_agg(btrim(t), ',' order by btrim(t)), '') into n_types
        from unnest(string_to_array(coalesce(NEW.types, ''), ',')) t where btrim(t) <> '';
      changed := o_types <> n_types
        or btrim(coalesce(OLD.con, '')) <> btrim(coalesce(NEW.con, ''))
        or btrim(coalesce(OLD.area, '')) <> btrim(coalesce(NEW.area, ''))
        or coalesce(OLD.location_id::text, '') <> coalesce(NEW.location_id::text, '')
        or btrim(coalesce(OLD.dep, '')) <> btrim(coalesce(NEW.dep, ''))
        or btrim(coalesce(OLD."desc", '')) <> btrim(coalesce(NEW."desc", ''))
        or coalesce(OLD.ds::text, '') <> coalesce(NEW.ds::text, '')
        or coalesce(OLD.de::text, '') <> coalesce(NEW.de::text, '')
        or btrim(coalesce(OLD.ts, '')) <> btrim(coalesce(NEW.ts, ''))
        or btrim(coalesce(OLD.te, '')) <> btrim(coalesce(NEW.te, ''))
        or btrim(coalesce(OLD.wkr, '')) <> btrim(coalesce(NEW.wkr, ''))
        or btrim(coalesce(OLD.num, '')) <> btrim(coalesce(NEW.num, ''));
      if changed and OLD.s = 'סגור' then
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
        NEW.num := OLD.num;
      elsif changed and NEW.s is distinct from 'מבוטל' then
        NEW.s := 'ממתין לאישור';
      end if;
    end if;
  end if;
  return NEW;
end $f$;
