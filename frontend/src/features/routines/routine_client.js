import { get_runtime_config } from "../../lib/runtime_config.js";
import { request_with_session_refresh, SessionRequestError } from "../../lib/session_recovery.js";
import { get_supabase_client } from "../../lib/supabase_client.js";

function command_id() {
  return window.crypto.randomUUID();
}

async function routine_response(response) {
  if (!response.ok) {
    const payload = await response.json();
    throw new RoutineRequestError(response.status, error_code_from_payload(payload));
  }
  return response.json();
}

function error_code_from_payload(payload) {
  return typeof payload?.error?.code === "string" ? payload.error.code : "request_failed";
}

class RoutineRequestError extends SessionRequestError {
  constructor(status_code, error_code) {
    super(status_code);
    this.error_code = error_code;
  }
}

async function routine_request(path, options = {}) {
  const { VITE_FASTAPI_BASE_URL } = get_runtime_config();
  const response = await request_with_session_refresh(
    get_supabase_client(),
    `${VITE_FASTAPI_BASE_URL}${path}`,
    options,
  );
  return routine_response(response);
}

function mutation_options(method = "POST", payload = null) {
  const headers = { "Idempotency-Key": command_id() };
  if (payload === null) {
    return { method, headers };
  }
  return {
    method,
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}

export function list_routines() {
  return routine_request("/api/v1/routines");
}

export function create_routine(payload) {
  return routine_request("/api/v1/routines", mutation_options("POST", payload));
}

export function get_routine(routine_id) {
  return routine_request(`/api/v1/routines/${routine_id}`);
}

export function update_routine(routine_id, payload) {
  return routine_request(`/api/v1/routines/${routine_id}`, mutation_options("PATCH", payload));
}

export function activate_routine(routine_id) {
  return routine_request(`/api/v1/routines/${routine_id}/activate`, mutation_options());
}

export function archive_routine(routine_id) {
  return routine_request(`/api/v1/routines/${routine_id}/archive`, mutation_options());
}

export function rest_routine(routine_id) {
  return routine_request(`/api/v1/routines/${routine_id}/rest`, mutation_options());
}

export function restore_routine(routine_id) {
  return routine_request(`/api/v1/routines/${routine_id}/restore`, mutation_options());
}

export function start_routine_execution(routine_id) {
  return routine_request(`/api/v1/routines/${routine_id}/executions`, mutation_options());
}
