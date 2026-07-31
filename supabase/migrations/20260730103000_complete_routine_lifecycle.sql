-- Complete the routine lifecycle contract without changing existing client calls.
-- New opportunity parameters are optional so the original primary-only RPC stays
-- backwards compatible while the builder gains support for an alternative later.

alter table app_private.routines
  add column if not exists action_name_snapshot text;

update app_private.routines as routine
set action_name_snapshot = coalesce(
  (
    select personal_action.name
    from app_private.personal_actions as personal_action
    where personal_action.user_id = routine.user_id
      and personal_action.id = routine.personal_action_id
  ),
  (
    select action_template.name
    from app_private.action_templates as action_template
    where action_template.id = routine.action_template_id
  )
)
where routine.action_name_snapshot is null;

create or replace function app_private.set_routine_action_name_snapshot()
returns trigger
language plpgsql
set search_path = pg_catalog, app_private
as $$
begin
  if new.action_name_snapshot is null then
    select personal_action.name into new.action_name_snapshot
    from app_private.personal_actions as personal_action
    where personal_action.user_id = new.user_id
      and personal_action.id = new.personal_action_id;

    if new.action_name_snapshot is null then
      select action_template.name into new.action_name_snapshot
      from app_private.action_templates as action_template
      where action_template.id = new.action_template_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists routines_set_action_name_snapshot on app_private.routines;
create trigger routines_set_action_name_snapshot
before insert on app_private.routines
for each row execute function app_private.set_routine_action_name_snapshot();

alter table app_private.routines
  alter column action_name_snapshot set not null;

drop function if exists api.create_routine(
  uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text, uuid, text
);

