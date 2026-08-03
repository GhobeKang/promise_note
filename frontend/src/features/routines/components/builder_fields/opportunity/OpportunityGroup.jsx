import { ChoiceCardGroup } from "../../../../../components/primitives/ChoiceCardGroup.jsx";
import { get_korean_opportunity_type_label } from "../../../../../lib/korean_display_labels.js";
import { TextOpportunityFields } from "./TextOpportunityFields.jsx";
import { TimeWindowFields } from "./TimeWindowFields.jsx";
import builder_styles from "../../routine_builder.module.css";

const opportunity_types = [
  { value: "free", label: get_korean_opportunity_type_label("free"), description: "정해 둔 조건 없이 실천합니다." },
  { value: "time_window", label: get_korean_opportunity_type_label("time_window"), description: "요일과 시각, 허용 시간을 정합니다." },
  { value: "after_action", label: get_korean_opportunity_type_label("after_action"), description: "다른 행동을 마친 뒤 이어서 실천합니다." },
  { value: "context", label: get_korean_opportunity_type_label("context"), description: "장소나 상황을 만났을 때 실천합니다." },
];

const empty_form_errors = {};

export function OpportunityGroup({ form_errors = empty_form_errors, prefix, title, update_value, values }) {
  const type_field = `${prefix}_opportunity_type`;
  return (
    <fieldset className={builder_styles.fieldset}>
      <legend>{title}</legend>
      <ChoiceCardGroup
        error={form_errors[type_field]?.message}
        id={`${prefix}-type`}
        legend="기회 방식"
        name={type_field}
        on_change={(field_value) => update_value(type_field, field_value)}
        options={opportunity_types}
        selected={values[type_field]}
      />
      {values[type_field] === "time_window" ? <TimeWindowFields prefix={prefix} update_value={update_value} values={values} /> : null}
      {values[type_field] === "after_action" ? <TextOpportunityFields detail_name="after_action" detail_label="뒤따를 행동" prefix={prefix} update_value={update_value} values={values} /> : null}
      {values[type_field] === "context" ? <TextOpportunityFields detail_name="context" detail_label="상황" prefix={prefix} update_value={update_value} values={values} /> : null}
    </fieldset>
  );
}
