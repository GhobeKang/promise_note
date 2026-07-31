drop function if exists api.create_routine(
  uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text,
  text, text, smallint, time, integer, text, text, uuid, text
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
  command_hash text default null,
  minimum_text text default null,
  normal_text text default null,
  frequency_per_week integer default null,
  modality text default null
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
  routine_minimum_text text;
  routine_normal_text text;
  routine_modality text;
  routine_unit text;
  routine_minimum_amount numeric;
  routine_normal_amount numeric;
  routine_target_seconds integer;
  routine_frequency_per_week integer;
  requested_modality text;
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

  routine_minimum_text := coalesce(nullif(btrim(create_routine.minimum_text), ''), action_minimum_text);
  routine_normal_text := coalesce(nullif(btrim(create_routine.normal_text), ''), action_normal_text);
  routine_frequency_per_week := coalesce(create_routine.frequency_per_week, action_frequency_per_week);
  requested_modality := nullif(btrim(create_routine.modality), '');
  routine_modality := coalesce(requested_modality, action_modality);

  if routine_frequency_per_week not between 1 and 7 then
    raise exception 'invalid frequency' using errcode = '22023';
  end if;

  if routine_modality not in ('photo', 'timer', 'number', 'one_line', 'simple_confirm') then
    raise exception 'invalid modality' using errcode = '22023';
  end if;

  if requested_modality is null then
    routine_unit := action_unit;
    routine_minimum_amount := action_minimum_amount;
    routine_normal_amount := action_normal_amount;
    routine_target_seconds := action_target_seconds;
  elsif routine_modality = 'timer' then
    if action_target_seconds is null then
      raise exception 'invalid modality' using errcode = '22023';
    end if;
    routine_target_seconds := action_target_seconds;
  elsif routine_modality = 'number' then
    if action_unit is null
      or action_minimum_amount is null
      or action_normal_amount is null then
      raise exception 'invalid modality' using errcode = '22023';
    end if;
    routine_unit := action_unit;
    routine_minimum_amount := action_minimum_amount;
    routine_normal_amount := action_normal_amount;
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
    routine_minimum_text, routine_normal_text, routine_modality, routine_unit,
    routine_minimum_amount, routine_normal_amount, routine_target_seconds,
    profile_timezone, routine_frequency_per_week, new_trial_started_at,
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

revoke all on function api.create_routine(
  uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text,
  text, text, smallint, time, integer, text, text, uuid, text, text, text,
  integer, text
) from public, anon;
grant execute on function api.create_routine(
  uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text,
  text, text, smallint, time, integer, text, text, uuid, text, text, text,
  integer, text
) to authenticated;
