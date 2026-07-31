drop function if exists api.create_routine(uuid, bigint, text, text, text, smallint, time, integer, text, text, uuid, text);

create or replace function api.create_routine(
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
  source_name text;
  source_minimum_text text;
  source_normal_text text;
  source_modality text;
  source_unit text;
  source_minimum_amount numeric;
  source_normal_amount numeric;
  source_target_seconds integer;
  source_frequency_per_week integer;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $12 is null or $13 is null or btrim($13) = '' then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
  select * into routine_row from app_private.routines as routine where routine.user_id = current_user_id and routine.command_id = $12;
  if routine_row.id is not null then
    if routine_row.command_hash <> $13 then raise exception 'idempotency_conflict' using errcode = '23505'; end if;
    return app_private.public_routine_json(routine_row);
  end if;
  if ($2 is null) = ($3 is null) then raise exception 'invalid_state_transition' using errcode = '22023'; end if;
  select * into category_row from app_private.goal_categories as goal_category where goal_category.id = $1 and goal_category.user_id = current_user_id and goal_category.state <> 'archived';
  if category_row.id is null then raise exception 'routine_not_found' using errcode = 'P0002'; end if;
  select timezone into profile_timezone from app_private.profiles where user_id = current_user_id;
  profile_timezone := coalesce(profile_timezone, 'Asia/Seoul');
  if $2 is not null then
    select name, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount, target_seconds, frequency_per_week
      into source_name, source_minimum_text, source_normal_text, source_modality, source_unit, source_minimum_amount, source_normal_amount, source_target_seconds, source_frequency_per_week
      from app_private.personal_actions as action
      where action.id = $2 and action.user_id = current_user_id and action.goal_category_id = $1;
  else
    select action_template.name, action_template.minimum_text, action_template.normal_text, action_template.modality, action_template.unit, action_template.minimum_amount, action_template.normal_amount, action_template.target_seconds, action_template.frequency_per_week
      into source_name, source_minimum_text, source_normal_text, source_modality, source_unit, source_minimum_amount, source_normal_amount, source_target_seconds, source_frequency_per_week
      from app_private.action_templates as action_template
      where action_template.id = $3 and category_row.category_template_id is not null and action_template.category_template_id = category_row.category_template_id;
  end if;
  if source_name is null then raise exception 'routine_not_found' using errcode = 'P0002'; end if;
  insert into app_private.routines(user_id, goal_category_id, personal_action_id, action_template_id, direction, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount, target_seconds, timezone, frequency_per_week, trial_started_at, trial_ends_at, command_id, command_hash, result_receipt)
  values (current_user_id, $1, $2, $3, coalesce(nullif(btrim($4), ''), source_name), source_minimum_text, source_normal_text, source_modality, source_unit, source_minimum_amount, source_normal_amount, source_target_seconds, profile_timezone, source_frequency_per_week, clock_timestamp(), clock_timestamp() + interval '336 hours', $12, $13, jsonb_build_object('status', 'created', 'command_id', $12::text, 'command_hash', $13))
  returning * into routine_row;
  insert into app_private.routine_opportunities(user_id, routine_id, role, type, label, weekday, local_time, window_minutes, after_action, context)
  values (current_user_id, routine_row.id, 'primary', $5, nullif(btrim($6), ''), $7, $8, $9, nullif(btrim($10), ''), nullif(btrim($11), ''));
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.set_goal_category_state(category_id uuid, requested_state text, command_id uuid, command_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  category_row app_private.goal_categories;
  open_execution_count bigint;
  command_history jsonb;
  command_entry jsonb;
  response_payload jsonb;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $3 is null or $4 is null or btrim($4) = '' then raise exception 'command receipt required' using errcode = '22023'; end if;
  if $2 not in ('active', 'resting', 'archived') then raise exception 'invalid category state' using errcode = '22023'; end if;
  command_entry := app_private.find_goal_category_command($3);
  if command_entry is not null then
    if command_entry->>'command_kind' <> 'set_goal_category_state' or command_entry->>'command_hash' <> $4 or command_entry->>'category_id' <> $1::text or command_entry->>'requested_state' <> $2 then raise exception 'command replay conflict' using errcode = '23505'; end if;
    return command_entry->'result';
  end if;
  select * into category_row from app_private.goal_categories as goal_category where goal_category.id = $1 and goal_category.user_id = current_user_id for update;
  if category_row.id is null then raise exception 'category not found' using errcode = 'P0002'; end if;
  command_history := coalesce(category_row.result_receipt->'command_history', '[]'::jsonb);
  if $2 <> category_row.state then
    select count(*) into open_execution_count from app_private.promise_executions as execution join app_private.routines as routine on routine.id = execution.routine_id and routine.user_id = current_user_id where routine.goal_category_id = $1 and execution.ended_at is null;
    if open_execution_count > 0 and $2 in ('resting', 'archived') then raise exception 'open execution blocks category state transition' using errcode = '55006'; end if;
  end if;
  update app_private.goal_categories set state = $2, command_id = $3, command_hash = $4, result_receipt = jsonb_build_object('status', 'updated', 'state', $2, 'command_history', command_history) where id = category_row.id returning * into category_row;
  response_payload := app_private.public_goal_category_json(category_row);
  update app_private.goal_categories set result_receipt = jsonb_set(result_receipt, '{command_history}', command_history || jsonb_build_array(jsonb_build_object('command_id', $3::text, 'command_hash', $4, 'command_kind', 'set_goal_category_state', 'category_id', $1::text, 'requested_state', $2, 'result', response_payload))) where id = category_row.id;
  return response_payload;
end;
$$;

revoke all on function api.create_routine(uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text, uuid, text) from public, anon;
revoke all on function api.set_goal_category_state(uuid, text, uuid, text) from public, anon;
grant execute on function api.create_routine(uuid, uuid, bigint, text, text, text, smallint, time, integer, text, text, uuid, text) to authenticated;
grant execute on function api.set_goal_category_state(uuid, text, uuid, text) to authenticated;
