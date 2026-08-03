import { ChoiceCardGroup } from "../../../../../components/primitives/ChoiceCardGroup.jsx";
import { TextField } from "../../../../../components/primitives/TextField.jsx";
import { get_korean_weekday_label } from "../../../../../lib/korean_display_labels.js";
import builder_styles from "../../routine_builder.module.css";

const week_days = [
  { value: "0", label: get_korean_weekday_label(0) },
  { value: "1", label: get_korean_weekday_label(1) },
  { value: "2", label: get_korean_weekday_label(2) },
  { value: "3", label: get_korean_weekday_label(3) },
  { value: "4", label: get_korean_weekday_label(4) },
  { value: "5", label: get_korean_weekday_label(5) },
  { value: "6", label: get_korean_weekday_label(6) },
];

export function TimeWindowFields({ prefix, update_value, values }) {
  return (
    <div className={builder_styles.inline_grid}>
      <ChoiceCardGroup
        id={`${prefix}-weekday`}
        is_compact_weekday
        legend="요일"
        name={`${prefix}_weekday`}
        on_change={(field_value) => update_value(`${prefix}_weekday`, field_value)}
        options={week_days}
        selected={values[`${prefix}_weekday`]}
      />
      <TextField id={`${prefix}-time`} label="시각" onChange={(event) => update_value(`${prefix}_local_time`, event.target.value)} type="time" value={values[`${prefix}_local_time`]} />
      <TextField id={`${prefix}-window`} input_mode="numeric" label="허용 시간(분)" min="1" onChange={(event) => update_value(`${prefix}_window_minutes`, event.target.value)} type="number" value={values[`${prefix}_window_minutes`]} />
    </div>
  );
}
