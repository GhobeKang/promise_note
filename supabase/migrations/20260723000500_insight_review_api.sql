-- Owner-scoped home, records, insights, and 14-day review RPC API.

grant update (
  direction, minimum_text, normal_text, modality, unit, minimum_amount, normal_amount,
  target_seconds, timezone, frequency_per_week, trial_started_at, trial_ends_at, state,
  command_id, command_hash, result_receipt
) on app_private.routines to authenticated;

create or replace function api.get_home_snapshot()
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  with uid as (select auth.uid() as user_id),
  active_execution as (
    select app_private.public_execution_json(pe) || jsonb_build_object('routine_direction', r.direction) as payload
    from app_private.promise_executions pe
    join app_private.routines r on r.user_id = pe.user_id and r.id = pe.routine_id
    join uid on uid.user_id = pe.user_id
    where pe.ended_at is null
    order by pe.started_at desc
    limit 1
  ),
  due_reviews as (
    select coalesce(jsonb_agg(app_private.public_routine_json(r) order by r.trial_ends_at), '[]'::jsonb) as payload
    from app_private.routines r
    join uid on uid.user_id = r.user_id
    where r.state = 'active' and r.trial_ends_at <= clock_timestamp()
  ),
  routines as (
    select coalesce(jsonb_agg(app_private.public_routine_json(r) order by r.created_at desc), '[]'::jsonb) as payload
    from app_private.routines r
    join uid on uid.user_id = r.user_id
    where r.state = 'active'
  ),
  records as (
    select coalesce(jsonb_agg(record_row.payload order by record_row.started_at desc), '[]'::jsonb) as payload
    from (
      select app_private.public_execution_json(pe) as payload, pe.started_at
      from app_private.promise_executions pe
      join uid on uid.user_id = pe.user_id
      where pe.ended_at is not null
      order by pe.started_at desc
      limit 5
    ) record_row
  ),
  kept_count as (
    select count(*) as total
    from app_private.promise_executions pe
    join uid on uid.user_id = pe.user_id
    where pe.minimum_completed_at is not null
  )
  select jsonb_build_object(
    'active_execution', (select payload from active_execution),
    'due_reviews', (select payload from due_reviews),
    'routines', (select payload from routines),
    'recent_records', (select payload from records),
    'total_kept_promises', (select total from kept_count)
  );
$$;

create or replace function api.list_execution_records(record_limit integer default 20, record_offset integer default 0)
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', record_row.id,
      'routine_id', record_row.routine_id,
      'routine_direction', record_row.routine_direction,
      'started_at', record_row.started_at,
      'ended_at', record_row.ended_at,
      'minimum_completed_at', record_row.minimum_completed_at,
      'outcome', record_row.outcome,
      'context', record_row.context,
      'evidence_id', record_row.evidence_id,
      'evidence_modality', record_row.evidence_modality,
      'evidence_note', record_row.evidence_note,
      'evidence_status', record_row.evidence_status,
      'object_path', record_row.object_path
    ) order by record_row.started_at desc
  ), '[]'::jsonb)
  from (
    select pe.id, pe.routine_id, pe.started_at, pe.ended_at, pe.minimum_completed_at,
      pe.outcome, pe.context, r.direction as routine_direction, ee.id as evidence_id,
      ee.modality as evidence_modality, ee.note as evidence_note,
      ee.status as evidence_status, ee.object_path
    from app_private.promise_executions pe
    join app_private.routines r on r.user_id = pe.user_id and r.id = pe.routine_id
    left join app_private.execution_evidence ee on ee.user_id = pe.user_id and ee.execution_id = pe.id
    where pe.user_id = auth.uid() and pe.ended_at is not null
    order by pe.started_at desc
    limit least(greatest(record_limit, 1), 100)
    offset greatest(record_offset, 0)
  ) record_row;
$$;

create or replace function api.get_execution_record(execution_id uuid)
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', pe.id,
    'routine_id', pe.routine_id,
    'routine_direction', r.direction,
    'started_at', pe.started_at,
    'ended_at', pe.ended_at,
    'minimum_completed_at', pe.minimum_completed_at,
    'outcome', pe.outcome,
    'context', pe.context,
    'evidence_id', ee.id,
    'evidence_modality', ee.modality,
    'evidence_note', ee.note,
    'evidence_status', ee.status,
    'object_path', ee.object_path
  )
  from app_private.promise_executions pe
  join app_private.routines r on r.user_id = pe.user_id and r.id = pe.routine_id
  left join app_private.execution_evidence ee on ee.user_id = pe.user_id and ee.execution_id = pe.id
  where pe.user_id = auth.uid() and pe.id = get_execution_record.execution_id;
