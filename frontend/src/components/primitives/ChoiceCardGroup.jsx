import choice_card_group_styles from "./choice_card_group.module.css";

function get_option_id(group_id, option_value) {
  return `${group_id}-${String(option_value).replaceAll(/[^a-zA-Z0-9_-]/g, "-")}`;
}

export function ChoiceCardGroup({
  disabled = false,
  error,
  helper_text,
  id,
  is_compact_weekday = false,
  legend,
  name,
  on_change,
  options,
  selected,
}) {
  const error_id = error ? `${id}-error` : undefined;
  const helper_id = helper_text ? `${id}-helper` : undefined;
  const described_by = [helper_id, error_id].filter(Boolean).join(" ") || undefined;
  const selected_value = selected ?? options.find((option) => option.selected)?.value;
  const group_class_names = [
    choice_card_group_styles.group,
    is_compact_weekday ? choice_card_group_styles.compact_weekday : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <fieldset
      aria-describedby={described_by}
      aria-invalid={error ? "true" : undefined}
      className={group_class_names}
      disabled={disabled}
    >
      <legend className={choice_card_group_styles.legend}>{legend}</legend>
      {helper_text ? (
        <p className={choice_card_group_styles.helper} id={helper_id}>
          {helper_text}
        </p>
      ) : null}
      <div className={choice_card_group_styles.option_list}>
        {options.map((option) => {
          const option_id = get_option_id(id, option.value);
          const option_label_id = `${option_id}-label`;
          const is_selected = option.value === selected_value;
          const is_disabled = disabled || option.disabled;
          const option_description_id = option.description ? `${option_id}-description` : undefined;

          return (
            <label className={choice_card_group_styles.option} htmlFor={option_id} key={option.value}>
              <input
                aria-describedby={option_description_id}
                aria-labelledby={option_label_id}
                checked={is_selected}
                className={choice_card_group_styles.input}
                disabled={is_disabled}
                id={option_id}
                name={name}
                onChange={(event) => {
                  if (event.target.checked) {
                    on_change?.(option.value, option, event);
                  }
                }}
                type="radio"
                value={option.value}
              />
              <span className={choice_card_group_styles.card}>
                {option.icon ? <span className={choice_card_group_styles.icon}>{option.icon}</span> : null}
                <span className={choice_card_group_styles.copy}>
                  <span className={choice_card_group_styles.label} id={option_label_id}>
                    {option.label}
                  </span>
                  {option.description ? (
                    <span className={choice_card_group_styles.description} id={option_description_id}>
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p className={choice_card_group_styles.error} id={error_id}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
