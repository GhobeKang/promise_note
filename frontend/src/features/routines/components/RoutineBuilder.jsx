import { ArrowLeft, CheckCircle } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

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
  record_methods,
  step_titles,
} from "../routine_builder_schema.js";
import { create_routine } from "../routine_client.js";
import { OpportunityFields, PromiseSizeFields, RecordAndSummary } from "./RoutineBuilderFields.jsx";
import { RoutineBuilderNavigationGuard } from "./RoutineBuilderNavigationGuard.jsx";
import builder_styles from "./routine_builder.module.css";

const record_method_values = record_methods.map((record_method) => record_method.value);
const review_required_step_index = 1;
const review_required_message = "Review the saved promise details, adjust anything that changed, then retry.";

const selected_action_schema = z.looseObject({
  action_id: z.union([z.string().trim().min(1), z.number()]),
  action_name: z.string().trim().min(1),
  action_source: z.enum(["template", "personal"]),
  goal_category_id: z.string().trim().min(1),
});

const step_schemas = [
  z.object({
    selected_action: selected_action_schema.nullable().refine((action) => action !== null, "Choose or create an action first."),
    direction: z.string().trim().min(1, "Describe when this promise should happen."),
  }),
  z.object({
    minimum_text: z.string().trim().min(1, "Keep both promise sizes filled."),
    normal_text: z.string().trim().min(1, "Keep both promise sizes filled."),
  }),
  z.object({
    alternative_after_action: z.string(),
    alternative_context: z.string(),
    alternative_enabled: z.boolean(),
    alternative_local_time: z.string(),
    alternative_opportunity_label: z.string(),
    alternative_opportunity_type: z.string(),
    alternative_weekday: z.string(),
    alternative_window_minutes: z.string(),
    frequency_per_week: z.string().refine((frequency_per_week) => {
      const parsed_frequency = Number(frequency_per_week);
      return Number.isInteger(parsed_frequency) && parsed_frequency >= 1 && parsed_frequency <= 7;
    }, "Use a weekly frequency from 1 to 7."),
    primary_after_action: z.string(),
    primary_context: z.string(),
    primary_local_time: z.string(),
    primary_opportunity_label: z.string(),
    primary_opportunity_type: z.string(),
    primary_weekday: z.string(),
    primary_window_minutes: z.string(),
  }).superRefine((values, context) => {
    add_opportunity_issue(values, context, "primary", "Complete the primary opportunity.");
    if (values.alternative_enabled) {
      add_opportunity_issue(values, context, "alternative", "Complete the alternative opportunity.");
    }
  }),
  z.object({
    record_method: z.enum(record_method_values, "Choose a record method."),
  }),
];

function is_complete_opportunity(values, prefix) {
  const opportunity_type = values[`${prefix}_opportunity_type`];
  if (opportunity_type === "time_window") {
    return values[`${prefix}_weekday`] !== "" && values[`${prefix}_local_time`] !== "" && values[`${prefix}_window_minutes`] !== "";
  }
  if (opportunity_type === "after_action") {
    return values[`${prefix}_opportunity_label`].trim() !== "" && values[`${prefix}_after_action`].trim() !== "";
  }
  if (opportunity_type === "context") {
    return values[`${prefix}_opportunity_label`].trim() !== "" && values[`${prefix}_context`].trim() !== "";
  }
  return true;
}

function add_opportunity_issue(values, context, prefix, message) {
  if (is_complete_opportunity(values, prefix)) {
    return;
  }
  context.addIssue({ code: "custom", message, path: [`${prefix}_opportunity_type`] });
}

function normalize_record_method(record_method) {
  if (record_method_values.includes(record_method)) {
    return record_method;
  }
  return "simple_confirm";
}

function normalize_selected_action(action) {
  return {
    ...action,
    action_id: String(action.action_id ?? action.id),
    action_name: action.action_name ?? action.name,
    action_source: action.action_source ?? action.source,
  };
}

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
    const result = step_schemas[step_index].safeParse(form.getValues());
    if (result.success) {
      return "";
    }
    const issue = result.error.issues[0];
    const field_name = issue.path[0];
    if (typeof field_name === "string") {
      form.setError(field_name, { message: issue.message });
    }
    return issue.message;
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

  const title = is_reviewing_after_rejection ? "Review routine before retry" : step_titles[step_index];

  return (
    <>
      <Surface class_name={builder_styles.panel} labelled_by="routine-builder-title">
        <p className={builder_styles.kicker}>Routine builder</p>
        <h2 className={builder_styles.title} id="routine-builder-title">{title}</h2>
        <p className={builder_styles.step_label}>Step {step_index + 1} of {step_titles.length}</p>
        <ActionSummary active_action={active_action} />
        {step_index === 0 ? (
          <div className={builder_styles.step_one}>
            {active_action === null ? <CatalogFlow client={catalog_client} is_embedded on_action_selected={select_action} /> : null}
            <TextField id="routine-direction" label="Direction" onChange={(event) => update_value("direction", event.target.value)} value={values.direction} />
          </div>
        ) : null}
        {step_index === 1 ? <PromiseSizeFields update_value={update_value} values={values} /> : null}
        {step_index === 2 ? <OpportunityFields update_value={update_value} values={values} /> : null}
        {step_index === 3 ? <RecordAndSummary update_value={update_value} values={values} /> : null}
        {error_message !== "" ? <StatusLabel tone="error">{error_message}</StatusLabel> : null}
        {create_mutation.isError && create_mutation.error?.error_code !== "review_required" ? <StatusLabel tone="error">The routine could not be saved. Check the details and try again.</StatusLabel> : null}
        <div className={builder_styles.actions}>
          <Button disabled={step_index === 0 || create_mutation.isPending} on_click={() => set_step_index((current_step) => current_step - 1)} variant="secondary"><ArrowLeft aria-hidden="true" weight="bold" /> Back</Button>
          {step_index < step_titles.length - 1 ? <Button on_click={go_next}>Next step</Button> : <Button disabled={create_mutation.isPending} on_click={submit_routine}><CheckCircle aria-hidden="true" weight="bold" /> Create routine</Button>}
        </div>
      </Surface>
      {enable_navigation_guard ? <RoutineBuilderNavigationGuard clear_draft={clear_draft} is_dirty={is_dirty} /> : null}
    </>
  );
}


function ActionSummary({ active_action }) {
  if (active_action === null) {
    return <StatusLabel>Choose an action before creating a routine.</StatusLabel>;
  }

  return (
    <p className={builder_styles.summary}>
      <span><strong>Area</strong>{active_action.goal_category_name ?? "Selected area"}</span>
      {active_action.goal_category_reason ? <span><strong>Why</strong>{active_action.goal_category_reason}</span> : null}
      <span><strong>Action</strong>{active_action.action_name}</span>
      <span>{active_action.minimum_text}</span>
    </p>
  );
}
