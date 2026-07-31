-- API boundary: only the invoker-safe api schema is exposed through PostgREST.
revoke all on schema app_private from public, anon, authenticated;
revoke all on all tables in schema app_private from public, anon, authenticated;
revoke all on all sequences in schema app_private from public, anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;
alter default privileges in schema app_private revoke all on tables from public, anon, authenticated;
alter default privileges in schema app_private revoke all on sequences from public, anon, authenticated;
alter default privileges in schema app_private revoke all on functions from public, anon, authenticated;

revoke all on schema api from public, anon, authenticated;
revoke create on schema api from public, anon, authenticated;
grant usage on schema api to anon, authenticated;
alter default privileges in schema api revoke all on tables from public, anon, authenticated;
alter default privileges in schema api revoke all on functions from public, anon, authenticated;

-- Every application table is protected. Templates are global read-only data;
-- the remaining tables are owned by auth.uid(). No DELETE policy is created.
do $migration$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles','category_templates','goal_categories','action_templates',
    'personal_actions','routines','routine_opportunities','promise_executions',
    'execution_evidence','routine_reviews'
  ] loop
    execute format('alter table app_private.%I enable row level security', table_name);
    execute format('drop policy if exists owner_select on app_private.%I', table_name);
    execute format('drop policy if exists owner_insert on app_private.%I', table_name);
    execute format('drop policy if exists owner_update on app_private.%I', table_name);
  end loop;
end;
$migration$;

create policy owner_select on app_private.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy owner_select on app_private.category_templates for select to authenticated using (true);
create policy owner_insert on app_private.category_templates for insert to authenticated with check (false);
create policy owner_update on app_private.category_templates for update to authenticated using (false) with check (false);

create policy owner_select on app_private.goal_categories for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.goal_categories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.goal_categories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy owner_select on app_private.action_templates for select to authenticated using (true);
create policy owner_insert on app_private.action_templates for insert to authenticated with check (false);
create policy owner_update on app_private.action_templates for update to authenticated using (false) with check (false);

create policy owner_select on app_private.personal_actions for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.personal_actions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.personal_actions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_select on app_private.routines for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.routines for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.routines for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_select on app_private.routine_opportunities for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.routine_opportunities for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.routine_opportunities for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_select on app_private.promise_executions for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.promise_executions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.promise_executions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_select on app_private.execution_evidence for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.execution_evidence for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.execution_evidence for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_select on app_private.routine_reviews for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_insert on app_private.routine_reviews for insert to authenticated with check ((select auth.uid()) = user_id);
create policy owner_update on app_private.routine_reviews for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant usage on schema app_private to authenticated;
-- Keep private tables reachable only through explicit, least-privilege columns.
-- user_id, primary keys, command receipts, and timestamps are immutable after
-- insert; history rows are append-only. SECURITY INVOKER API functions rely on
-- the profiles grants below for their own insert/update operations.
grant select on table app_private.profiles, app_private.category_templates,
  app_private.goal_categories, app_private.action_templates, app_private.personal_actions,
  app_private.routines, app_private.routine_opportunities, app_private.promise_executions,
  app_private.execution_evidence, app_private.routine_reviews to authenticated;
