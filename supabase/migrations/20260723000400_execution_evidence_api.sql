-- Owner-scoped routine, execution, and evidence RPC API.

alter table app_private.promise_executions
  drop constraint if exists promise_executions_outcome_check;

alter table app_private.promise_executions
  add constraint promise_executions_outcome_check
  check (outcome is null or outcome in ('small','continued','spontaneous','returned','moved','abandoned'));

alter table app_private.execution_evidence
  add column if not exists timer_seconds integer check (timer_seconds is null or timer_seconds between 1 and 86400),
  add column if not exists number_value numeric check (number_value is null or number_value >= 0),
  add column if not exists unit text check (unit is null or (btrim(unit) <> '' and char_length(unit) <= 40)),
  add column if not exists confirmed boolean;

grant update (
  direction, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount,
  target_seconds, timezone, frequency_per_week, trial_started_at, trial_ends_at, state,
  command_id, command_hash, result_receipt
) on app_private.routines to authenticated;
grant update (
  ended_at, minimum_completed_at, outcome, context, command_id, command_hash,
  result_receipt
) on app_private.promise_executions to authenticated;
grant insert (timer_seconds, number_value, unit, confirmed) on app_private.execution_evidence to authenticated;
grant update (
  modality, note, status, object_path, captured_at, timer_seconds, number_value, unit, confirmed,
  command_id, command_hash, result_receipt
) on app_private.execution_evidence to authenticated;

create unique index if not exists routines_command_uidx
  on app_private.routines(user_id, command_id);
create unique index if not exists promise_executions_command_uidx
  on app_private.promise_executions(user_id, command_id);
create unique index if not exists execution_evidence_command_uidx
  on app_private.execution_evidence(user_id, command_id);

create or replace function app_private.public_routine_json(routine_record app_private.routines)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (routine_record).id,
    'goal_category_id', (routine_record).goal_category_id,
    'personal_action_id', (routine_record).personal_action_id,
    'action_template_id', (routine_record).action_template_id,
    'direction', (routine_record).direction,
    'minimum_text', (routine_record).minimum_text,
    'normal_text', (routine_record).normal_text,
    'modality', (routine_record).modality,
    'unit', (routine_record).unit,
    'minimum_amount', (routine_record).minimum_amount,
    'normal_amount', (routine_record).normal_amount,
    'target_seconds', (routine_record).target_seconds,
    'timezone', (routine_record).timezone,
    'frequency_per_week', (routine_record).frequency_per_week,
    'trial_started_at', (routine_record).trial_started_at,
    'trial_ends_at', (routine_record).trial_ends_at,
    'state', (routine_record).state,
    'created_at', (routine_record).created_at,
    'updated_at', (routine_record).updated_at
  );
$$;

create or replace function app_private.public_execution_json(execution_record app_private.promise_executions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (execution_record).id,
    'routine_id', (execution_record).routine_id,
    'opportunity_id', (execution_record).opportunity_id,
    'started_at', (execution_record).started_at,
    'ended_at', (execution_record).ended_at,
    'minimum_completed_at', (execution_record).minimum_completed_at,
    'outcome', (execution_record).outcome,
    'context', (execution_record).context,
    'created_at', (execution_record).created_at,
    'updated_at', (execution_record).updated_at
  );
$$;

create or replace function app_private.public_evidence_json(evidence_record app_private.execution_evidence)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (evidence_record).id,
    'execution_id', (evidence_record).execution_id,
    'modality', (evidence_record).modality,
    'note', (evidence_record).note,
    'status', (evidence_record).status,
    'object_path', (evidence_record).object_path,
    'timer_seconds', (evidence_record).timer_seconds,
    'number_value', (evidence_record).number_value,
    'unit', (evidence_record).unit,
    'confirmed', (evidence_record).confirmed,
    'captured_at', (evidence_record).captured_at,
    'created_at', (evidence_record).created_at,
    'updated_at', (evidence_record).updated_at
  );
