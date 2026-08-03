import { Archive, ArrowCounterClockwise, FloppyDisk, PauseCircle, PlayCircle } from "@phosphor-icons/react";
import { useState } from "react";

import { Button } from "../../../components/primitives/Button.jsx";
import { StatusLabel } from "../../../components/primitives/StatusLabel.jsx";
import { TextField } from "../../../components/primitives/TextField.jsx";
import {
  get_korean_minimum_status_label,
  get_korean_record_outcome_label,
  get_korean_routine_state_label,
} from "../../../lib/korean_display_labels.js";
import manager_styles from "./routine_manager.module.css";

const routine_frequency_min = 1;
const routine_frequency_max = 7;
const routine_frequency_error = "일주일 횟수는 1회부터 7회 사이여야 합니다.";
const mutation_conflict_message = "진행 중인 실행을 완료하거나 포기한 뒤 다시 시도하세요.";
const review_required_message = "약속을 다시 검토한 뒤 변경을 시도하세요.";

export function RoutineDetailForm({
  activate_mutation,
  archive_mutation,
  rest_mutation,
  restore_mutation,
  routine,
  save_mutation,
  started_execution_routine_id,
  start_mutation,
}) {
  const [form_values, set_form_values] = useState({
    direction: routine.direction,
    minimum_text: routine.minimum_text,
    normal_text: routine.normal_text,
    frequency_per_week: String(routine.frequency_per_week),
  });
  const [frequency_error, set_frequency_error] = useState("");
  const start_block_message = routine_start_block_message(routine.state);
  const can_start_execution = routine.state === "active";
  const recent_records = routine_recent_records(routine);
  const has_started_execution = started_execution_routine_id === routine.id;
  const has_known_open_execution = has_started_execution || recent_records.some((record) => record.ended_at === null);
  const routine_command_is_pending = save_mutation.isPending
    || start_mutation.isPending
    || activate_mutation.isPending
    || archive_mutation.isPending
    || rest_mutation.isPending
    || restore_mutation.isPending;
  const mutation_error_message = routine_mutation_error_message(
    save_mutation.error
    ?? activate_mutation.error
    ?? archive_mutation.error
    ?? rest_mutation.error
    ?? restore_mutation.error
    ?? start_mutation.error,
  );
  const routine_command_is_unavailable = routine_command_is_pending || has_known_open_execution;

  function update_field(field_name, field_value) {
    if (field_name === "frequency_per_week") {
      set_frequency_error("");
    }

    set_form_values((current_values) => ({ ...current_values, [field_name]: field_value }));
  }

  function save_changes() {
    const frequency_per_week = Number(form_values.frequency_per_week);

    if (
      !Number.isInteger(frequency_per_week)
      || frequency_per_week < routine_frequency_min
      || frequency_per_week > routine_frequency_max
    ) {
      set_frequency_error(routine_frequency_error);
      return;
    }

    set_frequency_error("");
    save_mutation.mutate({
      direction: form_values.direction.trim(),
      minimum_text: form_values.minimum_text.trim(),
      normal_text: form_values.normal_text.trim(),
      frequency_per_week,
    });
  }

  return (
    <section aria-labelledby="routine-detail-title" className={manager_styles.detail_panel}>
      <h3 className={manager_styles.detail_title} id="routine-detail-title">약속 상세</h3>
      <p className={manager_styles.state_summary}>상태: <strong>{get_korean_routine_state_label(routine.state)}</strong></p>
      <a className={manager_styles.detail_link} href="#routine-recent-records">최근 기록</a>
      <TextField id="routine-detail-direction" label="방향" onChange={(event) => update_field("direction", event.target.value)} value={form_values.direction} />
      <TextField id="routine-detail-minimum" label="최소 약속" onChange={(event) => update_field("minimum_text", event.target.value)} value={form_values.minimum_text} />
      <TextField id="routine-detail-normal" label="평소 약속" onChange={(event) => update_field("normal_text", event.target.value)} value={form_values.normal_text} />
      <TextField error_message={frequency_error} id="routine-detail-frequency" input_mode="numeric" label="일주일 횟수" max={String(routine_frequency_max)} min={String(routine_frequency_min)} onChange={(event) => update_field("frequency_per_week", event.target.value)} type="number" value={form_values.frequency_per_week} />
      {start_block_message !== "" ? <StatusLabel>{start_block_message}</StatusLabel> : null}
      {has_started_execution ? <StatusLabel>약속을 시작했습니다. 완료하거나 포기하기 전까지 이 약속은 바꿀 수 없습니다.</StatusLabel> : null}
      <div className={manager_styles.action_row}>
        <Button disabled={routine_command_is_unavailable} on_click={save_changes}><FloppyDisk aria-hidden="true" weight="bold" /> 변경 저장</Button>
        <Button disabled={!can_start_execution || routine_command_is_unavailable} on_click={() => start_mutation.mutate(routine.id)} variant="secondary"><PlayCircle aria-hidden="true" weight="bold" /> 지금 작게 시작하기</Button>
        {routine.state === "resting" ? <Button disabled={routine_command_is_unavailable} on_click={() => activate_mutation.mutate()} variant="secondary"><PlayCircle aria-hidden="true" weight="bold" /> 약속 활성화</Button> : null}
        {routine.state === "active" ? <Button disabled={routine_command_is_unavailable} on_click={() => rest_mutation.mutate()} variant="secondary"><PauseCircle aria-hidden="true" weight="bold" /> 약속 쉬기</Button> : null}
        {routine.state === "archived" ? <Button disabled={routine_command_is_unavailable} on_click={() => restore_mutation.mutate()} variant="secondary"><ArrowCounterClockwise aria-hidden="true" weight="bold" /> 약속 복구</Button> : null}
        {routine.state !== "archived" ? <Button disabled={routine_command_is_unavailable} on_click={() => archive_mutation.mutate()} variant="secondary"><Archive aria-hidden="true" weight="bold" /> 약속 보관</Button> : null}
      </div>
      {mutation_error_message !== "" ? <StatusLabel tone="error">{mutation_error_message}</StatusLabel> : null}
      <RecentRecords records={recent_records} />
    </section>
  );
}

