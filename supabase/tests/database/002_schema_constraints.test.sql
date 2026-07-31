begin;

\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included

select plan(53);

select has_schema('app_private', 'private schema exists');
select has_table('app_private', 'profiles', 'profiles table exists');
select has_table('app_private', 'category_templates', 'category templates table exists');
select has_table('app_private', 'goal_categories', 'goal categories table exists');
select has_table('app_private', 'action_templates', 'action templates table exists');
select has_table('app_private', 'personal_actions', 'personal actions table exists');
select has_table('app_private', 'routines', 'routines table exists');
select has_table('app_private', 'routine_opportunities', 'opportunities table exists');
select has_table('app_private', 'promise_executions', 'executions table exists');
select has_table('app_private', 'execution_evidence', 'evidence table exists');
select has_table('app_private', 'routine_reviews', 'reviews table exists');
select has_index('app_private', 'promise_executions', 'promise_executions_one_open_per_user', 'one-open execution index exists');
select has_index('app_private', 'goal_categories', 'goal_categories_template_idx', 'goal category template index exists');
select has_index('app_private', 'promise_executions', 'promise_executions_opportunity_idx', 'execution opportunity index exists');
select ok(
  exists (
    select 1
      from pg_catalog.pg_constraint as table_constraint
     where table_constraint.conrelid = 'app_private.routine_opportunities'::regclass
       and table_constraint.contype in ('p', 'u')
       and table_constraint.conkey = array[
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'user_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'routine_id' and not attribute.attisdropped),
         (select attribute.attnum from pg_catalog.pg_attribute as attribute where attribute.attrelid = 'app_private.routine_opportunities'::regclass and attribute.attname = 'id' and not attribute.attisdropped)
       ]::smallint[]
  ),
  'opportunity composite key supports execution ownership foreign key'
);
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app_private' and c.relkind = 'r'), 10::bigint, 'exactly ten private tables exist');

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111'::uuid, 'user-a@example.test');
select throws_ok($$insert into app_private.goal_categories(user_id, custom_name, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', '   ', gen_random_uuid(), 'x')$$, '23514', null, 'blank custom category rejected');
select throws_ok($$insert into app_private.goal_categories(user_id, category_template_id, custom_name, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', 1, 'custom', gen_random_uuid(), 'x')$$, '23514', null, 'category template/custom xor enforced');
select throws_ok($$insert into app_private.routine_opportunities(user_id, routine_id, role, type) values ('11111111-1111-4111-8111-111111111111', gen_random_uuid(), 'primary', 'free')$$, '23503', null, 'opportunity parent FK enforced');
select throws_ok($$insert into app_private.execution_evidence(user_id, execution_id, modality, status, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', gen_random_uuid(), 'bogus', 'captured', gen_random_uuid(), 'x')$$, '23514', null, 'evidence modality check enforced');
select throws_ok($$insert into app_private.routine_reviews(user_id, routine_id, decision, before_snapshot, after_snapshot, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', gen_random_uuid(), 'bogus', '{}'::jsonb, '{}'::jsonb, gen_random_uuid(), 'x')$$, '23514', null, 'review decision check enforced');
select throws_ok($$insert into app_private.category_templates(slug, sort_order, name) values ('invalid-blank-name', 9001, '   ')$$, '23514', null, 'template trimmed name check enforced');
select throws_ok($$insert into app_private.category_templates(slug, sort_order, name) values ('invalid-long-name', 9002, repeat('x', 41))$$, '23514', null, 'template name length enforced');
select throws_ok($$insert into app_private.routines(user_id, goal_category_id, direction, minimum_text, normal_text, modality, timezone, frequency_per_week, trial_started_at, trial_ends_at, command_id, command_hash, personal_action_id, action_template_id, action_name_snapshot) values ('11111111-1111-4111-8111-111111111111', gen_random_uuid(), 'd', 'm', 'n', 'timer', 'UTC', 8, now(), now() + interval '1 day', gen_random_uuid(), 'x', gen_random_uuid(), null, 'Snapshot action')$$, '23514', null, 'routine frequency bounds enforced');
select throws_ok($$insert into app_private.routines(user_id, goal_category_id, direction, minimum_text, normal_text, modality, timezone, frequency_per_week, trial_started_at, trial_ends_at, command_id, command_hash, personal_action_id, action_template_id, action_name_snapshot) values ('11111111-1111-4111-8111-111111111111', gen_random_uuid(), 'd', 'm', 'n', 'timer', 'UTC', 1, now(), now() - interval '1 day', gen_random_uuid(), 'x', gen_random_uuid(), null, 'Snapshot action')$$, '23514', null, 'routine trial order enforced');

select test_helpers.create_test_user('22222222-2222-4222-8222-222222222222'::uuid, 'user-b@example.test');
insert into app_private.category_templates(slug, sort_order, name)
values ('test-movement', 99, 'Movement') returning id \gset category_
with inserted_action_template as (
  insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, modality, primary_opportunity_type)
  values ((select id from app_private.category_templates where name = 'Movement'), 'default-frequency', 1, 'Default frequency', 'm', 'n', 60, 'timer', 'free')
  returning frequency_per_week
)
select is(
  (select frequency_per_week from inserted_action_template),
  3,
  'omitted action template frequency defaults to three'
);
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates where name = 'Movement'), 'null-frequency', 2, 'Null frequency', 'm', 'n', 60, 'timer', null, 'free')$$, '23502', null, 'null action template frequency rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates where name = 'Movement'), 'out-of-range-frequency', 3, 'Out of range frequency', 'm', 'n', 60, 'timer', 8, 'free')$$, '23514', null, 'action template frequency bounds enforced');
insert into app_private.goal_categories(user_id, category_template_id, command_id, command_hash)
values ('11111111-1111-4111-8111-111111111111', :category_id, gen_random_uuid(), 'goal-a') returning id \gset goal_
insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, modality, frequency_per_week, primary_opportunity_type)
values (:category_id, 'walk', 4, 'Walk', 'Walk briefly', 'Walk normally', 60, 'timer', 3, 'time_window') returning id \gset template_
insert into app_private.personal_actions(user_id, goal_category_id, action_template_id, name, minimum_text, normal_text, target_seconds, modality, command_id, command_hash)
values ('11111111-1111-4111-8111-111111111111', :'goal_id', :template_id, 'Walk', 'Walk briefly', 'Walk normally', 60, 'timer', gen_random_uuid(), 'action-a') returning id \gset action_
insert into app_private.routines(user_id, goal_category_id, personal_action_id, direction, minimum_text, normal_text, target_seconds, modality, timezone, frequency_per_week, trial_started_at, trial_ends_at, command_id, command_hash)
values ('11111111-1111-4111-8111-111111111111', :'goal_id', :'action_id', 'Walk daily', 'Walk briefly', 'Walk normally', 60, 'timer', 'UTC', 3, now(), now() + interval '7 days', gen_random_uuid(), 'routine-a') returning id \gset routine_
insert into app_private.routine_opportunities(user_id, routine_id, role, type, weekday, local_time, window_minutes)
values ('11111111-1111-4111-8111-111111111111', :'routine_id', 'primary', 'time_window', 1, '09:00', 30) returning id \gset opportunity_
insert into app_private.routines(user_id, goal_category_id, personal_action_id, direction, minimum_text, normal_text, target_seconds, modality, timezone, frequency_per_week, trial_started_at, trial_ends_at, command_id, command_hash)
values ('11111111-1111-4111-8111-111111111111', :'goal_id', :'action_id', 'Stretch daily', 'Walk briefly', 'Walk normally', 60, 'timer', 'UTC', 3, now(), now() + interval '7 days', gen_random_uuid(), 'routine-b') returning id \gset other_routine_
insert into app_private.routine_opportunities(user_id, routine_id, role, type, weekday, local_time, window_minutes)
values ('11111111-1111-4111-8111-111111111111', :'other_routine_id', 'primary', 'time_window', 2, '09:00', 30) returning id \gset other_opportunity_
select throws_ok($$insert into app_private.promise_executions(user_id, routine_id, opportunity_id, started_at, ended_at, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', (select id from app_private.routines where command_hash = 'routine-a'), (select id from app_private.routine_opportunities where routine_id = (select id from app_private.routines where command_hash = 'routine-b') and role = 'primary'), now(), now(), gen_random_uuid(), 'exec-cross-routine')$$, '23503', null, 'cross-routine execution opportunity rejected');
insert into app_private.promise_executions(user_id, routine_id, opportunity_id, started_at, command_id, command_hash)
values ('11111111-1111-4111-8111-111111111111', :'routine_id', :'opportunity_id', now(), gen_random_uuid(), 'exec-a') returning id \gset execution_
insert into app_private.execution_evidence(user_id, execution_id, modality, command_id, command_hash)
values ('11111111-1111-4111-8111-111111111111', :'execution_id', 'timer', gen_random_uuid(), 'evidence-a');

select is((select count(*) from app_private.promise_executions e join app_private.routines r on r.user_id = e.user_id and r.id = e.routine_id join app_private.goal_categories g on g.user_id = r.user_id and g.id = r.goal_category_id where e.user_id = '11111111-1111-4111-8111-111111111111'::uuid), 1::bigint, 'complete owner chain inserts and queries');
select throws_ok(format($$insert into app_private.routines(user_id, goal_category_id, action_template_id, direction, minimum_text, normal_text, modality, timezone, frequency_per_week, trial_started_at, trial_ends_at, command_id, command_hash) values ('22222222-2222-4222-8222-222222222222', %L::uuid, %s, 'x', 'm', 'n', 'simple_confirm', 'UTC', 1, now(), now()+interval '1 day', gen_random_uuid(), 'x')$$, :'goal_id', :template_id), '23503', null, 'cross-owner goal FK rejected');
select throws_ok(format($$insert into app_private.routine_opportunities(user_id, routine_id, role, type, weekday, local_time, window_minutes) values ('22222222-2222-4222-8222-222222222222', %L::uuid, 'alternative', 'time_window', 1, '10:00', 30)$$, :'routine_id'), '23503', null, 'cross-owner opportunity FK rejected');
select throws_ok(format($$insert into app_private.routine_opportunities(user_id, routine_id, role, type, weekday, local_time, window_minutes) values ('11111111-1111-4111-8111-111111111111', %L::uuid, 'primary', 'time_window', 2, '10:00', 30)$$, :'routine_id'), '23505', null, 'duplicate opportunity role rejected');
select throws_ok(format($$insert into app_private.promise_executions(user_id, routine_id, started_at, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', %L::uuid, now(), gen_random_uuid(), 'exec-b')$$, :'routine_id'), '23505', null, 'second open execution rejected');
select throws_ok($$update app_private.routines set state = 'bogus' where user_id = '11111111-1111-4111-8111-111111111111'::uuid$$, '23514', null, 'invalid routine state rejected');
select throws_ok($$update app_private.promise_executions set outcome = 'bogus' where user_id = '11111111-1111-4111-8111-111111111111'::uuid$$, '23514', null, 'invalid execution outcome rejected');
select throws_ok(format($$insert into app_private.routine_opportunities(user_id, routine_id, role, type, weekday, local_time, window_minutes) values ('11111111-1111-4111-8111-111111111111', %L::uuid, 'alternative', 'bogus', 2, '10:00', 30)$$, :'routine_id'), '23514', null, 'invalid opportunity type rejected');
select throws_ok($$update app_private.promise_executions set ended_at = started_at - interval '1 second' where user_id = '11111111-1111-4111-8111-111111111111'::uuid$$, '23514', null, 'execution timestamp order rejected');
select throws_ok(format($$update app_private.promise_executions set ended_at = started_at + interval '1 day', minimum_completed_at = started_at + interval '2 days' where id = %L::uuid$$, :'execution_id'), '23514', null, 'completion timestamp order rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, minimum_amount, normal_amount, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates limit 1), 'bad-timer-amount', 5, 'Bad timer', 'm', 'n', 60, 1, 2, 'timer', 3, 'free')$$, '23514', null, 'timer amount shape rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates limit 1), 'bad-timer-target', 6, 'Bad timer', 'm', 'n', 'timer', 3, 'free')$$, '23514', null, 'timer target shape rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates limit 1), 'bad-number-amount', 7, 'Bad number', 'm', 'n', 'number', 3, 'free')$$, '23514', null, 'number amount/unit shape rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, unit, minimum_amount, normal_amount, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates limit 1), 'bad-number-target', 8, 'Bad number', 'm', 'n', 2, 'count', 1, 2, 'number', 3, 'free')$$, '23514', null, 'number target shape rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, unit, minimum_amount, normal_amount, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates limit 1), 'bad-amount', 9, 'Bad amount', 'm', 'n', 'count', 'NaN'::numeric, 2, 'number', 3, 'free')$$, '23514', null, 'non-finite amount rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, unit, minimum_amount, normal_amount, modality, frequency_per_week, primary_opportunity_type) values ((select id from app_private.category_templates limit 1), 'bad-order', 10, 'Bad order', 'm', 'n', 'count', 3, 2, 'number', 3, 'free')$$, '23514', null, 'amount order rejected');
select throws_ok($$insert into app_private.category_templates(slug, sort_order, name) values ('invalid-tab-name', 9003, E'\t')$$, '23514', null, 'tab-only category template name rejected');
select throws_ok($$insert into app_private.goal_categories(user_id, custom_name, custom_reason, command_id, command_hash) values ('11111111-1111-4111-8111-111111111111', 'Whitespace reason', E'\n', gen_random_uuid(), 'goal-whitespace-reason')$$, '23514', null, 'newline-only custom category reason rejected');
select throws_ok($$insert into app_private.action_templates(category_template_id, slug, sort_order, name, minimum_text, normal_text, target_seconds, modality, frequency_per_week, primary_opportunity_type, primary_opportunity_label) values ((select id from app_private.category_templates limit 1), 'whitespace-opportunity-label', 11, 'Whitespace opportunity label', 'm', 'n', 60, 'timer', 3, 'free', E'\t')$$, '23514', null, 'tab-only primary opportunity label rejected');
select throws_ok(format($$update app_private.routine_opportunities set label = E'\t' where id = %L::uuid$$, :'opportunity_id'), '23514', null, 'tab-only opportunity label rejected');
select throws_ok(format($$update app_private.routine_opportunities set type = 'after_action', weekday = null, local_time = null, window_minutes = null, after_action = E'\n', context = null where id = %L::uuid$$, :'opportunity_id'), '23514', null, 'newline-only after-action opportunity rejected');
select throws_ok(format($$update app_private.routine_opportunities set type = 'context', weekday = null, local_time = null, window_minutes = null, after_action = E'\t' where id = %L::uuid$$, :'opportunity_id'), '23514', null, 'tab-only context opportunity rejected');
select throws_ok(format($$update app_private.execution_evidence set note = E'\n' where execution_id = %L::uuid$$, :'execution_id'), '23514', null, 'newline-only evidence note rejected');
select throws_ok(format($$update app_private.execution_evidence set command_hash = E'\t' where execution_id = %L::uuid$$, :'execution_id'), '23514', null, 'tab-only evidence command hash rejected');
select * from finish();

rollback;
