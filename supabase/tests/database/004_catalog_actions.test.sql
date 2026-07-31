begin;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(46);

select is(
  pg_get_function_result('api.create_goal_category(bigint, text, text, uuid, text)'::regprocedure),
  'jsonb',
  'catalog migration replaces the legacy composite-return category RPC with jsonb'
);
select is(
  pg_get_function_result('api.create_personal_action(uuid, text, text, text, text, uuid, text, integer, text, numeric, numeric, integer)'::regprocedure),
  'jsonb',
  'catalog migration replaces the legacy composite-return personal-action RPC with jsonb'
);

select is((select count(*) from app_private.category_templates), 5::bigint, 'seed has exactly five categories');
select is((select count(*) from app_private.action_templates), 23::bigint, 'seed has exactly twenty-three actions');
with reseeded_category as (
  insert into app_private.category_templates (slug, sort_order, name, reason)
  select slug, sort_order, name, reason
  from app_private.category_templates
  on conflict (slug) do update
  set
    sort_order = excluded.sort_order,
    name = excluded.name,
    reason = excluded.reason
  returning id
)
select is(
  (select count(*) from reseeded_category),
  5::bigint,
  'category seed upsert is idempotent'
);
with reseeded_action as (
  insert into app_private.action_templates (
    category_template_id, slug, sort_order, name, minimum_text, normal_text,
    unit, minimum_amount, normal_amount, target_seconds, modality,
    frequency_per_week, primary_opportunity_type, primary_opportunity_label
  )
  select
    category_template_id, slug, sort_order, name, minimum_text, normal_text,
    unit, minimum_amount, normal_amount, target_seconds, modality,
    frequency_per_week, primary_opportunity_type, primary_opportunity_label
  from app_private.action_templates
  on conflict (category_template_id, slug) do update
  set
    sort_order = excluded.sort_order,
    name = excluded.name,
    minimum_text = excluded.minimum_text,
    normal_text = excluded.normal_text,
    unit = excluded.unit,
    minimum_amount = excluded.minimum_amount,
    normal_amount = excluded.normal_amount,
    target_seconds = excluded.target_seconds,
    modality = excluded.modality,
    frequency_per_week = excluded.frequency_per_week,
    primary_opportunity_type = excluded.primary_opportunity_type,
    primary_opportunity_label = excluded.primary_opportunity_label
  returning id
)
select is(
  (select count(*) from reseeded_action),
  23::bigint,
  'action seed upsert is idempotent'
);
select is(
  (select string_agg(slug, ',' order by sort_order) from app_private.category_templates),
  'body-health,learning-growth,life-environment,mind-recovery,relationships-connection',
  'category seed order is stable'
);
select is(
  (select string_agg(name, ',' order by category_template_id, sort_order) from app_private.action_templates),
  '걷기,스트레칭,근력 운동,물 마시기,수면 준비,독서,외국어 학습,문제 풀이,강의 듣기,복습,책상 정리,설거지,환기,지출 기록,다음 날 준비,명상,감정 기록,감사 기록,호흡,화면에서 떨어지기,가족에게 안부 묻기,친구에게 연락하기,감사 표현하기',
  'action seed names and order are stable'
);
select is(
  (select count(*) from app_private.action_templates where modality in ('timer', 'number', 'one_line', 'simple_confirm')),
  23::bigint,
  'all actions have an approved typed modality'
);
select is(
  (select count(*) from app_private.action_templates where frequency_per_week between 1 and 7),
  23::bigint,
  'all actions have a typed frequency'
);
select is(app_private.normalize_catalog_text('  Ａ   B  '), 'a b', 'normalizer applies NFKC trim whitespace collapse and lowercase');
select has_function('api', 'search_catalog_actions', 'catalog search function exists');
select has_function('api', 'create_goal_category', 'category command function exists');
select has_function('api', 'create_personal_action', 'personal action command function exists');
select has_function('api', 'set_goal_category_state', 'category state function exists');
select has_function('api', 'activate_goal_category', 'category activation wrapper exists');
select has_function('api', 'rest_goal_category', 'category rest wrapper exists');
select has_function('api', 'archive_goal_category', 'category archive wrapper exists');
select has_function('api', 'restore_goal_category', 'category restore wrapper exists');

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111'::uuid, 'catalog-a@example.test');
select test_helpers.create_test_user('22222222-2222-4222-8222-222222222222'::uuid, 'catalog-b@example.test');
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111'::uuid);
select id as category_template_id from app_private.category_templates where slug = 'body-health' \gset catalog_

