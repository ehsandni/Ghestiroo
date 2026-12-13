"use client";

import { useId, useRef, useState } from "react";
import { calendarDate, monthDates, storedISODate, PERSIAN_MONTHS, GREGORIAN_MONTHS, type CalendarKind } from "@/app/account/birth-date-calendar";
import { TravelField, TravelPopover } from "./travel-search-fields";
import styles from "./travel-search-fields.module.css";

const fa = (value: number) => value.toLocaleString("fa-IR", { useGrouping: false });
const weekdays = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const monthNumber = ({ year, month }: { year: number; month: number }) => year * 12 + month - 1;
const monthParts = (index: number) => ({ year: Math.floor(index / 12), month: index % 12 + 1 });

export function TravelDateField({ label, value, min, max, departure, returnDate, availableDays, onChange, id }: {
  label: string; value: string; min: string; max?: string; availableDays?: ReadonlySet<string>; departure?: string; returnDate?: string; onChange: (value: string) => void; id?: string;
}) {
  const anchor = useRef<HTMLButtonElement>(null), popupId = useId();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CalendarKind>("persian");
  const [cursor, setCursor] = useState(0);
  const [error,setError]=useState("");
  const earliest = storedISODate(min) ?? new Date();
  const latest = max ? storedISODate(max) : null;
  const minimum = monthNumber(calendarDate(earliest, kind));
  const bookable = Array.from(availableDays ?? []).filter(day => day >= min && (!max || day <= max)).sort();
  const lastBookable = storedISODate(bookable[bookable.length - 1] || "");
  const maximum = latest ? monthNumber(calendarDate(latest, kind)) : Math.max(minimum + 120, lastBookable ? monthNumber(calendarDate(lastBookable, kind)) : minimum);
  const current = Math.min(Math.max(cursor, minimum), maximum);
  const months = kind === "persian" ? PERSIAN_MONTHS : GREGORIAN_MONTHS;
  const selected = storedISODate(value);
  const formatted = selected ? new Intl.DateTimeFormat(kind === "persian" ? "fa-IR" : "fa-IR-u-ca-gregory", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(selected) : "";

  function toggle() {
    setError("");
    if (!open) setCursor(monthNumber(calendarDate(storedISODate(bookable[0] || "") ?? selected ?? earliest, kind)));
    setOpen(!open);
  }
  function switchCalendar(next: CalendarKind) {
    if (kind === next) return;
    const middle = monthDates(monthParts(current).year, monthParts(current).month, kind)[20] ?? earliest;
    setKind(next);
    setCursor(monthNumber(calendarDate(middle, next)));
  }
  function select(iso: string) {
    if (iso && iso < min) {setError("تاریخ گذشته یا پیش از تاریخ رفت مجاز نیست.");return;}
    if (iso && max && iso > max) {setError("مدت اقامت باید بین ۱ تا ۳۰ شب باشد.");return;}
    setError("");
    onChange(iso);
    setOpen(false);
  }

  return <>
    <TravelField id={id} label={label} value={formatted} popupId={popupId} open={open} buttonRef={anchor} onOpen={toggle} />
    {open && <TravelPopover id={popupId} label={label} anchor={anchor} wide onClose={() => setOpen(false)}>
      {departure !== undefined && <strong>انتخاب {label}</strong>}
      <div className={styles.calendarHeader}>
        <div className={styles.calendarType} role="group" aria-label="نوع تقویم">
          <button type="button" aria-pressed={kind === "persian"} onClick={() => switchCalendar("persian")}>شمسی</button>
          <button type="button" aria-pressed={kind === "gregorian"} onClick={() => switchCalendar("gregorian")}>میلادی</button>
        </div>
        <button type="button" onClick={() => {
          const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }) + "T12:00:00Z");
          const index = monthNumber(calendarDate(today, kind));
          setCursor(Math.min(Math.max(index, minimum), maximum));
        }}>برو به امروز</button>
        <button type="button" aria-label="بستن تقویم" onClick={() => setOpen(false)}>×</button>
      </div>
      <div className={styles.calendarHeader}>
        <button type="button" aria-label="ماه قبل" disabled={current <= minimum} onClick={() => setCursor(current - 1)}>‹</button>
        <select aria-label="انتخاب ماه" data-picker-focus value={current} onChange={event => setCursor(Number(event.target.value))}>
          {Array.from({ length: Math.max(1, maximum - minimum + 1) }, (_, index) => {
            const month = monthParts(minimum + index);
            return <option key={minimum + index} value={minimum + index}>{months[month.month - 1]} {fa(month.year)}</option>;
          })}
        </select>
        <button type="button" aria-label="ماه بعد" disabled={current >= maximum} onClick={() => setCursor(current + 1)}>›</button>
      </div>
      <div className={styles.calendarMonths}>
        {[current, current + 1].filter(index => index <= maximum).map(index => {
          const { year, month } = monthParts(index);
          const title = `${months[month - 1]} ${fa(year)}`;
          return <section className={styles.calendarMonth} key={index} aria-label={title}>
            <h3>{title}</h3>
            <div className={styles.calendarGrid}>
              {(kind === "persian" ? weekdays : weekdays.slice(1).concat(weekdays[0])).map((day, dayIndex) => <span key={dayIndex} aria-hidden="true">{day}</span>)}
              {monthDates(year, month, kind).map(date => {
                const iso = date.toISOString().slice(0, 10), day = calendarDate(date, kind);
                if (day.month !== month) return <span key={iso} aria-hidden="true" />;
                const marker = [iso === departure && "رفت", iso === returnDate && "برگشت"].filter(Boolean).join(" و ");
                return <button type="button" data-available={availableDays?.has(iso) && iso >= min && (!max || iso <= max) || undefined} data-trip-marker={marker || undefined} key={iso} disabled={iso < min || Boolean(max && iso > max)} aria-pressed={iso === value}
                  aria-label={`${fa(day.day)} ${title}${availableDays?.has(iso) && iso >= min && (!max || iso <= max) ? "، دارای بلیط" : ""}${marker ? "، " + marker : ""}`} onClick={() => select(iso)}>{fa(day.day)}{marker && <small>{marker}</small>}</button>;
              })}
            </div>
          </section>;
        })}
      </div>
      <label className={styles.calendarDirect}>ورود مستقیم تاریخ میلادی<input type="date" aria-label="ورود مستقیم تاریخ میلادی" value={value} min={min} max={max} onChange={event => select(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      {value && <button className={styles.calendarClear} type="button" onClick={() => select("")}>پاک کردن تاریخ</button>}
    </TravelPopover>}
  </>;
}
