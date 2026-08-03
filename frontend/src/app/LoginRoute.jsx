import { Surface } from "../components/primitives/Surface.jsx";
import { EmailOtpForm } from "../features/auth/EmailOtpForm.jsx";
import route_styles from "./route.module.css";

export function LoginRoute() {
  return (
    <main aria-labelledby="archive-title" className={route_styles.shell}>
      <section className={`${route_styles.app_shell} ${route_styles.login_app_shell}`}>
        <div className={`${route_styles.scroll_content} ${route_styles.login_content}`}>
          <Surface class_name={route_styles.login_panel} labelled_by="archive-title">
            <p className={route_styles.kicker}>작은 시작을 기록하는 곳</p>
            <h1 className={route_styles.title} id="archive-title">약속 기록실</h1>
            <p className={route_styles.subtitle}>이메일로 받은 인증 코드를 입력해 기록실에 들어오세요.</p>
            <EmailOtpForm />
          </Surface>
        </div>
      </section>
    </main>
  );
}
