import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { query_client } from "../lib/query_client.js";
import { AuthProvider } from "../features/auth/AuthProvider.jsx";

const load_e2e_auth_value = import.meta.env.DEV === true
  && import.meta.env.VITE_E2E_AUTH_MODE === "authenticated"
  ? async () => {
    const { create_e2e_auth_value } = await import("../features/auth/e2e_auth_fixture.js");
    return create_e2e_auth_value();
  }
  : null;

const e2e_loading_auth_value = Object.freeze({
  is_loading: true,
  logout: async () => {},
  needs_logout_confirmation: () => false,
  send_otp: async () => ({ kind: "error", message: "인증을 준비하고 있습니다." }),
  session: null,
  update_timezone: async (timezone) => ({ timezone, user_id: "" }),
  verify_otp: async () => ({ kind: "error", message: "인증을 준비하고 있습니다." }),
});

export function AppProviders({ children }) {
  const [e2e_auth_value, set_e2e_auth_value] = useState(null);

  useEffect(() => {
    if (load_e2e_auth_value === null) {
      return undefined;
    }

    let is_current = true;
    void load_e2e_auth_value().then((next_auth_value) => {
      if (is_current) {
        set_e2e_auth_value(next_auth_value);
      }
    });

    return () => {
      is_current = false;
    };
  }, []);

  const auth_value = load_e2e_auth_value === null ? null : (e2e_auth_value ?? e2e_loading_auth_value);

  return <QueryClientProvider client={query_client}><AuthProvider auth_value={auth_value}>{children}</AuthProvider></QueryClientProvider>;
}
