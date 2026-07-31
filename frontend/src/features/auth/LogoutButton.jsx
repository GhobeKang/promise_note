import { useEffect, useRef, useState } from "react";

import { Button } from "../../components/primitives/Button.jsx";
import { useAuth } from "./auth_context.js";

export function LogoutButton() {
  const auth = useAuth();
  const dialog_ref = useRef(null);
  const [is_confirming, set_is_confirming] = useState(false);

  useEffect(() => {
    if (is_confirming) {
      dialog_ref.current?.showModal();
    }
  }, [is_confirming]);

  const start_logout = async () => {
    if (auth.needs_logout_confirmation()) {
      set_is_confirming(true);
      return;
    }
    await auth.logout();
  };

  return (
    <section aria-label="Sign out">
      <Button on_click={start_logout} type="button" variant="secondary">Sign out</Button>
      {is_confirming ? (
        <dialog aria-describedby="logout-warning" aria-labelledby="logout-title" onClose={() => set_is_confirming(false)} ref={dialog_ref}>
          <h2 id="logout-title">Discard local work before signing out?</h2>
          <p id="logout-warning">A draft, unsent command, or unuploaded photo will be removed from this device.</p>
          <Button on_click={() => void auth.logout()} type="button">Discard and sign out</Button>
          <Button on_click={() => set_is_confirming(false)} type="button" variant="secondary">Keep working</Button>
        </dialog>
      ) : null}
    </section>
  );
}
