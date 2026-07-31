import { get_runtime_config } from "./runtime_config.js";
import { request_with_session_refresh, SessionRequestError } from "./session_recovery.js";

const profile_path = "/api/v1/profile";
export const fallback_timezone = "Asia/Seoul";

export function get_device_timezone(intl_implementation = Intl) {
  const timezone = intl_implementation.DateTimeFormat().resolvedOptions().timeZone;
  if (typeof timezone !== "string" || timezone.length === 0) {
    return fallback_timezone;
  }

  try {
    new intl_implementation.DateTimeFormat(undefined, { timeZone: timezone });
    return timezone;
  } catch {
    return fallback_timezone;
  }
}

async function profile_response(response) {
  if (!response.ok) {
    throw new SessionRequestError(response.status);
  }
  return response.json();
}

export async function get_profile(supabase_client, fetch_implementation = fetch) {
  const { VITE_FASTAPI_BASE_URL } = get_runtime_config();
  const timezone_search = new URLSearchParams({ timezone: get_device_timezone() });
  const response = await request_with_session_refresh(
    supabase_client,
    `${VITE_FASTAPI_BASE_URL}${profile_path}?${timezone_search}`,
    { method: "GET" },
    fetch_implementation,
  );
  return profile_response(response);
}

export async function update_profile_timezone(
  supabase_client,
  timezone,
  fetch_implementation = fetch,
) {
  const { VITE_FASTAPI_BASE_URL } = get_runtime_config();
  const response = await request_with_session_refresh(
    supabase_client,
    `${VITE_FASTAPI_BASE_URL}${profile_path}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone }),
    },
    fetch_implementation,
  );
  return profile_response(response);
}