create temporary table category_fixture on commit drop as
select (api.create_goal_category(:catalog_category_template_id, null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'category-create')->>'id')::uuid as category_id;

select is(
  api.create_goal_category(:catalog_category_template_id, null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'category-create')->>'id',
  (select category_id::text from category_fixture),
  'exact category creation replay returns the original resource'
);
select throws_ok(
  format($$select api.create_goal_category(%s, null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'changed-category-create')$$, :catalog_category_template_id),
  '23505',
  'command replay conflict',
  'changed category replay conflicts'
);
select throws_ok(
  format($$select api.create_goal_category(%s, 'Custom', 'reason', 'aaaaaaaa-0000-4000-8000-000000000002'::uuid, 'xor')$$, :catalog_category_template_id),
  '22023',
  'category template/custom xor required',
  'category template and custom values are exclusive'
);
select is(
  api.rest_goal_category((select category_id from category_fixture), 'aaaaaaaa-0000-4000-8000-000000000003'::uuid, 'category-rest')->>'state',
  'resting',
  'rest transition is independent'
);
select is(
  api.activate_goal_category((select category_id from category_fixture), 'aaaaaaaa-0000-4000-8000-000000000004'::uuid, 'category-active')->>'state',
  'active',
  'activation restores the category state'
);
select is(
  api.create_goal_category(:catalog_category_template_id, null, null, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'category-create')->>'state',
  'active',
  'category creation replay returns its original result after later commands'
);
select is(
  api.rest_goal_category((select category_id from category_fixture), 'aaaaaaaa-0000-4000-8000-000000000003'::uuid, 'category-rest')->>'state',
  'resting',
  'state replay returns its original result after a later command'
);
select throws_ok(
  $$select api.set_goal_category_state((select category_id from category_fixture), 'archived', 'aaaaaaaa-0000-4000-8000-000000000003'::uuid, 'category-rest')$$,
  '23505',
  'command replay conflict',
  'same state command UUID with another payload conflicts'
);
select throws_ok(
  $$select api.set_goal_category_state('33333333-3333-4333-8333-333333333333'::uuid, 'resting', 'aaaaaaaa-0000-4000-8000-000000000003'::uuid, 'category-rest')$$,
  '23505',
  'command replay conflict',
  'same state command UUID on another target conflicts'
);
create temporary table open_routine_fixture (
  id uuid primary key
) on commit drop;
with inserted_routine as (
  insert into app_private.routines (
  user_id, goal_category_id, action_template_id, direction, minimum_text, normal_text,
  modality, unit, minimum_amount, normal_amount, target_seconds, timezone,
  frequency_per_week, trial_started_at, trial_ends_at, state, command_id, command_hash,
  result_receipt
  )
  select
  auth.uid(),
  (select category_id from category_fixture),
  action_template.id,
  'catalog state test',
  action_template.minimum_text,
  action_template.normal_text,
  action_template.modality,
  action_template.unit,
  action_template.minimum_amount,
  action_template.normal_amount,
  action_template.target_seconds,
  'UTC',
  action_template.frequency_per_week,
  clock_timestamp(),
  clock_timestamp() + interval '14 days',
  'active',
  'aaaaaaaa-0000-4000-8000-000000000011'::uuid,
  'open-routine',
  '{}'::jsonb
  from app_private.action_templates as action_template
  where action_template.slug = 'walking'
  returning id
)
insert into open_routine_fixture (id)
select id from inserted_routine;
insert into app_private.promise_executions (
  user_id, routine_id, command_id, command_hash, result_receipt
)
select
  auth.uid(),
  id,
  'aaaaaaaa-0000-4000-8000-000000000012'::uuid,
  'open-execution',
  '{}'::jsonb
from open_routine_fixture;
select throws_ok(
  $$select api.archive_goal_category((select category_id from category_fixture), 'aaaaaaaa-0000-4000-8000-000000000005'::uuid, 'category-archive')$$,
  '55006',
  'open execution blocks category state transition',
  'open contained execution blocks category archive'
);
update app_private.promise_executions
set ended_at = clock_timestamp()
where routine_id = (select id from open_routine_fixture);
select is(
  (select count(*) from app_private.routines where id = (select id from open_routine_fixture)),
  1::bigint,
  'archive conflict preserves the contained routine history'
);
select is(
  api.archive_goal_category((select category_id from category_fixture), 'aaaaaaaa-0000-4000-8000-000000000005'::uuid, 'category-archive')->>'state',
  'archived',
  'archive preserves the category resource'
);
select is(
  api.restore_goal_category((select category_id from category_fixture), 'aaaaaaaa-0000-4000-8000-000000000006'::uuid, 'category-restore')->>'state',
  'active',
  'restore activates the archived category'
);

