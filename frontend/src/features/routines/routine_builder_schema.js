const default_frequency_per_week = "3";
const default_record_method = "simple_confirm";
const action_template_id_pattern = /^[1-9]\d*$/;
const uuid_pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const initial_values = {
  selected_action: null,
  direction: "",
  minimum_text: "",
  normal_text: "",
  frequency_per_week: default_frequency_per_week,
  primary_opportunity_type: "free",
  primary_weekday: "",
  primary_local_time: "",
  primary_window_minutes: "",
  primary_opportunity_label: "",
  primary_after_action: "",
  primary_context: "",
  alternative_enabled: false,
  alternative_opportunity_type: "free",
  alternative_opportunity_label: "",
  alternative_weekday: "",
  alternative_local_time: "",
  alternative_window_minutes: "",
  alternative_after_action: "",
  alternative_context: "",
  record_method: default_record_method,
};

export const step_titles = ["Action direction", "Promise size", "Opportunity and frequency", "Record and summary"];

export const record_methods = [
  { value: "simple_confirm", label: "Simple confirm" },
  { value: "one_line", label: "One-line note" },
  { value: "photo", label: "Photo" },
  { value: "timer", label: "Timer" },
  { value: "number", label: "Number" },
];

const record_method_values = record_methods.map((record_method) => record_method.value);

function action_source(action) {
  return action.action_source ?? action.source;
}

export function is_valid_builder_action_id(action_source_value, action_id) {
  if (action_source_value === "template") {
    if (typeof action_id === "number") {
      return Number.isSafeInteger(action_id) && action_id > 0;
    }
    return typeof action_id === "string" && action_template_id_pattern.test(action_id);
  }
  if (action_source_value === "personal") {
    return typeof action_id === "string" && uuid_pattern.test(action_id);
  }
  return false;
}

function action_source_payload(action) {
  if (action_source(action) === "template") {
    return { action_template_id: Number(action.action_id) };
  }
  return { personal_action_id: action.action_id };
}

function as_text(value, fallback = "") {
  if (value === undefined || value === null) {
    return fallback;
  }
  return String(value);
}

function normalized_record_method(record_method) {
  if (record_method_values.includes(record_method)) {
    return record_method;
  }
  return default_record_method;
}

function selected_action_record_method(selected_action) {
  return normalized_record_method(selected_action?.modality ?? selected_action?.record_method);
}

function selected_action_frequency(selected_action) {
  return as_text(selected_action?.frequency_per_week, default_frequency_per_week);
}

function opportunity_payload(values, prefix) {
  const opportunity_type = values[`${prefix}_opportunity_type`];
  if (opportunity_type === "free") {
    return { [`${prefix}_opportunity_type`]: "free" };
  }
  if (opportunity_type === "time_window") {
    return {
      [`${prefix}_opportunity_type`]: "time_window",
      [`${prefix}_weekday`]: Number(values[`${prefix}_weekday`]),
      [`${prefix}_local_time`]: values[`${prefix}_local_time`],
      [`${prefix}_window_minutes`]: Number(values[`${prefix}_window_minutes`]),
    };
  }
  const detail_field = opportunity_type === "after_action" ? "after_action" : "context";
  return {
    [`${prefix}_opportunity_type`]: opportunity_type,
    [`${prefix}_opportunity_label`]: values[`${prefix}_opportunity_label`].trim(),
    [`${prefix}_${detail_field}`]: values[`${prefix}_${detail_field}`].trim(),
  };
}

export function build_create_payload(values) {
  const selected_action = values.selected_action;
  return {
    goal_category_id: selected_action.goal_category_id,
    ...action_source_payload(selected_action),
    direction: values.direction.trim(),
    minimum_text: values.minimum_text.trim(),
    normal_text: values.normal_text.trim(),
    frequency_per_week: Number(values.frequency_per_week),
    modality: normalized_record_method(values.record_method),
    ...opportunity_payload(values, "primary"),
    ...(values.alternative_enabled ? opportunity_payload(values, "alternative") : {}),
  };
}

export function build_update_payload(values) {
  return {
    direction: values.direction.trim(),
    minimum_text: values.minimum_text.trim(),
    normal_text: values.normal_text.trim(),
    frequency_per_week: Number(values.frequency_per_week),
  };
}

export function builder_initial_values(restored_values, selected_action) {
  const selected_or_restored_action = selected_action ?? restored_values?.selected_action ?? null;
  return {
    ...initial_values,
    ...restored_values,
    selected_action: selected_or_restored_action,
    minimum_text: restored_values?.minimum_text ?? selected_or_restored_action?.minimum_text ?? "",
    normal_text: restored_values?.normal_text ?? selected_or_restored_action?.normal_text ?? "",
    frequency_per_week: as_text(restored_values?.frequency_per_week, selected_action_frequency(selected_or_restored_action)),
    record_method: normalized_record_method(restored_values?.record_method ?? selected_action_record_method(selected_or_restored_action)),
  };
}
