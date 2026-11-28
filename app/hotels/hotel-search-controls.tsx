"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { calendarDate, calendarToDate, DAY_MS, monthDates, PERSIAN_MONTHS } from "@/app/account/birth-date-calendar";
import { fa, hotelDate, normalize, type HotelStay } from "./hotel-model";
import styles from "./hotels.module.css";
import s from "./hotel-search-controls.module.css";

export function hotelDayAfter(iso: string, days: number) {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function SearchIcon({ kind }: { kind: "pin" | "calendar" | "guests" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "pin" ? <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></> : kind === "calendar" ? <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18" /></> : <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6m2 11v-3a6 6 0 0 0-2-4" /></>}
  </svg>;
}

function SearchField({ id, label, value, kind, open, dialogId, onOpen }: { id?: string; label: string; value: string; kind: "pin" | "calendar" | "guests"; open: boolean; dialogId: string; onOpen: () => void }) {
  return <div className={`${styles.searchControl} ${kind === "guests" ? styles.guestField : ""}`}>
    <span>{label}</span>
    <button id={id} type="button" className={styles.searchFieldButton} aria-label={`${label}: ${value}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined} onClick={onOpen}>
      <span>{value}</span><SearchIcon kind={kind} />
    </button>
  </div>;
}

function SearchDialog({ id, title, onClose, children }: { id: string; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const trigger = document.activeElement;
    const element = ref.current;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    element?.querySelector<HTMLInputElement>("[data-initial-focus]")?.focus();
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  // Keep selection dialogs outside the search form and its field styles.
  return createPortal(<dialog id={id} ref={ref} className={s.dialog} aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
  }}>
    <header className={s.dialogHead}><h2 id={`${id}-title`}>{title}</h2><button type="button" className={s.iconButton} aria-label="بستن پنجره" onClick={onClose}>×</button></header>
    {children}
  </dialog>, document.body);
}

type Destination = { value: string; name: string; count: number };
export function HotelDestinationPicker({ value, regions, cities, international, onChange }: { value: string; regions: Destination[]; cities: Destination[]; international: boolean; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false), [term, setTerm] = useState("");
  const id = useId();
  const options = [...regions, ...cities];
  const selected = options.find(option => option.value === value);
  const groups = [
    { label: "استان‌ها", options: regions.filter(option => option.value.startsWith("province:")) },
    { label: "کشورها", options: regions.filter(option => option.value.startsWith("country:")) },
    { label: "شهرها", options: cities },
  ];
  const matches = (option: Destination) => normalize(option.name).includes(normalize(term));
  function choose(next: string) { onChange(next); setOpen(false); }
  return <>
    <SearchField label="شهر، استان یا کشور" value={selected?.name || (value ? value.replace(/^[^:]+:/, "") : "همه مقصدها")} kind="pin" open={open} dialogId={id} onOpen={() => { setTerm(""); setOpen(true); }} />
    {open && <SearchDialog id={id} title="انتخاب مقصد اقامت" onClose={() => setOpen(false)}>
      <label className={s.inputLabel}>جست‌وجوی شهر، استان یا کشور<input data-initial-focus value={term} onChange={event => setTerm(event.target.value)} placeholder={international ? "نام شهر یا کشور" : "نام شهر یا استان"} onKeyDown={event => {
        if (event.key === "ArrowDown") { event.preventDefault(); event.currentTarget.closest("dialog")?.querySelector<HTMLButtonElement>("[data-destination]")?.focus(); }
      }} /></label>
      <div className={s.destinationList} onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-destination]"));
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        event.preventDefault(); buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }}>
        {!term.trim() && <button type="button" data-destination aria-pressed={!value} onClick={() => choose("")}><SearchIcon kind="pin" /><span><strong>همه مقصدها</strong><small>{international ? "تمام هتل‌های خارجی" : "تمام هتل‌های داخلی"}</small></span><span aria-hidden="true">←</span></button>}
        {groups.map(group => {
          const filtered = group.options.filter(matches);
          return filtered.length > 0 && <section key={group.label} aria-label={group.label}><h3>{group.label}</h3>{filtered.map(option => <button type="button" data-destination key={option.value} aria-pressed={value === option.value} onClick={() => choose(option.value)}><SearchIcon kind="pin" /><span><strong>{option.name}</strong><small>{fa(option.count)} هتل</small></span><span aria-hidden="true">←</span></button>)}</section>;
        })}
        {!options.some(matches) && <p className={s.note} role="status">{term.trim() ? "مقصدی با این نام پیدا نشد؛ نام دیگری را جست‌وجو کن." : "هنوز مقصدی با هتل منتشرشده در این بخش وجود ندارد."}</p>}
      </div>
    </SearchDialog>}
  </>;
}

export function HotelDatePicker({ id: fieldId, label, value, min, max, onChange }: { id?: string; label: string; value: string; min: string; max?: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    <SearchField id={fieldId} label={label} value={hotelDate(value) || "انتخاب تاریخ"} kind="calendar" open={open} dialogId={id} onOpen={() => setOpen(true)} />
    {open && <SearchDialog id={id} title={label} onClose={() => setOpen(false)}><StayCalendar value={value} min={min} max={max} onChange={next => { onChange(next); setOpen(false); }} /></SearchDialog>}
  </>;
}

function StayCalendar({ value, min, max, onChange }: { value: string; min: string; max?: string; onChange: (value: string) => void }) {
  const first = calendarDate(new Date(`${min}T12:00:00Z`), "persian");
  const last = max ? calendarDate(new Date(`${max}T12:00:00Z`), "persian") : { year: first.year + 100, month: 12 };
  const [cursor, setCursor] = useState(() => calendarDate(new Date(`${value && value >= min && (!max || value <= max) ? value : min}T12:00:00Z`), "persian"));
  const [yearText, setYearText] = useState(String(cursor.year));
  const [direct, setDirect] = useState(value), [error, setError] = useState("");
  const errorId = useId();
  const monthIndex = (date: { year: number; month: number }) => date.year * 12 + date.month - 1;
  function changeMonth(index: number) {
    const bounded = Math.max(monthIndex(first), Math.min(monthIndex(last), index));
    const year = Math.floor(bounded / 12);
    setCursor({ year, month: bounded % 12 + 1, day: 1 }); setYearText(String(year));
  }
  return <>
    <div className={s.calendarHead}>
      <button type="button" aria-label="ماه قبل" disabled={monthIndex(cursor) <= monthIndex(first)} onClick={() => changeMonth(monthIndex(cursor) - 1)}>→</button>
      <label>ماه<select value={cursor.month} onChange={event => changeMonth(cursor.year * 12 + Number(event.target.value) - 1)}>{PERSIAN_MONTHS.map((month, index) => <option key={month} value={index + 1} disabled={cursor.year * 12 + index < monthIndex(first) || cursor.year * 12 + index > monthIndex(last)}>{month}</option>)}</select></label>
      <label>سال<input type="number" aria-label="سال شمسی" min={first.year} max={last.year} value={yearText} onChange={event => {
        setYearText(event.target.value);
        const year = Number(event.target.value);
        if (Number.isInteger(year) && year >= first.year && year <= last.year) changeMonth(year * 12 + cursor.month - 1);
      }} onBlur={() => setYearText(String(cursor.year))} /></label>
      <button type="button" aria-label="ماه بعد" disabled={monthIndex(cursor) >= monthIndex(last)} onClick={() => changeMonth(monthIndex(cursor) + 1)}>←</button>
    </div>
    <div className={s.calendarGrid} role="group" aria-label="روزهای ماه">
      {["ش", "ی", "د", "س", "چ", "پ", "ج"].map(day => <span key={day} aria-hidden="true">{day}</span>)}
      {monthDates(cursor.year, cursor.month, "persian").map(day => {
        const iso = day.toISOString().slice(0, 10), persian = calendarDate(day, "persian");
        return <button key={iso} type="button" disabled={iso < min || Boolean(max && iso > max)} className={persian.month !== cursor.month ? s.otherMonth : undefined} aria-label={hotelDate(iso)} aria-pressed={iso === value} onClick={() => onChange(iso)}>{fa(persian.day)}</button>;
      })}
    </div>
    <label className={s.inputLabel}>ورود مستقیم تاریخ میلادی<input type="date" dir="ltr" min={min} max={max} value={direct} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={event => {
      const next = event.target.value; setDirect(next); setError("");
      if (!next) return;
      const [year, month, day] = next.split("-").map(Number);
      if (!calendarToDate({ year, month, day }, "gregorian") || next < min || (max && next > max)) { setError(max ? "تاریخ خروج باید بین ۱ تا ۳۰ شب پس از ورود باشد." : "تاریخ انتخابی نباید در گذشته باشد."); return; }
      onChange(next);
    }} /></label>
    {error && <p id={errorId} className={s.error} role="alert">{error}</p>}
    {value && <button type="button" className={s.clear} onClick={() => onChange("")}>پاک‌کردن تاریخ</button>}
  </>;
}

export function HotelGuestPicker({ guests, rooms, onChange }: Pick<HotelStay, "guests" | "rooms"> & { onChange: (value: Pick<HotelStay, "guests" | "rooms">) => void }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState({ guests, rooms });
  const id = useId();
  return <>
    <SearchField label="مهمانان و اتاق‌ها" value={`${fa(guests)} مهمان، ${fa(rooms)} اتاق`} kind="guests" open={open} dialogId={id} onOpen={() => { setDraft({ guests, rooms }); setOpen(true); }} />
    {open && <SearchDialog id={id} title="مهمانان و اتاق‌ها" onClose={() => setOpen(false)}>
      {([{ key: "guests", label: "مهمان", note: "همهٔ همراهان، از جمله کودکان", min: draft.rooms, max: 20 }, { key: "rooms", label: "اتاق", note: "حداقل یک مهمان برای هر اتاق", min: 1, max: Math.min(5, draft.guests) }] as const).map(item => <div className={s.counterRow} key={item.key}>
        <div><strong>تعداد {item.label}</strong><small>{item.note}</small></div>
        <div className={s.counter}><button type="button" aria-label={`افزایش ${item.label}`} disabled={draft[item.key] >= item.max} onClick={() => setDraft(current => ({ ...current, [item.key]: current[item.key] + 1 }))}>+</button><output aria-label={`تعداد ${item.label}`}>{fa(draft[item.key])}</output><button type="button" aria-label={`کاهش ${item.label}`} disabled={draft[item.key] <= item.min} onClick={() => setDraft(current => ({ ...current, [item.key]: current[item.key] - 1 }))}>−</button></div>
      </div>)}
      <p className={s.note}>حداکثر ۲۰ مهمان و ۵ اتاق در هر جست‌وجو. ظرفیت قابل پذیرش هر اتاق در نتایج هتل مشخص است.</p>
      <button type="button" className={s.confirm} onClick={() => { onChange(draft); setOpen(false); }}>تأیید مهمانان و اتاق‌ها</button>
    </SearchDialog>}
  </>;
}