$$;

create or replace function api.get_insights_snapshot()
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  with totals as (
    select
      count(*) filter (where minimum_completed_at is not null) as total_kept,
      count(*) filter (where minimum_completed_at >= clock_timestamp() - interval '7 days') as kept_last_7_days,
      count(*) filter (where outcome = 'continued') as continued_count,
      count(*) filter (where outcome = 'spontaneous') as spontaneous_count,
      count(*) filter (where outcome = 'moved') as moved_count,
      count(*) filter (where outcome = 'returned') as returned_count
    from app_private.promise_executions
    where user_id = auth.uid()
  ),
  by_routine as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'routine_id', summary_row.routine_id,
      'routine_direction', summary_row.routine_direction,
      'kept_count', summary_row.kept_count,
      'last_kept_at', summary_row.last_kept_at
    ) order by summary_row.kept_count desc, summary_row.routine_direction), '[]'::jsonb) as payload
    from (
      select r.id as routine_id, r.direction as routine_direction,
        count(pe.id) filter (where pe.minimum_completed_at is not null) as kept_count,
        max(pe.minimum_completed_at) as last_kept_at
      from app_private.routines r
      left join app_private.promise_executions pe on pe.user_id = r.user_id and pe.routine_id = r.id
      where r.user_id = auth.uid()
      group by r.id, r.direction
    ) summary_row
  )
  select jsonb_build_object(
    'total_kept_promises', totals.total_kept,
    'kept_last_7_days', totals.kept_last_7_days,
    'continued_count', totals.continued_count,
    'spontaneous_count', totals.spontaneous_count,
    'moved_count', totals.moved_count,
    'returned_count', totals.returned_count,
    'routine_summaries', by_routine.payload
  )
  from totals, by_routine;
$$;

create or replace function api.get_review_detail(routine_id uuid)
returns jsonb
language sql
security invoker
stable
set search_path = ''
as $$
  with routine_row as (
    select r as routine_record, r.user_id, r.id, r.trial_started_at, r.trial_ends_at
    from app_private.routines r
    where r.user_id = auth.uid() and r.id = get_review_detail.routine_id
  ),
  stats as (
    select count(*) filter (where pe.minimum_completed_at is not null) as kept_count,
      count(*) filter (where pe.outcome = 'continued') as continued_count,
      count(*) filter (where pe.outcome = 'abandoned') as abandoned_count
    from app_private.promise_executions pe
    join routine_row r on r.user_id = pe.user_id and r.id = pe.routine_id
    where pe.started_at >= r.trial_started_at and pe.started_at < r.trial_ends_at
  )
  select jsonb_build_object(
    'routine', app_private.public_routine_json(routine_row.routine_record),
    'due', routine_row.trial_ends_at <= clock_timestamp(),
    'kept_count', stats.kept_count,
    'continued_count', stats.continued_count,
    'abandoned_count', stats.abandoned_count
  )
  from routine_row, stats;
$$;

