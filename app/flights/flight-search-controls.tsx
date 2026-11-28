"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { calendarDate, calendarToDate, monthDates, PERSIAN_MONTHS } from "@/app/account/birth-date-calendar";
import { flightDate } from "@/lib/flights";
import styles from "./flight-search-controls.module.css";

export function FlightSearchDialog({ title, closeLabel = `بستن ${title}`, children, onClose }: { title: string; closeLabel?: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus({ preventScroll: true });
    return () => { dialog.close(); document.body.style.overflow = overflow; trigger?.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onKeyDown={event => {
    // These controls live inside the search form; Enter in an input must not submit it behind the modal.
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
    if (event.key === "Tab") {
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0);
      const first = controls[0], last = controls[controls.length - 1];
      if (!controls.includes(document.activeElement as HTMLElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
  }}>
    <header className={styles.header}><h2 id={titleId} tabIndex={-1}>{title}</h2><button type="button" className={styles.close} aria-label={closeLabel} onClick={onClose}>×</button></header>
    {children}
  </dialog>;
}

function SearchIcon({ calendar = false }: { calendar?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{calendar ? <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18m-13 5h2m4 0h2" /></> : <><path d="m21 3-6 18-4-8-8-4 18-6ZM11 13l5-5" /></>}</svg>;
}

export type FlightCityOption = { city: string; codes: string[] };
const normalize = (value: string) => value.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c\u064b-\u065f]/g, "").toLocaleLowerCase();

export function FlightCityPicker({ label, value, options, onChange }: { label: "مبدأ" | "مقصد"; value: string; options: FlightCityOption[]; onChange: (city: string) => void }) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const all = label === "مبدأ" ? "همه مبدأها" : "همه مقصدها";
  const matches = options.filter(option => normalize(`${option.city} ${option.codes.join(" ")}`).includes(normalize(query)));
  const select = (city: string) => { onChange(city); setOpen(false); };
  return <>
    <button type="button" className={styles.fieldButton} aria-label={`${label}: ${value || all}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => { setQuery(""); setOpen(true); }}><SearchIcon /><span>{value || all}</span><span aria-hidden="true">⌄</span></button>
    {open && <FlightSearchDialog title={`انتخاب ${label}`} onClose={() => setOpen(false)}>
      <label className={styles.inputLabel}>جست‌وجوی شهر یا کد فرودگاه<input data-initial-focus autoComplete="off" placeholder="نام شهر یا کد فرودگاه" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
        if (event.key === "Enter") event.preventDefault();
        if (event.key === "ArrowDown") { event.preventDefault(); list.current?.querySelector<HTMLButtonElement>("button")?.focus(); }
      }} /></label>
      <div ref={list} className={styles.cityList} role="group" aria-label={`گزینه‌های ${label}`} onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        event.preventDefault(); buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }}>
        <button type="button" aria-pressed={!value} onClick={() => select("")}><SearchIcon /><span><strong>{all}</strong><small>بدون محدودیت {label}</small></span><span aria-hidden="true">{!value ? "✓" : "←"}</span></button>
        {matches.map(option => <button key={option.city} type="button" aria-pressed={value === option.city} onClick={() => select(option.city)}><SearchIcon /><span><strong>{option.city}</strong><small>{option.codes.length ? <bdi>{option.codes.join(" · ")}</bdi> : "پروازهای ثبت‌شده"}</small></span><span aria-hidden="true">{value === option.city ? "✓" : "←"}</span></button>)}
        {!matches.length && <p className={styles.empty} role="status">شهری با این مشخصات در پروازهای موجود پیدا نشد.</p>}
      </div>
    </FlightSearchDialog>}
  </>;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function FlightCalendar({ label, value, min, onChange, onClose }: { label: string; value: string; min: string; onChange: (value: string) => void; onClose: () => void }) {
  const [cursor, setCursor] = useState(() => calendarDate(new Date(`${validDate(value) && value >= min ? value : min}T12:00:00Z`), "persian"));
  const [yearText, setYearText] = useState(String(cursor.year));
  const [direct, setDirect] = useState(validDate(value) ? value : "");
  const [error, setError] = useState("");
  const errorId = useId();
  const choose = (date: string) => { onChange(date); onClose(); };
  const move = (offset: number) => {
    const index = cursor.year * 12 + cursor.month - 1 + offset;
    const year = Math.floor(index / 12);
    if (year < 1200 || year > 1600) return;
    setCursor({ year, month: index % 12 + 1, day: 1 }); setYearText(String(year));
  };
  const days = monthDates(cursor.year, cursor.month, "persian");
  const previousEnd = calendarToDate({ ...cursor, day: 1 }, "persian")!;
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
  return <FlightSearchDialog title={label} onClose={onClose}>
    <div className={styles.calendarHeader}>
      <button type="button" aria-label="ماه قبل" disabled={previousEnd.toISOString().slice(0, 10) < min} onClick={() => move(-1)}>→</button>
      <label>ماه<select aria-label="ماه شمسی" value={cursor.month} onChange={event => setCursor(current => ({ ...current, month: Number(event.target.value) }))}>{PERSIAN_MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></label>
      <label>سال<input aria-label="سال شمسی" type="number" inputMode="numeric" min={1200} max={1600} value={yearText} onChange={event => {
        setYearText(event.target.value);
        const year = Number(event.target.value);
        if (Number.isInteger(year) && year >= 1200 && year <= 1600) setCursor(current => ({ ...current, year }));
      }} onBlur={() => setYearText(String(cursor.year))} /></label>
      <button type="button" aria-label="ماه بعد" disabled={cursor.year === 1600 && cursor.month === 12} onClick={() => move(1)}>←</button>
    </div>
    <div className={styles.calendarGrid} role="group" aria-label={`${PERSIAN_MONTHS[cursor.month - 1]} ${cursor.year.toLocaleString("fa-IR", { useGrouping: false })}`}>
      {["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"].map((day, index) => <span key={day} aria-label={day}>{["ش", "ی", "د", "س", "چ", "پ", "ج"][index]}</span>)}
      {days.map(date => {
        const iso = date.toISOString().slice(0, 10), persian = calendarDate(date, "persian");
        return <button type="button" key={iso} disabled={iso < min} data-outside-month={persian.month !== cursor.month} aria-label={flightDate(iso)} aria-pressed={value === iso} onClick={() => choose(iso)}>{persian.day.toLocaleString("fa-IR")}</button>;
      })}
    </div>
    <label className={styles.inputLabel}>ورود مستقیم تاریخ میلادی<input type="date" dir="ltr" min={min} value={direct} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={event => { setDirect(event.target.value); setError(""); }} /></label>
    {error && <p id={errorId} className={styles.error} role="alert">{error}</p>}
    <div className={styles.dateActions}><button type="button" className={styles.confirm} onClick={() => {
      if (!validDate(direct) || direct < min) { setError(`تاریخی معتبر، از ${flightDate(min)} به بعد انتخاب کنید.`); return; }
      choose(direct);
    }}>تأیید تاریخ</button><button type="button" className={styles.clear} onClick={() => choose("")}>همه تاریخ‌ها</button></div>
  </FlightSearchDialog>;
}

export function FlightDatePicker({ label, value, min, onChange }: { label: string; value: string; min: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={styles.fieldButton} aria-label={`${label}: ${value ? flightDate(value) : "انتخاب تاریخ"}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><SearchIcon calendar /><span>{value ? flightDate(value) : "انتخاب تاریخ"}</span><span aria-hidden="true">⌄</span></button>
    {open && <FlightCalendar label={label} value={value} min={min} onChange={onChange} onClose={() => setOpen(false)} />}
  </>;
}
