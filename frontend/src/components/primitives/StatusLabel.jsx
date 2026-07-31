import status_label_styles from "./status_label.module.css";

const tone_class_names = {
  neutral: status_label_styles.neutral,
  error: status_label_styles.error,
};

export function StatusLabel({ children, tone = "neutral", ...status_props }) {
  const tone_class_name = tone_class_names[tone] ?? tone_class_names.neutral;

  return (
    <p className={[status_label_styles.status_label, tone_class_name].join(" ")} role="status" {...status_props}>
      {children}
    </p>
  );
}
