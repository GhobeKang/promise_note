-- Include this file from a pgTAP test after BEGIN. All objects and fixture users are
-- transaction-local because each test must finish with ROLLBACK. When the Supabase
-- CLI invokes this support file directly, emit a valid zero-test TAP result instead.
\if :{?test_helpers_included}

create schema if not exists test_helpers;

create table if not exists test_helpers.fixture_users (
  user_id uuid primary key
);

create or replace function test_helpers.create_test_user(
  test_user_id uuid,
  test_email text,
  test_app_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, auth
as $$
begin
  if test_email !~ '^[^@[:space:]]+@example\.test$' then
    raise exception 'test fixture email must use the example.test domain';
  end if;

  insert into auth.users (
    id,
    aud,
    role,
    email,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data
  )
  values (
    test_user_id,
    'authenticated',
    'authenticated',
    test_email,
    now(),
    coalesce(test_app_metadata, '{}'::jsonb),
    '{}'::jsonb
  );

  insert into test_helpers.fixture_users(user_id)
  values (test_user_id);

  return test_user_id;
end;
$$;

create or replace function test_helpers.authenticate_as(
  test_user_id uuid,
  test_app_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
  if not exists (select 1 from test_helpers.fixture_users where user_id = test_user_id) then
    raise exception 'test user % does not exist', test_user_id;
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'aud', 'authenticated',
      'role', 'authenticated',
      'sub', test_user_id::text,
      'app_metadata', coalesce(test_app_metadata, '{}'::jsonb),
      'user_metadata', '{}'::jsonb
    )::text,
    true
  );
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function test_helpers.authenticate_as_anon()
returns void
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('role', 'anon')::text,
    true
  );
  perform set_config('role', 'anon', true);
end;
$$;

create or replace function test_helpers.clear_jwt_claims()
returns void
language sql
security invoker
set search_path = pg_catalog
as $$
  select set_config('request.jwt.claims', '', true);
$$;

revoke all on schema test_helpers from public;
revoke all on all functions in schema test_helpers from public;
revoke all on table test_helpers.fixture_users from public;
grant usage on schema test_helpers to anon, authenticated;
grant execute on all functions in schema test_helpers to anon, authenticated;
grant select on table test_helpers.fixture_users to anon, authenticated;
\else
select plan(1);
select pass('test helper support file is not a standalone test suite');
select * from finish();
\endif
