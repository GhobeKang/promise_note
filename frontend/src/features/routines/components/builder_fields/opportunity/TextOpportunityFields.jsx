import { TextField } from "../../../../../components/primitives/TextField.jsx";
import builder_styles from "../../routine_builder.module.css";

export function TextOpportunityFields({ detail_label, detail_name, prefix, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <TextField id={`${prefix}-label`} label="기회 이름" onChange={(event) => update_value(`${prefix}_opportunity_label`, event.target.value)} value={values[`${prefix}_opportunity_label`]} />
      <TextField id={`${prefix}-${detail_name}`} label={detail_label} onChange={(event) => update_value(`${prefix}_${detail_name}`, event.target.value)} value={values[`${prefix}_${detail_name}`]} />
    </div>
  );
}
