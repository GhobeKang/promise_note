import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const provider_test_state = vi.hoisted(() => ({
  auth_values: [],
  create_e2e_auth_value: vi.fn(() => ({
    is_loading: false,
    logout: async () => {},
    needs_logout_confirmation: () => false,
    send_otp: async () => ({ kind: "sent" }),
    session: { user: { email: "provider-fixture@example.test" } },
    update_timezone: async (timezone) => ({ timezone, user_id: "provider-fixture-user" }),
    verify_otp: async () => ({ kind: "verified" }),
  })),
}));

vi.mock("../features/auth/AuthProvider.jsx", async (import_original) => {
  const original_module = await import_original();
  return {
    ...original_module,
    AuthProvider: ({ auth_value, children }) => {
      provider_test_state.auth_values.push(auth_value);
      return children;
    },
  };
});

vi.mock("../features/auth/e2e_auth_fixture.js", () => ({
  create_e2e_auth_value: provider_test_state.create_e2e_auth_value,
}));

async function render_fresh_app_providers(children) {
  const { AppProviders } = await import("./AppProviders.jsx");
  render(<AppProviders>{children}</AppProviders>);
}

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  provider_test_state.auth_values = [];
  provider_test_state.create_e2e_auth_value.mockClear();
});

describe("AppProviders E2E auth seam", () => {
  it("does not import the E2E fixture when the auth flag is absent", async () => {
    vi.stubEnv("VITE_E2E_AUTH_MODE", "");

    await render_fresh_app_providers(<p>child</p>);
    await Promise.resolve();

    expect(provider_test_state.create_e2e_auth_value).not.toHaveBeenCalled();
    expect(provider_test_state.auth_values).toEqual([null]);
  });

  it("loads the E2E fixture only when development mode and the auth flag are both active", async () => {
    vi.stubEnv("VITE_E2E_AUTH_MODE", "authenticated");

    await render_fresh_app_providers(<p>child</p>);

    expect(provider_test_state.auth_values[0]).toMatchObject({ is_loading: true, session: null });
    await waitFor(() => expect(provider_test_state.create_e2e_auth_value).toHaveBeenCalledTimes(1));
    expect(provider_test_state.auth_values.at(-1)).toMatchObject({
      is_loading: false,
      session: { user: { email: "provider-fixture@example.test" } },
    });
  });
});
