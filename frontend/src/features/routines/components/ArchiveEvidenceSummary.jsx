import { useMemo } from "react";
import { get_korean_routine_state_label } from "../../../lib/korean_display_labels.js";
import summary_styles from "./archive_evidence_summary.module.css";

export function ArchiveEvidenceSummary({ routines }) {
  const routine_counts = useMemo(() => summarize_archive_routines(routines), [routines]);
  const observation_text = routine_counts.active > 0
    ? `바로 이어갈 수 있는 약속이 ${routine_counts.active}개 있어요.`
    : "쉬는 약속도 기록실에 남아 다시 꺼낼 수 있어요.";

  return (
    <section aria-label="기록실 요약" className={summary_styles.panel}>
      <div className={summary_styles.hero}>
        <p className={summary_styles.caption}>지금까지 남긴 약속</p>
        <p className={summary_styles.total}><strong>{routine_counts.total}</strong><span>개</span></p>
        <p className={summary_styles.copy}>완벽하지 않아도 시작한 약속은 기록실에 남아요.</p>
      </div>
      <dl aria-label="약속 상태 요약" className={summary_styles.metric_grid}>
        {[["active", "지금 시작 가능", summary_styles.active], ["resting", "휴식 중", summary_styles.resting], ["archived", "보관됨", summary_styles.archived]].map(([state, label, class_name]) => (
          <div className={`${summary_styles.metric} ${class_name}`} key={state}><dt>{label}</dt><dd>{routine_counts[state]}</dd><span>{get_korean_routine_state_label(state)}</span></div>
        ))}
      </dl>
      <p className={summary_styles.observation}>{observation_text}</p>
    </section>
  );
}

function summarize_archive_routines(routines) {
  return routines.reduce((counts, routine_item) => ({ ...counts, [routine_item.state]: (counts[routine_item.state] ?? 0) + 1, total: counts.total + 1 }), { active: 0, archived: 0, resting: 0, total: 0 });
}
