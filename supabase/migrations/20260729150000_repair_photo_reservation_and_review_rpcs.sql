create or replace function api.reserve_photo_evidence(execution_id uuid,evidence_note text default null,command_id uuid default null,command_hash text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare current_user_id uuid:=auth.uid(); evidence_row app_private.execution_evidence; evidence_id uuid:=extensions.gen_random_uuid(); reserved_path text;
begin
 if current_user_id is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if $3 is null or $4 is null or btrim($4)='' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
 select * into evidence_row from app_private.execution_evidence as evidence where evidence.user_id=current_user_id and evidence.command_id=$3;
 if evidence_row.id is not null then if evidence_row.command_hash<>$4 then raise exception 'idempotency_conflict' using errcode='23505'; end if; return app_private.public_evidence_json(evidence_row); end if;
 if exists(select 1 from app_private.execution_evidence as evidence where evidence.user_id=current_user_id and evidence.execution_id=$1) then raise exception 'idempotency_conflict' using errcode='23505'; end if;
 if not exists(select 1 from app_private.promise_executions as execution where execution.id=$1 and execution.user_id=current_user_id) then raise exception 'execution_not_found' using errcode='P0002'; end if;
 reserved_path:=current_user_id::text || '/' || $1::text || '/' || evidence_id::text || '.jpg';
 insert into app_private.execution_evidence(id,user_id,execution_id,modality,note,status,object_path,command_id,command_hash,result_receipt) values(evidence_id,current_user_id,$1,'photo',nullif(btrim($2),''),'pending_upload',reserved_path,$3,$4,jsonb_build_object('status','pending_upload','object_path',reserved_path,'command_id',$3::text,'command_hash',$4)) returning * into evidence_row;
 return app_private.public_evidence_json(evidence_row);
end; $$;

create or replace function api.apply_routine_review(routine_id uuid,review_decision text,command_id uuid,command_hash text,new_minimum_text text default null,new_normal_text text default null,new_frequency_per_week integer default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare current_user_id uuid:=auth.uid(); routine_row app_private.routines; review_row app_private.routine_reviews; before_snapshot jsonb; after_snapshot jsonb; next_started_at timestamptz:=clock_timestamp();
begin
 if current_user_id is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if $2 not in ('keep','reduce_minimum','change_normal','change_frequency','archive') then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if $3 is null or $4 is null or btrim($4)='' then raise exception 'idempotency_conflict' using errcode='22023'; end if;
 select * into review_row from app_private.routine_reviews as review where review.user_id=current_user_id and review.command_id=$3;
 if review_row.id is not null then if review_row.command_hash<>$4 then raise exception 'idempotency_conflict' using errcode='23505'; end if; return jsonb_build_object('id',review_row.id,'routine_id',review_row.routine_id,'decision',review_row.decision,'before_snapshot',review_row.before_snapshot,'after_snapshot',review_row.after_snapshot,'created_at',review_row.created_at,'updated_at',review_row.updated_at); end if;
 select * into routine_row from app_private.routines as routine where routine.id=$1 and routine.user_id=current_user_id for update;
 if routine_row.id is null then raise exception 'routine_not_found' using errcode='P0002'; end if;
 if routine_row.trial_ends_at>clock_timestamp() then raise exception 'review_not_due' using errcode='55006'; end if;
 before_snapshot:=app_private.public_routine_snapshot_json(routine_row);
 if $2='archive' then if exists(select 1 from app_private.promise_executions as execution where execution.user_id=current_user_id and execution.routine_id=$1 and execution.ended_at is null) then raise exception 'invalid_state_transition' using errcode='55006'; end if; update app_private.routines set state='archived',command_id=$3,command_hash=$4 where id=$1 and user_id=current_user_id returning * into routine_row;
 elsif $2='reduce_minimum' then if nullif(btrim($5),'') is null then raise exception 'invalid_state_transition' using errcode='22023'; end if; update app_private.routines set minimum_text=btrim($5),trial_started_at=next_started_at,trial_ends_at=next_started_at+interval '336 hours' where id=$1 and user_id=current_user_id returning * into routine_row;
 elsif $2='change_normal' then if nullif(btrim($6),'') is null then raise exception 'invalid_state_transition' using errcode='22023'; end if; update app_private.routines set normal_text=btrim($6),trial_started_at=next_started_at,trial_ends_at=next_started_at+interval '336 hours' where id=$1 and user_id=current_user_id returning * into routine_row;
 elsif $2='change_frequency' then if $7 is null then raise exception 'invalid_state_transition' using errcode='22023'; end if; update app_private.routines set frequency_per_week=$7,trial_started_at=next_started_at,trial_ends_at=next_started_at+interval '336 hours' where id=$1 and user_id=current_user_id returning * into routine_row; end if;
 after_snapshot:=app_private.public_routine_snapshot_json(routine_row);
 insert into app_private.routine_reviews(user_id,routine_id,decision,before_snapshot,after_snapshot,command_id,command_hash,result_receipt) values(current_user_id,$1,$2,before_snapshot,after_snapshot,$3,$4,jsonb_build_object('status','applied','decision',$2,'command_id',$3::text,'command_hash',$4)) returning * into review_row;
 return jsonb_build_object('id',review_row.id,'routine_id',review_row.routine_id,'decision',review_row.decision,'before_snapshot',review_row.before_snapshot,'after_snapshot',review_row.after_snapshot,'created_at',review_row.created_at,'updated_at',review_row.updated_at);
end; $$;

revoke all on function api.reserve_photo_evidence(uuid,text,uuid,text) from public,anon;
revoke all on function api.apply_routine_review(uuid,text,uuid,text,text,text,integer) from public,anon;
grant execute on function api.reserve_photo_evidence(uuid,text,uuid,text) to authenticated;
grant execute on function api.apply_routine_review(uuid,text,uuid,text,text,text,integer) to authenticated;
