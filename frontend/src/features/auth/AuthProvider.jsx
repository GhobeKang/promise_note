import { useEffect, useMemo, useRef, useState } from "react";

import { query_client } from "../../lib/query_client.js";
import { update_profile_timezone } from "../../lib/profile_client.js";
import { clear_logout_state, requires_logout_confirmation } from "../../lib/session_recovery.js";
import { get_supabase_client } from "../../lib/supabase_client.js";
import { send_email_otp, verify_email_otp } from "./auth_service.js";
import { AuthContext } from "./auth_context.js";

export function AuthProvider({ auth_value = null, children, supabase_client }) {
  if (auth_value !== null) {
    return <AuthContext.Provider value={auth_value}>{children}</AuthContext.Provider>;
  }

  return <RealAuthProvider supabase_client={supabase_client ?? get_supabase_client()}>{children}</RealAuthProvider>;
}

function RealAuthProvider({ children, supabase_client }) {
  const [session, set_session] = useState(null);
  const [is_loading, set_is_loading] = useState(true);
  const subscription_ref = useRef(null);

  useEffect(() => {
    let is_current = true;
    const initialize_session = async () => {
      const session_result = await supabase_client.auth.getSession();
      if (is_current) {
        set_session(session_result.data.session);
        set_is_loading(false);
      }
    };
    void initialize_session();

    const auth_listener = supabase_client.auth.onAuthStateChange((_event, next_session) => {
      if (is_current) {
        set_session(next_session);
      }
    });
    subscription_ref.current = auth_listener.data.subscription;
    return () => {
      is_current = false;
      auth_listener.data.subscription.unsubscribe();
    };
  }, [supabase_client]);

  const auth_value = useMemo(() => ({
    is_loading,
    session,
    send_otp: (email) => send_email_otp(supabase_client, email),
    verify_otp: async (email, otp) => {
      const result = await verify_email_otp(supabase_client, email, otp);
      if (result.kind === "verified") {
        set_session(result.session);
      }
      return result;
    },
    update_timezone: (timezone) => update_profile_timezone(supabase_client, timezone),
    needs_logout_confirmation: () => requires_logout_confirmation(),
    logout: async () => {
      subscription_ref.current?.unsubscribe();
      clear_logout_state(query_client);
      await supabase_client.auth.signOut();
      set_session(null);
    },
  }), [is_loading, session, supabase_client]);

  return <AuthContext.Provider value={auth_value}>{children}</AuthContext.Provider>;
}
