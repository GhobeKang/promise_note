begin;

create extension if not exists pgtap with schema extensions;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(28);

select has_schema('api', 'api schema exists');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app_private' and c.relname = 'profiles'), 'profiles has RLS enabled');
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app_private' and c.relkind = 'r' and c.relrowsecurity), 10::bigint, 'all application tables have RLS enabled');
select is((select count(*) from pg_policies where schemaname = 'app_private' and policyname like 'owner_%'), 30::bigint, 'owner policies cover select/insert/update for ten tables');

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111'::uuid, 'user-a@example.test');
select test_helpers.create_test_user('22222222-2222-4222-8222-222222222222'::uuid, 'user-b@example.test');
select test_helpers.authenticate_as_anon();
select throws_ok($$select * from app_private.profiles$$, '42501', null, 'anon cannot read private tables');
reset role;
select is((select has_table_privilege('anon', 'app_private.profiles'::text, 'select')), false, 'anon has no table privilege');

select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111'::uuid);
select is((select profile.user_id from api.ensure_profile('Asia/Seoul') as profile), '11111111-1111-4111-8111-111111111111'::uuid, 'ensure_profile bootstraps current user');
select lives_ok($$select * from api.update_profile_timezone('UTC')$$, 'owner can update profile timezone');
select throws_ok($$select api.update_profile_timezone('')$$, '22023', null, 'blank timezone rejected');
select throws_ok($$select api.update_profile_timezone('Not/A_Timezone')$$, '22023', null, 'unknown timezone rejected');
select is((select count(*) from api.category_templates), 5::bigint, 'authenticated template read works');
select throws_ok($$update app_private.profiles set user_id = '22222222-2222-4222-8222-222222222222' where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'owner cannot rewrite profile identity');

with inserted_category as (
  insert into app_private.goal_categories(user_id, custom_name, custom_reason, state, command_id, command_hash, result_receipt)
  values (
    '11111111-1111-4111-8111-111111111111'::uuid,
    'History fixture',
    'Valid owner history fixture',
    'active',
    'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
    'category-fixture',
    '{}'::jsonb
  )
  returning id
),
inserted_action as (
  insert into app_private.personal_actions(user_id, goal_category_id, name, minimum_text, normal_text, modality, frequency_per_week, command_id, command_hash, result_receipt)
  select
    '11111111-1111-4111-8111-111111111111'::uuid,
    inserted_category.id,
    'History action',
    'Do the small action',
    'Do the normal action',
    'simple_confirm',
    3,
    'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
    'action-fixture',
    '{}'::jsonb
  from inserted_category
  returning id, goal_category_id
),
inserted_routine as (
  insert into app_private.routines(user_id, goal_category_id, personal_action_id, direction, minimum_text, normal_text, modality, timezone, frequency_per_week, trial_started_at, trial_ends_at, state, command_id, command_hash, result_receipt)
  select
    '11111111-1111-4111-8111-111111111111'::uuid,
    inserted_action.goal_category_id,
    inserted_action.id,
    'Keep the fixture routine',
    'Do the small action',
    'Do the normal action',
    'simple_confirm',
    'UTC',
    3,
    '2026-07-01T00:00:00Z'::timestamptz,
    '2026-07-15T00:00:00Z'::timestamptz,
    'active',
    'aaaaaaaa-0000-4000-8000-000000000003'::uuid,
    'routine-fixture',
    '{}'::jsonb
  from inserted_action
  returning id
),
inserted_execution as (
  insert into app_private.promise_executions(user_id, routine_id, started_at, ended_at, minimum_completed_at, outcome, command_id, command_hash, result_receipt)
  select
    '11111111-1111-4111-8111-111111111111'::uuid,
    inserted_routine.id,
    '2026-07-02T00:00:00Z'::timestamptz,
    '2026-07-02T00:05:00Z'::timestamptz,
    '2026-07-02T00:03:00Z'::timestamptz,
    'small',
    'aaaaaaaa-0000-4000-8000-000000000004'::uuid,
    'execution-fixture',
    '{}'::jsonb
  from inserted_routine
  returning id
)
insert into app_private.execution_evidence(user_id, execution_id, modality, note, status, captured_at, command_id, command_hash, result_receipt)
select
  '11111111-1111-4111-8111-111111111111'::uuid,
  inserted_execution.id,
  'simple_confirm',
  'fixture evidence',
  'captured',
  '2026-07-02T00:04:00Z'::timestamptz,
  'aaaaaaaa-0000-4000-8000-000000000005'::uuid,
  'evidence-fixture',
  '{}'::jsonb