$$;

create or replace function app_private.public_routine_snapshot_json(routine_record app_private.routines)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'direction', (routine_record).direction,
    'minimum_text', (routine_record).minimum_text,
    'normal_text', (routine_record).normal_text,
    'modality', (routine_record).modality,
    'unit', (routine_record).unit,
    'minimum_amount', (routine_record).minimum_amount,
    'normal_amount', (routine_record).normal_amount,
    'target_seconds', (routine_record).target_seconds,
    'timezone', (routine_record).timezone,
    'frequency_per_week', (routine_record).frequency_per_week,
    'trial_started_at', (routine_record).trial_started_at,
    'trial_ends_at', (routine_record).trial_ends_at,
    'state', (routine_record).state
  );
$$;

revoke all on function app_private.public_routine_json(app_private.routines) from public, anon;
revoke all on function app_private.public_execution_json(app_private.promise_executions) from public, anon;
revoke all on function app_private.public_evidence_json(app_private.execution_evidence) from public, anon;
revoke all on function app_private.public_routine_snapshot_json(app_private.routines) from public, anon;
grant execute on function app_private.public_routine_json(app_private.routines) to authenticated;
grant execute on function app_private.public_execution_json(app_private.promise_executions) to authenticated;
grant execute on function app_private.public_evidence_json(app_private.execution_evidence) to authenticated;
grant execute on function app_private.public_routine_snapshot_json(app_private.routines) to authenticated;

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
<<create_routine_rpc>>
declare
  uid uuid := auth.uid();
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
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into routine_row from app_private.routines where user_id = uid and routines.command_id = create_routine_rpc.command_id;
  if routine_row.id is not null then
    if routine_row.command_hash <> create_routine_rpc.command_hash then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_routine_json(routine_row);
  end if;
  if (personal_action_id is null) = (action_template_id is null) then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  select * into category_row from app_private.goal_categories where id = goal_category_id and user_id = uid and state <> 'archived';
  if category_row.id is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
  select timezone into profile_timezone from app_private.profiles where user_id = uid;
  profile_timezone := coalesce(profile_timezone, 'Asia/Seoul');

  if personal_action_id is not null then
    select name, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount, target_seconds, frequency_per_week
      into source_name, source_minimum_text, source_normal_text, source_modality, source_unit, source_minimum_amount, source_normal_amount, source_target_seconds, source_frequency_per_week
      from app_private.personal_actions
      where id = personal_action_id and user_id = uid and personal_actions.goal_category_id = create_routine_rpc.goal_category_id;
    if source_name is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
  else
    select at.name, at.minimum_text, at.normal_text, at.modality, at.unit, at.minimum_amount, at.normal_amount, at.target_seconds, at.frequency_per_week
      into source_name, source_minimum_text, source_normal_text, source_modality, source_unit, source_minimum_amount, source_normal_amount, source_target_seconds, source_frequency_per_week
      from app_private.action_templates at
      where at.id = action_template_id
        and category_row.category_template_id is not null
        and at.category_template_id = category_row.category_template_id;
    if source_name is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
  end if;

  insert into app_private.routines(
    user_id, goal_category_id, personal_action_id, action_template_id, direction,
    minimum_text, normal_text, modality, unit, minimum_amount, normal_amount,
    target_seconds, timezone, frequency_per_week, trial_started_at, trial_ends_at,
    command_id, command_hash, result_receipt
  )
  values(
    uid, goal_category_id, personal_action_id, action_template_id,
    coalesce(nullif(btrim(routine_direction), ''), source_name),
    source_minimum_text, source_normal_text, source_modality, source_unit,
    source_minimum_amount, source_normal_amount, source_target_seconds,
    profile_timezone, source_frequency_per_week, clock_timestamp(),
    clock_timestamp() + interval '336 hours', command_id, command_hash,
    jsonb_build_object('status','created','command_id',command_id::text,'command_hash',command_hash)
  )
  returning * into routine_row;

  insert into app_private.routine_opportunities(
    user_id, routine_id, role, type, label, weekday, local_time, window_minutes,
    after_action, context
  )
  values(
    uid, routine_row.id, 'primary', primary_opportunity_type,
    nullif(btrim(primary_opportunity_label), ''), primary_weekday, primary_local_time,
    primary_window_minutes, nullif(btrim(primary_after_action), ''),
    nullif(btrim(primary_context), '')
  );

  return app_private.public_routine_json(routine_row);
