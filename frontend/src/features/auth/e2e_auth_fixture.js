import { query_client } from "../../lib/query_client.js";
import { clear_logout_state, requires_logout_confirmation } from "../../lib/session_recovery.js";

const e2e_session = Object.freeze({
  access_token: "e2e-access-token",
  expires_at: 4102444800,
  refresh_token: "e2e-refresh-token",
  token_type: "bearer",
  user: {
    app_metadata: { provider: "email", providers: ["email"] },
    aud: "authenticated",
    email: "e2e@example.test",
    id: "00000000-0000-4000-8000-000000000001",
    role: "authenticated",
    user_metadata: {},
  },
});

export function create_e2e_auth_value() {
  return {
    is_loading: false,
    session: e2e_session,
    send_otp: async () => ({ kind: "sent" }),
    verify_otp: async (_email, otp) => {
      if (otp === "000000") {
        return { kind: "error", message: "테스트 인증 코드가 올바르지 않습니다." };
      }
      return { kind: "verified", session: e2e_session };
    },
    update_timezone: async (timezone) => ({
      timezone,
      user_id: e2e_session.user.id,
    }),
    needs_logout_confirmation: () => requires_logout_confirmation(),
    logout: async () => {
      clear_logout_state(query_client);
    },
  };
}
