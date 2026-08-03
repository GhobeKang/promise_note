import { get_korean_record_method_label } from "../../../../../lib/korean_display_labels.js";
import builder_styles from "../../routine_builder.module.css";

export function RoutineSummary({ values }) {
  return (
    <div className={builder_styles.summary_box}>
      <p><strong>실천 방향</strong><span>{values.direction}</span></p>
      <p><strong>최소 약속</strong><span>{values.minimum_text}</span></p>
      <p><strong>기본 약속</strong><span>{values.normal_text}</span></p>
      <p><strong>주당 횟수</strong><span>{values.frequency_per_week}회</span></p>
      <p><strong>기록 방식</strong><span>{get_korean_record_method_label(values.record_method)}</span></p>
      <p><strong>실험 기간</strong><span>14일 동안 주당 횟수와 저장된 기록을 함께 확인합니다.</span></p>
    </div>
  );
}
