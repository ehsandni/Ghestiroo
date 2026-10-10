"use client";

import styles from "./passenger-counter.module.css";

export function PassengerCounter({ value, onChange, max = 9 }: { value: number; onChange: (value: number) => void; max?: number }) {
  return <div className={styles.counter} role="group" aria-label="تعداد مسافران">
    <button type="button" aria-label="افزایش تعداد مسافر" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
    </button>
    <output aria-live="polite" aria-atomic="true">{value.toLocaleString("fa-IR")} نفر</output>
    <button type="button" aria-label="کاهش تعداد مسافر" disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
    </button>
  </div>;
}
