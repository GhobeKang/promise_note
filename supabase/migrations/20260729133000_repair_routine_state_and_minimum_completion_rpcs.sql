create or replace function api.set_routine_state(routine_id uuid, requested_state text, command_id uuid, command_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  routine_row app_private.routines;
  open_execution_count bigint;
  command_history jsonb;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $2 not in ('active', 'resting', 'archived') then raise exception 'invalid_state_transition' using errcode = '22023'; end if;
  select * into routine_row from app_private.routines as routine where routine.id = $1 and routine.user_id = current_user_id for update;
  if routine_row.id is null then raise exception 'routine_not_found' using errcode = 'P0002'; end if;
  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object('command_id', $3::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', $3::text, 'command_hash', $4))) then raise exception 'idempotency_conflict' using errcode = '23505'; end if;
    return app_private.public_routine_json(routine_row);
  end if;
  if $2 in ('resting', 'archived') then
    select count(*) into open_execution_count from app_private.promise_executions as execution where execution.user_id = current_user_id and execution.routine_id = $1 and execution.ended_at is null;
    if open_execution_count > 0 then raise exception 'invalid_state_transition' using errcode = '55006'; end if;
  end if;
  update app_private.routines as routine
     set state = $2, command_id = $3, command_hash = $4,
         result_receipt = jsonb_build_object('status', 'updated', 'state', $2, 'command_id', $3::text, 'command_hash', $4, 'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', $3::text, 'command_hash', $4)))
   where routine.id = $1 and routine.user_id = current_user_id
  returning * into routine_row;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.complete_execution_minimum(execution_id uuid, command_id uuid default null, command_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  execution_row app_private.promise_executions;
  command_history jsonb;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $2 is not null and ($3 is null or btrim($3) = '') then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
  select * into execution_row from app_private.promise_executions as execution where execution.id = $1 and execution.user_id = current_user_id for update;
  if execution_row.id is null then raise exception 'execution_not_found' using errcode = 'P0002'; end if;
  command_history := coalesce(execution_row.result_receipt->'command_history', '[]'::jsonb);
  if $2 is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id', $2::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', $2::text, 'command_hash', $3))) then raise exception 'idempotency_conflict' using errcode = '23505'; end if;
    return app_private.public_execution_json(execution_row);
  end if;
  if execution_row.ended_at is not null and execution_row.minimum_completed_at is null then raise exception 'invalid_state_transition' using errcode = '22023'; end if;
  update app_private.promise_executions as execution
     set minimum_completed_at = coalesce(execution.minimum_completed_at, clock_timestamp()),
         command_id = coalesce($2, execution.command_id),
         command_hash = coalesce($3, execution.command_hash),
         result_receipt = case when $2 is null then execution.result_receipt else jsonb_build_object('status', 'minimum_completed', 'command_id', $2::text, 'command_hash', $3, 'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', $2::text, 'command_hash', $3))) end
   where execution.id = $1 and execution.user_id = current_user_id
  returning * into execution_row;
  return app_private.public_execution_json(execution_row);
end;
$$;

revoke all on function api.set_routine_state(uuid, text, uuid, text) from public, anon;
revoke all on function api.complete_execution_minimum(uuid, uuid, text) from public, anon;
grant execute on function api.set_routine_state(uuid, text, uuid, text) to authenticated;
grant execute on function api.complete_execution_minimum(uuid, uuid, text) to authenticated;