create temporary table action_fixture on commit drop as
select api.create_personal_action(
  (select category_id from category_fixture),
  '  나만의   행동  ',
  '1분 실행',
  '10분 실행',
  'timer',
  'aaaaaaaa-0000-4000-8000-000000000007'::uuid,
  'personal-create',
  3,
  null,
  null,
  null,
  600
) as action_payload;

select is(
  api.create_personal_action((select category_id from category_fixture), '나만의 행동', '1분 실행', '10분 실행', 'timer', 'aaaaaaaa-0000-4000-8000-000000000007'::uuid, 'personal-create', 3, null, null, null, 600)->>'id',
  (select action_payload->>'id' from action_fixture),
  'exact personal-action replay returns the original resource'
);
select throws_ok(
  $$select api.create_personal_action((select category_id from category_fixture), '나만의 행동', '1분 실행', '20분 실행', 'timer', 'aaaaaaaa-0000-4000-8000-000000000008'::uuid, 'personal-conflict', 3, null, null, null, 1200)$$,
  '23505',
  'duplicate personal action conflicts',
  'normalized duplicate with changed values conflicts'
);
select ok(
  exists (select 1 from api.search_catalog_actions('나만의 행동', (select category_id::text from category_fixture)) where source = 'personal'),
  'search returns the owner personal action'
);
select is(
  (select count(*) from api.search_catalog_actions('걷기', 'body-health') where source = 'template'),
  1::bigint,
  'normalized contains search returns its template'
);
select is(
  (select count(*) from api.search_catalog_actions('걷%', 'body-health')),
  0::bigint,
  'search percent is a literal character, not a wildcard'
);
select is(
  (select count(*) from api.search_catalog_actions('걷_', 'body-health')),
  0::bigint,
  'search underscore is a literal character, not a wildcard'
);
select is(
  (select count(*) from api.search_catalog_actions($$%' OR 1=1 --$$, null)),
  0::bigint,
  'injection-shaped query is data, not SQL'
);

create temporary table custom_category_fixture on commit drop as
select (api.create_goal_category(null, '나만의 카테고리', '개인 이유', 'aaaaaaaa-0000-4000-8000-000000000009'::uuid, 'custom-category-create')->>'id')::uuid as category_id;

select is(
  api.update_goal_category((select category_id from custom_category_fixture), '변경한 카테고리', '변경한 이유', 'aaaaaaaa-0000-4000-8000-000000000013'::uuid, 'custom-category-update')->>'custom_name',
  '변경한 카테고리',
  'custom category update returns its changed value'
);
select is(
  api.update_goal_category((select category_id from custom_category_fixture), '두 번째 이름', '두 번째 이유', 'aaaaaaaa-0000-4000-8000-000000000014'::uuid, 'custom-category-update-later')->>'custom_name',
  '두 번째 이름',
  'later custom category update succeeds'
);
select is(
  api.update_goal_category((select category_id from custom_category_fixture), '변경한 카테고리', '변경한 이유', 'aaaaaaaa-0000-4000-8000-000000000013'::uuid, 'custom-category-update')->>'custom_name',
  '변경한 카테고리',
  'custom category update replay returns its original result after later commands'
);

select api.create_personal_action(
  (select category_id from custom_category_fixture),
  '특수%행동',
  '한 번',
  '두 번',
  'one_line',
  'aaaaaaaa-0000-4000-8000-000000000010'::uuid,
  'custom-action-create',
  3
);

select is(
  (select count(*) from api.search_catalog_actions('특수%행동', (select category_id::text from custom_category_fixture))),
  1::bigint,
  'custom-category search returns only its owner private action'
);
select is(
  (select count(*) from api.search_catalog_actions(E'특수\\%행동', (select category_id::text from custom_category_fixture))),
  0::bigint,
  'search escape marker is a literal character'
);

select test_helpers.authenticate_as('22222222-2222-4222-8222-222222222222'::uuid);
select is(
  (select count(*) from api.search_catalog_actions('나만의 행동', null) where source = 'personal'),
  0::bigint,
  'personal actions are never visible to another owner'
);
select throws_ok(
  $$select api.archive_goal_category((select category_id from category_fixture), 'bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'foreign-archive')$$,
  'P0002',
  'category not found',
  'another owner cannot transition a private category'
);

select * from finish();

rollback;
