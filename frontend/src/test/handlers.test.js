import { describe, expect, it } from "vitest";

const api_origin = "http://localhost:8000";

describe("base API handlers", () => {
  it("returns the health contract", async () => {
    // Given: an unauthenticated health request
    const health_request = new Request(`${api_origin}/health`);

    // When: the MSW server receives the request
    const response = await fetch(health_request);

    // Then: the health response matches the backend contract
    await expect(response.json()).resolves.toEqual({ status: "ok" });
    expect(response.status).toBe(200);
  });

  it("returns the profile contract", async () => {
    // Given: a profile request using the default timezone
    const profile_request = new Request(`${api_origin}/api/v1/profile`);

    // When: the MSW server receives the request
    const response = await fetch(profile_request);

    // Then: the profile shape matches the backend response model
    await expect(response.json()).resolves.toEqual({
      user_id: "00000000-0000-4000-8000-000000000001",
      timezone: "Asia/Seoul",
    });
    expect(response.status).toBe(200);
  });

  it("returns the profile contract for valid profile updates", async () => {
    // Given: a valid profile timezone update
    const profile_request = new Request(`${api_origin}/api/v1/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone: "America/New_York" }),
    });

    // When: the MSW server receives the request
    const response = await fetch(profile_request);

    // Then: the profile response contains the accepted timezone
    await expect(response.json()).resolves.toEqual({
      user_id: "00000000-0000-4000-8000-000000000001",
      timezone: "America/New_York",
    });
    expect(response.status).toBe(200);
  });

  it("returns the standard validation envelope when a profile patch has malformed JSON", async () => {
    // Given: a profile update request with malformed JSON
    const malformed_request = new Request(`${api_origin}/api/v1/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });

    // When: the MSW server receives the request
    const response = await fetch(malformed_request);

    // Then: consumers receive the same stable error envelope as the API
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "validation_error",
        details: {},
        message: "The request could not be validated.",
        request_id: "00000000-0000-4000-8000-000000000002",
        retryable: false,
      },
    });
    expect(response.status).toBe(422);
  });

  it("returns the standard validation envelope when a profile timezone is blank", async () => {
    // Given: a profile update request with the API-invalid blank timezone
    const invalid_request = new Request(`${api_origin}/api/v1/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone: "" }),
    });

    // When: the MSW server receives the request
    const response = await fetch(invalid_request);

    // Then: the validation envelope is stable for malformed profile input
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "validation_error",
        details: {},
        message: "The request could not be validated.",
        request_id: "00000000-0000-4000-8000-000000000002",
        retryable: false,
      },
    });
    expect(response.status).toBe(422);
  });

  it("returns the standard upstream error envelope", async () => {
    // Given: a request that exercises the base error contract
    const error_request = new Request(`${api_origin}/error`, { method: "POST" });

    // When: the MSW server receives the request
    const response = await fetch(error_request);

    // Then: the upstream error remains redacted and retryable
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "upstream_unavailable",
        details: {},
        message: "The data service is unavailable.",
        request_id: "00000000-0000-4000-8000-000000000002",
        retryable: true,
      },
    });
    expect(response.status).toBe(502);
  });
});
