import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";

import { Button } from "../../../components/primitives/Button.jsx";
import builder_styles from "./routine_builder.module.css";

export function RoutineBuilderNavigationGuard({ clear_draft, is_dirty }) {
  const blocker = useBlocker(is_dirty);
  const dialog_ref = useRef(null);

  useEffect(() => {
    if (!is_dirty) {
      return undefined;
    }
    const block_browser_unload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", block_browser_unload);
    return () => window.removeEventListener("beforeunload", block_browser_unload);
  }, [is_dirty]);

  const stay_on_builder = () => {
    blocker.reset();
  };

  const discard_and_leave = () => {
    clear_draft();
    blocker.proceed();
  };

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return undefined;
    }
    const dialog = dialog_ref.current;
    if (dialog === null) {
      return undefined;
    }
    if (typeof dialog.showModal === "function" && !dialog.open) {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    return () => {
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    };
  }, [blocker.state]);

  if (blocker.state !== "blocked") {
    return null;
  }

  return (
    <dialog aria-labelledby="routine-builder-discard-title" className={builder_styles.confirmation_dialog} onCancel={stay_on_builder} ref={dialog_ref}>
      <h2 className={builder_styles.title} id="routine-builder-discard-title">루틴 초안을 버릴까요?</h2>
      <p className={builder_styles.confirmation_text}>저장하지 않은 루틴 초안이 이 기기에서 삭제됩니다.</p>
      <div className={builder_styles.actions}>
        <Button on_click={stay_on_builder} type="button" variant="secondary">계속 작성하기</Button>
        <Button on_click={discard_and_leave} type="button">버리고 나가기</Button>
      </div>
    </dialog>
  );
}
