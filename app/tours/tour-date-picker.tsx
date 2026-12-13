"use client";

import { TravelDateField } from "@/components/travel-date-field";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileDateRange } from "@/components/mobile-date-range";
import styles from "./tour-search.module.css";

type Range = { date: string; until: string };

export function TourDatePicker({ value, today, onChange }: { value: Range; today: string; onChange: (value: Range) => void }) {
  const phone = usePhoneLayout();
  if (phone) return <>
    <MobileDateRange tour range start={value.date} end={value.until} min={today} onChange={(date,until) => onChange({date,until})}/>
    <input type="hidden" name="date" value={value.date}/>
    <input type="hidden" name="until" value={value.until}/>
  </>;
  return <div className={styles.dateBounds}>
    <TravelDateField departure={value.date} returnDate={value.until} label="تاریخ رفت" value={value.date} min={today}
      onChange={date => onChange({ date, until: value.until && date && value.until < date ? "" : value.until })} />
    <TravelDateField departure={value.date} returnDate={value.until} label="تاریخ برگشت" value={value.until} min={value.date > today ? value.date : today}
      onChange={until => onChange({ ...value, until })} />
    <input type="hidden" name="date" value={value.date} />
    <input type="hidden" name="until" value={value.until} />
  </div>;
}