grant insert (user_id, timezone) on app_private.profiles to authenticated;
grant update (timezone) on app_private.profiles to authenticated;
grant insert (user_id, category_template_id, custom_name, custom_reason, state, command_id, command_hash, result_receipt) on app_private.goal_categories to authenticated;
grant update (custom_name, custom_reason, state) on app_private.goal_categories to authenticated;
grant insert (user_id, goal_category_id, action_template_id, name, minimum_text, normal_text, unit, minimum_amount, normal_amount, target_seconds, modality, frequency_per_week, command_id, command_hash, result_receipt) on app_private.personal_actions to authenticated;
grant update (name, minimum_text, normal_text, unit, minimum_amount, normal_amount, target_seconds, modality, frequency_per_week) on app_private.personal_actions to authenticated;
grant insert (user_id, goal_category_id, personal_action_id, action_template_id, direction, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount, target_seconds, timezone, frequency_per_week, trial_started_at, trial_ends_at, state, command_id, command_hash, result_receipt) on app_private.routines to authenticated;
grant update (direction, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount, target_seconds, timezone, frequency_per_week, state) on app_private.routines to authenticated;
grant insert (user_id, routine_id, role, type, label, weekday, local_time, window_minutes, after_action, context) on app_private.routine_opportunities to authenticated;
grant update (role, type, label, weekday, local_time, window_minutes, after_action, context) on app_private.routine_opportunities to authenticated;
grant insert (user_id, routine_id, opportunity_id, started_at, ended_at, minimum_completed_at, outcome, context, command_id, command_hash, result_receipt) on app_private.promise_executions to authenticated;
grant update (ended_at, minimum_completed_at, outcome, context) on app_private.promise_executions to authenticated;
grant insert (user_id, execution_id, modality, note, status, object_path, captured_at, command_id, command_hash, result_receipt) on app_private.execution_evidence to authenticated;
grant update (modality, note, status, object_path) on app_private.execution_evidence to authenticated;
grant insert (user_id, routine_id, decision, before_snapshot, after_snapshot, command_id, command_hash, result_receipt) on app_private.routine_reviews to authenticated;

create or replace view api.category_templates
with (security_invoker = true)
as select id, name, reason, state, created_at, updated_at from app_private.category_templates;
create or replace view api.goal_categories
with (security_invoker = true)
as
select id, user_id, category_template_id, custom_name, custom_reason, state, created_at, updated_at
from app_private.goal_categories;
create or replace view api.action_templates
with (security_invoker = true)
as select id, category_template_id, name, minimum_text, normal_text, unit,
  minimum_amount, normal_amount, target_seconds, modality, frequency_per_week,
  primary_opportunity_type, primary_opportunity_label, created_at, updated_at
from app_private.action_templates;
grant select on api.category_templates, api.goal_categories, api.action_templates to authenticated;
drop function if exists api.ensure_profile();
drop function if exists api.ensure_profile(text);
drop function if exists api.update_profile(text);
drop function if exists api.update_profile_timezone(text);

create or replace function api.ensure_profile(p_timezone text)
returns table (
  user_id uuid,
  timezone text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  current_user_id uuid := auth.uid();
  requested_timezone text := btrim(p_timezone);
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  if requested_timezone is null or requested_timezone = '' then
    raise exception 'timezone must not be blank' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = requested_timezone) then
    raise exception 'invalid timezone: %', requested_timezone using errcode = '22023';
  end if;
  insert into app_private.profiles(user_id, timezone) values (current_user_id, requested_timezone)
  on conflict (user_id) do nothing;
  return query
    select profile.user_id, profile.timezone, profile.created_at, profile.updated_at
      from app_private.profiles as profile
     where profile.user_id = current_user_id;
  if not found then
    raise exception 'profile not found for authenticated user' using errcode = 'P0002';
  end if;
end;
$function$;

create or replace function api.update_profile_timezone(p_timezone text)
returns table (
  user_id uuid,
  timezone text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  current_user_id uuid := auth.uid();
  requested_timezone text := btrim(p_timezone);
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  if requested_timezone is null or requested_timezone = '' then
    raise exception 'timezone must not be blank' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = requested_timezone) then
    raise exception 'invalid timezone: %', requested_timezone using errcode = '22023';
  end if;
  return query
    update app_private.profiles as profile
       set timezone = requested_timezone
     where profile.user_id = current_user_id
     returning profile.user_id, profile.timezone, profile.created_at, profile.updated_at;
  if not found then
    raise exception 'profile not found for authenticated user' using errcode = 'P0002';
  end if;
end;
$function$;

revoke all on function api.ensure_profile(text) from public, anon;
revoke all on function api.update_profile_timezone(text) from public, anon;
grant execute on function api.ensure_profile(text) to authenticated;
grant execute on function api.update_profile_timezone(text) to authenticated;





