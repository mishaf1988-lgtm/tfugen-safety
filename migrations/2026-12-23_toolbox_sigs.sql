-- 23/12/2026 (מיכאל: טופס 08.01 אוטומטי גם עם יותר מ-12 חותמים).
-- עותק של תמונת החתימה, כדי לקרוא את כל החתימות בבקשה אחת. לשרת בלבד: RLS בלי policy, בלי הרשאות ל-anon/authenticated.
-- הוספה בלבד, טבלת החתימות לא משתנה. המקור נשאר ב-Storage.
create table if not exists public.toolbox_sigs (
  read_id text primary key references public.toolbox_reads(id) on delete cascade,
  b64 text not null,
  ts timestamptz not null default now()
);
alter table public.toolbox_sigs enable row level security;
revoke all on table public.toolbox_sigs from anon, authenticated;