create or replace function api.apply_routine_review(
  routine_id uuid,
  review_decision text,
  command_id uuid,
  command_hash text,
  new_minimum_text text default null,
  new_normal_text text default null,
  new_frequency_per_week integer default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
<<apply_routine_review_rpc>>
declare
  uid uuid := auth.uid();
  routine_row app_private.routines;
  review_row app_private.routine_reviews;
  before_snapshot jsonb;
  after_snapshot jsonb;
  next_started_at timestamptz := clock_timestamp();
begin
  if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
  if apply_routine_review_rpc.review_decision not in ('keep','reduce_minimum','change_normal','change_frequency','archive') then raise exception 'invalid_state_transition' using errcode='22023'; end if;
  if apply_routine_review_rpc.command_id is null or apply_routine_review_rpc.command_hash is null or btrim(apply_routine_review_rpc.command_hash) = '' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
  select * into review_row from app_private.routine_reviews where user_id = uid and routine_reviews.command_id = apply_routine_review_rpc.command_id;
  if review_row.id is not null then
    if review_row.command_hash <> apply_routine_review_rpc.command_hash then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return jsonb_build_object(
      'id', review_row.id,
      'routine_id', review_row.routine_id,
      'decision', review_row.decision,
      'before_snapshot', review_row.before_snapshot,
      'after_snapshot', review_row.after_snapshot,
      'created_at', review_row.created_at,
      'updated_at', review_row.updated_at
    );
  end if;
  select * into routine_row from app_private.routines where id = apply_routine_review_rpc.routine_id and user_id = uid for update;
  if routine_row.id is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
  if routine_row.trial_ends_at > clock_timestamp() then raise exception 'review_not_due' using errcode='55006'; end if;
  before_snapshot := app_private.public_routine_snapshot_json(routine_row);

  if apply_routine_review_rpc.review_decision = 'archive' then
    if exists (select 1 from app_private.promise_executions where user_id = uid and promise_executions.routine_id = apply_routine_review_rpc.routine_id and ended_at is null) then raise exception 'invalid_state_transition' using errcode='55006'; end if;
    update app_private.routines
      set state = 'archived', command_id = apply_routine_review_rpc.command_id, command_hash = apply_routine_review_rpc.command_hash
      where id = apply_routine_review_rpc.routine_id and user_id = uid returning * into routine_row;
  elsif apply_routine_review_rpc.review_decision = 'reduce_minimum' then
    if nullif(btrim(apply_routine_review_rpc.new_minimum_text), '') is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
    update app_private.routines
      set minimum_text = btrim(apply_routine_review_rpc.new_minimum_text), trial_started_at = next_started_at, trial_ends_at = next_started_at + interval '336 hours'
      where id = apply_routine_review_rpc.routine_id and user_id = uid returning * into routine_row;
  elsif apply_routine_review_rpc.review_decision = 'change_normal' then
    if nullif(btrim(apply_routine_review_rpc.new_normal_text), '') is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
    update app_private.routines
      set normal_text = btrim(apply_routine_review_rpc.new_normal_text), trial_started_at = next_started_at, trial_ends_at = next_started_at + interval '336 hours'
      where id = apply_routine_review_rpc.routine_id and user_id = uid returning * into routine_row;
  elsif apply_routine_review_rpc.review_decision = 'change_frequency' then
    if apply_routine_review_rpc.new_frequency_per_week is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
    update app_private.routines
      set frequency_per_week = apply_routine_review_rpc.new_frequency_per_week, trial_started_at = next_started_at, trial_ends_at = next_started_at + interval '336 hours'
      where id = apply_routine_review_rpc.routine_id and user_id = uid returning * into routine_row;
  end if;

  after_snapshot := app_private.public_routine_snapshot_json(routine_row);
  insert into app_private.routine_reviews(user_id, routine_id, decision, before_snapshot, after_snapshot, command_id, command_hash, result_receipt)
  values(uid, apply_routine_review_rpc.routine_id, apply_routine_review_rpc.review_decision, before_snapshot, after_snapshot, apply_routine_review_rpc.command_id, apply_routine_review_rpc.command_hash, jsonb_build_object('status','applied','decision',apply_routine_review_rpc.review_decision,'command_id',apply_routine_review_rpc.command_id::text,'command_hash',apply_routine_review_rpc.command_hash))
  returning * into review_row;
  return jsonb_build_object(
      'id', review_row.id,
      'routine_id', review_row.routine_id,
      'decision', review_row.decision,
      'before_snapshot', review_row.before_snapshot,
      'after_snapshot', review_row.after_snapshot,
      'created_at', review_row.created_at,
      'updated_at', review_row.updated_at
    );
end;
$$;

revoke all on function api.get_home_snapshot() from public, anon;
revoke all on function api.list_execution_records(integer,integer) from public, anon;
revoke all on function api.get_execution_record(uuid) from public, anon;
revoke all on function api.get_insights_snapshot() from public, anon;
revoke all on function api.get_review_detail(uuid) from public, anon;
revoke all on function api.apply_routine_review(uuid,text,uuid,text,text,text,integer) from public, anon;
grant execute on function api.get_home_snapshot() to authenticated;
grant execute on function api.list_execution_records(integer,integer) to authenticated;
grant execute on function api.get_execution_record(uuid) to authenticated;
grant execute on function api.get_insights_snapshot() to authenticated;
grant execute on function api.get_review_detail(uuid) to authenticated;
grant execute on function api.apply_routine_review(uuid,text,uuid,text,text,text,integer) to authenticated;
