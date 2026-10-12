"use client";

import { useEffect, useRef, useState } from "react";
import { calendarDate, monthDates, PERSIAN_MONTHS, DAY_MS } from "@/app/account/birth-date-calendar";
import { dateValue, persianDate } from "./tour-model";
import { SearchField, SearchModal, useSearchPopups } from "./tour-search-controls";
import s from "./tour-search.module.css";
import p from "./tour-search-popups.module.css";

type Range = { date: string; until: string };
const asDate = (day: string) => new Date(`${day}T12:00:00Z`);
const fullDate = (day: string) => new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(asDate(day));
function rangeLabel({ date, until }: Range) {
  return date && until ? `${persianDate(date)} — ${persianDate(until)}` : date ? `از ${persianDate(date)}` : until ? `تا ${persianDate(until)}` : "هر زمان";
}

function DateRangeModal({ value, today, onChange, onClose }: { value: Range; today: string; onChange: (value: Range) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(value);
  const [part, setPart] = useState<keyof Range>("date");
  const [cursor, setCursor] = useState(() => calendarDate(asDate(value.date || value.until || today), "persian"));
  const [yearText, setYearText] = useState(String(cursor.year));
  const [error, setError] = useState("");
  const [focusDate, setFocusDate] = useState(value.date || today);
  const moveFocus = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const min = part === "until" && draft.date ? draft.date : today;
  const minYear = calendarDate(asDate(today), "persian").year;
  const maxYear = Math.max(minYear + 10, calendarDate(asDate(value.until || value.date || today), "persian").year);
  const days = monthDates(cursor.year, cursor.month, "persian");
  const tabbable = days.some(day => day.toISOString().slice(0, 10) === focusDate && focusDate >= min)
    ? focusDate : days.find(day => day.toISOString().slice(0, 10) >= min && calendarDate(day, "persian").month === cursor.month)?.toISOString().slice(0, 10);

  useEffect(() => {
    if (moveFocus.current) { grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus(); moveFocus.current = false; }
  }, [focusDate, cursor]);

  function showDate(day: string) {
    const next = calendarDate(asDate(day), "persian");
    setCursor(next); setYearText(String(next.year)); setFocusDate(day);
  }
  function shift(delta: number) {
    const index = cursor.year * 12 + cursor.month - 1 + delta;
    const year = Math.floor(index / 12);
    if (year < minYear || year > maxYear) return;
    setCursor({ year, month: index % 12 + 1, day: 1 }); setYearText(String(year));
  }
  function choose(day: string) {
    if (day && !dateValue(day)) { setError("تاریخ معتبر با سال چهاررقمی وارد کنید."); return; }
    setError("");
    setDraft(previous => part === "date" ? { date: day, until: previous.until && day && previous.until < day ? "" : previous.until } : { ...previous, until: day });
    if (day) showDate(day);
  }
  function confirm() {
    if ([draft.date, draft.until].some(day => day && (!dateValue(day) || day < today)) || draft.date && draft.until && draft.until < draft.date) {
      setError("تاریخ معتبر انتخاب کنید؛ پایان بازه نباید پیش از شروع آن باشد."); return;
    }
    onChange(draft); onClose();
  }
  return <SearchModal title="زمان حرکت تور" onClose={onClose}>
    <div className={p.rangeTabs} role="group" aria-label="بازهٔ زمان حرکت">{(["date", "until"] as const).map(key => <button type="button" key={key} aria-pressed={part === key}
      onClick={() => { setPart(key); setError(""); showDate(draft[key] || draft.date || today); }}>
      <span>{key === "date" ? "از تاریخ" : "تا تاریخ (اختیاری)"}</span><strong>{draft[key] ? persianDate(draft[key]) : "انتخاب تاریخ"}</strong>
    </button>)}</div>
    <div className={p.calendarHead}>
      <button type="button" aria-label="ماه قبل" disabled={cursor.year === minYear && cursor.month === 1} onClick={() => shift(-1)}>→</button>
      <label>ماه<select aria-label="ماه" value={cursor.month} onChange={event => setCursor({ ...cursor, month: Number(event.target.value) })}>
        {PERSIAN_MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
      </select></label>
      <label>سال<input type="number" aria-label="سال شمسی" min={minYear} max={maxYear} value={yearText}
        onChange={event => { setYearText(event.target.value); const year = Number(event.target.value); if (Number.isInteger(year) && year >= minYear && year <= maxYear) setCursor({ ...cursor, year }); }}
        onBlur={() => setYearText(String(cursor.year))} /></label>
      <button type="button" aria-label="ماه بعد" disabled={cursor.year === maxYear && cursor.month === 12} onClick={() => shift(1)}>←</button>
    </div>
    <div className={p.calendarGrid} ref={grid} role="group" aria-label="روزهای تقویم شمسی">
      {["ش", "ی", "د", "س", "چ", "پ", "ج"].map((day, index) => <span key={index} aria-hidden="true">{day}</span>)}
      {days.map(day => {
        const iso = day.toISOString().slice(0, 10), persian = calendarDate(day, "persian");
        return <button type="button" key={iso} data-date={iso} tabIndex={iso === tabbable ? 0 : -1} disabled={iso < min || persian.year < minYear || persian.year > maxYear}
          className={persian.month !== cursor.month ? p.otherMonth : undefined} aria-label={fullDate(iso)} aria-pressed={iso === draft.date || iso === draft.until}
          aria-current={iso === today ? "date" : undefined} data-in-range={!!draft.date && !!draft.until && iso > draft.date && iso < draft.until || undefined}
          onClick={() => choose(iso)} onKeyDown={event => {
            const offset = ({ ArrowRight: -1, ArrowLeft: 1, ArrowUp: -7, ArrowDown: 7, Home: -(day.getUTCDay() + 1) % 7, End: 6 - (day.getUTCDay() + 1) % 7 } as Record<string, number>)[event.key];
            if (offset === undefined) return;
            event.preventDefault();
            const next = new Date(day.getTime() + offset * DAY_MS).toISOString().slice(0, 10);
            if (next < min || calendarDate(asDate(next), "persian").year > maxYear) return;
            moveFocus.current = true; showDate(next);
          }}>{persian.day.toLocaleString("fa-IR")}</button>;
      })}
    </div>
    <label className={p.inputLabel}>ورود مستقیم تاریخ میلادی<input type="date" aria-label={part === "date" ? "تاریخ حرکت از" : "تاریخ حرکت تا"}
      min={min} value={draft[part]} onChange={event => choose(event.target.value)} /></label>
    <p className={p.note}>این بازه برای تاریخ شروع تور است.</p>
    {error && <p className={p.error} role="alert">{error}</p>}
    <div className={p.actions}><button type="button" className={p.secondary} onClick={() => { setDraft({ date: "", until: "" }); setPart("date"); showDate(today); setError(""); }}>همه زمان‌ها</button>
      <button type="button" className={p.primary} onClick={confirm}>تأیید بازه</button></div>
  </SearchModal>;
}

export function TourDatePicker({ value, today, onChange }: { value: Range; today: string; onChange: (value: Range) => void }) {
  const enhanced = useSearchPopups();
  const [open, setOpen] = useState(false);
  if (!enhanced) return <details className={s.dateField}><summary><span className={s.caption}>زمان حرکت</span><span className={s.dateValue}>{rangeLabel(value)}</span></summary>
    <div className={s.datePanel}><div className={s.dateInputs}>
      <label>تاریخ حرکت از<input name="date" type="date" min={today} value={value.date} onChange={event => onChange({ ...value, date: event.target.value })} /></label>
      <label>تاریخ حرکت تا<input name="until" type="date" min={value.date || today} value={value.until} onChange={event => onChange({ ...value, until: event.target.value })} /></label>
    </div></div>
  </details>;
  return <SearchField label="زمان حرکت" value={rangeLabel(value)} icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18" /></svg>} onOpen={() => setOpen(true)}>
    <input type="hidden" name="date" value={value.date} /><input type="hidden" name="until" value={value.until} />
    {open && <DateRangeModal value={value} today={today} onChange={onChange} onClose={() => setOpen(false)} />}
  </SearchField>;
}