end;
$$;

drop function if exists api.create_routine(uuid, bigint, text, text, text, smallint, time, integer, text, text, uuid, text);
create or replace function api.create_routine(
  goal_category_id uuid,
  action_template_id bigint,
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
language sql
security invoker
set search_path = ''
as $$
  select api.create_routine(
    goal_category_id,
    null,
    action_template_id,
    routine_direction,
    primary_opportunity_type,
    primary_opportunity_label,
    primary_weekday,
    primary_local_time,
    primary_window_minutes,
    primary_after_action,
    primary_context,
    command_id,
    command_hash
  );
$$;

create or replace function api.list_routines()
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(app_private.public_routine_json(r) order by r.created_at desc), '[]'::jsonb)
  from app_private.routines r
  where r.user_id = auth.uid();
$$;

create or replace function api.get_routine(routine_id uuid)
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  select app_private.public_routine_json(r)
  from app_private.routines r
  where r.user_id = auth.uid() and r.id = get_routine.routine_id;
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
<<update_routine_rpc>>
declare
  uid uuid := auth.uid();
  routine_row app_private.routines;
  command_history jsonb;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into routine_row from app_private.routines where id = routine_id and user_id = uid for update;
  if routine_row.id is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_routine_json(routine_row);
  end if;
  update app_private.routines
    set direction = coalesce(nullif(btrim(routine_direction), ''), direction),
        minimum_text = coalesce(nullif(btrim(minimum_text), ''), app_private.routines.minimum_text),
        normal_text = coalesce(nullif(btrim(normal_text), ''), app_private.routines.normal_text),
        frequency_per_week = coalesce(update_routine_rpc.frequency_per_week, app_private.routines.frequency_per_week),
        command_id = update_routine_rpc.command_id,
        command_hash = update_routine_rpc.command_hash,
        result_receipt = jsonb_build_object(
          'status','updated','command_id',update_routine_rpc.command_id::text,'command_hash',update_routine_rpc.command_hash,
          'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', update_routine_rpc.command_id::text, 'command_hash', update_routine_rpc.command_hash))
        )
    where id = routine_id and user_id = uid
    returning * into routine_row;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.set_routine_state(
  routine_id uuid,
  requested_state text,
  command_id uuid,
  command_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<set_routine_state_rpc>>
declare
  uid uuid := auth.uid();
  routine_row app_private.routines;
  open_count bigint;
  command_history jsonb;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if requested_state not in ('active','resting','archived') then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  select * into routine_row from app_private.routines where id = routine_id and user_id = uid for update;
  if routine_row.id is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
  command_history := coalesce(routine_row.result_receipt->'command_history', '[]'::jsonb);
  if command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_routine_json(routine_row);
  end if;
  if requested_state in ('resting','archived') then
    select count(*) into open_count from app_private.promise_executions where user_id = uid and promise_executions.routine_id = set_routine_state.routine_id and ended_at is null;
    if open_count > 0 then raise exception 'invalid_state_transition' using errcode='55006'; end if;
  end if;
  update app_private.routines
    set state = requested_state, command_id = set_routine_state.command_id,
        command_hash = set_routine_state.command_hash,
        result_receipt = jsonb_build_object(
          'status','updated','state',requested_state,'command_id',command_id::text,
          'command_hash',command_hash,'command_history',
          command_history || jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))
        )
    where id = routine_id and user_id = uid
    returning * into routine_row;
  return app_private.public_routine_json(routine_row);
