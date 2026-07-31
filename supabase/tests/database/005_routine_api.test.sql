begin;

create extension if not exists pgtap with schema extensions;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(46);

select has_view('api', 'category_templates', 'category template view exists');
select has_view('api', 'goal_categories', 'goal category view exists');
select has_view('api', 'routines', 'routine list view exists');
select has_view('api', 'routine_details', 'routine detail view exists');
select has_function('api', 'create_routine', 'create routine function exists');
select has_function('api', 'update_routine', 'update routine function exists');
select has_function('api', 'archive_routine', 'archive routine function exists');
select has_function('api', 'restore_routine', 'restore routine function exists');
select is((select coalesce('security_invoker=true' = any(c.reloptions), false) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'api' and c.relname = 'category_templates'), true, 'category template view is security invoker');
select is((select coalesce('security_invoker=true' = any(c.reloptions), false) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'api' and c.relname = 'goal_categories'), true, 'goal category view is security invoker');
select is((select coalesce('security_invoker=true' = any(c.reloptions), false) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'api' and c.relname = 'routines'), true, 'routine list view is security invoker');
select hasnt_column('api', 'goal_categories', 'user_id', 'goal category API view does not expose owner id');

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111'::uuid, 'user-a@example.test');
select test_helpers.create_test_user('22222222-2222-4222-8222-222222222222'::uuid, 'user-b@example.test');
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111'::uuid);
select api.ensure_profile('Asia/Seoul');

select is((select count(*) from api.category_templates where sort_order is not null), (select count(*) from app_private.category_templates), 'category templates expose sort order for API ordering');

create temporary table routine_source on commit drop as
with category_source as (
  select (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'goal-create')->>'id')::uuid as category_id
), action_source as (
  select id from app_private.action_templates where category_template_id = (select id from app_private.category_templates where slug = 'body-health') order by sort_order limit 1
)
select
  (routine_payload->>'id')::uuid as id,
  (routine_payload->>'goal_category_id')::uuid as goal_category_id,
  (routine_payload->>'action_template_id')::bigint as action_template_id
from (
  select api.create_routine(
    goal_category_id => category_source.category_id,
    personal_action_id => null,
    action_template_id => action_source.id,
    routine_direction => 'Walk after dinner',
    primary_opportunity_type => 'time_window',
    primary_opportunity_label => 'Evening',
    primary_weekday => 1::smallint,
    primary_local_time => '20:00'::time,
    primary_window_minutes => 30,
    command_id => 'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
    command_hash => 'routine-create'
  ) as routine_payload
  from category_source, action_source
) created_routine;

select is((select count(*) from api.goal_categories), 1::bigint, 'owner goal category view returns created category');
select ok(
  not (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'goal-create') ? 'user_id')
  and not (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'goal-create') ? 'command_id')
  and not (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'goal-create') ? 'command_hash')
  and not (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'goal-create') ? 'result_receipt'),
  'goal category command returns sanitized API payload'
);
select is((select count(*) from api.routines), 1::bigint, 'owner routine list returns created routine');
select is((select jsonb_array_length(opportunities) from api.routine_details where id = (select id from routine_source)), 1, 'detail view returns primary opportunity');
select is(
  (select (api.create_routine(
    goal_category_id => (select goal_category_id from routine_source),
    personal_action_id => null,
    action_template_id => (select action_template_id from routine_source),
    routine_direction => 'Walk after dinner',
    primary_opportunity_type => 'time_window',
    primary_opportunity_label => 'Evening',
    primary_weekday => 1::smallint,
    primary_local_time => '20:00'::time,
    primary_window_minutes => 30,
    command_id => 'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
    command_hash => 'routine-create'
  )->>'id')::uuid),
  (select id from routine_source),
  'idempotent create replay returns original routine'
);
select ok(
  exists (
    select 1
    from api.search_catalog_actions('', (select goal_category_id::text from routine_source))
  ),
  'action search accepts goal category UUID filter'
);

create temporary table routine_update on commit drop as
select api.update_routine(
  routine_id => (select id from routine_source),
  routine_direction => 'Walk before bed',
  frequency_per_week => 4,
  command_id => 'aaaaaaaa-0000-4000-8000-000000000003'::uuid,
  command_hash => 'routine-update'
)->>'direction' as direction;

select is((select direction from routine_update), 'Walk before bed', 'update changes direction');
select is((select (api.archive_routine((select id from routine_source), 'aaaaaaaa-0000-4000-8000-000000000004'::uuid, 'routine-archive')->>'state')), 'archived', 'archive changes state');
select throws_ok(
  $$select api.archive_routine((select id from routine_source), 'aaaaaaaa-0000-4000-8000-000000000004'::uuid, 'changed-routine-archive')$$,
  '23505',
  'idempotency_conflict',
  'archive rejects a changed replay for the same command id'
);
select throws_ok(
  $$select api.restore_routine((select id from routine_source), null, null)$$,
  '22023',
  'command receipt required',
  'restore requires a command receipt'
);
select is(
  (
    api.restore_routine(
      (select id from routine_source),
      'aaaaaaaa-0000-4000-8000-000000000004'::uuid,
      'routine-restore'
    )->>'state'
  ),
  'active',
  'restore permits reuse of an archive command UUID for a different command kind'
);