from inserted_execution;

select throws_ok($$update app_private.routines set user_id = '22222222-2222-4222-8222-222222222222' where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'owner cannot rewrite routine identity');
select throws_ok($$update app_private.promise_executions set command_hash = 'tampered-execution-fixture' where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'owner cannot rewrite execution command hash');
select throws_ok($$delete from app_private.routines where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'owner cannot delete routine history');
select throws_ok($$delete from app_private.promise_executions where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'owner cannot delete execution history');
select throws_ok($$delete from app_private.execution_evidence where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'owner cannot delete evidence history');

select test_helpers.authenticate_as('22222222-2222-4222-8222-222222222222'::uuid);
select lives_ok($$select * from api.ensure_profile('UTC')$$, 'second owner profile exists');
select is((select count(*) from app_private.profiles where user_id = '11111111-1111-4111-8111-111111111111'::uuid), 0::bigint, 'cross-owner profile row is not visible');
with attempted_update as (
  update app_private.profiles
     set timezone = 'Asia/Tokyo'
   where user_id = '11111111-1111-4111-8111-111111111111'::uuid
   returning user_id
)
select is((select count(*) from attempted_update), 0::bigint, 'cross-owner profile update affects no rows');
select throws_ok($$delete from app_private.profiles where user_id = '11111111-1111-4111-8111-111111111111'$$, '42501', null, 'normal delete is denied');

select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'api' and c.relname in ('category_templates', 'goal_categories', 'action_templates') and coalesce('security_invoker=true' = any(c.reloptions), false)), 3::bigint, 'api views are security invoker');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api' and p.proname in ('ensure_profile', 'update_profile_timezone') and p.prorettype = 'pg_catalog.record'::regtype and pg_catalog.oidvectortypes(p.proargtypes) = 'text' and p.proargmodes = array['i'::"char", 't'::"char", 't'::"char", 't'::"char", 't'::"char"] and p.proargnames = array['p_timezone', 'user_id', 'timezone', 'created_at', 'updated_at'] and p.proallargtypes = array['text'::regtype::oid, 'uuid'::regtype::oid, 'text'::regtype::oid, 'timestamp with time zone'::regtype::oid, 'timestamp with time zone'::regtype::oid]), 2::bigint, 'profile RPCs expose explicit stable return columns');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api' and p.proname in ('ensure_profile', 'update_profile_timezone') and p.prosecdef is false and array_to_string(p.proconfig, ',') like 'search_path=%'), 2::bigint, 'profile RPCs are invoker with empty search_path');
select ok((select bool_and(not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl where acl.grantee = 0 and acl.privilege_type = 'EXECUTE') and not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api' and p.proname in ('ensure_profile', 'update_profile_timezone')), 'profile RPC execute grants are authenticated only');
select ok((select not has_schema_privilege('public', 'api', 'create') and not has_schema_privilege('anon', 'api', 'create') and not has_schema_privilege('authenticated', 'api', 'create')), 'public, anon, and authenticated cannot create in exposed api schema');
select is((select has_table_privilege('authenticated', 'api.category_templates', 'select')), true, 'authenticated can read templates');
select is((select has_table_privilege('authenticated', 'api.category_templates', 'insert')), false, 'authenticated cannot mutate templates');

select * from finish();

rollback;