end;
$$;

create or replace function api.start_execution(
  routine_id uuid,
  opportunity_id uuid default null,
  start_context text default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<start_execution_rpc>>
declare
  uid uuid := auth.uid();
  execution_row app_private.promise_executions;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into execution_row from app_private.promise_executions where user_id = uid and promise_executions.command_id = start_execution_rpc.command_id;
  if execution_row.id is not null then
    if execution_row.command_hash <> start_execution_rpc.command_hash then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_execution_json(execution_row);
  end if;
  if exists (select 1 from app_private.promise_executions where user_id = uid and ended_at is null) then raise exception 'active_execution_exists' using errcode='23505'; end if;
  if not exists (select 1 from app_private.routines where id = routine_id and user_id = uid and state = 'active') then raise exception 'routine_not_found' using errcode='P0002'; end if;
  if opportunity_id is not null and not exists (select 1 from app_private.routine_opportunities where id = opportunity_id and user_id = uid and routine_opportunities.routine_id = start_execution_rpc.routine_id) then raise exception 'routine_not_found' using errcode='P0002'; end if;
  insert into app_private.promise_executions(user_id, routine_id, opportunity_id, context, command_id, command_hash, result_receipt)
  values(uid, routine_id, opportunity_id, nullif(btrim(start_context), ''), start_execution_rpc.command_id, start_execution_rpc.command_hash, jsonb_build_object('status','started','command_id',start_execution_rpc.command_id::text,'command_hash',start_execution_rpc.command_hash))
  returning * into execution_row;
  return app_private.public_execution_json(execution_row);
end;
$$;

create or replace function api.complete_execution_minimum(
  execution_id uuid,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<complete_execution_minimum_rpc>>
declare
  uid uuid := auth.uid();
  execution_row app_private.promise_executions;
  command_history jsonb;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is not null and (command_hash is null or btrim(command_hash) = '') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into execution_row from app_private.promise_executions where id = execution_id and user_id = uid for update;
  if execution_row.id is null then raise exception 'execution_not_found' using errcode='P0002'; end if;
  command_history := coalesce(execution_row.result_receipt->'command_history', '[]'::jsonb);
  if command_id is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_execution_json(execution_row);
  end if;
  if execution_row.ended_at is not null and execution_row.minimum_completed_at is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  update app_private.promise_executions
    set minimum_completed_at = coalesce(minimum_completed_at, clock_timestamp()),
        command_id = coalesce(complete_execution_minimum_rpc.command_id, app_private.promise_executions.command_id),
        command_hash = coalesce(complete_execution_minimum_rpc.command_hash, app_private.promise_executions.command_hash),
        result_receipt = case
          when complete_execution_minimum_rpc.command_id is null then result_receipt
          else jsonb_build_object(
            'status','minimum_completed',
            'command_id',complete_execution_minimum_rpc.command_id::text,
            'command_hash',complete_execution_minimum_rpc.command_hash,
            'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', complete_execution_minimum_rpc.command_id::text, 'command_hash', complete_execution_minimum_rpc.command_hash))
          )
        end
    where id = execution_id and user_id = uid
    returning * into execution_row;
  return app_private.public_execution_json(execution_row);
