import { ArrowLeft, CheckCircle } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "../../../components/primitives/Button.jsx";
import { StatusLabel } from "../../../components/primitives/StatusLabel.jsx";
import { Surface } from "../../../components/primitives/Surface.jsx";
import { TextField } from "../../../components/primitives/TextField.jsx";
import { CatalogFlow } from "../../catalog/CatalogFlow.jsx";
import { useRoutineBuilderDraft } from "../hooks/useRoutineBuilderDraft.js";
import {
  build_create_payload,
  build_update_payload,
  builder_initial_values,
  initial_values,
  step_titles,
} from "../routine_builder_schema.js";
import { create_routine } from "../routine_client.js";
import { OpportunityFields } from "./builder_fields/opportunity/OpportunityFields.jsx";
import { RecordAndSummary } from "./builder_fields/record/RecordAndSummary.jsx";
import { PromiseSizeFields } from "./RoutineBuilderFields.jsx";
import { RoutineBuilderNavigationGuard } from "./RoutineBuilderNavigationGuard.jsx";
import {
  normalize_record_method,
  normalize_selected_action,
  review_required_message,
  review_required_step_index,
  validate_routine_builder_step,
} from "./routine_builder_validation.js";
import builder_styles from "./routine_builder.module.css";

export function RoutineBuilder({
  catalog_client,
  client = { create_routine },
  enable_navigation_guard = false,
  on_created,
  on_review_completed,
  review_context = null,
  selected_action = null,
}) {
  const query_client = useQueryClient();
  const { clear_draft, is_restoring, persist_draft, restored_values } = useRoutineBuilderDraft();
  const [step_index, set_step_index] = useState(review_context === null ? 0 : review_required_step_index);
  const [error_message, set_error_message] = useState("");
  const [is_reviewing_after_rejection, set_is_reviewing_after_rejection] = useState(review_context !== null);
  const skip_restored_persist_ref = useRef(false);
  const initial_selected_action = useMemo(
    () => (selected_action === null ? null : normalize_selected_action(selected_action)),
    [selected_action],
  );
  const form = useForm({ defaultValues: builder_initial_values(review_context?.values ?? null, initial_selected_action) });
  const values = useWatch({ control: form.control, defaultValue: form.getValues() });
  const active_action = values.selected_action;
  const should_persist = active_action !== null;
  const serialized_draft = useMemo(() => JSON.stringify({ version: 1, values }), [values]);
  const is_dirty = form.formState.isDirty;

  useEffect(() => {
    if (is_restoring) {
      return;
    }
    if (review_context !== null) {
      skip_restored_persist_ref.current = true;
      return;
    }
    skip_restored_persist_ref.current = true;
    form.reset(builder_initial_values(restored_values, initial_selected_action));
  }, [form, initial_selected_action, is_restoring, restored_values, review_context]);

  useEffect(() => {
    if (is_restoring || review_context !== null || !should_persist) {
      return;
    }
    if (skip_restored_persist_ref.current) {
      skip_restored_persist_ref.current = false;
      return;
    }
    persist_draft(serialized_draft);
  }, [is_restoring, persist_draft, review_context, serialized_draft, should_persist]);

  const create_mutation = useMutation({
    mutationFn: (payload) => (review_context === null ? client.create_routine(payload) : review_context.on_submit(build_update_payload(payload))),
    onSuccess: (routine) => {
      if (review_context !== null) {
        query_client.invalidateQueries({ queryKey: ["routine", review_context.routine_id] });
        query_client.invalidateQueries({ queryKey: ["routines"] });
        on_review_completed?.(routine);
        return;
      }
      set_is_reviewing_after_rejection(false);
      clear_draft();
      query_client.invalidateQueries({ queryKey: ["routines"] });
      if (review_context === null) {
        on_created?.(routine);
      } else {
        on_review_completed?.(routine);
      }
      set_step_index(0);
      form.reset(initial_values);
    },
    onError: (error) => {
      if (error?.error_code !== "review_required") {
        return;
      }
      set_is_reviewing_after_rejection(true);
      set_error_message(review_required_message);
      set_step_index(review_required_step_index);
    },
  });

  function update_value(field_name, field_value) {
    set_error_message("");
    form.clearErrors(field_name);
    form.setValue(field_name, field_value, { shouldDirty: true });
  }

  function select_action(action) {
    const next_action = normalize_selected_action(action);
    set_error_message("");
    form.clearErrors("selected_action");
    form.setValue("selected_action", next_action, { shouldDirty: true });
    form.setValue("minimum_text", next_action.minimum_text ?? "", { shouldDirty: true });
    form.setValue("normal_text", next_action.normal_text ?? "", { shouldDirty: true });
    form.setValue("frequency_per_week", String(next_action.frequency_per_week ?? values.frequency_per_week), { shouldDirty: true });
    form.setValue("record_method", normalize_record_method(next_action.modality ?? next_action.record_method), { shouldDirty: true });
  }

  function validate_step() {
    const step_error = validate_routine_builder_step(step_index, form.getValues());
    if (step_error.field_name !== "") {
      form.setError(step_error.field_name, { message: step_error.message });
    }
    return step_error.message;
  }

  function go_next() {
    const next_error = validate_step();
    if (next_error !== "") {
      set_error_message(next_error);
      return;
    }
    set_step_index((current_step) => Math.min(current_step + 1, step_titles.length - 1));
  }

  function submit_routine() {
    const next_error = validate_step();
    if (next_error !== "") {
      set_error_message(next_error);
      return;
    }
    create_mutation.mutate(review_context === null ? build_create_payload(values) : values);
  }

  const form_errors = form.formState.errors;
  const title = is_reviewing_after_rejection ? "다시 시도하기 전에 약속을 확인하세요" : step_titles[step_index];
  const submit_label = is_reviewing_after_rejection || review_context !== null ? "다시 저장하기" : "이 약속으로 시작하기";

  return (
    <>
      <Surface class_name={builder_styles.panel} labelled_by="routine-builder-title">
        <p className={builder_styles.kicker}>새 약속</p>
        <h2 className={builder_styles.title} id="routine-builder-title">{title}</h2>
        <p className={builder_styles.step_label}>{step_index + 1} / {step_titles.length}단계</p>
        <ActionSummary active_action={active_action} />
        {step_index === 0 ? (
          <div className={builder_styles.step_one}>
            {active_action === null ? <CatalogFlow client={catalog_client} is_embedded on_action_selected={select_action} /> : null}
            <TextField error_message={form_errors.direction?.message} id="routine-direction" label="실천 방향" onChange={(event) => update_value("direction", event.target.value)} value={values.direction} />
          </div>
        ) : null}
        {step_index === 1 ? <PromiseSizeFields form_errors={form_errors} update_value={update_value} values={values} /> : null}
        {step_index === 2 ? <OpportunityFields form_errors={form_errors} update_value={update_value} values={values} /> : null}
        {step_index === 3 ? <RecordAndSummary form_errors={form_errors} update_value={update_value} values={values} /> : null}
        {error_message !== "" ? <StatusLabel tone="error">{error_message}</StatusLabel> : null}
        {create_mutation.isError && create_mutation.error?.error_code !== "review_required" ? <StatusLabel tone="error">약속을 저장하지 못했습니다. 내용을 확인한 뒤 다시 시도해 주세요.</StatusLabel> : null}
        <div className={builder_styles.actions}>
          <Button disabled={step_index === 0 || create_mutation.isPending} on_click={() => set_step_index((current_step) => current_step - 1)} variant="secondary"><ArrowLeft aria-hidden="true" weight="bold" /> 이전</Button>
          {step_index < step_titles.length - 1 ? <Button on_click={go_next}>다음 단계</Button> : <Button disabled={create_mutation.isPending} on_click={submit_routine}><CheckCircle aria-hidden="true" weight="bold" /> {submit_label}</Button>}
        </div>
      </Surface>
      {enable_navigation_guard ? <RoutineBuilderNavigationGuard clear_draft={clear_draft} is_dirty={is_dirty} /> : null}
    </>
  );
}


function ActionSummary({ active_action }) {
  if (active_action === null) {
    return <StatusLabel>먼저 방향과 행동을 선택해 주세요.</StatusLabel>;
  }

  return (
    <p className={builder_styles.summary}>
      <span><strong>영역</strong>{active_action.goal_category_name ?? "선택한 영역"}</span>
      {active_action.goal_category_reason ? <span><strong>이유</strong>{active_action.goal_category_reason}</span> : null}
      <span><strong>행동</strong>{active_action.action_name}</span>
      <span>{active_action.minimum_text}</span>
    </p>
  );
}
