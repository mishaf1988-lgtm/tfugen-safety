-- הבדיקה של כל 5 דקות בשלושה חלקים (07/12/2026, מיכאל: "יש בעיית סנכרון. תבדוק מה לא עובד. בדוק במייל").
-- מ-06/12/2026 21:00 UTC כל קריאה ל-/api/wa-morning עם {"watch": true} נעצרה ב-Cloudflare 1102: חריגה מ-10ms זמן מעבד
-- בתוכנית החינמית (נמדד ב-tail חי: exceededCpu ב-11ms). מיילי "בעיה בסנכרון" הגיעו בגלל זה.
-- עכשיו שלוש בקשות, part 1/2/3 (wa-morning.js watch), לכל אחת זמן מעבד משלה. השרת בלי part עדיין מריץ הכל.
-- בטוח להרצה חוזרת. החזרה לקריאה אחת: להריץ שוב את migrations/2026-10-20_wa_watch_cron.sql.
create or replace function private.wa_watch_tick()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare s text; p int;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'trustee_notify_secret' limit 1;
  foreach p in array array[1, 2, 3] loop
    perform net.http_post(
      url := 'https://tapugan-safety.pages.dev/api/wa-morning',
      body := jsonb_build_object('watch', true, 'part', p),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', coalesce(s, '')),
      timeout_milliseconds := 30000
    );
  end loop;
end
$$;
revoke all on function private.wa_watch_tick() from public, anon, authenticated;
