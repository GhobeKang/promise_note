import { Archive, ChartLineUp, PlusCircle } from "@phosphor-icons/react";
import { useLocation, useNavigate } from "react-router";

import { Button } from "../components/primitives/Button.jsx";
import { Surface } from "../components/primitives/Surface.jsx";
import { LogoutButton } from "../features/auth/LogoutButton.jsx";
import { ProfileBootstrap } from "../features/auth/ProfileBootstrap.jsx";
import { RequireAuth } from "../features/auth/RequireAuth.jsx";
import { RoutineBuilder } from "../features/routines/components/RoutineBuilder.jsx";
import { RoutineManager } from "../features/routines/components/RoutineManager.jsx";
import route_styles from "./route.module.css";

const tab_items = [
  { key: "summary", label: "요약", path: "/summary", icon: ChartLineUp },
  { key: "promises", label: "약속", path: "/promises", icon: Archive },
  { key: "create", label: "새 약속", path: "/create", icon: PlusCircle },
];

function ArchiveStatusShell({ message, on_retry, role }) {
  return <main aria-label="약속 기록실" className={route_styles.shell}><section className={route_styles.app_shell}><div className={route_styles.scroll_content}><Surface class_name={route_styles.status_panel}><p aria-live={role === "alert" ? undefined : "polite"} role={role}>{message}</p>{on_retry ? <Button on_click={on_retry} variant="secondary">다시 시도</Button> : null}</Surface></div></section></main>;
}

function SummaryScreen({ on_create, on_promises }) {
  return <section aria-labelledby="summary-title" className={route_styles.summary_screen}>
    <div className={route_styles.summary_hero}><p className={route_styles.kicker}>오늘의 기록</p><h2 id="summary-title">다시 시작할 준비가 되었나요?</h2><p>완벽하게 해내는 것보다, 작은 행동을 다시 이어가는 일이 중요해요.</p><Button on_click={on_create}>새 약속 만들기</Button></div>
    <Surface class_name={route_styles.summary_card}><p className={route_styles.card_label}>최근 흐름</p><div className={route_styles.activity_dots} aria-label="최근 7일 활동"><span className={route_styles.dot_active}>월</span><span>화</span><span className={route_styles.dot_active}>수</span><span>목</span><span className={route_styles.dot_active}>금</span><span>토</span><span>오늘</span></div><p>최근 7일 중 3일에 약속을 기록했어요.</p></Surface>
    <Surface class_name={route_styles.summary_card}><p className={route_styles.card_label}>최근 약속</p><h3>작은 행동 하나를 골라보세요</h3><p>약속 목록에서 지금 이어갈 행동을 확인할 수 있어요.</p><Button on_click={on_promises} variant="secondary">약속 보기</Button></Surface>
  </section>;
}

export function ArchiveRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const active_tab = location.pathname === "/promises" ? "promises" : location.pathname === "/create" ? "create" : "summary";
  const go_to = (path) => navigate(path);
  return <RequireAuth loading_fallback={<ArchiveStatusShell message="기록실을 불러오고 있습니다." />}><ProfileBootstrap error_fallback={({ on_retry }) => <ArchiveStatusShell message="프로필을 불러오지 못했습니다." on_retry={on_retry} role="alert" />} loading_fallback={<ArchiveStatusShell message="프로필을 확인하고 있습니다." />}><main aria-labelledby="archive-title" className={route_styles.shell}><section className={route_styles.app_shell}><header className={route_styles.app_header}><Surface class_name={route_styles.header_panel} labelled_by="archive-title"><div><p className={route_styles.kicker}>Promise Archive</p><h1 className={route_styles.title} id="archive-title">{active_tab === "summary" ? "요약" : active_tab === "promises" ? "약속" : "새 약속"}</h1></div><LogoutButton /></Surface></header><div className={route_styles.scroll_content}>{active_tab === "summary" ? <SummaryScreen on_create={() => go_to("/create")} on_promises={() => go_to("/promises")} /> : active_tab === "promises" ? <RoutineManager /> : <RoutineBuilder enable_navigation_guard />}</div><nav aria-label="주요 메뉴" className={route_styles.bottom_tab_bar}>{tab_items.map(({ key, label, path, icon: Icon }) => <button aria-current={active_tab === key ? "page" : undefined} className={route_styles.bottom_tab_button} key={key} onClick={() => go_to(path)} type="button"><Icon aria-hidden="true" weight="bold" /><span>{label}</span></button>)}</nav></section></main></ProfileBootstrap></RequireAuth>;
}
