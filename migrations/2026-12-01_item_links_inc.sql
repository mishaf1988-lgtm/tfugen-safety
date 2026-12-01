-- 01/12/2026, dev request of the assistant (dev-20261201091758-i1qt): PR 3264 added inc_reported and let link_add take
-- table 'inc', but the check constraint of item_links still allows only equip_inspections and docs, so the receipt
-- link of an accident failed with 23514. Additive only: the same constraint with 'inc' added; no row changes.
alter table public.item_links drop constraint if exists item_links_item_table_check;
alter table public.item_links add constraint item_links_item_table_check
  check (item_table in ('equip_inspections', 'docs', 'inc'));
