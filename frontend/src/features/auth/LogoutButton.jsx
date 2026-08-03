import { useEffect, useRef, useState } from "react";

import { Button } from "../../components/primitives/Button.jsx";
import { useAuth } from "./auth_context.js";
import logout_dialog_styles from "./logout_dialog.module.css";

export function LogoutButton() {
  const auth = useAuth();
  const dialog_ref = useRef(null);
  const cancel_button_ref = useRef(null);
  const [is_confirming, set_is_confirming] = useState(false);

  useEffect(() => {
    if (is_confirming) {
      dialog_ref.current?.showModal();
      cancel_button_ref.current?.focus();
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
    <section aria-label="로그아웃" className={logout_dialog_styles.section}>
      <Button on_click={start_logout} type="button" variant="secondary">로그아웃</Button>
      {is_confirming ? (
        <dialog
          aria-describedby="logout-warning"
          aria-labelledby="logout-title"
          className={logout_dialog_styles.dialog}
          onClose={() => set_is_confirming(false)}
          ref={dialog_ref}
        >
          <div className={logout_dialog_styles.dialog_content}>
            <h2 className={logout_dialog_styles.heading} id="logout-title">이 기기의 작업을 버릴까요?</h2>
            <p className={logout_dialog_styles.message} id="logout-warning">초안과 미전송 항목을 삭제합니다.</p>
            <div className={logout_dialog_styles.actions}>
              <Button class_name={logout_dialog_styles.action_button} on_click={() => void auth.logout()} type="button">버리고 로그아웃</Button>
              <Button
                class_name={logout_dialog_styles.action_button}
                on_click={() => set_is_confirming(false)}
                ref={cancel_button_ref}
                type="button"
                variant="secondary"
              >
                계속 작업하기
              </Button>
            </div>
          </div>
        </dialog>
      ) : null}
    </section>
  );
}
