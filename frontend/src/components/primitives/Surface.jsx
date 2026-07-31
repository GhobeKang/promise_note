import surface_styles from "./surface.module.css";

export function Surface({ children, class_name = "", labelled_by }) {
  const class_names = [surface_styles.surface, class_name].filter(Boolean).join(" ");

  return (
    <section aria-labelledby={labelled_by} className={class_names}>
      {children}
    </section>
  );
}