end;
$$;
create or replace function api.finish_execution(
  execution_id uuid,
  execution_outcome text,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<finish_execution_rpc>>
declare
  uid uuid := auth.uid();
  execution_row app_private.promise_executions;
  command_history jsonb;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if execution_outcome not in ('small','continued','spontaneous','returned','moved') then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  if command_id is not null and (command_hash is null or btrim(command_hash) = '') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into execution_row from app_private.promise_executions where id = execution_id and user_id = uid for update;
  if execution_row.id is null then raise exception 'execution_not_found' using errcode='P0002'; end if;
  command_history := coalesce(execution_row.result_receipt->'command_history', '[]'::jsonb);
  if command_id is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_execution_json(execution_row);
  end if;
  if execution_row.ended_at is not null then
    if execution_row.outcome = execution_outcome then return app_private.public_execution_json(execution_row); end if;
    raise exception 'invalid_state_transition' using errcode='22023';
  end if;
  if execution_row.minimum_completed_at is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  update app_private.promise_executions
    set ended_at = clock_timestamp(), outcome = execution_outcome,
        command_id = coalesce(finish_execution_rpc.command_id, app_private.promise_executions.command_id),
        command_hash = coalesce(finish_execution_rpc.command_hash, app_private.promise_executions.command_hash),
        result_receipt = case
          when finish_execution_rpc.command_id is null then result_receipt
          else jsonb_build_object(
            'status','finished',
            'outcome',execution_outcome,
            'command_id',finish_execution_rpc.command_id::text,
            'command_hash',finish_execution_rpc.command_hash,
            'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', finish_execution_rpc.command_id::text, 'command_hash', finish_execution_rpc.command_hash))
          )
        end
    where id = execution_id and user_id = uid
    returning * into execution_row;
  return app_private.public_execution_json(execution_row);
end;
$$;
create or replace function api.abandon_execution(
  execution_id uuid,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<abandon_execution_rpc>>
declare
  uid uuid := auth.uid();
  execution_row app_private.promise_executions;
  command_history jsonb;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is not null and (command_hash is null or btrim(command_hash) = '') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into execution_row from app_private.promise_executions where id = execution_id and user_id = uid for update;
  if execution_row.id is null then raise exception 'execution_not_found' using errcode='P0002'; end if;
  command_history := coalesce(execution_row.result_receipt->'command_history', '[]'::jsonb);
  if command_id is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_execution_json(execution_row);
  end if;
  if execution_row.ended_at is not null then
    if execution_row.outcome = 'abandoned' then return app_private.public_execution_json(execution_row); end if;
    raise exception 'invalid_state_transition' using errcode='22023';
  end if;
  if execution_row.minimum_completed_at is not null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  update app_private.promise_executions
    set ended_at = clock_timestamp(), outcome = 'abandoned',
        command_id = coalesce(abandon_execution_rpc.command_id, app_private.promise_executions.command_id),
        command_hash = coalesce(abandon_execution_rpc.command_hash, app_private.promise_executions.command_hash),
        result_receipt = case
          when abandon_execution_rpc.command_id is null then result_receipt
          else jsonb_build_object(
            'status','abandoned',
            'command_id',abandon_execution_rpc.command_id::text,
            'command_hash',abandon_execution_rpc.command_hash,
            'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', abandon_execution_rpc.command_id::text, 'command_hash', abandon_execution_rpc.command_hash))
          )
        end
    where id = execution_id and user_id = uid
    returning * into execution_row;
  return app_private.public_execution_json(execution_row);
