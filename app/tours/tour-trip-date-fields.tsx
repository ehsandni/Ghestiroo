"use client";

import { TravelDateField } from "@/components/travel-date-field";
import { TourDatePicker } from "./tour-date-picker";
import { useSearchPopups } from "./tour-search-controls";
import styles from "./tour-search.module.css";

type Range = { date: string; until: string };

export function TourTripDateFields({ value, today, onChange }: { value: Range; today: string; onChange: (value: Range) => void }) {
  const enhanced = useSearchPopups();
  if (!enhanced) return <TourDatePicker value={value} today={today} onChange={onChange} />;
  return <div className={styles.dateBounds}>
    <TravelDateField label="تاریخ رفت" value={value.date} min={today}
      onChange={date => onChange({ date, until: value.until && date && value.until < date ? "" : value.until })} />
    <TravelDateField label="تاریخ برگشت" value={value.until} min={value.date || today}
      onChange={until => onChange({ ...value, until })} />
    <input type="hidden" name="date" value={value.date} />
    <input type="hidden" name="until" value={value.until} />
  </div>;
}
