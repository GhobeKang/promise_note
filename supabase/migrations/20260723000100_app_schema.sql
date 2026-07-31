create schema if not exists app_private;
create schema if not exists api;

create extension if not exists pgcrypto with schema extensions;

create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, app_private
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create table app_private.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'UTC' check (timezone ~ '[^[:space:]]'),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id)
);

create table app_private.category_templates (
  id bigint generated always as identity primary key,
  name text not null check (name ~ '[^[:space:]]' and char_length(name) <= 40),
  reason text check (reason is null or (reason ~ '[^[:space:]]' and char_length(reason) <= 240)),
  state text not null default 'active' check (state in ('active','resting','archived')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create table app_private.goal_categories (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_template_id bigint references app_private.category_templates(id) on delete restrict,
  custom_name text check (custom_name is null or (custom_name ~ '[^[:space:]]' and char_length(custom_name) <= 40)),
  custom_reason text check (custom_reason is null or (custom_reason ~ '[^[:space:]]' and char_length(custom_reason) <= 240)),
  state text not null default 'active' check (state in ('active','resting','archived')),
  command_id uuid not null,
  command_hash text not null check (command_hash ~ '[^[:space:]]'),
  result_receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  check ((category_template_id is not null) <> (custom_name is not null)),
  check (custom_name is null or custom_reason is not null)
);

create table app_private.action_templates (
  id bigint generated always as identity primary key,
  category_template_id bigint not null references app_private.category_templates(id) on delete restrict,
  name text not null check (name ~ '[^[:space:]]' and char_length(name) <= 80),
  minimum_text text not null check (minimum_text ~ '[^[:space:]]' and char_length(minimum_text) <= 160),
  normal_text text not null check (normal_text ~ '[^[:space:]]' and char_length(normal_text) <= 160),
  unit text check (unit is null or unit ~ '[^[:space:]]'),
  minimum_amount numeric,
  normal_amount numeric,
  target_seconds integer,
  modality text not null check (modality in ('photo','timer','number','one_line','simple_confirm')),
  frequency_per_week integer not null default 3 check (frequency_per_week between 1 and 7),
  primary_opportunity_type text not null check (primary_opportunity_type in ('time_window','after_action','context','free')),
  primary_opportunity_label text check (primary_opportunity_label is null or (primary_opportunity_label ~ '[^[:space:]]' and char_length(primary_opportunity_label) <= 120)),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check (minimum_amount is null or minimum_amount not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
  check (normal_amount is null or normal_amount not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
  check ((minimum_amount is null) = (normal_amount is null)),
  check (minimum_amount is null or minimum_amount <= normal_amount),
  check ((modality = 'number' and unit is not null and target_seconds is null and minimum_amount is not null and normal_amount is not null)
      or (modality <> 'number' and unit is null and minimum_amount is null and normal_amount is null)),
  check ((modality = 'timer' and target_seconds is not null and target_seconds > 0)
      or (modality <> 'timer' and target_seconds is null))
);

create table app_private.personal_actions (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_category_id uuid not null,
  action_template_id bigint references app_private.action_templates(id) on delete restrict,
  name text not null check (name ~ '[^[:space:]]' and char_length(name) <= 80),
  minimum_text text not null check (minimum_text ~ '[^[:space:]]' and char_length(minimum_text) <= 160),
  normal_text text not null check (normal_text ~ '[^[:space:]]' and char_length(normal_text) <= 160),
  unit text check (unit is null or unit ~ '[^[:space:]]'),
  minimum_amount numeric,
  normal_amount numeric,
  target_seconds integer,
  modality text not null check (modality in ('photo','timer','number','one_line','simple_confirm')),
  frequency_per_week integer check (frequency_per_week between 1 and 7),
  check (minimum_amount is null or minimum_amount not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
  check (normal_amount is null or normal_amount not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
  check ((minimum_amount is null) = (normal_amount is null)),
  check (minimum_amount is null or normal_amount is null or minimum_amount <= normal_amount),
  check ((modality = 'number' and unit is not null and target_seconds is null and minimum_amount is not null and normal_amount is not null)
      or (modality <> 'number' and unit is null and minimum_amount is null and normal_amount is null)),
  check ((modality = 'timer' and target_seconds is not null and target_seconds > 0)
      or (modality <> 'timer' and target_seconds is null)),
  command_id uuid not null,
  command_hash text not null check (command_hash ~ '[^[:space:]]'),
  result_receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  foreign key (user_id, goal_category_id) references app_private.goal_categories(user_id, id) on delete restrict
);

create table app_private.routines (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_category_id uuid not null,
  personal_action_id uuid references app_private.personal_actions(id) on delete restrict,
  action_template_id bigint references app_private.action_templates(id) on delete restrict,
  direction text not null check (direction ~ '[^[:space:]]' and char_length(direction) <= 160),
  minimum_text text not null check (minimum_text ~ '[^[:space:]]' and char_length(minimum_text) <= 160),
  normal_text text not null check (normal_text ~ '[^[:space:]]' and char_length(normal_text) <= 160),
  modality text not null check (modality in ('photo','timer','number','one_line','simple_confirm')),
  unit text check (unit is null or unit ~ '[^[:space:]]'),
  minimum_amount numeric,
  normal_amount numeric,
  target_seconds integer,
  timezone text not null check (timezone ~ '[^[:space:]]'),
  frequency_per_week integer not null check (frequency_per_week between 1 and 7),
  trial_started_at timestamptz not null,
  trial_ends_at timestamptz not null,
  state text not null default 'active' check (state in ('active','resting','archived')),
  command_id uuid not null,
  command_hash text not null check (command_hash ~ '[^[:space:]]'),
  result_receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  foreign key (user_id, goal_category_id) references app_private.goal_categories(user_id, id) on delete restrict,
  foreign key (user_id, personal_action_id) references app_private.personal_actions(user_id, id) on delete restrict,
  check ((personal_action_id is not null) <> (action_template_id is not null)),
  check (minimum_amount is null or minimum_amount not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
  check (normal_amount is null or normal_amount not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
  check ((minimum_amount is null) = (normal_amount is null)),
  check (minimum_amount is null or normal_amount is null or minimum_amount <= normal_amount),
  check ((modality = 'number' and unit is not null and target_seconds is null and minimum_amount is not null and normal_amount is not null)
      or (modality <> 'number' and unit is null and minimum_amount is null and normal_amount is null)),
  check ((modality = 'timer' and target_seconds is not null and target_seconds > 0)
      or (modality <> 'timer' and target_seconds is null)),
  check (trial_ends_at > trial_started_at)
);

create table app_private.routine_opportunities (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null,
  role text not null check (role in ('primary','alternative')),
  type text not null check (type in ('time_window','after_action','context','free')),
  label text check (label is null or (label ~ '[^[:space:]]' and char_length(label) <= 120)),
  weekday smallint check (weekday between 0 and 6),
  local_time time,
  window_minutes integer check (window_minutes is null or window_minutes > 0),
  after_action text check (after_action is null or after_action ~ '[^[:space:]]'),
  context text check (context is null or context ~ '[^[:space:]]'),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  unique (user_id, routine_id, id),
  unique (routine_id, role),
  foreign key (user_id, routine_id) references app_private.routines(user_id, id) on delete restrict,
  check ((type = 'time_window' and weekday is not null and local_time is not null and window_minutes is not null and after_action is null and context is null)
      or (type = 'after_action' and after_action is not null and weekday is null and local_time is null and window_minutes is null and context is null)
      or (type = 'context' and context is not null and weekday is null and local_time is null and window_minutes is null and after_action is null)
      or (type = 'free' and weekday is null and local_time is null and window_minutes is null and after_action is null and context is null))
);

create table app_private.promise_executions (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null,
  opportunity_id uuid references app_private.routine_opportunities(id) on delete restrict,
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  minimum_completed_at timestamptz,
  outcome text check (outcome is null or outcome in ('small','continued','spontaneous','returned','moved')),
  context text check (context is null or context ~ '[^[:space:]]'),
  command_id uuid not null,
  command_hash text not null check (command_hash ~ '[^[:space:]]'),
  result_receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  foreign key (user_id, routine_id) references app_private.routines(user_id, id) on delete restrict,
  foreign key (user_id, opportunity_id) references app_private.routine_opportunities(user_id, id) on delete restrict,
  foreign key (user_id, routine_id, opportunity_id) references app_private.routine_opportunities(user_id, routine_id, id) on delete restrict,
  check (ended_at is null or ended_at >= started_at),
  check (minimum_completed_at is null or (minimum_completed_at >= started_at and (ended_at is null or minimum_completed_at <= ended_at)))
);

create unique index promise_executions_one_open_per_user
  on app_private.promise_executions(user_id) where ended_at is null;

create table app_private.execution_evidence (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  execution_id uuid not null,
  modality text not null check (modality in ('photo','timer','number','one_line','simple_confirm')),
  note text check (note is null or (note ~ '[^[:space:]]' and char_length(note) <= 500)),
  status text not null default 'captured' check (status in ('captured','pending_upload','linked')),
  object_path text,
  captured_at timestamptz,
  command_id uuid not null,
  command_hash text not null check (command_hash ~ '[^[:space:]]'),
  result_receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  unique (execution_id),
  foreign key (user_id, execution_id) references app_private.promise_executions(user_id, id) on delete restrict,
  check ((status = 'captured' and object_path is null) or (status in ('pending_upload','linked') and object_path is not null and object_path ~ '[^[:space:]]'))
);

create table app_private.routine_reviews (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null,
  decision text not null check (decision in ('keep','reduce_minimum','change_normal','change_frequency','archive')),
  before_snapshot jsonb not null check (jsonb_typeof(before_snapshot) = 'object'),
  after_snapshot jsonb not null check (jsonb_typeof(after_snapshot) = 'object'),
  command_id uuid not null,
  command_hash text not null check (command_hash ~ '[^[:space:]]'),
  result_receipt jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  foreign key (user_id, routine_id) references app_private.routines(user_id, id) on delete restrict
);

create trigger profiles_set_updated_at before update on app_private.profiles for each row execute function app_private.set_updated_at();
create trigger category_templates_set_updated_at before update on app_private.category_templates for each row execute function app_private.set_updated_at();
create trigger goal_categories_set_updated_at before update on app_private.goal_categories for each row execute function app_private.set_updated_at();
create trigger action_templates_set_updated_at before update on app_private.action_templates for each row execute function app_private.set_updated_at();
create trigger personal_actions_set_updated_at before update on app_private.personal_actions for each row execute function app_private.set_updated_at();
create trigger routines_set_updated_at before update on app_private.routines for each row execute function app_private.set_updated_at();
create trigger routine_opportunities_set_updated_at before update on app_private.routine_opportunities for each row execute function app_private.set_updated_at();
create trigger promise_executions_set_updated_at before update on app_private.promise_executions for each row execute function app_private.set_updated_at();
create trigger execution_evidence_set_updated_at before update on app_private.execution_evidence for each row execute function app_private.set_updated_at();
create trigger routine_reviews_set_updated_at before update on app_private.routine_reviews for each row execute function app_private.set_updated_at();

create index goal_categories_owner_idx on app_private.goal_categories(user_id, state, created_at desc);
create index goal_categories_template_idx on app_private.goal_categories(user_id, category_template_id) where category_template_id is not null;
create index personal_actions_owner_idx on app_private.personal_actions(user_id, goal_category_id);
create index personal_actions_template_idx on app_private.personal_actions(user_id, action_template_id) where action_template_id is not null;
create index routines_owner_idx on app_private.routines(user_id, goal_category_id, state);
create index routines_personal_action_idx on app_private.routines(user_id, personal_action_id) where personal_action_id is not null;
create index routines_action_template_idx on app_private.routines(user_id, action_template_id) where action_template_id is not null;
create index routine_opportunities_owner_idx on app_private.routine_opportunities(user_id, routine_id);
create index promise_executions_owner_idx on app_private.promise_executions(user_id, started_at desc);
create index promise_executions_routine_idx on app_private.promise_executions(user_id, routine_id, started_at desc);
create index promise_executions_opportunity_idx on app_private.promise_executions(user_id, opportunity_id) where opportunity_id is not null;
create index promise_executions_completed_idx on app_private.promise_executions(user_id, minimum_completed_at desc) where minimum_completed_at is not null;
create index execution_evidence_owner_idx on app_private.execution_evidence(user_id, execution_id);
create index routine_reviews_owner_idx on app_private.routine_reviews(user_id, routine_id, created_at desc);
create index action_templates_category_idx on app_private.action_templates(category_template_id);

revoke all on schema app_private from public, anon, authenticated;
revoke all on all tables in schema app_private from public, anon, authenticated;
