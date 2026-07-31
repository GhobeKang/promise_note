import { useEffect, useState } from "react";

import { get_profile } from "../../lib/profile_client.js";
import { get_supabase_client } from "../../lib/supabase_client.js";

export function ProfileBootstrap({ children, supabase_client = get_supabase_client() }) {
  const [profile_state, set_profile_state] = useState("loading");

  useEffect(() => {
    let is_current = true;
    const load_profile = async () => {
      try {
        await get_profile(supabase_client);
        if (is_current) {
          set_profile_state("ready");
        }
      } catch {
        if (is_current) {
          set_profile_state("error");
        }
      }
    };
    void load_profile();
    return () => {
      is_current = false;
    };
  }, [supabase_client]);

  if (profile_state === "loading") {
    return <main aria-live="polite">Loading your profile…</main>;
  }
  if (profile_state === "error") {
    return <main role="alert">Your profile could not be loaded. Please try again.</main>;
  }
  return children;
}
