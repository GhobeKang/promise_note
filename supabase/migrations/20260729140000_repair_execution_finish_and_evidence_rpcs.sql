create or replace function api.finish_execution(execution_id uuid, execution_outcome text, command_id uuid default null, command_hash text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := auth.uid(); execution_row app_private.promise_executions; command_history jsonb;
begin
 if current_user_id is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if $2 not in ('small','continued','spontaneous','returned','moved') then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if $3 is not null and ($4 is null or btrim($4)='') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
 select * into execution_row from app_private.promise_executions as execution where execution.id=$1 and execution.user_id=current_user_id for update;
 if execution_row.id is null then raise exception 'execution_not_found' using errcode='P0002'; end if;
 command_history:=coalesce(execution_row.result_receipt->'command_history','[]'::jsonb);
 if $3 is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id',$3::text)) then if not (command_history @> jsonb_build_array(jsonb_build_object('command_id',$3::text,'command_hash',$4))) then raise exception 'idempotency_conflict' using errcode='23505'; end if; return app_private.public_execution_json(execution_row); end if;
 if execution_row.ended_at is not null then if execution_row.outcome=$2 then return app_private.public_execution_json(execution_row); end if; raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if execution_row.minimum_completed_at is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 update app_private.promise_executions as execution set ended_at=clock_timestamp(),outcome=$2,command_id=coalesce($3,execution.command_id),command_hash=coalesce($4,execution.command_hash),result_receipt=case when $3 is null then execution.result_receipt else jsonb_build_object('status','finished','outcome',$2,'command_id',$3::text,'command_hash',$4,'command_history',command_history || jsonb_build_array(jsonb_build_object('command_id',$3::text,'command_hash',$4))) end where execution.id=$1 and execution.user_id=current_user_id returning * into execution_row;
 return app_private.public_execution_json(execution_row);
end; $$;

create or replace function api.record_execution_evidence(execution_id uuid,evidence_modality text,evidence_note text default null,timer_seconds integer default null,number_value numeric default null,evidence_unit text default null,confirmed boolean default null,command_id uuid default null,command_hash text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare current_user_id uuid:=auth.uid(); evidence_row app_private.execution_evidence;
begin
 if current_user_id is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if $8 is null or $9 is null or btrim($9)='' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
 if $2='photo' then raise exception 'photo_requires_reservation' using errcode='22023'; end if;
 if $2='one_line' and nullif(btrim($3),'') is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if $2='timer' and $4 is null then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if $2='number' and ($5 is null or nullif(btrim($6),'') is null) then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if $2='simple_confirm' and $7 is distinct from true then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 select * into evidence_row from app_private.execution_evidence as evidence where evidence.user_id=current_user_id and evidence.command_id=$8;
 if evidence_row.id is not null then if evidence_row.command_hash<>$9 then raise exception 'idempotency_conflict' using errcode='23505'; end if; return app_private.public_evidence_json(evidence_row); end if;
 if exists(select 1 from app_private.execution_evidence as evidence where evidence.user_id=current_user_id and evidence.execution_id=$1) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
 if not exists(select 1 from app_private.promise_executions as execution where execution.id=$1 and execution.user_id=current_user_id) then raise exception 'execution_not_found' using errcode='P0002'; end if;
 insert into app_private.execution_evidence(user_id,execution_id,modality,note,status,captured_at,timer_seconds,number_value,unit,confirmed,command_id,command_hash,result_receipt) values(current_user_id,$1,$2,nullif(btrim($3),''),'captured',clock_timestamp(),$4,$5,nullif(btrim($6),''),$7,$8,$9,jsonb_build_object('status','captured','command_id',$8::text,'command_hash',$9)) returning * into evidence_row;
 return app_private.public_evidence_json(evidence_row);
end; $$;

revoke all on function api.finish_execution(uuid,text,uuid,text) from public,anon;
revoke all on function api.record_execution_evidence(uuid,text,text,integer,numeric,text,boolean,uuid,text) from public,anon;
grant execute on function api.finish_execution(uuid,text,uuid,text) to authenticated;
grant execute on function api.record_execution_evidence(uuid,text,text,integer,numeric,text,boolean,uuid,text) to authenticated;
