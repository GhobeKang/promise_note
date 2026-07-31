begin;

create extension if not exists pgtap with schema extensions;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(27);

select has_function('api', 'start_execution', 'execution start function exists');
select has_function('api', 'complete_execution_minimum', 'minimum completion function exists');
select has_function('api', 'finish_execution', 'finish function exists');
select has_function('api', 'abandon_execution', 'abandon function exists');
select has_function('api', 'record_execution_evidence', 'evidence record function exists');
select has_function('api', 'reserve_photo_evidence', 'photo reservation function exists');
select has_function('api', 'link_photo_evidence', 'photo link function exists');
select has_function('api', 'get_execution_detail', 'execution detail function exists');

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111'::uuid, 'user-a@example.test');
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111'::uuid);
select api.ensure_profile('Asia/Seoul');

select (api.create_goal_category((select id from app_private.category_templates where slug = 'body-health'), null, null, '10000000-0000-4000-8000-000000000001'::uuid, 'category-a')->>'id')::uuid as id \gset category_

create temporary table execution_routine on commit drop as
select (api.create_routine(
  goal_category_id => :'category_id',
  personal_action_id => null,
  action_template_id => (select id from app_private.action_templates where category_template_id = (select id from app_private.category_templates where slug = 'body-health') order by sort_order limit 1),
  routine_direction => 'Walk daily',
  primary_opportunity_type => 'free',
  command_id => '10000000-0000-4000-8000-000000000002'::uuid,
  command_hash => 'routine-a'
)->>'id')::uuid as id;

select (api.start_execution(
  (select id from execution_routine), null, 'manual start',
  '10000000-0000-4000-8000-000000000003'::uuid, 'start-a'
)->>'id')::uuid as id \gset execution_

select is(
  (api.start_execution((select id from execution_routine), null, 'manual start', '10000000-0000-4000-8000-000000000003'::uuid, 'start-a')->>'id')::uuid,
  :'execution_id'::uuid,
  'start execution exact replay returns same row'
);
select ok(
  (api.complete_execution_minimum(:'execution_id', '10000000-0000-4000-8000-000000000004'::uuid, 'minimum-a')->>'minimum_completed_at') is not null,
  'minimum completion stores server timestamp'
);
select is(
  (api.complete_execution_minimum(:'execution_id', '10000000-0000-4000-8000-000000000004'::uuid, 'minimum-a')->>'id')::uuid,
  :'execution_id'::uuid,
  'minimum completion exact replay returns same execution'
);
select ok(
  (api.record_execution_evidence(
    execution_id => :'execution_id',
    evidence_modality => 'timer',
    evidence_note => 'steady pace',
    timer_seconds => 120,
    command_id => '10000000-0000-4000-8000-000000000005'::uuid,
    command_hash => 'timer-evidence'
  )->>'id') is not null,
  'timer evidence with note is saved'
);
select is(
  (api.get_execution_detail(:'execution_id')->>'id')::uuid,
  :'execution_id'::uuid,
  'execution detail returns owner execution'
);
select is(
  (api.get_execution_detail(:'execution_id')->'evidence'->0->>'timer_seconds')::integer,
  120,
  'execution detail returns persisted timer evidence payload'
);
select ok(
  not (api.get_execution_detail(:'execution_id') ? 'user_id')
  and not (api.get_execution_detail(:'execution_id') ? 'command_id')
  and not (api.get_execution_detail(:'execution_id') ? 'command_hash')
  and not (api.get_execution_detail(:'execution_id') ? 'result_receipt'),
  'execution detail hides execution internal metadata'
);
select ok(
  not ((api.get_execution_detail(:'execution_id')->'evidence'->0) ? 'user_id')
  and not ((api.get_execution_detail(:'execution_id')->'evidence'->0) ? 'command_id')
  and not ((api.get_execution_detail(:'execution_id')->'evidence'->0) ? 'command_hash')
  and not ((api.get_execution_detail(:'execution_id')->'evidence'->0) ? 'result_receipt'),
  'execution detail hides evidence internal metadata'
);
select is(
  (api.finish_execution(:'execution_id', 'continued', '10000000-0000-4000-8000-000000000006'::uuid, 'finish-a')->>'outcome'),
  'continued',
  'minimum-completed execution can finish as continued'
);
select is(
  (api.finish_execution(:'execution_id', 'continued', '10000000-0000-4000-8000-000000000006'::uuid, 'finish-a')->>'id')::uuid,
  :'execution_id'::uuid,
  'finish exact replay returns same execution'
);
select is(
  (select count(*) from app_private.promise_executions where minimum_completed_at is not null),
  1::bigint,
  'derived kept count is based on minimum timestamp'
);

