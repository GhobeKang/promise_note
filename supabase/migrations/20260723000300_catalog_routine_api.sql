-- Promise Archive catalog, normalization, and owner-safe command/search API.
set search_path = pg_catalog, app_private, extensions;

create or replace function app_private.normalize_catalog_text(input_text text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select regexp_replace(lower(btrim(normalize(coalesce(input_text, ''), NFKC))), '[[:space:]]+', ' ', 'g')
$$;

create or replace function app_private.catalog_text_contains(input_text text, query_text text)
returns boolean
language sql
immutable
parallel safe
set search_path = pg_catalog, app_private
as $$
  select app_private.normalize_catalog_text(input_text) like
    '%' || replace(replace(replace(app_private.normalize_catalog_text(query_text), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%'
    escape E'\\'
$$;

alter table app_private.category_templates
  add column if not exists slug text,
  add column if not exists sort_order integer;
alter table app_private.action_templates
  add column if not exists slug text,
  add column if not exists sort_order integer,
  add column if not exists search_name_norm text;
alter table app_private.personal_actions
  add column if not exists search_name_norm text;

update app_private.category_templates set slug = app_private.normalize_catalog_text(name) where slug is null;
update app_private.action_templates set slug = app_private.normalize_catalog_text(name), search_name_norm = app_private.normalize_catalog_text(name) where slug is null or search_name_norm is null;
update app_private.personal_actions set search_name_norm = app_private.normalize_catalog_text(name) where search_name_norm is null;

alter table app_private.category_templates alter column slug set not null;
alter table app_private.category_templates alter column sort_order set not null;
alter table app_private.action_templates alter column slug set not null;
alter table app_private.action_templates alter column sort_order set not null;
alter table app_private.action_templates alter column search_name_norm set not null;
alter table app_private.personal_actions alter column search_name_norm set not null;

create unique index if not exists category_templates_slug_uidx on app_private.category_templates(slug);
create unique index if not exists category_templates_order_uidx on app_private.category_templates(sort_order);
create unique index if not exists action_templates_category_slug_uidx on app_private.action_templates(category_template_id, slug);
create index if not exists action_templates_search_idx on app_private.action_templates using btree (search_name_norm);
create index if not exists personal_actions_owner_search_idx on app_private.personal_actions(user_id, goal_category_id, search_name_norm);

create or replace function app_private.catalog_search_name_refresh()
returns trigger
language plpgsql
set search_path = pg_catalog, app_private
as $$
begin
  new.search_name_norm := app_private.normalize_catalog_text(new.name);
  return new;
end;
$$;

drop trigger if exists action_templates_search_norm on app_private.action_templates;
create trigger action_templates_search_norm before insert or update of name on app_private.action_templates for each row execute function app_private.catalog_search_name_refresh();
drop trigger if exists personal_actions_search_norm on app_private.personal_actions;
create trigger personal_actions_search_norm before insert or update of name on app_private.personal_actions for each row execute function app_private.catalog_search_name_refresh();

create or replace view api.category_templates
with (security_invoker = true)
as
select id, name, reason, state, created_at, updated_at, sort_order
from app_private.category_templates;

drop view if exists api.goal_categories;
create or replace view api.goal_categories
with (security_invoker = true)
as
select id, category_template_id, custom_name, custom_reason, state, created_at, updated_at
from app_private.goal_categories;

revoke all on api.category_templates, api.goal_categories from public, anon;
grant select on api.category_templates, api.goal_categories to authenticated;

create or replace function api.search_catalog_actions(p_search_query text default '', p_category_slug text default null)
returns table(source text, action_id text, category_id bigint, category_slug text, action_slug text, action_name text, minimum_text text, normal_text text, modality text, frequency_per_week integer)
language sql
security invoker
stable
set search_path = pg_catalog, app_private
as $$
  with q as (select app_private.normalize_catalog_text(p_search_query) as query_norm), templates as (
    select 'template'::text source, at.id::text action_id, ct.id category_id, ct.slug category_slug,
      at.slug action_slug, at.name action_name, at.minimum_text, at.normal_text, at.modality, at.frequency_per_week
    from app_private.action_templates at join app_private.category_templates ct on ct.id = at.category_template_id cross join q
    where ct.state = 'active'
      and (
        p_category_slug is null
        or ct.slug = app_private.normalize_catalog_text(p_category_slug)
        or exists (
          select 1
          from app_private.goal_categories gc
          where gc.user_id = auth.uid()
            and gc.id::text = p_category_slug
            and gc.category_template_id = ct.id
            and gc.state = 'active'
        )
      )
      and (q.query_norm = '' or app_private.catalog_text_contains(at.search_name_norm, q.query_norm) or app_private.catalog_text_contains(at.minimum_text, q.query_norm))
  ), personal as (
    select 'personal'::text, pa.id::text, gc.category_template_id, coalesce(ct.slug, 'custom'), pa.id::text,
      pa.name, pa.minimum_text, pa.normal_text, pa.modality, pa.frequency_per_week
    from app_private.personal_actions pa join app_private.goal_categories gc on gc.id = pa.goal_category_id and gc.user_id = pa.user_id
      left join app_private.category_templates ct on ct.id = gc.category_template_id cross join q
    where pa.user_id = auth.uid() and gc.state <> 'archived'
      and (
        p_category_slug is null
        or coalesce(ct.slug, 'custom') = app_private.normalize_catalog_text(p_category_slug)
        or gc.id::text = p_category_slug
      )
      and (q.query_norm = '' or app_private.catalog_text_contains(pa.search_name_norm, q.query_norm) or app_private.catalog_text_contains(pa.minimum_text, q.query_norm))
  ) select * from templates union all select * from personal
  order by category_id nulls last, action_name;
$$;

create or replace function app_private.public_goal_category_json(category_record app_private.goal_categories)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (category_record).id,
    'category_template_id', (category_record).category_template_id,
    'custom_name', (category_record).custom_name,
    'custom_reason', (category_record).custom_reason,
    'state', (category_record).state,
    'created_at', (category_record).created_at,
    'updated_at', (category_record).updated_at
  );
$$;

create or replace function app_private.public_personal_action_json(action_record app_private.personal_actions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (action_record).id,
    'goal_category_id', (action_record).goal_category_id,
    'name', (action_record).name,
    'minimum_text', (action_record).minimum_text,
    'normal_text', (action_record).normal_text,
    'modality', (action_record).modality,
    'frequency_per_week', (action_record).frequency_per_week,
    'unit', (action_record).unit,
    'minimum_amount', (action_record).minimum_amount,
    'normal_amount', (action_record).normal_amount,
    'target_seconds', (action_record).target_seconds
  );
$$;

revoke all on function app_private.public_goal_category_json(app_private.goal_categories) from public, anon;
revoke all on function app_private.public_personal_action_json(app_private.personal_actions) from public, anon;
grant execute on function app_private.public_goal_category_json(app_private.goal_categories) to authenticated;
grant execute on function app_private.public_personal_action_json(app_private.personal_actions) to authenticated;
grant execute on function app_private.normalize_catalog_text(text) to authenticated;
grant execute on function app_private.catalog_text_contains(text,text) to authenticated;
grant execute on function app_private.catalog_search_name_refresh() to authenticated;

create or replace function app_private.find_goal_category_command(request_command_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, app_private
as $$
  select command_entry
  from app_private.goal_categories as goal_category
  cross join lateral jsonb_array_elements(coalesce(goal_category.result_receipt->'command_history', '[]'::jsonb)) as command_entries(command_entry)
  where goal_category.user_id = auth.uid()
    and command_entries.command_entry->>'command_id' = request_command_id::text
  order by goal_category.created_at, command_entries.command_entry->>'command_id'
  limit 1
$$;
grant execute on function app_private.find_goal_category_command(uuid) to authenticated;
-- The row is the durable command receipt. State changes preserve its history.
create unique index if not exists goal_categories_command_uidx on app_private.goal_categories(user_id, command_id);
create unique index if not exists personal_actions_command_uidx on app_private.personal_actions(user_id, command_id);
grant update (state, command_id, command_hash, result_receipt) on app_private.goal_categories to authenticated;

-- This migration was not recorded on the remote database after an earlier
-- composite-return implementation was deployed. PostgreSQL cannot replace a
-- function when its return type changes, so remove only that exact legacy
-- overload before installing the JSON API contract below. Without CASCADE,
-- PostgreSQL will stop the migration if a dependent object still exists.
drop function if exists api.create_goal_category(bigint, text, text, uuid, text);
create or replace function api.create_goal_category(category_template_id bigint default null, custom_name text default null, custom_reason text default null, command_id uuid default null, command_hash text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
<<create_goal_category_rpc>>
declare uid uuid:=auth.uid(); existing app_private.goal_categories; result app_private.goal_categories; command_entry jsonb; request_payload jsonb; response_payload jsonb;
begin
 if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if create_goal_category_rpc.command_id is null or create_goal_category_rpc.command_hash is null or btrim(create_goal_category_rpc.command_hash)='' then raise exception 'command receipt required' using errcode='22023'; end if;
 request_payload:=jsonb_build_object('category_template_id',create_goal_category_rpc.category_template_id,'custom_name',nullif(btrim(create_goal_category_rpc.custom_name),''),'custom_reason',nullif(btrim(create_goal_category_rpc.custom_reason),''));
 command_entry:=app_private.find_goal_category_command(create_goal_category_rpc.command_id);
 if command_entry is not null then if command_entry->>'command_kind'<>'create_goal_category' or command_entry->>'command_hash'<>create_goal_category_rpc.command_hash or command_entry->'request'<>request_payload then raise exception 'command replay conflict' using errcode='23505'; end if; return command_entry->'result'; end if;
 select * into existing from app_private.goal_categories where user_id=uid and app_private.goal_categories.command_id=create_goal_category_rpc.command_id;
 if existing.id is not null then raise exception 'command replay conflict' using errcode='23505'; end if;
 if (create_goal_category_rpc.category_template_id is null) = (create_goal_category_rpc.custom_name is null) then raise exception 'category template/custom xor required' using errcode='22023'; end if;
 if create_goal_category_rpc.custom_name is not null and create_goal_category_rpc.custom_reason is null then raise exception 'custom category reason required' using errcode='22023'; end if;
 insert into app_private.goal_categories(user_id,category_template_id,custom_name,custom_reason,command_id,command_hash,result_receipt) values(uid,create_goal_category_rpc.category_template_id,nullif(btrim(create_goal_category_rpc.custom_name),''),nullif(btrim(create_goal_category_rpc.custom_reason),''),create_goal_category_rpc.command_id,create_goal_category_rpc.command_hash,'{}'::jsonb) returning * into result;
 response_payload:=app_private.public_goal_category_json(result);
 update app_private.goal_categories set result_receipt=jsonb_build_object('status','created','command_history',jsonb_build_array(jsonb_build_object('command_id',create_goal_category_rpc.command_id::text,'command_hash',create_goal_category_rpc.command_hash,'command_kind','create_goal_category','request',request_payload,'result',response_payload))) where id=result.id;
 return response_payload;
end; $$;

drop function if exists api.create_personal_action(uuid, text, text, text, text, uuid, text, integer, text, numeric, numeric, integer);
create or replace function api.create_personal_action(category_id uuid, action_name text, minimum_text text, normal_text text, action_modality text, command_id uuid, command_hash text, action_frequency_per_week integer default 3, action_unit text default null, action_minimum_amount numeric default null, action_normal_amount numeric default null, action_target_seconds integer default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
<<create_personal_action_rpc>>
declare uid uuid:=auth.uid(); existing app_private.personal_actions; result app_private.personal_actions; normalized_name text:=app_private.normalize_catalog_text($2);
begin
 if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if create_personal_action_rpc.command_id is null or create_personal_action_rpc.command_hash is null or btrim(create_personal_action_rpc.command_hash)='' then raise exception 'command receipt required' using errcode='22023'; end if;
 select * into existing from app_private.personal_actions where user_id=uid and app_private.personal_actions.command_id=create_personal_action_rpc.command_id;
 if existing.id is not null then if existing.command_hash<>create_personal_action_rpc.command_hash then raise exception 'command replay conflict' using errcode='23505'; end if; return app_private.public_personal_action_json(existing); end if;
 if not exists (select 1 from app_private.goal_categories where id=create_personal_action_rpc.category_id and user_id=uid and state <> 'archived') then raise exception 'category not found' using errcode='P0002'; end if;
 select * into existing from app_private.personal_actions where user_id=uid and goal_category_id=create_personal_action_rpc.category_id and search_name_norm=normalized_name order by created_at limit 1;
 if existing.id is not null then if existing.minimum_text<>btrim(create_personal_action_rpc.minimum_text) or existing.normal_text<>btrim(create_personal_action_rpc.normal_text) or existing.modality<>create_personal_action_rpc.action_modality or existing.frequency_per_week<>create_personal_action_rpc.action_frequency_per_week or existing.unit is distinct from create_personal_action_rpc.action_unit or existing.minimum_amount is distinct from create_personal_action_rpc.action_minimum_amount or existing.normal_amount is distinct from create_personal_action_rpc.action_normal_amount or existing.target_seconds is distinct from create_personal_action_rpc.action_target_seconds then raise exception 'duplicate personal action conflicts' using errcode='23505'; end if; return app_private.public_personal_action_json(existing); end if;
 insert into app_private.personal_actions(user_id,goal_category_id,name,minimum_text,normal_text,modality,frequency_per_week,unit,minimum_amount,normal_amount,target_seconds,command_id,command_hash,result_receipt) values(uid,create_personal_action_rpc.category_id,btrim(create_personal_action_rpc.action_name),btrim(create_personal_action_rpc.minimum_text),btrim(create_personal_action_rpc.normal_text),create_personal_action_rpc.action_modality,create_personal_action_rpc.action_frequency_per_week,create_personal_action_rpc.action_unit,create_personal_action_rpc.action_minimum_amount,create_personal_action_rpc.action_normal_amount,create_personal_action_rpc.action_target_seconds,create_personal_action_rpc.command_id,create_personal_action_rpc.command_hash,jsonb_build_object('status','created','command_id',create_personal_action_rpc.command_id::text,'command_hash',create_personal_action_rpc.command_hash)) returning * into result; return app_private.public_personal_action_json(result);
end; $$;

drop function if exists api.set_goal_category_state(uuid, text, uuid, text);
create or replace function api.set_goal_category_state(category_id uuid, requested_state text, command_id uuid, command_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
<<set_goal_category_state_rpc>>
declare uid uuid:=auth.uid(); result app_private.goal_categories; open_count bigint; history jsonb; command_entry jsonb; response_payload jsonb;
begin
 if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if set_goal_category_state_rpc.command_id is null or set_goal_category_state_rpc.command_hash is null or btrim(set_goal_category_state_rpc.command_hash)='' then raise exception 'command receipt required' using errcode='22023'; end if;
 if set_goal_category_state_rpc.requested_state not in ('active','resting','archived') then raise exception 'invalid category state' using errcode='22023'; end if;
 command_entry:=app_private.find_goal_category_command(set_goal_category_state_rpc.command_id);
 if command_entry is not null then if command_entry->>'command_kind'<>'set_goal_category_state' or command_entry->>'command_hash'<>set_goal_category_state_rpc.command_hash or command_entry->>'category_id'<>set_goal_category_state_rpc.category_id::text or command_entry->>'requested_state'<>set_goal_category_state_rpc.requested_state then raise exception 'command replay conflict' using errcode='23505'; end if; return command_entry->'result'; end if;
 select * into result from app_private.goal_categories where id=set_goal_category_state_rpc.category_id and user_id=uid for update; if result.id is null then raise exception 'category not found' using errcode='P0002'; end if;
 history:=coalesce(result.result_receipt->'command_history','[]'::jsonb);
 if set_goal_category_state_rpc.requested_state<>result.state then select count(*) into open_count from app_private.promise_executions pe join app_private.routines r on r.id=pe.routine_id and r.user_id=uid where r.goal_category_id=set_goal_category_state_rpc.category_id and pe.ended_at is null; if open_count>0 and set_goal_category_state_rpc.requested_state in ('resting','archived') then raise exception 'open execution blocks category state transition' using errcode='55006'; end if; end if;
 update app_private.goal_categories set state=set_goal_category_state_rpc.requested_state,command_id=set_goal_category_state_rpc.command_id,command_hash=set_goal_category_state_rpc.command_hash,result_receipt=jsonb_build_object('status','updated','state',set_goal_category_state_rpc.requested_state,'command_history',history) where id=set_goal_category_state_rpc.category_id returning * into result;
 response_payload:=app_private.public_goal_category_json(result);
 update app_private.goal_categories set result_receipt=jsonb_set(result_receipt,'{command_history}',history || jsonb_build_array(jsonb_build_object('command_id',set_goal_category_state_rpc.command_id::text,'command_hash',set_goal_category_state_rpc.command_hash,'command_kind','set_goal_category_state','category_id',set_goal_category_state_rpc.category_id::text,'requested_state',set_goal_category_state_rpc.requested_state,'result',response_payload))) where id=result.id;
 return response_payload;
end; $$;

drop function if exists api.update_goal_category(uuid, text, text, uuid, text);
create or replace function api.update_goal_category(category_id uuid, updated_custom_name text, updated_custom_reason text, command_id uuid, command_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
<<update_goal_category_rpc>>
declare uid uuid:=auth.uid(); result app_private.goal_categories; history jsonb; command_entry jsonb; request_payload jsonb; response_payload jsonb;
begin
 if uid is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if update_goal_category_rpc.command_id is null or update_goal_category_rpc.command_hash is null or btrim(update_goal_category_rpc.command_hash)='' then raise exception 'command receipt required' using errcode='22023'; end if;
 request_payload:=jsonb_build_object('custom_name',nullif(btrim(update_goal_category_rpc.updated_custom_name),''),'custom_reason',nullif(btrim(update_goal_category_rpc.updated_custom_reason),''));
 command_entry:=app_private.find_goal_category_command(update_goal_category_rpc.command_id);
 if command_entry is not null then if command_entry->>'command_kind'<>'update_goal_category' or command_entry->>'command_hash'<>update_goal_category_rpc.command_hash or command_entry->>'category_id'<>update_goal_category_rpc.category_id::text or command_entry->'request'<>request_payload then raise exception 'command replay conflict' using errcode='23505'; end if; return command_entry->'result'; end if;
 select * into result from app_private.goal_categories where id=update_goal_category_rpc.category_id and user_id=uid for update;
 if result.id is null then raise exception 'category not found' using errcode='P0002'; end if;
 if result.custom_name is null then raise exception 'template category cannot be renamed' using errcode='22023'; end if;
 history:=coalesce(result.result_receipt->'command_history','[]'::jsonb);
 if nullif(btrim(update_goal_category_rpc.updated_custom_name),'') is null or nullif(btrim(update_goal_category_rpc.updated_custom_reason),'') is null then raise exception 'custom category name and reason required' using errcode='22023'; end if;
 update app_private.goal_categories set custom_name=btrim(update_goal_category_rpc.updated_custom_name),custom_reason=btrim(update_goal_category_rpc.updated_custom_reason),command_id=update_goal_category_rpc.command_id,command_hash=update_goal_category_rpc.command_hash,result_receipt=jsonb_build_object('status','updated','command_history',history) where id=update_goal_category_rpc.category_id returning * into result;
 response_payload:=app_private.public_goal_category_json(result);
 update app_private.goal_categories set result_receipt=jsonb_set(result_receipt,'{command_history}',history || jsonb_build_array(jsonb_build_object('command_id',update_goal_category_rpc.command_id::text,'command_hash',update_goal_category_rpc.command_hash,'command_kind','update_goal_category','category_id',update_goal_category_rpc.category_id::text,'request',request_payload,'result',response_payload))) where id=result.id;
 return response_payload;
end; $$;

drop function if exists api.activate_goal_category(uuid, uuid, text);
create or replace function api.activate_goal_category(category_id uuid, command_id uuid, command_hash text)
returns jsonb language sql security invoker set search_path = '' as $$ select api.set_goal_category_state(category_id, 'active', command_id, command_hash) $$;
drop function if exists api.rest_goal_category(uuid, uuid, text);
create or replace function api.rest_goal_category(category_id uuid, command_id uuid, command_hash text)
returns jsonb language sql security invoker set search_path = '' as $$ select api.set_goal_category_state(category_id, 'resting', command_id, command_hash) $$;
drop function if exists api.archive_goal_category(uuid, uuid, text);
create or replace function api.archive_goal_category(category_id uuid, command_id uuid, command_hash text)
returns jsonb language sql security invoker set search_path = '' as $$ select api.set_goal_category_state(category_id, 'archived', command_id, command_hash) $$;
drop function if exists api.restore_goal_category(uuid, uuid, text);
create or replace function api.restore_goal_category(category_id uuid, command_id uuid, command_hash text)
returns jsonb language sql security invoker set search_path = '' as $$ select api.set_goal_category_state(category_id, 'active', command_id, command_hash) $$;

revoke all on function api.search_catalog_actions(text,text) from public, anon;
revoke all on function api.create_goal_category(bigint,text,text,uuid,text) from public, anon;
revoke all on function api.create_personal_action(uuid,text,text,text,text,uuid,text,integer,text,numeric,numeric,integer) from public, anon;
revoke all on function api.set_goal_category_state(uuid,text,uuid,text) from public, anon;
revoke all on function api.update_goal_category(uuid,text,text,uuid,text) from public, anon;
revoke all on function api.activate_goal_category(uuid,uuid,text) from public, anon;
revoke all on function api.rest_goal_category(uuid,uuid,text) from public, anon;
revoke all on function api.archive_goal_category(uuid,uuid,text) from public, anon;
revoke all on function api.restore_goal_category(uuid,uuid,text) from public, anon;
grant execute on function api.search_catalog_actions(text,text) to authenticated;
grant execute on function api.create_goal_category(bigint,text,text,uuid,text) to authenticated;
grant execute on function api.create_personal_action(uuid,text,text,text,text,uuid,text,integer,text,numeric,numeric,integer) to authenticated;
grant execute on function api.set_goal_category_state(uuid,text,uuid,text) to authenticated;
grant execute on function api.update_goal_category(uuid,text,text,uuid,text) to authenticated;
grant execute on function api.activate_goal_category(uuid,uuid,text) to authenticated;
grant execute on function api.rest_goal_category(uuid,uuid,text) to authenticated;
grant execute on function api.archive_goal_category(uuid,uuid,text) to authenticated;
grant execute on function api.restore_goal_category(uuid,uuid,text) to authenticated;

-- Routine lifecycle read views and state wrappers. Create/update/list/get RPCs are
-- defined in the execution/evidence migration; these additions avoid overloading
-- those RPC names while exposing owner-scoped PostgREST views for list/detail.
create or replace view api.routines
with (security_invoker = true)
as
select
  r.id,
  r.goal_category_id,
  r.personal_action_id,
  r.action_template_id,
  case when r.personal_action_id is not null then 'personal' else 'template' end as action_source,
  coalesce(pa.name, at.name) as action_name,
  r.direction,
  r.minimum_text,
  r.normal_text,
  r.modality,
  r.unit,
  r.minimum_amount,
  r.normal_amount,
  r.target_seconds,
  r.timezone,
  r.frequency_per_week,
  r.trial_started_at,
  r.trial_ends_at,
  r.state,
  r.created_at,
  r.updated_at
from app_private.routines r
left join app_private.personal_actions pa on pa.user_id = r.user_id and pa.id = r.personal_action_id
left join app_private.action_templates at on at.id = r.action_template_id;

create or replace view api.routine_details
with (security_invoker = true)
as
select
  r.id,
  r.goal_category_id,
  r.personal_action_id,
  r.action_template_id,
  case when r.personal_action_id is not null then 'personal' else 'template' end as action_source,
  coalesce(pa.name, at.name) as action_name,
  r.direction,
  r.minimum_text,
  r.normal_text,
  r.modality,
  r.unit,
  r.minimum_amount,
  r.normal_amount,
  r.target_seconds,
  r.timezone,
  r.frequency_per_week,
  r.trial_started_at,
  r.trial_ends_at,
  r.state,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', o.id,
          'role', o.role,
          'type', o.type,
          'label', o.label,
          'weekday', o.weekday,
          'local_time', o.local_time,
          'window_minutes', o.window_minutes,
          'after_action', o.after_action,
          'context', o.context
        )
        order by o.role
      )
      from app_private.routine_opportunities o
      where o.user_id = r.user_id and o.routine_id = r.id
    ),
    '[]'::jsonb
  ) as opportunities,
  r.created_at,
  r.updated_at
from app_private.routines r
left join app_private.personal_actions pa on pa.user_id = r.user_id and pa.id = r.personal_action_id
left join app_private.action_templates at on at.id = r.action_template_id;

drop function if exists api.archive_routine(uuid, uuid, text);
create or replace function api.archive_routine(
  p_routine_id uuid,
  p_command_id uuid,
  p_command_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return api.set_routine_state(p_routine_id, 'archived', p_command_id, p_command_hash);
end;
$$;

drop function if exists api.restore_routine(uuid, uuid, text);
create or replace function api.restore_routine(
  p_routine_id uuid,
  p_command_id uuid,
  p_command_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return api.set_routine_state(p_routine_id, 'active', p_command_id, p_command_hash);
end;
$$;

revoke all on api.routines, api.routine_details from public, anon;
grant select on api.routines, api.routine_details to authenticated;
revoke all on function api.archive_routine(uuid,uuid,text) from public, anon;
revoke all on function api.restore_routine(uuid,uuid,text) from public, anon;
grant execute on function api.archive_routine(uuid,uuid,text) to authenticated;
grant execute on function api.restore_routine(uuid,uuid,text) to authenticated;
