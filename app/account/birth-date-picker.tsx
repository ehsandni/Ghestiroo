"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { calendarDate, calendarToDate, dateString, DAY_MS, GREGORIAN_MONTHS, MIN_BIRTH_DATE, monthDates, PERSIAN_MONTHS, storedBirthDate, storedISODate, type CalendarKind } from "./birth-date-calendar";
import styles from "./birth-date-picker.module.css";

const fa = (number: number) => number.toLocaleString("fa-IR", { useGrouping: false });
function Chevron({ right = false }: { right?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={right ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} /></svg>;
}
function CalendarIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 11h16m-12 5h2m4 0h2" /></svg>;
}

export function BirthDatePicker({ value, onChange, today, disabled, invalid, describedBy, id = "profile-birthDate", labelId = "birthdate-label", name = "birthDate", label = "انتخاب تاریخ تولد", calendar = "persian", format = "persian", switchable = true, min, max, required = false }: {
  value: string; onChange: (value: string) => void; today: string; disabled: boolean; invalid: boolean; describedBy: string;
  id?: string; labelId?: string; name?: string; label?: string; calendar?: CalendarKind; format?: "persian" | "iso"; switchable?: boolean; min?: string; max?: string; required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CalendarKind>(calendar);
  const [view, setView] = useState<"days" | "months" | "years">("days");
  const todayDate = storedISODate(today.replaceAll("/", "-"))!;
  const maximum = storedISODate(max || "") ?? todayDate;
  const minimum = storedISODate(min || "") ?? MIN_BIRTH_DATE;
  const selected = format === "iso" ? storedISODate(value) : storedBirthDate(value);
  const [cursor, setCursor] = useState(() => calendarDate(selected ?? (calendar === "gregorian" ? minimum : maximum), calendar));
  const [yearStart, setYearStart] = useState(cursor.year - cursor.year % 12);
  const [position, setPosition] = useState({ top: 12, left: 12 });
  const [focusedTime, setFocusedTime] = useState((selected ?? maximum).getTime());
  const initialFocus = useRef(focusedTime);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const dialogId = useId();
  const valueId = id === "profile-birthDate" ? "profile-birthdate-value" : `${id}-value`;
  const months = kind === "persian" ? PERSIAN_MONTHS : GREGORIAN_MONTHS;
  const minimumYear = calendarDate(minimum, kind).year;
  const maximumDate = calendarDate(maximum, kind);
  const selectedParts = selected ? calendarDate(selected, calendar) : null;
  const displayNumber = (value: number) => calendar === "persian" ? fa(value) : String(value);
  const displayMonths = calendar === "persian" ? PERSIAN_MONTHS : GREGORIAN_MONTHS;

  function close() { setOpen(false); }
  function show() {
    const initial = selected ?? (calendar === "gregorian" ? minimum : maximum);
    setCursor(calendarDate(initial, kind));
    setFocusedTime(initial.getTime());
    initialFocus.current = initial.getTime();
    setView("days");
    setOpen(true);
  }
  useEffect(() => {
    if (!open || !dialog.current) return;
    const panel = dialog.current;
    panel.showModal();
    function reposition() {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(360, window.innerWidth - 24);
      const height = Math.min(panel.getBoundingClientRect().height, window.innerHeight - 24);
      const top = window.innerWidth <= 600 ? Math.max(12, (window.innerHeight - height) / 2) : rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 8 : Math.max(12, rect.top - height - 8);
      setPosition({ top, left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)) });
    }
    reposition();
    const frame = requestAnimationFrame(() => panel.querySelector<HTMLButtonElement>(`[data-day="${initialFocus.current}"]`)?.focus({ preventScroll: true }));
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      panel.close();
      trigger.current?.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open || view === "days") return;
    const frame = requestAnimationFrame(() => {
      const choices = dialog.current?.querySelector("[data-calendar-choices]");
      const selectedChoice = choices?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:enabled');
      (selectedChoice ?? choices?.querySelector<HTMLButtonElement>("button:enabled"))?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, view]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  function switchCalendar(next: CalendarKind) {
    const anchor = calendarToDate(cursor, kind) ?? selected ?? maximum;
    setCursor(calendarDate(anchor, next));
    setFocusedTime(anchor.getTime());
    setKind(next);
    setView("days");
  }
  function moveMonth(amount: number) {
    const absolute = cursor.year * 12 + cursor.month - 1 + amount;
    setCursor({ year: Math.floor(absolute / 12), month: absolute % 12 + 1, day: 1 });
  }
  function monthAllowed(year: number, month: number) {
    const first = calendarToDate({ year, month, day: 1 }, kind);
    if (!first || first > maximum) return false;
    return monthDates(year, month, kind).some((date) => calendarDate(date, kind).month === month && date >= minimum);
  }
  function chooseDate(date: Date) {
    if (date < minimum || date > maximum) return;
    onChange(format === "iso" ? date.toISOString().slice(0, 10) : dateString(calendarDate(date, "persian")));
    close();
  }
  function chooseMonth(month: number) {
    const first = calendarToDate({ year: cursor.year, month, day: 1 }, kind)!;
    setView("days");
    focusDate(new Date(Math.max(first.getTime(), minimum.getTime())));
  }
  function focusDate(date: Date) {
    const bounded = new Date(Math.max(minimum.getTime(), Math.min(maximum.getTime(), date.getTime())));
    setCursor(calendarDate(bounded, kind));
    setFocusedTime(bounded.getTime());
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>(`[data-day="${bounded.getTime()}"]`)?.focus());
  }
  function navigateDay(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    let target: Date | null = null;
    const direction = kind === "persian" ? -1 : 1;
    const offsets: Record<string, number> = { ArrowRight: direction, ArrowLeft: -direction, ArrowDown: 7, ArrowUp: -7 };
    if (event.key in offsets) target = new Date(date.getTime() + offsets[event.key] * DAY_MS);
    if (event.key === "Home" || event.key === "End") {
      const weekday = kind === "persian" ? (date.getUTCDay() + 1) % 7 : date.getUTCDay();
      target = new Date(date.getTime() + (event.key === "Home" ? -weekday : 6 - weekday) * DAY_MS);
    }
    if (event.key === "PageUp" || event.key === "PageDown") {
      const parts = calendarDate(date, kind);
      const absolute = parts.year * 12 + parts.month - 1 + (event.key === "PageUp" ? -1 : 1);
      const year = Math.floor(absolute / 12), month = absolute % 12 + 1;
      for (let day = parts.day; day >= 1 && !target; day--) target = calendarToDate({ year, month, day }, kind);
    }
    if (target) { event.preventDefault(); focusDate(target); }
  }
  const previousMonth = cursor.month === 1 ? { year: cursor.year - 1, month: 12 } : { year: cursor.year, month: cursor.month - 1 };
  const nextMonth = cursor.month === 12 ? { year: cursor.year + 1, month: 1 } : { year: cursor.year, month: cursor.month + 1 };
  const canPrevious = view === "years" ? yearStart > minimumYear : view === "months" ? cursor.year > minimumYear : monthAllowed(previousMonth.year, previousMonth.month);
  const canNext = view === "years" ? yearStart + 12 <= maximumDate.year : view === "months" ? cursor.year < maximumDate.year : monthAllowed(nextMonth.year, nextMonth.month);
  function navigate(amount: number) {
    if (view === "years") setYearStart((year) => year + amount * 12);
    else if (view === "months") setCursor((date) => ({ ...date, year: date.year + amount }));
    else moveMonth(amount);
  }
  const visibleDates = monthDates(cursor.year, cursor.month, kind);
  const availableDates = visibleDates.filter((date) => calendarDate(date, kind).month === cursor.month && date >= minimum && date <= maximum);
  // Keep one day in the tab sequence even after clicking month/year navigation.
  const tabStop = availableDates.find((date) => date.getTime() === focusedTime)?.getTime()
    ?? availableDates.find((date) => date.getTime() === selected?.getTime())?.getTime()
    ?? availableDates[0]?.getTime();
  return <>
    <button id={id} type="button" ref={trigger} className={`${styles.trigger} ${value ? styles.filled : ""}`} disabled={disabled} onClick={show} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined} aria-required={required} aria-invalid={invalid} aria-describedby={describedBy} aria-labelledby={`${labelId} ${valueId}`}>
      <span id={valueId}>{selectedParts ? <>{displayNumber(selectedParts.day)} {displayMonths[selectedParts.month - 1]} {displayNumber(selectedParts.year)}</> : label}</span><CalendarIcon />
    </button>
    <input type="hidden" name={name} value={value} />
    {open ? createPortal(<dialog ref={dialog} id={dialogId} className={styles.popup} dir="rtl" style={position} aria-labelledby={headingId} onCancel={close} onClose={close} onClick={(event) => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close(); } }}>
      <div className={styles.topLine}><h2 id={headingId}>{label}</h2><button type="button" className={styles.close} onClick={close} aria-label="بستن تقویم">×</button></div>
      {switchable && <div className={styles.calendarTabs} role="group" aria-label="نوع تقویم">{([{ value: "persian", label: "شمسی" }, { value: "gregorian", label: "میلادی" }] as const).map((item) => <button key={item.value} type="button" aria-pressed={kind === item.value} onClick={() => switchCalendar(item.value)}>{item.label}</button>)}</div>}
      <div className={styles.navigation}>
        <button type="button" onClick={() => navigate(-1)} disabled={!canPrevious} aria-label={view === "years" ? "سال‌های قبل" : view === "months" ? "سال قبل" : "ماه قبل"}><Chevron right /></button>
        <div aria-live="polite">{view === "years" ? <strong>{fa(yearStart)} – {fa(yearStart + 11)}</strong> : <>{view === "days" ? <button type="button" onClick={() => setView("months")} aria-label="انتخاب ماه">{months[cursor.month - 1]}</button> : null}<button type="button" onClick={() => { setYearStart(cursor.year - cursor.year % 12); setView("years"); }} aria-label="انتخاب سال">{fa(cursor.year)}</button></>}</div>
        <button type="button" onClick={() => navigate(1)} disabled={!canNext} aria-label={view === "years" ? "سال‌های بعد" : view === "months" ? "سال بعد" : "ماه بعد"}><Chevron /></button>
      </div>
      {view === "days" ? <div className={styles.dayGrid} dir={kind === "persian" ? "rtl" : "ltr"} role="group" aria-label={`${months[cursor.month - 1]} ${fa(cursor.year)}`}>
        {(kind === "persian" ? ["ش", "ی", "د", "س", "چ", "پ", "ج"] : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]).map((day, index) => <span className={styles.weekday} key={index}>{day}</span>)}
        {visibleDates.map((date) => {
          const part = calendarDate(date, kind), time = date.getTime();
          const outside = part.month !== cursor.month;
          const isSelected = time === selected?.getTime();
          const isToday = time === todayDate.getTime();
          return <button type="button" key={time} data-day={time} tabIndex={time === tabStop ? 0 : -1} disabled={outside || date < minimum || date > maximum} className={`${styles.day} ${isSelected ? styles.selected : ""} ${isToday ? styles.today : ""}`} aria-label={`${fa(part.day)} ${months[part.month - 1]} ${fa(part.year)}${isToday ? "، امروز" : ""}`} aria-pressed={isSelected} onFocus={() => setFocusedTime(time)} onClick={() => chooseDate(date)} onKeyDown={(event) => navigateDay(event, date)}>{kind === "persian" ? fa(part.day) : part.day}</button>;
        })}
      </div> : <div className={styles.choiceGrid} data-calendar-choices role="group" aria-label={view === "years" ? "سال تولد" : "ماه تولد"}>
        {view === "months" ? months.map((month, index) => <button key={month} type="button" disabled={!monthAllowed(cursor.year, index + 1)} aria-pressed={cursor.month === index + 1} onClick={() => chooseMonth(index + 1)}>{month}</button>) : Array.from({ length: 12 }, (_, index) => yearStart + index).map((year) => <button key={year} type="button" disabled={year < minimumYear || year > maximumDate.year} aria-pressed={year === cursor.year} onClick={() => { setCursor((date) => ({ ...date, year, day: 1 })); setView("months"); }}>{fa(year)}</button>)}
      </div>}
      <div className={styles.footer}><span>{calendar === "persian" ? "تقویم شمسی" : "تقویم میلادی"}</span><button type="button" onClick={() => { onChange(""); close(); }} disabled={!value}>پاک کردن</button></div>
    </dialog>, document.body) : null}
  </>;
}

export { BirthDatePicker as CalendarDatePicker };
