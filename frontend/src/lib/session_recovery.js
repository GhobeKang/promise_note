import { Capacitor } from "@capacitor/core";

export const recovery_storage_keys = [
  "routine_builder_draft_v1",
  "active_execution_checkpoint_v1",
  "pending_commands_v1",
  "pending_photo_evidence_v1",
];

const logout_confirmation_keys = [
  "routine_builder_draft_v1",
  "pending_commands_v1",
  "pending_photo_evidence_v1",
];

let signed_url_clearer = () => {};

export class SessionRequestError extends Error {
  constructor(status_code) {
    super("The authenticated request could not be completed.");
    this.status_code = status_code;
  }
}

export function register_signed_url_clearer(clearer) {
  signed_url_clearer = clearer;
  return () => {
    signed_url_clearer = () => {};
  };
}

export function requires_logout_confirmation(storage = window.localStorage) {
  return logout_confirmation_keys.some((storage_key) => storage.getItem(storage_key) !== null);
}

function native_preferences() {
  const preferences = Capacitor.Plugins.Preferences;
  if (
    !Capacitor.isNativePlatform?.()
    || !Capacitor.isPluginAvailable?.("Preferences")
    || typeof preferences?.remove !== "function"
  ) {
    return null;
  }
  return preferences;
}

export function clear_logout_state(query_client, storage = window.localStorage) {
  const preferences = native_preferences();
  query_client.clear();
  signed_url_clearer();
  recovery_storage_keys.forEach((storage_key) => {
    storage.removeItem(storage_key);
    if (preferences !== null) {
      void preferences.remove({ key: storage_key });
    }
  });
}

async function access_token_from_session(supabase_client) {
  const session_result = await supabase_client.auth.getSession();
  return session_result.data.session?.access_token ?? null;
}

async function authorized_fetch(fetch_implementation, url, access_token, options) {
  return fetch_implementation(url, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${access_token}`,
    },
  });
}

export async function request_with_session_refresh(
  supabase_client,
  url,
  options = {},
  fetch_implementation = fetch,
) {
  const initial_access_token = await access_token_from_session(supabase_client);
  if (initial_access_token === null) {
    throw new SessionRequestError(401);
  }

  const initial_response = await authorized_fetch(
    fetch_implementation,
    url,
    initial_access_token,
    options,
  );
  if (initial_response.status !== 401) {
    return initial_response;
  }

  const refresh_result = await supabase_client.auth.refreshSession();
  const refreshed_access_token = refresh_result.data.session?.access_token ?? null;
  if (refresh_result.error !== null || refreshed_access_token === null) {
    throw new SessionRequestError(401);
  }

  const retry_response = await authorized_fetch(
    fetch_implementation,
    url,
    refreshed_access_token,
    options,
  );
  if (retry_response.status === 401) {
    throw new SessionRequestError(401);
  }
  return retry_response;
}
