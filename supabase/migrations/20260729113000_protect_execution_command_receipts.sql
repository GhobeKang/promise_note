-- Execution receipts are immutable to direct table callers. The owner-scoped
-- lifecycle RPCs retain the narrowly scoped authority needed to write them.

revoke update (command_hash) on app_private.promise_executions from authenticated;

alter function api.complete_execution_minimum(uuid, uuid, text) security definer;
alter function api.finish_execution(uuid, text, uuid, text) security definer;
alter function api.abandon_execution(uuid, uuid, text) security definer;

revoke all on function api.complete_execution_minimum(uuid, uuid, text) from public, anon;
revoke all on function api.finish_execution(uuid, text, uuid, text) from public, anon;
revoke all on function api.abandon_execution(uuid, uuid, text) from public, anon;
grant execute on function api.complete_execution_minimum(uuid, uuid, text) to authenticated;
grant execute on function api.finish_execution(uuid, text, uuid, text) to authenticated;
grant execute on function api.abandon_execution(uuid, uuid, text) to authenticated;
