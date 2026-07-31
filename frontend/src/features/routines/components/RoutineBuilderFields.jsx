import { StatusLabel } from "../../../components/primitives/StatusLabel.jsx";
import { TextField } from "../../../components/primitives/TextField.jsx";
import { record_methods } from "../routine_builder_schema.js";
import builder_styles from "./routine_builder.module.css";

const opportunity_types = [
  { value: "free", label: "Any time" },
  { value: "time_window", label: "Time window" },
  { value: "after_action", label: "After another action" },
  { value: "context", label: "In a context" },
];

const week_days = [
  { value: "0", label: "Sunday" },
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
];

export function PromiseSizeFields({ form_errors = {}, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <TextField error_message={form_errors.minimum_text?.message} id="routine-minimum" label="Minimum promise" onChange={(event) => update_value("minimum_text", event.target.value)} value={values.minimum_text} />
      <TextField error_message={form_errors.normal_text?.message} id="routine-normal" label="Normal promise" onChange={(event) => update_value("normal_text", event.target.value)} value={values.normal_text} />
    </div>
  );
}

export function OpportunityFields({ form_errors = {}, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <TextField error_message={form_errors.frequency_per_week?.message} id="routine-frequency" input_mode="numeric" label="Frequency per week" max="7" min="1" onChange={(event) => update_value("frequency_per_week", event.target.value)} type="number" value={values.frequency_per_week} />
      <OpportunityGroup prefix="primary" title="Primary opportunity" update_value={update_value} values={values} />
      <label className={builder_styles.checkbox_row}>
        <input checked={values.alternative_enabled} onChange={(event) => update_value("alternative_enabled", event.target.checked)} type="checkbox" />
        Add an alternative opportunity
      </label>
      {values.alternative_enabled ? <OpportunityGroup prefix="alternative" title="Alternative opportunity" update_value={update_value} values={values} /> : null}
      <StatusLabel>Fourteen days gives the archive enough attempts to compare minimum and normal promises without judging one missed day.</StatusLabel>
    </div>
  );
}

export function RecordAndSummary({ form_errors = {}, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <SelectField error_message={form_errors.record_method?.message} id="routine-record-method" label="Record method" on_change={(field_value) => update_value("record_method", field_value)} options={record_methods} value={values.record_method} />
      <RoutineSummary values={values} />
    </div>
  );
}

function OpportunityGroup({ prefix, title, update_value, values }) {
  const type_field = `${prefix}_opportunity_type`;
  return (
    <fieldset className={builder_styles.fieldset}>
      <legend>{title}</legend>
      <label className={builder_styles.label} htmlFor={`${prefix}-type`}>Opportunity type</label>
      <select className={builder_styles.select} id={`${prefix}-type`} onChange={(event) => update_value(type_field, event.target.value)} value={values[type_field]}>
        {opportunity_types.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
      </select>
      {values[type_field] === "time_window" ? <TimeWindowFields prefix={prefix} update_value={update_value} values={values} /> : null}
      {values[type_field] === "after_action" ? <TextOpportunityFields detail_name="after_action" detail_label="After action" prefix={prefix} update_value={update_value} values={values} /> : null}
      {values[type_field] === "context" ? <TextOpportunityFields detail_name="context" detail_label="Context" prefix={prefix} update_value={update_value} values={values} /> : null}
    </fieldset>
  );
}

function TimeWindowFields({ prefix, update_value, values }) {
  return (
    <div className={builder_styles.inline_grid}>
      <SelectField id={`${prefix}-weekday`} label="Weekday" on_change={(field_value) => update_value(`${prefix}_weekday`, field_value)} options={week_days} value={values[`${prefix}_weekday`]} />
      <TextField id={`${prefix}-time`} label="Local time" onChange={(event) => update_value(`${prefix}_local_time`, event.target.value)} type="time" value={values[`${prefix}_local_time`]} />
      <TextField id={`${prefix}-window`} input_mode="numeric" label="Window minutes" min="1" onChange={(event) => update_value(`${prefix}_window_minutes`, event.target.value)} type="number" value={values[`${prefix}_window_minutes`]} />
    </div>
  );
}

function TextOpportunityFields({ detail_label, detail_name, prefix, update_value, values }) {
  return (
    <div className={builder_styles.form_grid}>
      <TextField id={`${prefix}-label`} label="Label" onChange={(event) => update_value(`${prefix}_opportunity_label`, event.target.value)} value={values[`${prefix}_opportunity_label`]} />
      <TextField id={`${prefix}-${detail_name}`} label={detail_label} onChange={(event) => update_value(`${prefix}_${detail_name}`, event.target.value)} value={values[`${prefix}_${detail_name}`]} />
    </div>
  );
}

function SelectField({ error_message, id, label, on_change, options, value }) {
  const error_id = error_message ? `${id}-error` : undefined;
  return (
    <div className={builder_styles.select_field}>
      <label className={builder_styles.label} htmlFor={id}>{label}</label>
      <select aria-describedby={error_id} aria-invalid={error_message ? "true" : undefined} className={builder_styles.select} id={id} onChange={(event) => on_change(event.target.value)} value={value}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {error_message ? <p className={builder_styles.error} id={error_id}>{error_message}</p> : null}
    </div>
  );
}

function RoutineSummary({ values }) {
  return (
    <div className={builder_styles.summary_box}>
      <p><strong>Direction</strong><span>{values.direction}</span></p>
      <p><strong>Minimum</strong><span>{values.minimum_text}</span></p>
      <p><strong>Normal</strong><span>{values.normal_text}</span></p>
      <p><strong>Frequency</strong><span>{values.frequency_per_week} per week</span></p>
      <p><strong>Record method</strong><span>{values.record_method.replace("_", " ")}</span></p>
      <p><strong>Trial</strong><span>14 days, reviewed by weekly frequency and saved records.</span></p>
    </div>
  );
}
