import { Archive, ArrowCounterClockwise, FloppyDisk, PauseCircle, PlayCircle } from "@phosphor-icons/react";
import { useState } from "react";

import { Button } from "../../../components/primitives/Button.jsx";
import { StatusLabel } from "../../../components/primitives/StatusLabel.jsx";
import { TextField } from "../../../components/primitives/TextField.jsx";
import manager_styles from "./routine_manager.module.css";

const routine_frequency_min = 1;
const routine_frequency_max = 7;
const routine_frequency_error = "Frequency per week must be between 1 and 7.";
const mutation_conflict_message = "진행 중인 실행을 완료하거나 포기한 후 다시 시도하세요.";
const review_required_message = "루틴을 다시 검토한 후 변경을 시도하세요.";

export function RoutineDetailForm({
  activate_mutation,
  archive_mutation,
  rest_mutation,
  restore_mutation,
  routine,
  save_mutation,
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
  const lifecycle_is_pending = activate_mutation.isPending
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
  const recent_records = routine_recent_records(routine);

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
      <h3 className={manager_styles.detail_title} id="routine-detail-title">Routine detail</h3>
      <p className={manager_styles.state_summary}>State: <strong>{routine.state}</strong></p>
      <a className={manager_styles.detail_link} href="#routine-recent-records">Recent records</a>
      <TextField id="routine-detail-direction" label="Direction" onChange={(event) => update_field("direction", event.target.value)} value={form_values.direction} />
      <TextField id="routine-detail-minimum" label="Minimum promise" onChange={(event) => update_field("minimum_text", event.target.value)} value={form_values.minimum_text} />
      <TextField id="routine-detail-normal" label="Normal promise" onChange={(event) => update_field("normal_text", event.target.value)} value={form_values.normal_text} />
      <TextField error_message={frequency_error} id="routine-detail-frequency" input_mode="numeric" label="Frequency per week" max={String(routine_frequency_max)} min={String(routine_frequency_min)} onChange={(event) => update_field("frequency_per_week", event.target.value)} type="number" value={form_values.frequency_per_week} />
      {start_block_message !== "" ? <StatusLabel>{start_block_message}</StatusLabel> : null}
      {start_mutation.isSuccess ? <StatusLabel>Execution started. Complete or abandon it before changing this routine.</StatusLabel> : null}
      <div className={manager_styles.action_row}>
        <Button disabled={save_mutation.isPending} on_click={save_changes}><FloppyDisk aria-hidden="true" weight="bold" /> Save changes</Button>
        <Button disabled={!can_start_execution || start_mutation.isPending} on_click={() => start_mutation.mutate()} variant="secondary"><PlayCircle aria-hidden="true" weight="bold" /> Start execution</Button>
        {routine.state === "resting" ? <Button disabled={activate_mutation.isPending} on_click={() => activate_mutation.mutate()} variant="secondary"><PlayCircle aria-hidden="true" weight="bold" /> Activate routine</Button> : null}
        {routine.state === "active" ? <Button disabled={rest_mutation.isPending} on_click={() => rest_mutation.mutate()} variant="secondary"><PauseCircle aria-hidden="true" weight="bold" /> Rest routine</Button> : null}
        {routine.state === "archived" ? <Button disabled={restore_mutation.isPending} on_click={() => restore_mutation.mutate()} variant="secondary"><ArrowCounterClockwise aria-hidden="true" weight="bold" /> Restore routine</Button> : null}
        {routine.state !== "archived" ? <Button disabled={lifecycle_is_pending} on_click={() => archive_mutation.mutate()} variant="secondary"><Archive aria-hidden="true" weight="bold" /> Archive routine</Button> : null}
      </div>
      {mutation_error_message !== "" ? <StatusLabel tone="error">{mutation_error_message}</StatusLabel> : null}
      <RecentRecords records={recent_records} />
    </section>
  );
}

function RecentRecords({ records }) {
  return (
    <section aria-labelledby="routine-recent-records-title" className={manager_styles.record_panel} id="routine-recent-records">
      <h4 className={manager_styles.record_title} id="routine-recent-records-title">Recent records</h4>
      {records.length === 0 ? <StatusLabel>No recent records yet.</StatusLabel> : (
        <ol className={manager_styles.record_list}>
          {records.map((record) => (
            <li className={manager_styles.record_item} id={`routine-record-${record.id}`} key={record.id}>
              <a className={manager_styles.record_link} href={`#routine-record-${record.id}`}>Open record from {compact_datetime(record.started_at)}</a>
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
  const minimum_state = record.minimum_completed_at ? "minimum kept" : "minimum pending";
  return `${outcome} / ${minimum_state}`;
}

function routine_start_block_message(routine_state) {
  if (routine_state === "resting") {
    return "Resting routines cannot be started. Activate this routine before starting a new execution.";
  }
  if (routine_state === "archived") {
    return "Archived routines cannot be started. Restore this routine before starting a new execution.";
  }
  return "";
}

function routine_mutation_error_message(error) {
  if (error === null) {
    return "";
  }
  if (error?.error_code === "review_required") {
    return review_required_message;
  }
  if (error?.error_code === "conflict" || error?.status_code === 409) {
    return mutation_conflict_message;
  }
  return "The routine change did not save. Your edits are still visible.";
}