create temporary table routine_sunday on commit drop as
select api.create_routine(
  goal_category_id => (select goal_category_id from routine_source),
  personal_action_id => null,
  action_template_id => (select action_template_id from routine_source),
  routine_direction => 'Walk on Sunday',
  primary_opportunity_type => 'time_window',
  primary_weekday => 7::smallint,
  primary_local_time => '09:00'::time,
  primary_window_minutes => 30,
  command_id => 'aaaaaaaa-0000-4000-8000-000000000015'::uuid,
  command_hash => 'routine-weekday-seven'
) as payload;

select is(
  (
    select opportunity.weekday
    from app_private.routine_opportunities as opportunity
    where opportunity.routine_id = ((select payload from routine_sunday)->>'id')::uuid
      and opportunity.role = 'primary'
  ),
  7::smallint,
  'create stores weekday seven using the 1-7 contract'
);
select is(
  (
    select (opportunity->>'weekday')::smallint
    from api.routine_details as detail,
         jsonb_array_elements(detail.opportunities) as opportunity
    where detail.id = ((select payload from routine_sunday)->>'id')::uuid
  ),
  7::smallint,
  'routine detail reads weekday seven unchanged'
);
select throws_ok(
  $$select api.create_routine(
    goal_category_id => (select goal_category_id from routine_source),
    personal_action_id => null,
    action_template_id => (select action_template_id from routine_source),
    primary_opportunity_type => 'time_window',
    primary_weekday => 0::smallint,
    primary_local_time => '09:00'::time,
    primary_window_minutes => 30,
    command_id => 'aaaaaaaa-0000-4000-8000-000000000016'::uuid,
    command_hash => 'routine-weekday-zero'
  )$$,
  '22023',
  'invalid weekday',
  'create rejects weekday zero'
);
select is(
  (
    select count(*)
    from app_private.routines as routine
    where routine.user_id = auth.uid()
      and routine.command_id = 'aaaaaaaa-0000-4000-8000-000000000016'::uuid
  ),
  0::bigint,
  'invalid schedule rolls back the routine insert'
);
select is(
  (
    select count(*)
    from app_private.routine_opportunities as opportunity
    join app_private.routines as routine
      on routine.id = opportunity.routine_id
     and routine.user_id = opportunity.user_id
    where routine.user_id = auth.uid()
      and routine.command_id = 'aaaaaaaa-0000-4000-8000-000000000016'::uuid
  ),
  0::bigint,
  'invalid schedule persists no opportunities'
);
select throws_ok(
  $$select api.create_routine(
    goal_category_id => (select goal_category_id from routine_source),
    personal_action_id => null,
    action_template_id => (select action_template_id from routine_source),
    primary_opportunity_type => 'time_window',
    primary_weekday => 8::smallint,
    primary_local_time => '09:00'::time,
    primary_window_minutes => 30,
    command_id => 'aaaaaaaa-0000-4000-8000-000000000017'::uuid,
    command_hash => 'routine-weekday-eight'
  )$$,
  '22023',
  'invalid weekday',
  'create rejects weekday eight'
);

select throws_ok(
  $$select api.create_routine(
    goal_category_id => (select goal_category_id from routine_source),
    personal_action_id => null,
    action_template_id => (select action_template_id from routine_source),
    primary_opportunity_type => 'unsupported_opportunity_type',
    command_id => 'aaaaaaaa-0000-4000-8000-000000000018'::uuid,
    command_hash => 'routine-forced-opportunity-failure'
  )$$,
  '23514',
  null,
  'opportunity insertion failure is surfaced'
);
select is(
  (
    select count(*)
    from app_private.routines as routine
    where routine.user_id = auth.uid()
      and routine.command_id = 'aaaaaaaa-0000-4000-8000-000000000018'::uuid
  ),
  0::bigint,
  'forced opportunity failure rolls back the routine insert'
);
select is(
  (
    select count(*)
    from app_private.routine_opportunities as opportunity
    join app_private.routines as routine
      on routine.id = opportunity.routine_id
     and routine.user_id = opportunity.user_id
    where routine.user_id = auth.uid()
      and routine.command_id = 'aaaaaaaa-0000-4000-8000-000000000018'::uuid
  ),
  0::bigint,
  'forced opportunity failure persists no opportunities'
);