select (api.start_execution(
  (select id from execution_routine), null, null,
  '10000000-0000-4000-8000-000000000007'::uuid, 'start-photo'
)->>'id')::uuid as id \gset photo_execution_

select (api.reserve_photo_evidence(
  :'photo_execution_id', 'receipt photo',
  '10000000-0000-4000-8000-000000000008'::uuid, 'reserve-photo'
)->>'id')::uuid as id,
(api.reserve_photo_evidence(
  :'photo_execution_id', 'receipt photo',
  '10000000-0000-4000-8000-000000000008'::uuid, 'reserve-photo'
)->>'object_path') as object_path \gset photo_

select ok(
  :'photo_object_path' ~ ('^' || auth.uid()::text || '/' || :'photo_execution_id' || '/[0-9a-f-]+\.jpg$'),
  'photo reservation returns owner execution jpg path'
);
select throws_ok(
  format(
    'select api.link_photo_evidence(%L::uuid,%L::uuid,%L)',
    :'photo_id',
    '10000000-0000-4000-8000-000000000009',
    'link-before-upload'
  ),
  'P0002',
  null,
  'photo link requires an uploaded storage object'
);

insert into storage.objects(bucket_id, name, owner_id, metadata)
values (
  'promise-evidence', :'photo_object_path',
  auth.uid()::text, '{"mimetype":"image/jpeg","size":1024}'::jsonb
);

select is(
  (api.link_photo_evidence(:'photo_id', '10000000-0000-4000-8000-000000000010'::uuid, 'link-photo')->>'status'),
  'linked',
  'reserved uploaded photo evidence links'
);
select is(
  (api.link_photo_evidence(:'photo_id', '10000000-0000-4000-8000-000000000010'::uuid, 'link-photo')->>'status'),
  'linked',
  'photo link exact replay returns linked evidence'
);
select is(
  (api.abandon_execution(:'photo_execution_id', '10000000-0000-4000-8000-000000000011'::uuid, 'abandon-photo')->>'outcome'),
  'abandoned',
  'open execution can be abandoned before minimum'
);
select is(
  (api.abandon_execution(:'photo_execution_id', '10000000-0000-4000-8000-000000000011'::uuid, 'abandon-photo')->>'outcome'),
  'abandoned',
  'abandon exact replay returns same execution'
);

select (api.start_execution(
  (select id from execution_routine), null, null,
  '10000000-0000-4000-8000-000000000012'::uuid, 'start-invalid-evidence'
)->>'id')::uuid as id \gset invalid_execution_

select throws_ok(
  format(
    'select api.record_execution_evidence(execution_id => %L::uuid, evidence_modality => %L, evidence_note => %L, command_id => %L::uuid, command_hash => %L)',
    :'invalid_execution_id',
    'one_line',
    ' ',
    '10000000-0000-4000-8000-000000000013',
    'blank-one-line'
  ),
  '22023',
  null,
  'one-line evidence requires a nonblank note'
);
select throws_ok(
  format(
    'select api.record_execution_evidence(execution_id => %L::uuid, evidence_modality => %L, evidence_note => %L, command_id => %L::uuid, command_hash => %L)',
    :'invalid_execution_id',
    'photo',
    'bypass attempt',
    '10000000-0000-4000-8000-000000000014',
    'photo-bypass'
  ),
  '22023',
  null,
  'photo evidence cannot bypass reservation flow'
);

select * from finish();

rollback;
