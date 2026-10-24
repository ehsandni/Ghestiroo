import styles from "./tour-rating.module.css";

export function TourRating({ value }: { value?: number }) {
  if (!value || !Number.isInteger(value) || value < 1 || value > 5) return null;
  return <span className={styles.rating} role="img" aria-label={`امتیاز تور: ${value.toLocaleString("fa-IR")} از ۵ ستاره`}>
    <span aria-hidden="true">امتیاز تور</span><b dir="ltr" aria-hidden="true">{"★".repeat(value)}<i>{"☆".repeat(5 - value)}</i></b>
  </span>;
}
