alter function api.reserve_photo_evidence(uuid, text, uuid, text) security definer;
revoke all on function api.reserve_photo_evidence(uuid, text, uuid, text) from public, anon;
grant execute on function api.reserve_photo_evidence(uuid, text, uuid, text) to authenticated;
