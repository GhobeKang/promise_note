import { TextField } from "../../../components/primitives/TextField.jsx";
import builder_styles from "./routine_builder.module.css";

const empty_form_errors = {};

export function PromiseSizeFields({ form_errors = empty_form_errors, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <TextField error_message={form_errors.minimum_text?.message} id="routine-minimum" label="최소 약속" onChange={(event) => update_value("minimum_text", event.target.value)} value={values.minimum_text} />
      <TextField error_message={form_errors.normal_text?.message} id="routine-normal" label="기본 약속" onChange={(event) => update_value("normal_text", event.target.value)} value={values.normal_text} />
    </div>
  );
}
