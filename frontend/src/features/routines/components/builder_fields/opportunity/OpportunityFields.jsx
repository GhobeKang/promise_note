import { ChoiceCardGroup } from "../../../../../components/primitives/ChoiceCardGroup.jsx";
import { StatusLabel } from "../../../../../components/primitives/StatusLabel.jsx";
import { TextField } from "../../../../../components/primitives/TextField.jsx";
import { OpportunityGroup } from "./OpportunityGroup.jsx";
import builder_styles from "../../routine_builder.module.css";

const alternative_options = [
  { value: "no", label: "사용하지 않음", description: "기본 기회 하나만 저장합니다." },
  { value: "yes", label: "사용함", description: "실천할 수 있는 다른 기회를 함께 저장합니다." },
];

const empty_form_errors = {};

export function OpportunityFields({ form_errors = empty_form_errors, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <TextField error_message={form_errors.frequency_per_week?.message} id="routine-frequency" input_mode="numeric" label="주당 횟수" max="7" min="1" onChange={(event) => update_value("frequency_per_week", event.target.value)} type="number" value={values.frequency_per_week} />
      <OpportunityGroup form_errors={form_errors} prefix="primary" title="기본 기회" update_value={update_value} values={values} />
      <ChoiceCardGroup
        helper_text="실패 회피가 아니라 실천 가능한 두 번째 문을 남기는 선택입니다."
        id="alternative-enabled"
        legend="대체 기회 사용"
        name="alternative_enabled"
        on_change={(field_value) => update_value("alternative_enabled", field_value === "yes")}
        options={alternative_options}
        selected={values.alternative_enabled ? "yes" : "no"}
      />
      {values.alternative_enabled ? <OpportunityGroup form_errors={form_errors} prefix="alternative" title="대체 기회" update_value={update_value} values={values} /> : null}
      <StatusLabel>14일 동안 최소 약속과 기본 약속을 비교할 만큼의 시도를 모읍니다. 하루를 놓쳐도 판단하지 않습니다.</StatusLabel>
    </div>
  );
}
