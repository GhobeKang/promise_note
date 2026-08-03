import { useEffect, useState } from "react";

import { Button } from "../../components/primitives/Button.jsx";
import route_styles from "../../app/route.module.css";
import { get_profile } from "../../lib/profile_client.js";
import { get_supabase_client } from "../../lib/supabase_client.js";

export function ProfileBootstrap({
  children,
  error_fallback = (
    <main aria-label="나의 기록실">
      <h1>나의 기록실</h1>
      <p role="alert">프로필을 불러오지 못했습니다. 다시 시도해 주세요.</p>
      <Button on_click={() => window.location.reload()} variant="secondary">다시 시도</Button>
    </main>
  ),
  loading_fallback = (
    <main aria-label="나의 기록실">
      <h1 className={route_styles.fallback_heading}>나의 기록실</h1>
      <p aria-live="polite" role="status">프로필을 확인하고 있습니다.</p>
    </main>
  ),
  supabase_client = get_supabase_client(),
}) {
  const [profile_state, set_profile_state] = useState("loading");

  async function load_profile() {
    set_profile_state("loading");
    try {
      await get_profile(supabase_client);
      set_profile_state("ready");
    } catch {
      set_profile_state("error");
    }
  }

  useEffect(() => {
    let is_current = true;
    const load_current_profile = async () => {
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
    void load_current_profile();
    return () => {
      is_current = false;
    };
  }, [supabase_client]);

  if (profile_state === "loading") {
    return loading_fallback;
  }
  if (profile_state === "error") {
    if (typeof error_fallback === "function") {
      return error_fallback({ on_retry: load_profile });
    }
    return error_fallback;
  }
  return children;
}
