import { get_runtime_config } from "../../lib/runtime_config.js";
import { request_with_session_refresh, SessionRequestError } from "../../lib/session_recovery.js";
import { get_supabase_client } from "../../lib/supabase_client.js";

function command_id() {
  return window.crypto.randomUUID();
}

async function catalog_response(response) {
  if (!response.ok) {
    throw new SessionRequestError(response.status);
  }
  return response.json();
}

async function catalog_request(path, options = {}) {
  const { VITE_FASTAPI_BASE_URL } = get_runtime_config();
  const response = await request_with_session_refresh(
    get_supabase_client(),
    `${VITE_FASTAPI_BASE_URL}${path}`,
    options,
  );
  return catalog_response(response);
}

export function get_category_templates() {
  return catalog_request("/api/v1/category-templates");
}

export function list_goal_categories() {
  return catalog_request("/api/v1/goal-categories");
}

export function search_catalog_actions(goal_category_id, query) {
  const search = new URLSearchParams({ goal_category_id, q: query });
  return catalog_request(`/api/v1/actions?${search}`);
}

export function create_goal_category(payload) {
  return catalog_request("/api/v1/goal-categories", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": command_id(),
    },
    body: JSON.stringify(payload),
  });
}

export function update_goal_category_state(category_id, state) {
  return catalog_request(`/api/v1/goal-categories/${category_id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": command_id(),
    },
    body: JSON.stringify({ state }),
  });
}

export function create_personal_action(payload) {
  return catalog_request("/api/v1/personal-actions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": command_id(),
    },
    body: JSON.stringify(payload),
  });
}
