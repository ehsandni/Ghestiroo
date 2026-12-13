"use client";
import { useState } from "react";
import { CalendarDatePicker } from "@/app/account/birth-date-picker";
import { todayInTehran } from "@/app/account/birth-date-calendar";
import styles from "./passenger-date-field.module.css";

/** Show the requested calendar, while submitting Gregorian ISO dates to the travel API. */
export function PassengerDateField({ name, id, fieldLabel, value, expiry = false, switchable = false, disabled = false, min, maxBirthDate, required = true, error, onChange }: {
  name: string; id: string; fieldLabel?: string; value?: string; expiry?: boolean; switchable?: boolean; disabled?: boolean; min?: string; maxBirthDate?: string; required?: boolean; error?: string; onChange?: (value: string) => void;
}) {
  const [selected, setSelected] = useState(value ?? "");
  const [invalid, setInvalid] = useState(false);
  const current = onChange && value !== undefined ? value : selected;
  const today = todayInTehran().replaceAll("/", "-");
  const birthLimit = maxBirthDate && maxBirthDate < today ? maxBirthDate : today;
  const label = fieldLabel ?? (expiry ? (switchable ? "انقضای گذرنامه" : "تاریخ اعتبار گذرنامه (میلادی)") : switchable ? "تاریخ تولد" : "تاریخ تولد (شمسی)");
  return <div className={styles.field}><span id={`${id}-label`}>{label}{required ? " *" : ""}</span>
    <CalendarDatePicker id={id} labelId={`${id}-label`} name={name} label={label} value={current} onChange={next => { setSelected(next); setInvalid(false); onChange?.(next); }}
      today={today} disabled={disabled} invalid={invalid || Boolean(error)} describedBy={`${id}-hint`} required={required}
      calendar={expiry ? "gregorian" : "persian"} format="iso" switchable={switchable}
      min={expiry ? min || today : "1900-01-01"} max={expiry ? `${Number(today.slice(0, 4)) + 40}-12-31` : birthLimit} />
    <input className={styles.validation} tabIndex={-1} aria-hidden="true" value={current} required={required} disabled={disabled} onChange={() => {}} onInvalid={event => { event.preventDefault(); setInvalid(true); document.getElementById(id)?.focus(); }} />
    <small id={`${id}-hint`} className={invalid || error ? styles.error : undefined}>{error || (invalid ? "این تاریخ را انتخاب کنید." : expiry ? "تاریخ درج‌شده روی گذرنامه را انتخاب کنید." : switchable ? "تاریخ شمسی یا میلادی را انتخاب کنید." : fieldLabel ? "تاریخ را انتخاب کنید." : "روز، ماه و سال تولد را از تقویم شمسی انتخاب کنید.")}</small>
  </div>;
}
