import { describe, expect, it } from "vitest";
import { get_korean_category_state_label, get_korean_minimum_status_label, get_korean_opportunity_type_label, get_korean_record_method_label, get_korean_record_outcome_label, get_korean_routine_state_label, get_korean_weekday_label } from "./korean_display_labels.js";

const cases = [
  [get_korean_category_state_label, [["active", "활성"], ["resting", "휴식 중"], ["archived", "보관됨"]]],
  [get_korean_routine_state_label, [["active", "활성"], ["resting", "휴식 중"], ["archived", "보관됨"]]],
  [get_korean_record_method_label, [["simple_confirm", "간단 확인"], ["one_line", "한 줄 기록"], ["photo", "사진"], ["timer", "타이머"], ["number", "숫자"]]],
  [get_korean_opportunity_type_label, [["free", "자유롭게"], ["time_window", "시간대"], ["after_action", "특정 행동 뒤"], ["context", "특정 상황에서"]]],
  [get_korean_weekday_label, [[0, "일요일"], [1, "월요일"], [2, "화요일"], [3, "수요일"], [4, "목요일"], [5, "금요일"], [6, "토요일"]]],
  [get_korean_record_outcome_label, [["open", "진행 중"], ["small", "작게 실천함"], ["continued", "계속 실천함"], ["spontaneous", "자연스럽게 실천함"], ["returned", "다시 돌아옴"], ["moved", "다음 기회로 넘김"], ["abandoned", "중단함"]]],
  [get_korean_minimum_status_label, [["kept", "최소 약속 지킴"], ["pending", "최소 약속 대기 중"]]],
];
describe("Korean display labels", () => {
  it.each(cases)("maps supported wire values", (get_label, label_cases) => label_cases.forEach(([wire_value, expected_label]) => expect(get_label(wire_value)).toBe(expected_label)));
  it("uses a safe fallback without changing unsupported values", () => expect(get_korean_category_state_label("unknown")).toBe("알 수 없음"));
});
