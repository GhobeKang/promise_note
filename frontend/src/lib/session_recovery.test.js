import { describe, expect, it, vi } from "vitest";

import {
  clear_logout_state,
  recovery_storage_keys,
  register_signed_url_clearer,
  request_with_session_refresh,
  requires_logout_confirmation,
  SessionRequestError,
} from "./session_recovery.js";

function response(status) {
  return { status };
}

describe("session recovery", () => {
  it("refreshes once after a 401 and retries with the new access token", async () => {
    const supabase_client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "first" } } }),
        refreshSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "second" } }, error: null }),
      },
    };
    const fetch_implementation = vi.fn()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200));

    const result = await request_with_session_refresh(supabase_client, "https://api.test/profile", {}, fetch_implementation);

    expect(result.status).toBe(200);
    expect(supabase_client.auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetch_implementation.mock.calls[1][1].headers.Authorization).toBe("Bearer second");
  });

  it("fails after the second 401 without another refresh", async () => {
    const supabase_client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "first" } } }),
        refreshSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "second" } }, error: null }),
      },
    };
    const fetch_implementation = vi.fn().mockResolvedValue(response(401));

    await expect(request_with_session_refresh(supabase_client, "https://api.test/profile", {}, fetch_implementation))
      .rejects.toBeInstanceOf(SessionRequestError);
    expect(supabase_client.auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetch_implementation).toHaveBeenCalledTimes(2);
  });

  it("requires confirmation for discardable work and clears all approved local state", () => {
    recovery_storage_keys.forEach((storage_key) => window.localStorage.setItem(storage_key, "safe metadata"));
    const query_client = { clear: vi.fn() };
    const clear_signed_urls = vi.fn();
    const unregister = register_signed_url_clearer(clear_signed_urls);

    expect(requires_logout_confirmation()).toBe(true);
    clear_logout_state(query_client);

    expect(query_client.clear).toHaveBeenCalledOnce();
    expect(clear_signed_urls).toHaveBeenCalledOnce();
    recovery_storage_keys.forEach((storage_key) => expect(window.localStorage.getItem(storage_key)).toBeNull());
    unregister();
  });
});
