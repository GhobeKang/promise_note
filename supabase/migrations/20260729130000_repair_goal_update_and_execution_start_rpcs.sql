create or replace function api.update_goal_category(category_id uuid, updated_custom_name text, updated_custom_reason text, command_id uuid, command_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  category_row app_private.goal_categories;
  command_history jsonb;
  command_entry jsonb;
  request_payload jsonb;
  response_payload jsonb;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $4 is null or $5 is null or btrim($5) = '' then raise exception 'command receipt required' using errcode = '22023'; end if;
  request_payload := jsonb_build_object('custom_name', nullif(btrim($2), ''), 'custom_reason', nullif(btrim($3), ''));
  command_entry := app_private.find_goal_category_command($4);
  if command_entry is not null then
    if command_entry->>'command_kind' <> 'update_goal_category' or command_entry->>'command_hash' <> $5 or command_entry->>'category_id' <> $1::text or command_entry->'request' <> request_payload then raise exception 'command replay conflict' using errcode = '23505'; end if;
    return command_entry->'result';
  end if;
  select * into category_row from app_private.goal_categories as goal_category where goal_category.id = $1 and goal_category.user_id = current_user_id for update;
  if category_row.id is null then raise exception 'category not found' using errcode = 'P0002'; end if;
  if category_row.custom_name is null then raise exception 'template category cannot be renamed' using errcode = '22023'; end if;
  if nullif(btrim($2), '') is null or nullif(btrim($3), '') is null then raise exception 'custom category name and reason required' using errcode = '22023'; end if;
  command_history := coalesce(category_row.result_receipt->'command_history', '[]'::jsonb);
  update app_private.goal_categories set custom_name = btrim($2), custom_reason = btrim($3), command_id = $4, command_hash = $5, result_receipt = jsonb_build_object('status', 'updated', 'command_history', command_history) where id = category_row.id returning * into category_row;
  response_payload := app_private.public_goal_category_json(category_row);
  update app_private.goal_categories set result_receipt = jsonb_set(result_receipt, '{command_history}', command_history || jsonb_build_array(jsonb_build_object('command_id', $4::text, 'command_hash', $5, 'command_kind', 'update_goal_category', 'category_id', $1::text, 'request', request_payload, 'result', response_payload))) where id = category_row.id;
  return response_payload;
end;
$$;

create or replace function api.start_execution(routine_id uuid, opportunity_id uuid default null, start_context text default null, command_id uuid default null, command_hash text default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  execution_row app_private.promise_executions;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $4 is null or $5 is null or btrim($5) = '' then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
  select * into execution_row from app_private.promise_executions as execution where execution.user_id = current_user_id and execution.command_id = $4;
  if execution_row.id is not null then
    if execution_row.command_hash <> $5 then raise exception 'idempotency_conflict' using errcode = '23505'; end if;
    return app_private.public_execution_json(execution_row);
  end if;
  if exists (select 1 from app_private.promise_executions as execution where execution.user_id = current_user_id and execution.ended_at is null) then raise exception 'active_execution_exists' using errcode = '23505'; end if;
  if not exists (select 1 from app_private.routines as routine where routine.id = $1 and routine.user_id = current_user_id and routine.state = 'active') then raise exception 'routine_not_found' using errcode = 'P0002'; end if;
  if $2 is not null and not exists (select 1 from app_private.routine_opportunities as opportunity where opportunity.id = $2 and opportunity.user_id = current_user_id and opportunity.routine_id = $1) then raise exception 'routine_not_found' using errcode = 'P0002'; end if;
  insert into app_private.promise_executions(user_id, routine_id, opportunity_id, context, command_id, command_hash, result_receipt)
  values (current_user_id, $1, $2, nullif(btrim($3), ''), $4, $5, jsonb_build_object('status', 'started', 'command_id', $4::text, 'command_hash', $5))
  returning * into execution_row;
  return app_private.public_execution_json(execution_row);
end;
$$;

revoke all on function api.update_goal_category(uuid, text, text, uuid, text) from public, anon;
revoke all on function api.start_execution(uuid, uuid, text, uuid, text) from public, anon;
grant execute on function api.update_goal_category(uuid, text, text, uuid, text) to authenticated;
grant execute on function api.start_execution(uuid, uuid, text, uuid, text) to authenticated;
