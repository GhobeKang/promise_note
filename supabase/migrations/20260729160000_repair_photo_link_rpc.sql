create or replace function api.link_photo_evidence(evidence_id uuid,command_id uuid default null,command_hash text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid:=auth.uid(); evidence_row app_private.execution_evidence; command_history jsonb;
begin
 if current_user_id is null then raise exception 'authenticated user required' using errcode='42501'; end if;
 if $2 is not null and ($3 is null or btrim($3)='') then raise exception 'idempotency_conflict' using errcode='22023'; end if;
 select * into evidence_row from app_private.execution_evidence as evidence where evidence.id=$1 and evidence.user_id=current_user_id for update;
 if evidence_row.id is null then raise exception 'evidence_not_found' using errcode='P0002'; end if;
 command_history:=coalesce(evidence_row.result_receipt->'command_history','[]'::jsonb);
 if $2 is not null and command_history @> jsonb_build_array(jsonb_build_object('command_id',$2::text)) then if not (command_history @> jsonb_build_array(jsonb_build_object('command_id',$2::text,'command_hash',$3))) then raise exception 'idempotency_conflict' using errcode='23505'; end if; return app_private.public_evidence_json(evidence_row); end if;
 if evidence_row.status='linked' then return app_private.public_evidence_json(evidence_row); end if;
 if evidence_row.modality<>'photo' or evidence_row.status<>'pending_upload' then raise exception 'invalid_state_transition' using errcode='22023'; end if;
 if not exists(select 1 from storage.objects as object where object.bucket_id='promise-evidence' and object.name=evidence_row.object_path and object.owner_id=current_user_id::text) then raise exception 'photo_object_not_found' using errcode='P0002'; end if;
 update app_private.execution_evidence as evidence set status='linked',captured_at=coalesce(evidence.captured_at,clock_timestamp()),command_id=coalesce($2,evidence.command_id),command_hash=coalesce($3,evidence.command_hash),result_receipt=case when $2 is null then evidence.result_receipt else jsonb_build_object('status','linked','command_id',$2::text,'command_hash',$3,'command_history',command_history || jsonb_build_array(jsonb_build_object('command_id',$2::text,'command_hash',$3))) end where evidence.id=$1 and evidence.user_id=current_user_id returning * into evidence_row;
 return app_private.public_evidence_json(evidence_row);
end; $$;
revoke all on function api.link_photo_evidence(uuid,uuid,text) from public,anon;
grant execute on function api.link_photo_evidence(uuid,uuid,text) to authenticated;