end;
$$;
create or replace function api.record_execution_evidence(
  execution_id uuid,
  evidence_modality text,
  evidence_note text default null,
  timer_seconds integer default null,
  number_value numeric default null,
  evidence_unit text default null,
  confirmed boolean default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<record_execution_evidence_rpc>>
declare
  uid uuid := auth.uid();
  evidence_row app_private.execution_evidence;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  if evidence_modality = 'photo' then raise exception 'photo_requires_reservation' using errcode='22023'; end if;
  if evidence_modality = 'one_line' and nullif(btrim(evidence_note), '') is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  if evidence_modality = 'timer' and timer_seconds is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  if evidence_modality = 'number' and (number_value is null or nullif(btrim(evidence_unit), '') is null) then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  if evidence_modality = 'simple_confirm' and confirmed is distinct from true then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  select * into evidence_row from app_private.execution_evidence where user_id = uid and execution_evidence.command_id = record_execution_evidence_rpc.command_id;
  if evidence_row.id is not null then
    if evidence_row.command_hash <> record_execution_evidence_rpc.command_hash then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_evidence_json(evidence_row);
  end if;
  if exists (select 1 from app_private.execution_evidence where user_id = uid and execution_evidence.execution_id = record_execution_evidence_rpc.execution_id) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
  if not exists (select 1 from app_private.promise_executions where id = execution_id and user_id = uid) then raise exception 'execution_not_found' using errcode='P0002'; end if;
  insert into app_private.execution_evidence(
    user_id, execution_id, modality, note, status, captured_at,
    timer_seconds, number_value, unit, confirmed, command_id, command_hash, result_receipt
  )
  values(
    uid, execution_id, evidence_modality, nullif(btrim(evidence_note), ''), 'captured', clock_timestamp(),
    timer_seconds, number_value, nullif(btrim(evidence_unit), ''), confirmed, command_id, command_hash,
    jsonb_build_object('status','captured','command_id',command_id::text,'command_hash',command_hash)
  )
  returning * into evidence_row;
  return app_private.public_evidence_json(evidence_row);
end;
$$;

create or replace function api.reserve_photo_evidence(
  execution_id uuid,
  evidence_note text default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<reserve_photo_evidence_rpc>>
declare
  uid uuid := auth.uid();
  evidence_row app_private.execution_evidence;
  evidence_id uuid := extensions.gen_random_uuid();
  reserved_path text := uid::text || '/' || execution_id::text || '/' || evidence_id::text || '.jpg';
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is null or command_hash is null or btrim(command_hash) = '' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into evidence_row from app_private.execution_evidence where user_id = uid and execution_evidence.command_id = reserve_photo_evidence_rpc.command_id;
  if evidence_row.id is not null then
    if evidence_row.command_hash <> reserve_photo_evidence_rpc.command_hash then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_evidence_json(evidence_row);
  end if;
  if exists (select 1 from app_private.execution_evidence where user_id = uid and execution_evidence.execution_id = reserve_photo_evidence_rpc.execution_id) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
  if not exists (select 1 from app_private.promise_executions where id = execution_id and user_id = uid) then raise exception 'execution_not_found' using errcode='P0002'; end if;
  insert into app_private.execution_evidence(id, user_id, execution_id, modality, note, status, object_path, command_id, command_hash, result_receipt)
  values(evidence_id, uid, execution_id, 'photo', nullif(btrim(evidence_note), ''), 'pending_upload', reserved_path, command_id, command_hash, jsonb_build_object('status','pending_upload','object_path',reserved_path,'command_id',command_id::text,'command_hash',command_hash))
  returning * into evidence_row;
  return app_private.public_evidence_json(evidence_row);
end;
$$;

create or replace function api.link_photo_evidence(
  evidence_id uuid,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<link_photo_evidence_rpc>>
declare
  uid uuid := auth.uid();
  evidence_row app_private.execution_evidence;
  command_history jsonb;
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if command_id is not null and (command_hash is null or btrim(command_hash) = '') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into evidence_row from app_private.execution_evidence where id = evidence_id and user_id = uid for update;
  if evidence_row.id is null then raise exception 'evidence_not_found' using errcode='P0002'; end if;
  command_history := coalesce(evidence_row.result_receipt->'command_history', '[]'::jsonb);
  if command_id is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text)) then
    if not (command_history @> jsonb_build_array(jsonb_build_object('command_id', command_id::text, 'command_hash', command_hash))) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return app_private.public_evidence_json(evidence_row);
  end if;
  if evidence_row.status = 'linked' then return app_private.public_evidence_json(evidence_row); end if;
  if evidence_row.modality <> 'photo' or evidence_row.status <> 'pending_upload' then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  if not exists (
    select 1
    from storage.objects so
    where so.bucket_id = 'promise-evidence'
      and so.name = evidence_row.object_path
      and so.owner_id = uid::text
  ) then
    raise exception 'photo_object_not_found' using errcode='P0002';
  end if;
  update app_private.execution_evidence
    set status = 'linked',
        captured_at = coalesce(captured_at, clock_timestamp()),
        command_id = coalesce(link_photo_evidence_rpc.command_id, app_private.execution_evidence.command_id),
        command_hash = coalesce(link_photo_evidence_rpc.command_hash, app_private.execution_evidence.command_hash),
        result_receipt = case
          when link_photo_evidence_rpc.command_id is null then result_receipt
          else jsonb_build_object(
            'status','linked',
            'command_id',link_photo_evidence_rpc.command_id::text,
            'command_hash',link_photo_evidence_rpc.command_hash,
            'command_history', command_history || jsonb_build_array(jsonb_build_object('command_id', link_photo_evidence_rpc.command_id::text, 'command_hash', link_photo_evidence_rpc.command_hash))
          )
        end
    where id = evidence_id and user_id = uid
    returning * into evidence_row;
  return app_private.public_evidence_json(evidence_row);
end;
$$;


create or replace function api.get_execution_detail(execution_id uuid)
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  select app_private.public_execution_json(pe) || jsonb_build_object(
    'evidence',
    coalesce(
      (
        select jsonb_agg(app_private.public_evidence_json(ee) order by ee.created_at)
        from app_private.execution_evidence ee
        where ee.user_id = pe.user_id and ee.execution_id = pe.id
      ),
      '[]'::jsonb
    )
  )
  from app_private.promise_executions pe
  where pe.user_id = auth.uid() and pe.id = get_execution_detail.execution_id;
$$;

revoke all on function api.create_routine(uuid,uuid,bigint,text,text,text,smallint,time,integer,text,text,uuid,text) from public, anon;
revoke all on function api.create_routine(uuid,bigint,text,text,text,smallint,time,integer,text,text,uuid,text) from public, anon;
revoke all on function api.list_routines() from public, anon;
revoke all on function api.get_routine(uuid) from public, anon;
revoke all on function api.update_routine(uuid,text,text,text,integer,uuid,text) from public, anon;
revoke all on function api.set_routine_state(uuid,text,uuid,text) from public, anon;
revoke all on function api.start_execution(uuid,uuid,text,uuid,text) from public, anon;
revoke all on function api.complete_execution_minimum(uuid,uuid,text) from public, anon;
revoke all on function api.finish_execution(uuid,text,uuid,text) from public, anon;
revoke all on function api.abandon_execution(uuid,uuid,text) from public, anon;
revoke all on function api.record_execution_evidence(uuid,text,text,integer,numeric,text,boolean,uuid,text) from public, anon;
revoke all on function api.reserve_photo_evidence(uuid,text,uuid,text) from public, anon;
revoke all on function api.link_photo_evidence(uuid,uuid,text) from public, anon;
revoke all on function api.get_execution_detail(uuid) from public, anon;
grant execute on function api.create_routine(uuid,uuid,bigint,text,text,text,smallint,time,integer,text,text,uuid,text) to authenticated;
grant execute on function api.create_routine(uuid,bigint,text,text,text,smallint,time,integer,text,text,uuid,text) to authenticated;
grant execute on function api.list_routines() to authenticated;
grant execute on function api.get_routine(uuid) to authenticated;
grant execute on function api.update_routine(uuid,text,text,text,integer,uuid,text) to authenticated;
grant execute on function api.set_routine_state(uuid,text,uuid,text) to authenticated;
grant execute on function api.start_execution(uuid,uuid,text,uuid,text) to authenticated;
grant execute on function api.complete_execution_minimum(uuid,uuid,text) to authenticated;
grant execute on function api.finish_execution(uuid,text,uuid,text) to authenticated;
grant execute on function api.abandon_execution(uuid,uuid,text) to authenticated;
grant execute on function api.record_execution_evidence(uuid,text,text,integer,numeric,text,boolean,uuid,text) to authenticated;
grant execute on function api.reserve_photo_evidence(uuid,text,uuid,text) to authenticated;
grant execute on function api.link_photo_evidence(uuid,uuid,text) to authenticated;
grant execute on function api.get_execution_detail(uuid) to authenticated;
