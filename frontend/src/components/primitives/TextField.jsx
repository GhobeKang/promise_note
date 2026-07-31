import text_field_styles from "./text_field.module.css";

export function TextField({
  auto_complete,
  error_message,
  helper_text,
  id,
  input_mode,
  label,
  name,
  placeholder,
  required = false,
  type = "text",
  ...input_props
}) {
  const helper_id = helper_text ? `${id}-helper` : undefined;
  const error_id = error_message ? `${id}-error` : undefined;
  const described_by = [helper_id, error_id].filter(Boolean).join(" ") || undefined;

  return (
    <div className={text_field_styles.field}>
      <label className={text_field_styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={described_by}
        aria-invalid={error_message ? "true" : undefined}
        autoComplete={auto_complete}
        className={text_field_styles.input}
        id={id}
        inputMode={input_mode}
        name={name}
        placeholder={placeholder}
        required={required}
        type={type}
        {...input_props}
      />
      {helper_text ? (
        <p className={text_field_styles.helper} id={helper_id}>
          {helper_text}
        </p>
      ) : null}
      {error_message ? (
        <p className={text_field_styles.error} id={error_id}>
          {error_message}
        </p>
      ) : null}
    </div>
  );
}
