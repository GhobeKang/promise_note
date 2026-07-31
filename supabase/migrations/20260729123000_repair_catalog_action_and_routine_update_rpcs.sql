drop function if exists api.create_routine(uuid, bigint, text, text, text, integer, time, integer, text, text, uuid, text);

create or replace function api.create_personal_action(
  category_id uuid,
  action_name text,
  minimum_text text,
  normal_text text,
  action_modality text,
  command_id uuid,
  command_hash text,
  action_frequency_per_week integer default 3,
  action_unit text default null,
  action_minimum_amount numeric default null,
  action_normal_amount numeric default null,
  action_target_seconds integer default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  existing_action app_private.personal_actions;
  created_action app_private.personal_actions;
  normalized_name text := app_private.normalize_catalog_text($2);
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $6 is null or $7 is null or btrim($7) = '' then raise exception 'command receipt required' using errcode = '22023'; end if;
  select * into existing_action from app_private.personal_actions as action where action.user_id = current_user_id and action.command_id = $6;
  if existing_action.id is not null then
    if existing_action.command_hash <> $7 then raise exception 'command replay conflict' using errcode = '23505'; end if;
    return app_private.public_personal_action_json(existing_action);
  end if;
  if not exists (select 1 from app_private.goal_categories as goal_category where goal_category.id = $1 and goal_category.user_id = current_user_id and goal_category.state <> 'archived') then raise exception 'category not found' using errcode = 'P0002'; end if;
  select * into existing_action from app_private.personal_actions as action where action.user_id = current_user_id and action.goal_category_id = $1 and action.search_name_norm = normalized_name order by action.created_at limit 1;
  if existing_action.id is not null then
    if existing_action.minimum_text <> btrim($3) or existing_action.normal_text <> btrim($4) or existing_action.modality <> $5 or existing_action.frequency_per_week <> $8 or existing_action.unit is distinct from $9 or existing_action.minimum_amount is distinct from $10 or existing_action.normal_amount is distinct from $11 or existing_action.target_seconds is distinct from $12 then raise exception 'duplicate personal action conflicts' using errcode = '23505'; end if;
    return app_private.public_personal_action_json(existing_action);
  end if;
  insert into app_private.personal_actions(user_id, goal_category_id, name, minimum_text, normal_text, modality, frequency_per_week, unit, minimum_amount, normal_amount, target_seconds, command_id, command_hash, result_receipt)
  values (current_user_id, $1, btrim($2), btrim($3), btrim($4), $5, $8, $9, $10, $11, $12, $6, $7, jsonb_build_object('status', 'created', 'command_id', $6::text, 'command_hash', $7))
  returning * into created_action;
  return app_private.public_personal_action_json(created_action);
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
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $6 is null or $7 is null or btrim($7) = '' then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
  select * into routine_row from app_private.routines as routine where routine.id = $1 and routine.user_id = current_user_id for update;
  if routine_row.id is null then raise exception 'routine_not_found' using errcode = 'P0002'; end if;
  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object('command_id', $6::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', $6::text, 'command_hash', $7))) then raise exception 'idempotency_conflict' using errcode = '23505'; end if;
    return app_private.public_routine_json(routine_row);
  end if;
  update app_private.routines as routine
     set direction = coalesce(nullif(btrim($2), ''), routine.direction),
         minimum_text = coalesce(nullif(btrim($3), ''), routine.minimum_text),
         normal_text = coalesce(nullif(btrim($4), ''), routine.normal_text),
         frequency_per_week = coalesce($5, routine.frequency_per_week),
         command_id = $6,
         command_hash = $7,
         result_receipt = jsonb_build_object('status', 'updated', 'command_id', $6::text, 'command_hash', $7, 'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', $6::text, 'command_hash', $7)))
   where routine.id = $1 and routine.user_id = current_user_id
  returning * into routine_row;
  return app_private.public_routine_json(routine_row);
end;
$$;

revoke all on function api.create_personal_action(uuid, text, text, text, text, uuid, text, integer, text, numeric, numeric, integer) from public, anon;
revoke all on function api.update_routine(uuid, text, text, text, integer, uuid, text) from public, anon;
grant execute on function api.create_personal_action(uuid, text, text, text, text, uuid, text, integer, text, numeric, numeric, integer) to authenticated;
grant execute on function api.update_routine(uuid, text, text, text, integer, uuid, text) to authenticated;