create temporary table routine_alternative on commit drop as
select api.create_routine(
  goal_category_id => (select goal_category_id from routine_source),
  personal_action_id => null,
  action_template_id => (select action_template_id from routine_source),
  routine_direction => 'Walk at a flexible time',
  primary_opportunity_type => 'free',
  alternative_opportunity_type => 'after_action',
  alternative_after_action => 'After lunch',
  command_id => 'aaaaaaaa-0000-4000-8000-000000000006'::uuid,
  command_hash => 'routine-create-with-alternative'
) as payload;

select is(
  (select jsonb_array_length(opportunities) from api.routine_details
   where id = ((select payload from routine_alternative)->>'id')::uuid),
  2,
  'create persists the optional alternative opportunity'
);

create temporary table routine_override on commit drop as
select api.create_routine(
  goal_category_id => (select goal_category_id from routine_source),
  personal_action_id => null,
  action_template_id => (
    select id from app_private.action_templates where slug = 'sleep-preparation'
  ),
  routine_direction => 'Wind down with a short note',
  minimum_text => 'One careful sip',
  normal_text => 'A full cup',
  frequency_per_week => 4,
  modality => 'one_line',
  command_id => 'aaaaaaaa-0000-4000-8000-000000000012'::uuid,
  command_hash => 'routine-create-overrides'
) as payload;

select is((select payload->>'minimum_text' from routine_override), 'One careful sip', 'create persists caller minimum text');
select is((select payload->>'normal_text' from routine_override), 'A full cup', 'create persists caller normal text');
select is((select (payload->>'frequency_per_week')::integer from routine_override), 4, 'create persists caller frequency');
select is(
  (
    select routine.modality
    from app_private.routines as routine
    where routine.id = ((select payload from routine_override)->>'id')::uuid
  ),
  'one_line',
  'create persists caller modality'
);

select throws_ok(
  $$select api.create_routine(
    goal_category_id => (select goal_category_id from routine_source),
    personal_action_id => null,
    action_template_id => (
      select id from app_private.action_templates where slug = 'sleep-preparation'
    ),
    frequency_per_week => 8,
    command_id => 'aaaaaaaa-0000-4000-8000-000000000013'::uuid,
    command_hash => 'routine-invalid-frequency'
  )$$,
  '22023',
  'invalid frequency',
  'create rejects out-of-range caller frequency'
);

select throws_ok(
  $$select api.create_routine(
    goal_category_id => (select goal_category_id from routine_source),
    personal_action_id => null,
    action_template_id => (
      select id from app_private.action_templates where slug = 'sleep-preparation'
    ),
    modality => 'timer',
    command_id => 'aaaaaaaa-0000-4000-8000-000000000014'::uuid,
    command_hash => 'routine-invalid-modality'
  )$$,
  '22023',
  'invalid modality',
  'create rejects measured modality without source measurements'
);

create temporary table direction_only_update on commit drop as
select trial_ends_at as before_due_at from app_private.routines
where id = (select id from routine_source);

select api.update_routine(
  routine_id => (select id from routine_source),
  routine_direction => 'Walk after breakfast',
  command_id => 'aaaaaaaa-0000-4000-8000-000000000007'::uuid,
  command_hash => 'routine-direction-only'
);

select is(
  (select trial_ends_at from app_private.routines where id = (select id from routine_source)),
  (select before_due_at from direction_only_update),
  'direction-only update does not restart the trial'
);

update app_private.routines
set trial_started_at = clock_timestamp() - interval '337 hours',
    trial_ends_at = clock_timestamp() - interval '1 hour'
where id = (select id from routine_source);

select throws_ok(
  $$select api.update_routine(
    routine_id => (select id from routine_source),
    minimum_text => 'A shorter walk',
    command_id => 'aaaaaaaa-0000-4000-8000-000000000008'::uuid,
    command_hash => 'routine-due-edit'
  )$$,
  '55006',
  'review_required',
  'behavioral edit is rejected when review is due'
);

select api.set_routine_state(
  (select id from routine_source), 'resting',
  'aaaaaaaa-0000-4000-8000-000000000009'::uuid, 'routine-rest'
);
select api.archive_routine(
  (select id from routine_source),
  'aaaaaaaa-0000-4000-8000-000000000010'::uuid, 'routine-archive-resting'
);
select is(
  (api.restore_routine(
    (select id from routine_source),
    'aaaaaaaa-0000-4000-8000-000000000011'::uuid, 'routine-restore-resting'
  )->>'state'),
  'resting',
  'restore returns a previously resting routine to resting'
);

select test_helpers.authenticate_as('22222222-2222-4222-8222-222222222222'::uuid);
select is((select count(*) from api.goal_categories), 0::bigint, 'foreign owner cannot list user A category');
select is((select count(*) from api.routines), 0::bigint, 'foreign owner cannot list user A routine');
select throws_ok(
  $$select api.archive_routine((select id from routine_source), 'bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'foreign-archive')$$,
  'P0002',
  null,
  'foreign owner cannot archive hidden routine'
);

select * from finish();

rollback;
