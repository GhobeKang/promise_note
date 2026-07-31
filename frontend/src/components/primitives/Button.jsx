import button_styles from "./button.module.css";

const button_variant_class_names = {
  primary: button_styles.primary,
  secondary: button_styles.secondary,
};

export function Button({
  children,
  class_name = "",
  disabled = false,
  is_full_width = false,
  on_click,
  type = "button",
  variant = "primary",
  ...button_props
}) {
  const variant_class_name = button_variant_class_names[variant] ?? button_variant_class_names.primary;
  const class_names = [
    button_styles.button,
    variant_class_name,
    is_full_width ? button_styles.full_width : "",
    class_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button className={class_names} disabled={disabled} onClick={on_click} type={type} {...button_props}>
      {children}
    </button>
  );
}