function RecentRecords({ records }) {
  return (
    <section aria-labelledby="routine-recent-records-title" className={manager_styles.record_panel} id="routine-recent-records">
      <h4 className={manager_styles.record_title} id="routine-recent-records-title">최근 기록</h4>
      {records.length === 0 ? <StatusLabel>아직 최근 기록이 없습니다.</StatusLabel> : (
        <ol className={manager_styles.record_list}>
          {records.map((record) => (
            <li className={manager_styles.record_item} id={`routine-record-${record.id}`} key={record.id}>
              <a className={manager_styles.record_link} href={`#routine-record-${record.id}`}>{compact_datetime(record.started_at)} 기록 열기</a>
              <span>{record_summary(record)}</span>
              {record.context ? <span>{record.context}</span> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function routine_recent_records(routine) {
  if (Array.isArray(routine.recent_records)) {
    return routine.recent_records;
  }
  if (Array.isArray(routine.executions)) {
    return routine.executions;
  }
  return [];
}

function compact_datetime(timestamp) {
  return String(timestamp).replace("T", " ").slice(0, 16);
}

function record_summary(record) {
  const outcome = record.outcome ?? "open";
  const minimum_status = record.minimum_completed_at ? "kept" : "pending";
  return `${get_korean_record_outcome_label(outcome)} / ${get_korean_minimum_status_label(minimum_status)}`;
}

function routine_start_block_message(routine_state) {
  if (routine_state === "resting") {
    return "휴식 중인 약속은 시작할 수 없습니다. 활성화한 뒤 실행하세요.";
  }
  if (routine_state === "archived") {
    return "보관된 약속은 시작할 수 없습니다. 복구한 뒤 실행하세요.";
  }
  return "";
}

function routine_mutation_error_message(error) {
  if (error === null || error === undefined) {
    return "";
  }
  if (error?.error_code === "review_required") {
    return review_required_message;
  }
  if (error?.error_code === "conflict" || error?.status_code === 409) {
    return mutation_conflict_message;
  }
  return "약속 변경을 저장하지 못했습니다. 입력한 내용은 그대로 남아 있습니다.";
}
