-- Repair RPC argument resolution and enforce text values that contain at least
-- one non-whitespace character across all PostgreSQL whitespace characters.

alter table app_private.category_templates
  drop constraint if exists category_templates_name_check,
  add constraint category_templates_name_check
    check (char_length(name) <= 40 and btrim(name, E' \t\n\r\f\v') <> '');

alter table app_private.goal_categories
  drop constraint if exists goal_categories_custom_reason_check,
  add constraint goal_categories_custom_reason_check
    check (custom_reason is null or (char_length(custom_reason) <= 240 and btrim(custom_reason, E' \t\n\r\f\v') <> ''));

alter table app_private.action_templates
  drop constraint if exists action_templates_primary_opportunity_label_check,
  add constraint action_templates_primary_opportunity_label_check
    check (primary_opportunity_label is null or (char_length(primary_opportunity_label) <= 120 and btrim(primary_opportunity_label, E' \t\n\r\f\v') <> ''));

alter table app_private.routine_opportunities
  drop constraint if exists routine_opportunities_label_check,
  drop constraint if exists routine_opportunities_after_action_check,
  drop constraint if exists routine_opportunities_context_check,
  add constraint routine_opportunities_label_check
    check (label is null or (char_length(label) <= 120 and btrim(label, E' \t\n\r\f\v') <> '')),
  add constraint routine_opportunities_after_action_check
    check (after_action is null or btrim(after_action, E' \t\n\r\f\v') <> ''),
  add constraint routine_opportunities_context_check
    check (context is null or btrim(context, E' \t\n\r\f\v') <> '');

alter table app_private.execution_evidence
  drop constraint if exists execution_evidence_note_check,
  drop constraint if exists execution_evidence_command_hash_check,
  add constraint execution_evidence_note_check
    check (note is null or (char_length(note) <= 500 and btrim(note, E' \t\n\r\f\v') <> '')),
  add constraint execution_evidence_command_hash_check
    check (btrim(command_hash, E' \t\n\r\f\v') <> '');

create or replace function api.create_goal_category(
  category_template_id bigint default null,
  custom_name text default null,
  custom_reason text default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  existing_category app_private.goal_categories;
  created_category app_private.goal_categories;
  command_entry jsonb;
  request_payload jsonb;
  response_payload jsonb;
begin
  if current_user_id is null then raise exception 'authenticated user required' using errcode = '42501'; end if;
  if $4 is null or $5 is null or btrim($5) = '' then raise exception 'command receipt required' using errcode = '22023'; end if;
  request_payload := jsonb_build_object('category_template_id', $1, 'custom_name', nullif(btrim($2), ''), 'custom_reason', nullif(btrim($3), ''));
  command_entry := app_private.find_goal_category_command($4);
  if command_entry is not null then
    if command_entry->>'command_kind' <> 'create_goal_category' or command_entry->>'command_hash' <> $5 or command_entry->'request' <> request_payload then raise exception 'command replay conflict' using errcode = '23505'; end if;
    return command_entry->'result';
  end if;
  select * into existing_category from app_private.goal_categories as goal_category where goal_category.user_id = current_user_id and goal_category.command_id = $4;
  if existing_category.id is not null then raise exception 'command replay conflict' using errcode = '23505'; end if;
  if ($1 is null) = ($2 is null) then raise exception 'category template/custom xor required' using errcode = '22023'; end if;
  if $2 is not null and $3 is null then raise exception 'custom category reason required' using errcode = '22023'; end if;
  insert into app_private.goal_categories(user_id, category_template_id, custom_name, custom_reason, command_id, command_hash, result_receipt)
  values (current_user_id, $1, nullif(btrim($2), ''), nullif(btrim($3), ''), $4, $5, '{}'::jsonb)
  returning * into created_category;
  response_payload := app_private.public_goal_category_json(created_category);
  update app_private.goal_categories
     set result_receipt = jsonb_build_object('status', 'created', 'command_history', jsonb_build_array(jsonb_build_object('command_id', $4::text, 'command_hash', $5, 'command_kind', 'create_goal_category', 'request', request_payload, 'result', response_payload)))
   where id = created_category.id;
  return response_payload;
end;
$$;

create or replace function api.create_routine(
  goal_category_id uuid,
  action_template_id bigint,
  routine_direction text default null,
  primary_opportunity_type text default 'free',
  primary_opportunity_label text default null,
  primary_weekday integer default null,
  primary_local_time time default null,
  primary_window_minutes integer default null,
  primary_after_action text default null,
  primary_context text default null,
  command_id uuid default null,
  command_hash text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select api.create_routine(
    $1, null::uuid, $2, $3, $4, $5, $6::smallint, $7, $8, $9, $10, $11, $12
  );
$$;

revoke all on function api.create_goal_category(bigint, text, text, uuid, text) from public, anon;
revoke all on function api.create_routine(uuid, bigint, text, text, text, integer, time, integer, text, text, uuid, text) from public, anon;
grant execute on function api.create_goal_category(bigint, text, text, uuid, text) to authenticated;
grant execute on function api.create_routine(uuid, bigint, text, text, text, integer, time, integer, text, text, uuid, text) to authenticated;
