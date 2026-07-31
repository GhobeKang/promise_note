function action_source(routine) {
  if (routine.action_source === "personal" || routine.personal_action_id !== null && routine.personal_action_id !== undefined) {
    return "personal";
  }
  return "template";
}

function action_id(routine, source) {
  return source === "personal" ? routine.personal_action_id : routine.action_template_id;
}

function builder_opportunity_values(opportunity, prefix) {
  if (opportunity === undefined) {
    return {};
  }

  return {
    [`${prefix}_after_action`]: opportunity.after_action ?? "",
    [`${prefix}_context`]: opportunity.context ?? "",
    [`${prefix}_local_time`]: opportunity.local_time?.slice(0, 5) ?? "",
    [`${prefix}_opportunity_label`]: opportunity.label ?? "",
    [`${prefix}_opportunity_type`]: opportunity.type,
    [`${prefix}_weekday`]: opportunity.weekday === null || opportunity.weekday === undefined ? "" : String(opportunity.weekday),
    [`${prefix}_window_minutes`]: opportunity.window_minutes === null || opportunity.window_minutes === undefined ? "" : String(opportunity.window_minutes),
  };
}

export function create_routine_review_context(routine, update_values, on_submit) {
  const source = action_source(routine);
  const selected_action_id = action_id(routine, source);
  const primary_opportunity = routine.opportunities?.find((opportunity) => opportunity.role === "primary");
  const alternative_opportunity = routine.opportunities?.find((opportunity) => opportunity.role === "alternative");

  return {
    on_submit,
    routine_id: routine.id,
    values: {
      alternative_enabled: alternative_opportunity !== undefined,
      frequency_per_week: String(update_values.frequency_per_week),
      minimum_text: update_values.minimum_text,
      normal_text: update_values.normal_text,
      primary_opportunity_type: "free",
      record_method: routine.modality,
      selected_action: {
        action_id: String(selected_action_id),
        action_name: routine.action_name,
        action_source: source,
        goal_category_id: routine.goal_category_id,
      },
      direction: update_values.direction,
      ...builder_opportunity_values(primary_opportunity, "primary"),
      ...builder_opportunity_values(alternative_opportunity, "alternative"),
    },
  };
}
