-- Repair constraints that may be absent on environments where the original
-- migrations have already been recorded. Never delete production data here.
do $migration$
declare
  invalid_frequency_count bigint;
begin
  select count(*)
    into invalid_frequency_count
    from app_private.action_templates
   where frequency_per_week is not null
     and frequency_per_week not between 1 and 7;

  if invalid_frequency_count > 0 then
    raise exception
      'cannot enforce action template frequency range: % rows are outside 1..7',
      invalid_frequency_count
      using errcode = '23514',
            hint = 'Correct the invalid action_templates.frequency_per_week values before rerunning this migration.';
  end if;
end;
$migration$;

update app_private.action_templates
   set frequency_per_week = 3
 where frequency_per_week is null;

alter table app_private.action_templates
  alter column frequency_per_week set default 3,
  alter column frequency_per_week set not null;

do $migration$
begin
  if not exists (
    select 1
      from pg_catalog.pg_constraint as table_constraint
     where table_constraint.conrelid = 'app_private.action_templates'::regclass
       and table_constraint.contype = 'c'
       and pg_catalog.pg_get_constraintdef(table_constraint.oid)
           ~ 'frequency_per_week.*(>= 1|BETWEEN 1 AND 7).*([<]= 7|AND 7)'
  ) then
    alter table app_private.action_templates
      add constraint action_templates_frequency_per_week_range_check
      check (frequency_per_week between 1 and 7);
  end if;
end;
$migration$;

do $migration$
declare
  orphaned_execution_count bigint;
  has_opportunity_key boolean;
begin
  select count(*)
    into orphaned_execution_count
    from app_private.promise_executions as execution
    left join app_private.routine_opportunities as opportunity
      on opportunity.user_id = execution.user_id
     and opportunity.routine_id = execution.routine_id
     and opportunity.id = execution.opportunity_id
   where execution.opportunity_id is not null
     and opportunity.id is null;

  if orphaned_execution_count > 0 then
    raise exception
      'cannot enforce execution opportunity ownership: % cross-routine or orphaned executions exist',
      orphaned_execution_count
      using errcode = '23503',
            hint = 'Correct the affected promise_executions rows before rerunning this migration.';
  end if;

  select exists (
    select 1
      from pg_catalog.pg_constraint as table_constraint
     where table_constraint.conrelid = 'app_private.routine_opportunities'::regclass
       and table_constraint.contype in ('p', 'u')
       and table_constraint.conkey = array[
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'user_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'routine_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'id' and not attribute.attisdropped)
       ]::smallint[]
  ) into has_opportunity_key;

  if not has_opportunity_key then
    alter table app_private.routine_opportunities
      add constraint routine_opportunities_user_routine_id_key
      unique (user_id, routine_id, id);
  end if;

  if not exists (
    select 1
      from pg_catalog.pg_constraint as foreign_key
     where foreign_key.conrelid = 'app_private.promise_executions'::regclass
       and foreign_key.contype = 'f'
       and foreign_key.confrelid = 'app_private.routine_opportunities'::regclass
       and foreign_key.conkey = array[
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.promise_executions'::regclass and attribute.attname = 'user_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.promise_executions'::regclass and attribute.attname = 'routine_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.promise_executions'::regclass and attribute.attname = 'opportunity_id' and not attribute.attisdropped)
       ]::smallint[]
       and foreign_key.confkey = array[
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'user_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'routine_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'id' and not attribute.attisdropped)
       ]::smallint[]
  ) then
    alter table app_private.promise_executions
      add constraint promise_executions_user_routine_opportunity_fkey
      foreign key (user_id, routine_id, opportunity_id)
      references app_private.routine_opportunities(user_id, routine_id, id)
      on delete restrict;
  end if;
end;
$migration$;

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

  insert into app_private.profiles(user_id, timezone)
  values (current_user_id, requested_timezone)
  on conflict on constraint profiles_pkey do nothing;

  return query
    select profile.user_id, profile.timezone, profile.created_at, profile.updated_at
      from app_private.profiles as profile
     where profile.user_id = current_user_id;
  if not found then
    raise exception 'profile not found for authenticated user' using errcode = 'P0002';
  end if;
end;
$function$;

revoke all on function api.ensure_profile(text) from public, anon;
grant execute on function api.ensure_profile(text) to authenticated;
