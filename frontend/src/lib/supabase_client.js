import { createClient } from "@supabase/supabase-js";

import { get_runtime_config } from "./runtime_config.js";

let supabase_client = null;

export function get_supabase_client() {
  if (supabase_client === null) {
    const runtime_config = get_runtime_config();
    supabase_client = createClient(
      runtime_config.VITE_SUPABASE_URL,
      runtime_config.VITE_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: false,
          persistSession: true,
        },
      },
    );
  }
  return supabase_client;
}
