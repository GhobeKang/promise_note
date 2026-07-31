-- The public routine contract uses ISO-style weekdays 1 through 7. Remove the
-- legacy 0 through 6 check before converting persisted Sunday rows, otherwise
-- a deployed database containing weekday 0 cannot apply this migration.
alter table app_private.routine_opportunities
  drop constraint if exists routine_opportunities_weekday_check;

update app_private.routine_opportunities
set weekday = 7
where weekday = 0;

alter table app_private.routine_opportunities
  add constraint routine_opportunities_weekday_check
  check (weekday between 1 and 7);

create or replace function app_private.validate_routine_opportunity_weekday()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.weekday is not null and new.weekday not between 1 and 7 then
    raise exception 'invalid weekday' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists routine_opportunities_validate_weekday
  on app_private.routine_opportunities;

create trigger routine_opportunities_validate_weekday
before insert or update of weekday on app_private.routine_opportunities
for each row execute function app_private.validate_routine_opportunity_weekday();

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
  current_user_id uuid := auth.uid();
  routine_row app_private.routines;
  command_history jsonb;
  next_receipt jsonb;
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  if p_command_id is null or p_command_hash is null or btrim(p_command_hash) = '' then
    raise exception 'command receipt required' using errcode = '22023';
  end if;

  select * into routine_row
  from app_private.routines as routine
  where routine.id = p_routine_id and routine.user_id = current_user_id
  for update;
  if routine_row.id is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;

  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object(
    'command_id', p_command_id::text,
    'command_kind', 'archive_routine'
  )) then
    if not (command_history @> jsonb_build_array(jsonb_build_object(
      'command_id', p_command_id::text,
      'command_hash', p_command_hash,
      'command_kind', 'archive_routine'
    ))) then
      raise exception 'idempotency_conflict' using errcode = '23505';
    end if;
    return app_private.public_routine_json(routine_row);
  end if;

  if routine_row.state <> 'archived' and exists (
    select 1
    from app_private.promise_executions as execution
    where execution.user_id = current_user_id
      and execution.routine_id = p_routine_id
      and execution.ended_at is null
  ) then
    raise exception 'invalid_state_transition' using errcode = '55006';
  end if;

  next_receipt := jsonb_set(
    coalesce(routine_row.result_receipt, '{}'::jsonb),
    '{command_history}',
    command_history || jsonb_build_array(jsonb_build_object(
      'command_id', p_command_id::text,
      'command_hash', p_command_hash,
      'command_kind', 'archive_routine'
    )),
    true
  );
  if routine_row.state <> 'archived' then
    next_receipt := jsonb_set(next_receipt, '{archived_from_state}', to_jsonb(routine_row.state), true);
  end if;
  next_receipt := jsonb_set(next_receipt, '{status}', '"archived"'::jsonb, true);

  update app_private.routines as routine
  set state = 'archived',
      command_id = p_command_id,
      command_hash = p_command_hash,
      result_receipt = next_receipt
  where routine.id = p_routine_id and routine.user_id = current_user_id
  returning * into routine_row;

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
  current_user_id uuid := auth.uid();
  routine_row app_private.routines;
  command_history jsonb;
  next_receipt jsonb;
  restored_state text;
begin
  if current_user_id is null then
    raise exception 'authenticated user required' using errcode = '42501';
  end if;
  if p_command_id is null or p_command_hash is null or btrim(p_command_hash) = '' then
    raise exception 'command receipt required' using errcode = '22023';
  end if;

  select * into routine_row
  from app_private.routines as routine
  where routine.id = p_routine_id and routine.user_id = current_user_id
  for update;
  if routine_row.id is null then
    raise exception 'routine_not_found' using errcode = 'P0002';
  end if;

  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object(
    'command_id', p_command_id::text,
    'command_kind', 'restore_routine'
  )) then
    if not (command_history @> jsonb_build_array(jsonb_build_object(
      'command_id', p_command_id::text,
      'command_hash', p_command_hash,
      'command_kind', 'restore_routine'
    ))) then
      raise exception 'idempotency_conflict' using errcode = '23505';
    end if;
    return app_private.public_routine_json(routine_row);
  end if;

  restored_state := coalesce(routine_row.result_receipt->>'archived_from_state', 'active');
  if restored_state not in ('active', 'resting') then
    restored_state := 'active';
  end if;
  next_receipt := jsonb_set(
    coalesce(routine_row.result_receipt, '{}'::jsonb) - 'archived_from_state',
    '{command_history}',
    command_history || jsonb_build_array(jsonb_build_object(
      'command_id', p_command_id::text,
      'command_hash', p_command_hash,
      'command_kind', 'restore_routine'
    )),
    true
  );
  next_receipt := jsonb_set(next_receipt, '{status}', '"restored"'::jsonb, true);

  update app_private.routines as routine
  set state = case when routine_row.state = 'archived' then restored_state else routine_row.state end,
      command_id = p_command_id,
      command_hash = p_command_hash,
      result_receipt = next_receipt
  where routine.id = p_routine_id and routine.user_id = current_user_id
  returning * into routine_row;

  return app_private.public_routine_json(routine_row);
end;
$$;

revoke all on function app_private.validate_routine_opportunity_weekday() from public;
revoke all on function api.archive_routine(uuid, uuid, text) from public, anon;
revoke all on function api.restore_routine(uuid, uuid, text) from public, anon;
grant execute on function api.archive_routine(uuid, uuid, text) to authenticated;
grant execute on function api.restore_routine(uuid, uuid, text) to authenticated;
