begin;

create extension if not exists pgtap with schema extensions;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(11);

select has_extension('pgtap', 'pgTAP is available for database tests');
select test_helpers.authenticate_as_anon();
select is(current_user, 'anon', 'helper switches to anon invoker role');
select is(auth.uid(), null::uuid, 'anon context has no authenticated user');
reset role;

select throws_ok(
  $$select test_helpers.authenticate_as('00000000-0000-4000-8000-0000000000a1'::uuid)$$,
  'P0001',
  'test user 00000000-0000-4000-8000-0000000000a1 does not exist',
  'unknown test users are rejected before claims or roles change'
);

select is(
  current_user,
  'postgres',
  'failed authentication helper leaves the invoker role unchanged'
);

select is(
  test_helpers.create_test_user(
    '11111111-1111-4111-8111-111111111111'::uuid,
    'user-a@example.test'
  ),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'test helper creates fixed user A'
);
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111'::uuid);
select is(current_user, 'authenticated', 'helper switches user A to authenticated invoker role');
select is(
  auth.uid(),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'authenticated claims resolve to fixed user A'
);

reset role;
select is(
  test_helpers.create_test_user(
    '22222222-2222-4222-8222-222222222222'::uuid,
    'user-b@example.test'
  ),
  '22222222-2222-4222-8222-222222222222'::uuid,
  'test helper creates fixed user B'
);
select test_helpers.authenticate_as('22222222-2222-4222-8222-222222222222'::uuid);
select is(current_user, 'authenticated', 'helper switches user B to authenticated invoker role');
select is(
  auth.uid(),
  '22222222-2222-4222-8222-222222222222'::uuid,
  'authenticated claims resolve to fixed user B'
);

select * from finish();

rollback;
