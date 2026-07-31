begin;

create extension if not exists pgtap with schema extensions;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(20);

select has_function('api', 'get_home_snapshot', 'home snapshot function exists');
select has_function('api', 'list_execution_records', 'record list function exists');
select has_function('api', 'get_execution_record', 'record detail function exists');
select has_function('api', 'get_insights_snapshot', 'insights function exists');
select has_function('api', 'get_review_detail', 'review detail function exists');
select has_function('api', 'apply_routine_review', 'review apply function exists');

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111'::uuid, 'user-a@example.test');
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111'::uuid);
select api.ensure_profile('Asia/Seoul');

select (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, '90000000-0000-4000-8000-000000000001'::uuid, 'category-a')->>'id')::uuid as id \gset category_

create temporary table review_routine on commit drop as
select (api.create_routine(
  goal_category_id => :'category_id',
  personal_action_id => null,
  action_template_id => (select id from app_private.action_templates where category_template_id = (select id from app_private.category_templates where slug = 'body-health') order by sort_order limit 1),
  routine_direction => 'Review walk',
  primary_opportunity_type => 'free',
  command_id => '90000000-0000-4000-8000-000000000002'::uuid,
  command_hash => 'routine-a'
)->>'id')::uuid as id;

update app_private.routines
set trial_started_at = clock_timestamp() - interval '15 days',
    trial_ends_at = clock_timestamp() - interval '1 day'
where id = (select id from review_routine);

select (api.start_execution(
  (select id from review_routine), null, null,
  '90000000-0000-4000-8000-000000000003'::uuid, 'start-a'
)->>'id')::uuid as id \gset execution_
select api.complete_execution_minimum(:'execution_id', '90000000-0000-4000-8000-000000000004'::uuid, 'minimum-a');
select api.finish_execution(:'execution_id', 'continued', '90000000-0000-4000-8000-000000000005'::uuid, 'finish-a');

select is((api.get_home_snapshot()->>'total_kept_promises')::bigint, 1::bigint, 'home snapshot counts kept promises');
select ok(not ((api.get_home_snapshot()->'recent_records'->0) ? 'user_id') and not ((api.get_home_snapshot()->'recent_records'->0) ? 'command_id'), 'home snapshot hides execution internal metadata');
select is(jsonb_array_length(api.list_execution_records(20, 0)), 1, 'record list returns finished execution');
select is((api.get_execution_record(:'execution_id')->>'id')::uuid, :'execution_id'::uuid, 'record detail returns execution');
select ok(not (api.get_execution_record(:'execution_id') ? 'user_id') and not (api.get_execution_record(:'execution_id') ? 'command_hash'), 'record detail hides internal metadata');
select is((api.get_insights_snapshot()->>'total_kept_promises')::bigint, 1::bigint, 'insights snapshot counts kept promises');
select is((api.get_review_detail((select id from review_routine))->>'due')::boolean, true, 'review detail is due after trial end');
select ok(not ((api.get_review_detail((select id from review_routine))->'routine') ? 'user_id') and not ((api.get_review_detail((select id from review_routine))->'routine') ? 'result_receipt'), 'review detail hides routine internal metadata');
select is(
  (api.apply_routine_review(
    (select id from review_routine),
    'change_frequency',
    '90000000-0000-4000-8000-000000000006'::uuid,
    'review-frequency',
    null,
    null,
    2
  )->>'decision'),
  'change_frequency',
  'due review applies frequency change'
);
select is(
  (api.apply_routine_review(
    (select id from review_routine),
    'change_frequency',
    '90000000-0000-4000-8000-000000000006'::uuid,
    'review-frequency',
    null,
    null,
    2
  )->>'decision'),
  'change_frequency',
  'review apply exact replay returns same review'
);
select ok(
  not ((api.apply_routine_review(
    (select id from review_routine),
    'change_frequency',
    '90000000-0000-4000-8000-000000000006'::uuid,
    'review-frequency',
    null,
    null,
    2
  )->'before_snapshot') ? 'user_id')
  and not ((api.apply_routine_review(
    (select id from review_routine),
    'change_frequency',
    '90000000-0000-4000-8000-000000000006'::uuid,
    'review-frequency',
    null,
    null,
    2
  )->'before_snapshot') ? 'command_id'),
  'review snapshots hide internal metadata'
);

select throws_ok(
  format(
    'select api.apply_routine_review(%L::uuid,%L,%L::uuid,%L)',
    (select id from review_routine),
    'move_primary',
    '90000000-0000-4000-8000-000000000011',
    'unsupported-move-primary'
  ),
  '22023',
  null,
  'review apply rejects unsupported opportunity decisions'
);
create temporary table early_routine on commit drop as
select (api.create_routine(
  goal_category_id => :'category_id',
  personal_action_id => null,
  action_template_id => (select id from app_private.action_templates where category_template_id = (select id from app_private.category_templates where slug = 'body-health') order by sort_order limit 1),
  routine_direction => 'Early review',
  primary_opportunity_type => 'free',
  command_id => '90000000-0000-4000-8000-000000000007'::uuid,
  command_hash => 'routine-b'
)->>'id')::uuid as id;

select throws_ok(
  format(
    'select api.apply_routine_review(%L::uuid,%L,%L::uuid,%L)',
    (select id from early_routine),
    'archive',
    '90000000-0000-4000-8000-000000000008',
    'early-review'
  ),
  '55006',
  null,
  'review apply rejects not-due routine'
);

update app_private.routines
set trial_started_at = clock_timestamp() - interval '15 days',
    trial_ends_at = clock_timestamp() - interval '1 day'
where id = (select id from early_routine);
select api.start_execution(
  (select id from early_routine), null, null,
  '90000000-0000-4000-8000-000000000009'::uuid, 'start-open'
);

select throws_ok(
  format(
    'select api.apply_routine_review(%L::uuid,%L,%L::uuid,%L)',
    (select id from early_routine),
    'archive',
    '90000000-0000-4000-8000-000000000010',
    'archive-open'
  ),
  '55006',
  null,
  'review archive rejects open execution'
);

select * from finish();

rollback;
