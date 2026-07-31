begin;
create extension if not exists pgtap with schema extensions;
\set test_helpers_included true
\ir 000_test_helpers.sql
\unset test_helpers_included
select plan(14);

select test_helpers.create_test_user('11111111-1111-4111-8111-111111111111','user-a@example.test');
select test_helpers.create_test_user('22222222-2222-4222-8222-222222222222','user-b@example.test');
insert into app_private.goal_categories(user_id,category_template_id,command_id,command_hash)
select
  '11111111-1111-4111-8111-111111111111',
  id,
  gen_random_uuid(),
  'g'
from app_private.category_templates
where slug = 'body-health';
insert into app_private.routines(user_id,goal_category_id,action_template_id,direction,minimum_text,normal_text,modality,timezone,frequency_per_week,trial_started_at,trial_ends_at,command_id,command_hash)
select
  goal_category.user_id,
  goal_category.id,
  action_template.id,
  'Photo',
  'Take one',
  'Take one',
  'photo',
  'UTC',
  1,
  now(),
  now()+interval '1 day',
  gen_random_uuid(),
  'r'
from app_private.goal_categories as goal_category
join app_private.action_templates as action_template
  on action_template.category_template_id = goal_category.category_template_id
 and action_template.slug = 'walking'
where goal_category.user_id='11111111-1111-4111-8111-111111111111';

create temporary table table_storage_main_ids(id uuid) on commit drop;
with inserted_execution as (
  insert into app_private.promise_executions(user_id,routine_id,command_id,command_hash)
  select user_id,id,gen_random_uuid(),'main'
  from app_private.routines where user_id='11111111-1111-4111-8111-111111111111'
  returning id
)
insert into table_storage_main_ids(id)
select id from inserted_execution;
insert into app_private.execution_evidence(user_id,execution_id,modality,status,object_path,command_id,command_hash)
select '11111111-1111-4111-8111-111111111111', id, 'photo', 'pending_upload',
 '11111111-1111-4111-8111-111111111111/' || id || '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg',gen_random_uuid(),'main-e'
from table_storage_main_ids;

create temporary table table_storage_mime_ids(id uuid) on commit drop;
with inserted_execution as (
  insert into app_private.promise_executions(user_id,routine_id,ended_at,command_id,command_hash)
  select user_id,id,clock_timestamp()+interval '1 second',gen_random_uuid(),'mime'
  from app_private.routines where user_id='11111111-1111-4111-8111-111111111111'
  returning id
)
insert into table_storage_mime_ids(id)
select id from inserted_execution;
insert into app_private.execution_evidence(user_id,execution_id,modality,status,object_path,command_id,command_hash)
select '11111111-1111-4111-8111-111111111111', id, 'photo', 'pending_upload',
 '11111111-1111-4111-8111-111111111111/' || id || '/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg',gen_random_uuid(),'mime-e'
from table_storage_mime_ids;

create temporary table table_storage_size_ids(id uuid) on commit drop;
with inserted_execution as (
  insert into app_private.promise_executions(user_id,routine_id,ended_at,command_id,command_hash)
  select user_id,id,clock_timestamp()+interval '1 second',gen_random_uuid(),'size'
  from app_private.routines where user_id='11111111-1111-4111-8111-111111111111'
  returning id
)
insert into table_storage_size_ids(id)
select id from inserted_execution;
insert into app_private.execution_evidence(user_id,execution_id,modality,status,object_path,command_id,command_hash)
select '11111111-1111-4111-8111-111111111111', id, 'photo', 'pending_upload',
 '11111111-1111-4111-8111-111111111111/' || id || '/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg',gen_random_uuid(),'size-e'
from table_storage_size_ids;

select id as storage_main_id from table_storage_main_ids \gset
select id as storage_mime_id from table_storage_mime_ids \gset
select id as storage_size_id from table_storage_size_ids \gset

select is((select public from storage.buckets where id='promise-evidence'),false,'bucket is private');
select is((select file_size_limit from storage.buckets where id='promise-evidence'),6291456::bigint,'bucket has exact size limit');
select is((select allowed_mime_types from storage.buckets where id='promise-evidence'),array['image/jpeg']::text[],'bucket allows jpeg only');
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111');
select lives_ok(format($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/%s/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg',
 '11111111-1111-4111-8111-111111111111','{"mimetype":"image/jpeg","size":1024}')$$, :'storage_main_id'),'owner can insert matching jpeg object');
select is((select count(*) from storage.objects where bucket_id='promise-evidence'),1::bigint,'owner can read own object');
select throws_ok(format($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/%s/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg',
 '11111111-1111-4111-8111-111111111111','{"mimetype":"image/jpeg","size":1024}')$$, :'storage_main_id'),'42501',null,'owner cannot insert different object path without matching reservation');
select throws_ok($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/00000000-0000-4000-8000-000000000000/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.jpg',
 '11111111-1111-4111-8111-111111111111','{"mimetype":"image/jpeg","size":10}')$$,'42501',null,'missing reservation rejected');
select test_helpers.authenticate_as('22222222-2222-4222-8222-222222222222');
select throws_ok(format($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/%s/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg',
 '22222222-2222-4222-8222-222222222222','{"mimetype":"image/jpeg","size":10}')$$, :'storage_main_id'),'42501',null,'cross-owner reservation/path insert rejected');
select test_helpers.authenticate_as('11111111-1111-4111-8111-111111111111');
select throws_ok(format($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/%s/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg',
 '11111111-1111-4111-8111-111111111111','{"mimetype":"image/png","size":10}')$$, :'storage_mime_id'),'42501',null,'wrong MIME rejected');
select throws_ok(format($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/%s/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg',
 '11111111-1111-4111-8111-111111111111','{"mimetype":"image/jpeg","size":6291457}')$$, :'storage_size_id'),'42501',null,'oversize rejected');
select throws_ok(format($$insert into storage.objects(bucket_id,name,owner_id,metadata)
values ('promise-evidence','11111111-1111-4111-8111-111111111111/%s/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg',
 '11111111-1111-4111-8111-111111111111','{"mimetype":"image/jpeg","size":10}')
on conflict (bucket_id,name) do update set metadata=excluded.metadata$$, :'storage_main_id'),'42501',null,'overwrite/upsert rejected');
with updated_objects as (
  update storage.objects
  set metadata='{"mimetype":"image/jpeg","size":1}'
  where bucket_id='promise-evidence'
  returning id
)
select is((select count(*) from updated_objects),0::bigint,'update denied by RLS (zero rows)');
select throws_ok($$delete from storage.objects where bucket_id='promise-evidence'$$, '42501', null, 'direct storage deletion is rejected');
select test_helpers.authenticate_as('22222222-2222-4222-8222-222222222222');
select is((select count(*) from storage.objects where bucket_id='promise-evidence'),0::bigint,'cross-owner read denied');
select * from finish();
rollback;
