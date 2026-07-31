import { useState } from "react";

import { Surface } from "../components/primitives/Surface.jsx";
import { LogoutButton } from "../features/auth/LogoutButton.jsx";
import { ProfileBootstrap } from "../features/auth/ProfileBootstrap.jsx";
import { RequireAuth } from "../features/auth/RequireAuth.jsx";
import { RoutineBuilder } from "../features/routines/components/RoutineBuilder.jsx";
import { RoutineManager } from "../features/routines/components/RoutineManager.jsx";
import { create_routine_review_context } from "../features/routines/routine_review_context.js";
import { update_routine } from "../features/routines/routine_client.js";
import route_styles from "./route.module.css";

export function ArchiveRoute() {
  const [active_tab, set_active_tab] = useState("promises");
  const [review_context, set_review_context] = useState(null);

  function open_routine_review({ routine, update_values }) {
    set_review_context(create_routine_review_context(
      routine,
      update_values,
      (update_values) => update_routine(routine.id, update_values),
    ));
    set_active_tab("create");
  }

  function finish_routine_review() {
    set_review_context(null);
    set_active_tab("promises");
  }

  return (
    <RequireAuth>
      <ProfileBootstrap>
        <main aria-labelledby="archive-home-title" className={route_styles.shell}>
          <div className={route_styles.archive_panel}>
            <Surface labelled_by="archive-home-title">
              <h1 className={route_styles.title} id="archive-home-title">Your Promise Archive</h1>
              <LogoutButton />
            </Surface>
            <nav aria-label="Archive sections" className={route_styles.tab_list}>
              <button aria-current={active_tab === "promises" ? "page" : undefined} className={route_styles.tab_button} onClick={() => set_active_tab("promises")} type="button">Promises</button>
              <button aria-current={active_tab === "create" ? "page" : undefined} className={route_styles.tab_button} onClick={() => set_active_tab("create")} type="button">Create</button>
            </nav>
            {active_tab === "promises" ? (
              <RoutineManager on_review_required={open_routine_review} />
            ) : (
              <RoutineBuilder
                enable_navigation_guard
                key={review_context?.routine_id ?? "create-routine"}
                on_review_completed={finish_routine_review}
                review_context={review_context}
              />
            )}
          </div>
        </main>
      </ProfileBootstrap>
    </RequireAuth>
  );
}
