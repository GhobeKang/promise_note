import { Surface } from "../components/primitives/Surface.jsx";
import { EmailOtpForm } from "../features/auth/EmailOtpForm.jsx";
import route_styles from "./route.module.css";

export function LoginRoute() {
  return (
    <main aria-labelledby="archive-title" className={route_styles.shell}>
      <Surface class_name={route_styles.archive_panel} labelled_by="archive-title">
        <p className={route_styles.kicker}>A private place for small promises</p>
        <h1 className={route_styles.title} id="archive-title">Promise Archive</h1>
        <p className={route_styles.subtitle}>Sign in with a six-digit email code to continue.</p>
        <EmailOtpForm />
      </Surface>
    </main>
  );
}
