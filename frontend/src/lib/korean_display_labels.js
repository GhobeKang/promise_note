const unknown_display_label = "알 수 없음";
const lifecycle_state_labels = new Map([["active", "활성"], ["resting", "휴식 중"], ["archived", "보관됨"]]);
const record_method_labels = new Map([["simple_confirm", "간단 확인"], ["one_line", "한 줄 기록"], ["photo", "사진"], ["timer", "타이머"], ["number", "숫자"]]);
const opportunity_type_labels = new Map([["free", "자유롭게"], ["time_window", "시간대"], ["after_action", "특정 행동 뒤"], ["context", "특정 상황에서"]]);
const weekday_labels = new Map([[0, "일요일"], [1, "월요일"], [2, "화요일"], [3, "수요일"], [4, "목요일"], [5, "금요일"], [6, "토요일"]]);
const record_outcome_labels = new Map([["open", "진행 중"], ["small", "작게 실천함"], ["continued", "계속 실천함"], ["spontaneous", "자연스럽게 실천함"], ["returned", "다시 돌아옴"], ["moved", "다음 기회로 넘김"], ["abandoned", "중단함"]]);
const minimum_status_labels = new Map([["kept", "최소 약속 지킴"], ["pending", "최소 약속 대기 중"]]);
function get_display_label(labels_by_value, wire_value) { return labels_by_value.get(wire_value) ?? unknown_display_label; }
export function get_korean_category_state_label(value) { return get_display_label(lifecycle_state_labels, value); }
export function get_korean_routine_state_label(value) { return get_display_label(lifecycle_state_labels, value); }
export function get_korean_record_method_label(value) { return get_display_label(record_method_labels, value); }
export function get_korean_opportunity_type_label(value) { return get_display_label(opportunity_type_labels, value); }
export function get_korean_weekday_label(value) { return get_display_label(weekday_labels, value); }
export function get_korean_record_outcome_label(value) { return get_display_label(record_outcome_labels, value); }
export function get_korean_minimum_status_label(value) { return get_display_label(minimum_status_labels, value); }
