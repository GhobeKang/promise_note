import { ChoiceCardGroup } from "../../../../../components/primitives/ChoiceCardGroup.jsx";
import { get_korean_record_method_label } from "../../../../../lib/korean_display_labels.js";
import { record_methods } from "../../../routine_builder_schema.js";
import { RoutineSummary } from "./RoutineSummary.jsx";
import builder_styles from "../../routine_builder.module.css";

const empty_form_errors = {};

export function RecordAndSummary({ form_errors = empty_form_errors, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <ChoiceCardGroup
        error={form_errors.record_method?.message}
        id="routine-record-method"
        legend="기록 방식"
        name="record_method"
        on_change={(field_value) => update_value("record_method", field_value)}
        options={record_methods.map((record_method) => ({
          ...record_method,
          label: get_korean_record_method_label(record_method.value),
        }))}
        selected={values.record_method}
      />
      <RoutineSummary values={values} />
    </div>
  );
}
