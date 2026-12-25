-- 2026-12-25 known_user_only: the database accepts only the accounts the app accepts
-- (Michael, questionnaire 25/12/2026: close it in the database).
--
-- A signed-in session passes when it is one of:
--   * the anonymous sign-in of the employee screens (is_anonymous), unchanged;
--   * the admin account;
--   * an app_users row with active = true whose id is the local part of the login email.
--
-- Additive only: one new function and one new RESTRICTIVE policy beside every
-- mfa_required policy. No existing policy is changed or removed. A restrictive policy
-- grants nothing; it only narrows what the permissive policies already allow.
-- The service role bypasses RLS, so the server functions are not affected.
-- A NEW table needs both mfa_required and known_user_only (tests/harness/rls-policy-test.mjs).
--
-- Run one statement at a time (no DO block, it hangs on the connector).

CREATE OR REPLACE FUNCTION private.is_known_user() returns boolean
language sql stable security definer set search_path = ''
as $f$ select coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' or coalesce(auth.jwt() ->> 'email', '') = 'admin@tfugen.local' or exists (select 1 from public.app_users u where auth.jwt() ->> 'email' = u.id || '@tfugen.local' and u.active is true) $f$;

grant execute on function private.is_known_user() to authenticated;

create policy known_user_only on public.app_users as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.audit_log as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.auds as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ctr as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.custom_props as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.docs as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.drl as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.emp as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.env as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.env_aspects as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.equip_inspection_history as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.equip_inspections as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.files as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.hearing_tests as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.hist as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.hzm as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.inc as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ins as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.inspection_types as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.issue_types as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.leg as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.locations as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.med as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.mgmt_reviews as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ncr as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ncr_ai as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ncr_comments as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ncr_patterns as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.near_miss as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.notification_prefs as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.notifications_log as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.oauth_tokens as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.page_files as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.password_reset_requests as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ppe as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.projects as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.ptw as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.record_history as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.rounds as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.rsk as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.saved_views as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.tasks as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.toolbox as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.toolbox_reads as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.toolbox_talks as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.tour_hazards as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.tr as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.train_plan as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.trustee_reports as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.trustee_tasks as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.trustee_winners as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.trustees as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on public.wst as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));
create policy known_user_only on storage.objects as restrictive for all to authenticated using ((select private.is_known_user())) with check ((select private.is_known_user()));

-- ---- Verify ----------------------------------------------------------------
-- both counts must be equal:
-- select policyname, count(*) from pg_policies where policyname in ('mfa_required','known_user_only') group by 1;
