create or replace function api.abandon_execution(execution_id uuid,command_id uuid default null,command_hash text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid:=auth.uid(); execution_row app_private.promise_executions; command_history jsonb;
begin
 if current_user_id is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if $2 is not null and ($3 is null or btrim($3)='') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
 select * into execution_row from app_private.promise_executions as execution where execution.id=$1 and execution.user_id=current_user_id for update;
 if execution_row.id is null then raise exception 'execution_not_found' using errcode='P0002'; end if;
 command_history:=coalesce(execution_row.result_receipt->'command_history','[]'::jsonb);
 if $2 is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id',$2::text)) then if not (command_history @> jsonb_build_array(jsonb_build_object('command_id',$2::text,'command_hash',$3))) then raise exception 'idempotency_conflict' using errcode='23505'; end if; return app_private.public_execution_json(execution_row); end if;
 if execution_row.ended_at is not null then if execution_row.outcome='abandoned' then return app_private.public_execution_json(execution_row); end if; raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if execution_row.minimum_completed_at is not null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 update app_private.promise_executions as execution set ended_at=clock_timestamp(),outcome='abandoned',command_id=coalesce($2,execution.command_id),command_hash=coalesce($3,execution.command_hash),result_receipt=case when $2 is null then execution.result_receipt else jsonb_build_object('status','abandoned','command_id',$2::text,'command_hash',$3,'command_history',command_history || jsonb_build_array(jsonb_build_object('command_id',$2::text,'command_hash',$3))) end where execution.id=$1 and execution.user_id=current_user_id returning * into execution_row;
 return app_private.public_execution_json(execution_row);
end; $$;
revoke all on function api.abandon_execution(uuid,uuid,text) from public,anon;
grant execute on function api.abandon_execution(uuid,uuid,text) to authenticated;
