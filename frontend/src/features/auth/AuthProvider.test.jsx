import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AuthProvider } from "./AuthProvider.jsx";
import { useAuth } from "./auth_context.js";
import { create_e2e_auth_value } from "./e2e_auth_fixture.js";

function AuthProbe() {
  const auth = useAuth();
  return <p>{auth.session?.user?.email ?? "no-session"}</p>;
}

describe("AuthProvider E2E seam", () => {
  it("can inject a deterministic authenticated value without initializing Supabase", () => {
    render(
      <AuthProvider auth_value={create_e2e_auth_value()}>
        <AuthProbe />
      </AuthProvider>,
    );

    expect(screen.getByText("e2e@example.test")).toBeInTheDocument();
  });

  it("keeps invalid fixture OTPs in the error path", async () => {
    const auth_value = create_e2e_auth_value();

    await expect(auth_value.verify_otp("person@example.test", "000000")).resolves.toMatchObject({
      kind: "error",
    });
    await expect(auth_value.verify_otp("person@example.test", "123456")).resolves.toMatchObject({
      kind: "verified",
      session: expect.objectContaining({ access_token: "e2e-access-token" }),
    });
  });
});
