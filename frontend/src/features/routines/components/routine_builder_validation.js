import { z } from "zod";

import { record_methods } from "../routine_builder_schema.js";

const record_method_values = record_methods.map((record_method) => record_method.value);

export const review_required_step_index = 1;
export const review_required_message = "저장된 약속 내용을 확인하고 달라진 부분을 고친 뒤 다시 시도하세요.";

const selected_action_schema = z.looseObject({
  action_id: z.union([z.string().trim().min(1), z.number()]),
  action_name: z.string().trim().min(1),
  action_source: z.enum(["template", "personal"]),
  goal_category_id: z.string().trim().min(1),
});

const step_schemas = [
  z.object({
    selected_action: selected_action_schema.nullable().refine((action) => action !== null, "먼저 행동을 선택하거나 직접 만들어 주세요."),
    direction: z.string().trim().min(1, "이 약속을 언제 실천할지 적어 주세요."),
  }),
  z.object({
    minimum_text: z.string().trim().min(1, "최소 약속과 기본 약속을 모두 입력해 주세요."),
    normal_text: z.string().trim().min(1, "최소 약속과 기본 약속을 모두 입력해 주세요."),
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
    }, "주당 횟수는 1부터 7까지 입력해 주세요."),
    primary_after_action: z.string(),
    primary_context: z.string(),
    primary_local_time: z.string(),
    primary_opportunity_label: z.string(),
    primary_opportunity_type: z.string(),
    primary_weekday: z.string(),
    primary_window_minutes: z.string(),
  }).superRefine((values, context) => {
    add_opportunity_issue(values, context, "primary", "기본 기회를 완성해 주세요.");
    if (values.alternative_enabled) {
      add_opportunity_issue(values, context, "alternative", "대체 기회를 완성해 주세요.");
    }
  }),
  z.object({
    record_method: z.enum(record_method_values, "기록 방식을 선택해 주세요."),
  }),
];

export function normalize_record_method(record_method) {
  if (record_method_values.includes(record_method)) {
    return record_method;
  }
  return "simple_confirm";
}

export function normalize_selected_action(action) {
  return {
    ...action,
    action_id: String(action.action_id ?? action.id),
    action_name: action.action_name ?? action.name,
    action_source: action.action_source ?? action.source,
  };
}

export function validate_routine_builder_step(step_index, values) {
  const result = step_schemas[step_index].safeParse(values);
  if (result.success) {
    return { field_name: "", message: "" };
  }
  const issue = result.error.issues[0];
  return {
    field_name: typeof issue.path[0] === "string" ? issue.path[0] : "",
    message: issue.message,
  };
}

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
