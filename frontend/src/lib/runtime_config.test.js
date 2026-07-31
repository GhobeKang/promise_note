import { describe, expect, it } from "vitest";

import { get_runtime_config } from "./runtime_config.js";

const valid_environment_values = {
  VITE_FASTAPI_BASE_URL: "http://localhost:8000",
  VITE_SUPABASE_PUBLISHABLE_KEY: "publishable-key",
  VITE_SUPABASE_URL: "https://project.supabase.co",
};

describe("get_runtime_config", () => {
  it("returns only the approved public runtime settings", () => {
    expect(get_runtime_config(valid_environment_values)).toEqual(valid_environment_values);
  });

  it("fails closed when required public settings are absent", () => {
    expect(() => get_runtime_config({})).toThrow("Runtime configuration is incomplete or invalid.");
  });

  it("fails closed on malformed public settings without exposing values", () => {
    const malformed_url = "not-a-valid-url";

    expect(() =>
      get_runtime_config({
        ...valid_environment_values,
        VITE_SUPABASE_URL: malformed_url,
      }),
    ).toThrow("Runtime configuration is incomplete or invalid.");

    try {
      get_runtime_config({
        ...valid_environment_values,
        VITE_SUPABASE_URL: malformed_url,
      });
    } catch (error) {
      expect(error.message).not.toContain(malformed_url);
    }
  });

  it("returns only whitelisted public settings when other values are present", () => {
    const private_value = "do-not-leak-this";

    expect(
      get_runtime_config({
        ...valid_environment_values,
        VITE_UNAPPROVED_PRIVATE_VALUE: private_value,
      }),
    ).toEqual(valid_environment_values);
  });
});
