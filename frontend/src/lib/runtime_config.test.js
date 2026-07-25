import { describe, expect, it } from "vitest";

import { getRuntimeConfig } from "./runtime_config.js";

const valid_environment_values = {
  VITE_FASTAPI_BASE_URL: "http://localhost:8000",
  VITE_SUPABASE_PUBLISHABLE_KEY: "publishable-key",
  VITE_SUPABASE_URL: "https://project.supabase.co",
};

describe("getRuntimeConfig", () => {
  it("returns only the approved public runtime settings", () => {
    expect(getRuntimeConfig(valid_environment_values)).toEqual(valid_environment_values);
  });

  it("fails closed when required public settings are absent", () => {
    expect(() => getRuntimeConfig({})).toThrow();
  });

  it("rejects service-role configuration without exposing its value", () => {
    const secret_value = "do-not-leak-this";

    expect(() =>
      getRuntimeConfig({
        ...valid_environment_values,
        VITE_SUPABASE_SERVICE_ROLE_KEY: secret_value,
      }),
    ).toThrow("Runtime configuration must not include Supabase secret credentials.");
  });
});