create function api.create_routine(
  goal_category_id uuid,
  personal_action_id uuid default null,
  action_template_id bigint default null,
  routine_direction text default null,
  primary_opportunity_type text default 'free',
  primary_opportunity_label text default null,
  primary_weekday smallint default null,
  primary_local_time time default null,
  primary_window_minutes integer default null,
  primary_after_action text default null,
  primary_context text default null,
  alternative_opportunity_type text default null,
  alternative_opportunity_label text default null,
  alternative_weekday smallint default null,
  alternative_local_time time default null,
  alternative_window_minutes integer default null,
  alternative_after_action text default null,
  alternative_context text default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  profile_timezone text;
  category_row app_private.goal_categories;
  routine_row app_private.routines;
  action_name text;
  action_minimum_text text;
  action_normal_text text;
  action_modality text;
  action_unit text;
  action_minimum_amount numeric;
  action_normal_amount numeric;
  action_target_seconds integer;
  action_frequency_per_week integer;
  new_trial_started_at timestamptz := clock_timestamp();
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then
    raise exception 'command receipt required' using errcode = '22023';
  end if;
  if (personal_action_id is null) = (action_template_id is null) then
    raise exception 'exactly one action source is required' using errcode = '22023';
  end if;
  if alternative_opportunity_type is null and (
    alternative_opportunity_label is not null
    or alternative_weekday is not null
    or alternative_local_time is not null
    or alternative_window_minutes is not null
    or alternative_after_action is not null
    or alternative_context is not null
  ) then
    raise exception 'alternative opportunity type is required' using errcode = '22023';
  end if;

  select * into routine_row
  from app_private.routines as routine
  where routine.user_id = current_user_id
    and routine.command_id = create_routine.command_id;
  if routine_row.id is not null then
    if routine_row.command_hash <> command_hash then
      raise exception 'idempotency_conflict' using errcode = '23505';
    end if;
    return app_private.public_routine_json(routine_row);
  end if;

  select * into category_row
  from app_private.goal_categories as goal_category
  where goal_category.id = create_routine.goal_category_id
    and goal_category.user_id = current_user_id
    and goal_category.state <> 'archived';
  if category_row.id is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;

  select profile.timezone into profile_timezone
  from app_private.profiles as profile
  where profile.user_id = current_user_id;
  if profile_timezone is null
    or not exists (
      select 1 from pg_catalog.pg_timezone_names as timezone_name
      where timezone_name.name = profile_timezone
    ) then
    raise exception 'invalid routine timezone' using errcode = '22023';
  end if;

  if personal_action_id is not null then
    select action.name, action.minimum_text, action.normal_text, action.modality,
           action.unit, action.minimum_amount, action.normal_amount,
           action.target_seconds, action.frequency_per_week
      into action_name, action_minimum_text, action_normal_text, action_modality,
           action_unit, action_minimum_amount, action_normal_amount,
           action_target_seconds, action_frequency_per_week
    from app_private.personal_actions as action
    where action.id = create_routine.personal_action_id
      and action.user_id = current_user_id
      and action.goal_category_id = create_routine.goal_category_id;
  else
    select action.name, action.minimum_text, action.normal_text, action.modality,
           action.unit, action.minimum_amount, action.normal_amount,
           action.target_seconds, action.frequency_per_week
      into action_name, action_minimum_text, action_normal_text, action_modality,
           action_unit, action_minimum_amount, action_normal_amount,
           action_target_seconds, action_frequency_per_week
    from app_private.action_templates as action
    where action.id = create_routine.action_template_id
      and action.category_template_id = category_row.category_template_id;
  end if;
  if action_name is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;

  insert into app_private.routines(
    user_id, goal_category_id, personal_action_id, action_template_id,
    action_name_snapshot, direction, minimum_text, normal_text, modality, unit,
    minimum_amount, normal_amount, target_seconds, timezone, frequency_per_week,
    trial_started_at, trial_ends_at, command_id, command_hash, result_receipt
  ) values (
    current_user_id, create_routine.goal_category_id,
    create_routine.personal_action_id, create_routine.action_template_id,
    action_name, coalesce(nullif(btrim(create_routine.routine_direction), ''), action_name),
    action_minimum_text, action_normal_text, action_modality, action_unit,
    action_minimum_amount, action_normal_amount, action_target_seconds,
    profile_timezone, action_frequency_per_week, new_trial_started_at,
    new_trial_started_at + interval '336 hours', create_routine.command_id,
    create_routine.command_hash,
    jsonb_build_object('status', 'created', 'command_id', create_routine.command_id::text,
      'command_hash', create_routine.command_hash)
  ) returning * into routine_row;

  insert into app_private.routine_opportunities(
    user_id, routine_id, role, type, label, weekday, local_time, window_minutes,
    after_action, context
  ) values (
    current_user_id, routine_row.id, 'primary', primary_opportunity_type,
    nullif(btrim(primary_opportunity_label), ''), primary_weekday,
    primary_local_time, primary_window_minutes,
    nullif(btrim(primary_after_action), ''), nullif(btrim(primary_context), '')
  );
  if alternative_opportunity_type is not null then
    insert into app_private.routine_opportunities(
      user_id, routine_id, role, type, label, weekday, local_time, window_minutes,
      after_action, context
    ) values (
      current_user_id, routine_row.id, 'alternative', alternative_opportunity_type,
      nullif(btrim(alternative_opportunity_label), ''), alternative_weekday,
      alternative_local_time, alternative_window_minutes,
      nullif(btrim(alternative_after_action), ''),
      nullif(btrim(alternative_context), '')
    );
  end if;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.update_routine(
  routine_id uuid,
  routine_direction text default null,
  minimum_text text default null,
  normal_text text default null,
  frequency_per_week integer default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  routine_row app_private.routines;
  command_history jsonb;
  behavioral_change boolean;
  next_trial_started_at timestamptz;
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then
    raise exception 'command receipt required' using errcode = '22023';
  end if;
  select * into routine_row
  from app_private.routines as routine
  where routine.id = update_routine.routine_id and routine.user_id = current_user_id
  for update;
  if routine_row.id is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;
  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object(
      'command_id', command_id::text, 'command_hash', command_hash
    ))) then
      raise exception 'idempotency_conflict' using errcode = '23505';
    end if;
    return app_private.public_routine_json(routine_row);
  end if;
  behavioral_change := minimum_text is not null
    or normal_text is not null
    or frequency_per_week is not null;
  if behavioral_change and routine_row.trial_ends_at <= clock_timestamp() then
    raise exception 'review_required' using errcode = '55006';
  end if;
  if frequency_per_week is not null and frequency_per_week not between 1 and 7 then
    raise exception 'invalid frequency' using errcode = '22023';
  end if;
  next_trial_started_at := clock_timestamp();
  update app_private.routines as routine
  set direction = coalesce(nullif(btrim(routine_direction), ''), routine.direction),
      minimum_text = coalesce(
        nullif(btrim(update_routine.minimum_text), ''), routine.minimum_text
      ),
      normal_text = coalesce(
        nullif(btrim(update_routine.normal_text), ''), routine.normal_text
      ),
      frequency_per_week = coalesce(update_routine.frequency_per_week, routine.frequency_per_week),
      trial_started_at = case when behavioral_change then next_trial_started_at else routine.trial_started_at end,
      trial_ends_at = case when behavioral_change then next_trial_started_at + interval '336 hours' else routine.trial_ends_at end,
      command_id = update_routine.command_id,
      command_hash = update_routine.command_hash,
      result_receipt = jsonb_build_object(
        'status', 'updated', 'command_id', update_routine.command_id::text,
        'command_hash', update_routine.command_hash,
        'command_history', command_history || jsonb_build_array(jsonb_build_object(
          'command_id', update_routine.command_id::text,
          'command_hash', update_routine.command_hash
        ))
      )
  where routine.id = update_routine.routine_id and routine.user_id = current_user_id
  returning * into routine_row;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.archive_routine(
  p_routine_id uuid,
  p_command_id uuid,
  p_command_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  routine_row app_private.routines;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  select * into routine_row from app_private.routines as routine
  where routine.id = p_routine_id and routine.user_id = current_user_id for update;
  if routine_row.id is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;
  if routine_row.state <> 'archived' then
    if exists (
      select 1 from app_private.promise_executions as execution
      where execution.user_id = current_user_id
        and execution.routine_id = p_routine_id
        and execution.ended_at is null
    ) then
      raise exception 'invalid_state_transition' using errcode = '55006';
    end if;
    update app_private.routines as routine
    set state = 'archived',
        command_id = p_command_id,
        command_hash = p_command_hash,
        result_receipt = jsonb_set(
          coalesce(routine.result_receipt, '{}'::jsonb),
          '{archived_from_state}', to_jsonb(routine.state), true
        )
    where routine.id = p_routine_id and routine.user_id = current_user_id
    returning * into routine_row;
  end if;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.restore_routine(
  p_routine_id uuid,
  p_command_id uuid,
  p_command_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  routine_row app_private.routines;
  current_user_id uuid := auth.uid();
  restored_state text;
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  select * into routine_row from app_private.routines as routine
  where routine.id = p_routine_id and routine.user_id = current_user_id for update;
  if routine_row.id is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;
  restored_state := coalesce(routine_row.result_receipt->>'archived_from_state', 'active');
  if restored_state not in ('active', 'resting') then
    restored_state := 'active';
  end if;
  if routine_row.state = 'archived' then
    update app_private.routines as routine
    set state = restored_state,
        command_id = p_command_id,
        command_hash = p_command_hash,
        result_receipt = routine.result_receipt - 'archived_from_state'
    where routine.id = p_routine_id and routine.user_id = current_user_id
    returning * into routine_row;
  end if;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace view api.routines
with (security_invoker = true)
as
select
  routine.id, routine.goal_category_id, routine.personal_action_id,
  routine.action_template_id,
  case when routine.personal_action_id is not null then 'personal' else 'template' end as action_source,
  routine.action_name_snapshot as action_name,
  routine.direction, routine.minimum_text, routine.normal_text, routine.modality,
  routine.unit, routine.minimum_amount, routine.normal_amount, routine.target_seconds,
  routine.timezone, routine.frequency_per_week, routine.trial_started_at,
  routine.trial_ends_at, routine.state, routine.created_at, routine.updated_at
from app_private.routines as routine;

create or replace view api.routine_details
with (security_invoker = true)
as
select
  routine.id, routine.goal_category_id, routine.personal_action_id,
  routine.action_template_id,
  case when routine.personal_action_id is not null then 'personal' else 'template' end as action_source,
  routine.action_name_snapshot as action_name,
  routine.direction, routine.minimum_text, routine.normal_text, routine.modality,
  routine.unit, routine.minimum_amount, routine.normal_amount, routine.target_seconds,
  routine.timezone, routine.frequency_per_week, routine.trial_started_at,
  routine.trial_ends_at, routine.state,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', opportunity.id, 'role', opportunity.role,
          'type', opportunity.type, 'label', opportunity.label,
          'weekday', opportunity.weekday, 'local_time', opportunity.local_time,
          'window_minutes', opportunity.window_minutes,
          'after_action', opportunity.after_action, 'context', opportunity.context
        ) order by opportunity.role
      )
      from app_private.routine_opportunities as opportunity
      where opportunity.user_id = routine.user_id
        and opportunity.routine_id = routine.id
    ), '[]'::jsonb
  ) as opportunities,
  routine.created_at, routine.updated_at
from app_private.routines as routine;

revoke all on function api.create_routine(
  uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text,
  text, text, smallint, time, integer, text, text, uuid, text
) from public, anon;
grant execute on function api.create_routine(
  uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text,
  text, text, smallint, time, integer, text, text, uuid, text
) to authenticated;
grant insert (action_name_snapshot) on app_private.routines to authenticated;
