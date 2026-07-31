import { describe, expect, it, vi } from "vitest";

import { send_email_otp, verify_email_otp } from "./auth_service.js";

function create_supabase_client(sign_in_result, verify_result) {
  return {
    auth: {
      signInWithOtp: vi.fn().mockResolvedValue(sign_in_result),
      verifyOtp: vi.fn().mockResolvedValue(verify_result),
    },
  };
}

describe("email OTP service", () => {
  it("sends a sign-in email with account creation enabled", async () => {
    const supabase_client = create_supabase_client({ error: null }, { error: null, data: {} });

    const result = await send_email_otp(supabase_client, "person@example.test");

    expect(result).toEqual({ kind: "sent" });
    expect(supabase_client.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      options: { shouldCreateUser: true },
    });
  });

  it("reports invalid and expired verification codes without exposing the code", async () => {
    const invalid_client = create_supabase_client(
      { error: null },
      { error: { message: "invalid token" }, data: {} },
    );
    const expired_client = create_supabase_client(
      { error: null },
      { error: { message: "token expired" }, data: {} },
    );

    const invalid_result = await verify_email_otp(invalid_client, "person@example.test", "123456");
    const expired_result = await verify_email_otp(expired_client, "person@example.test", "123456");

    expect(invalid_result.message).toMatch(/not valid/i);
    expect(expired_result.message).toMatch(/expired/i);
  });

  it("reports rate limiting and rejects a non-six-digit code before verification", async () => {
    const supabase_client = create_supabase_client(
      { error: { status: 429, message: "rate limit" } },
      { error: null, data: {} },
    );

    const send_result = await send_email_otp(supabase_client, "person@example.test");
    const verify_result = await verify_email_otp(supabase_client, "person@example.test", "12");

    expect(send_result.message).toMatch(/too many requests/i);
    expect(verify_result.message).toMatch(/six-digit/i);
    expect(supabase_client.auth.verifyOtp).not.toHaveBeenCalled();
  });
});
