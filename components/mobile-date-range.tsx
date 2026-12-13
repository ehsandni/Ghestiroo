"use client";

import { useId, useRef, useState } from "react";
import { calendarDate, monthDates, storedISODate, PERSIAN_MONTHS, GREGORIAN_MONTHS, type CalendarKind, DAY_MS } from "@/app/account/birth-date-calendar";
import { MobileSearchSheet, advanceSearch } from "./mobile-search-sheet";
import s from "./mobile-date-range.module.css";

type Props = {
  start: string;
  end?: string;
  min: string;
  range?: boolean;
  hotel?: boolean;
  tour?: boolean;
  onChange: (start: string, end: string) => void;
  available?: ReadonlySet<string>;
  returns?: (start: string) => ReadonlySet<string>;
};

const fa = (n: number) => n.toLocaleString("fa-IR", { useGrouping: false });
const months = (kind: CalendarKind) => kind === "persian" ? PERSIAN_MONTHS : GREGORIAN_MONTHS;
const monthIndex = (day: Date, kind: CalendarKind) => {
  const part = calendarDate(day, kind);
  return part.year * 12 + part.month - 1;
};
const humanDate = (iso: string, kind: CalendarKind) => {
  const day = storedISODate(iso);
  if (!day) return "";
  const parts = calendarDate(day, kind);
  return `${fa(parts.day)} ${months(kind)[parts.month-1]} ${fa(parts.year)}`;
};
const dayAfter = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY_MS).toISOString().slice(0,10);

export function MobileDateRange(props: Props) {
  const {start, end, range, hotel, tour, onChange} = props;
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CalendarKind>("persian");
  const anchor = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = hotel ? "تاریخ ورود و خروج" : tour ? "بازهٔ تاریخ سفر" : range ? "تاریخ رفت و برگشت" : "تاریخ رفت";
  const text = [humanDate(start, kind), range && end && humanDate(end, kind)].filter(Boolean).join(" تا ");
  return <>
    <button className={s.trigger} type="button" ref={anchor} aria-haspopup="dialog" aria-controls={open ? id : undefined} aria-expanded={open} onClick={() => setOpen(true)}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></svg>
      <span>{text ? <><small>{label}</small>{text}</> : label}</span>
    </button>
    {open && <Calendar {...props} id={id} kind={kind} setKind={setKind} close={() => setOpen(false)} onChange={(from,to) => {
      onChange(from,to);
      setOpen(false);
      if (from) advanceSearch(anchor.current);
    }}/>}
  </>;
}

type CalendarProps = Props & { id: string; kind: CalendarKind; setKind: (next: CalendarKind) => void; close: () => void };
function Calendar({ id, min, start, end, range, hotel, tour, available, returns, onChange, kind, setKind, close }: CalendarProps) {
  // A saved trip may be in the past by the time the search is edited.
  const [from, setFrom] = useState(() => start >= min && storedISODate(start) ? start : "");
  const [to, setTo] = useState(() => {
    if (!range || !from || !end || !storedISODate(end) || end < from) return "";
    if (hotel && (end === from || end > dayAfter(from, 30))) return "";
    return end;
  });
  const [second, setSecond] = useState(Boolean(from && range && !to));
  const firstDay = storedISODate(min) ?? new Date();
  const minimum = monthIndex(firstDay,kind);
  const bookable = Array.from(available || []).filter(iso => iso >= min).sort();
  const last = storedISODate(bookable.at(-1) || "");
  const maximum = Math.max(minimum + 120, last ? monthIndex(last,kind) + 1 : 0);
  const [cursor, setCursor] = useState(() => monthIndex(storedISODate(from || bookable[0] || "") ?? firstDay, kind));
  const index = Math.min(maximum, Math.max(minimum, cursor));
  const year = Math.floor(index / 12), month = index % 12 + 1;
  const days = monthDates(year,month,kind);
  while (days.length > 28 && calendarDate(days[days.length-7],kind).month !== month) days.splice(-7);
  const highlights = second && returns ? returns(from) : available;
  const lower = second && from ? hotel ? dayAfter(from,1) : from : min;
  const upper = second && hotel && from ? dayAfter(from,30) : "";
  const labels = hotel ? ["ورود","خروج"] : ["رفت","برگشت"];
  const valid = from && (!range || (to && to >= from && (!hotel || (to > from && to <= dayAfter(from,30)))));
  const changeKind = (next: CalendarKind) => {
    if (kind === next) return;
    const target = storedISODate(second ? to || from : from);
    const date = target && monthIndex(target,kind) === index ? target : days[17];
    setCursor(monthIndex(date,next));
    setKind(next);
  };
  function choose(iso: string) {
    if (second) { setTo(iso); setSecond(false); }
    else {
      setFrom(iso); setTo("");
      if (range) {
        setSecond(true);
        const firstReturn = Array.from(returns?.(iso) || []).filter(value => value >= iso).sort()[0];
        const target = storedISODate(firstReturn || (hotel ? dayAfter(iso,1) : iso));
        if (target) setCursor(monthIndex(target,kind));
      }
    }
  }
  function showStep(step: number) {
    if (step === 1 && !from) return;
    setSecond(step === 1);
    const selected = storedISODate(step === 1 ? to || from : from);
    if (selected) setCursor(monthIndex(selected,kind));
  }
  return <MobileSearchSheet id={id} title={hotel ? "انتخاب تاریخ اقامت" : "انتخاب تاریخ سفر"} kind="calendar" close={close} actions={<>
    {!!highlights?.size && <small className={s.legend}>{tour ? "روزهای حرکت تور" : "روزهای دارای بلیط"}</small>}
    {hotel && <small className={s.hint}>{valid ? `${fa((Date.parse(to)-Date.parse(from))/DAY_MS)} شب اقامت` : "مدت اقامت از ۱ تا ۳۰ شب"}</small>}
    <button type="button" disabled={!valid} onClick={() => onChange(from,range ? to : "")}>{range ? `تأیید ${labels[0]} و ${labels[1]}` : "تأیید تاریخ"}</button>
    <button type="button" onClick={() => onChange("","")}>حذف تاریخ</button>
  </>}>
    <div className={s.steps}>
      {labels.slice(0,range ? 2 : 1).map((label,i) => <button key={i} type="button" aria-pressed={i === Number(second)} disabled={i === 1 && !from} onClick={() => showStep(i)}>
        <small>{label}</small><strong>{humanDate(i ? to : from,kind) || (i && !from ? "پس از انتخاب " + labels[0] : "انتخاب تاریخ")}</strong>
      </button>)}
    </div>
    <div className={s.toolbar}>
      <div role="group" aria-label="نوع تقویم">
        <button type="button" aria-pressed={kind === "persian"} onClick={() => changeKind("persian")}>شمسی</button>
        <button type="button" aria-pressed={kind === "gregorian"} onClick={() => changeKind("gregorian")}>میلادی</button>
      </div>
      <button type="button" onClick={() => {setCursor(minimum); setSecond(false);}}>برو به امروز</button>
    </div>
    <div className={s.card}>
      <div className={s.switcher}>
        <button type="button" aria-label="ماه قبل" disabled={index <= minimum} onClick={() => setCursor(index-1)}>›</button>
        <select aria-label="ماه" value={month} onChange={event => setCursor(year*12 + Number(event.target.value)-1)}>
          {months(kind).map((name,i) => <option key={i} value={i+1} disabled={year*12+i < minimum || year*12+i > maximum}>{name}</option>)}
        </select>
        <select aria-label="سال" value={year} onChange={event => setCursor(Number(event.target.value)*12+month-1)}>
          {Array.from({ length: Math.floor(maximum/12)-Math.floor(minimum/12)+1 }, (_,i) => Math.floor(minimum/12)+i).map(y => <option key={y} value={y}>{fa(y)}</option>)}
        </select>
        <button type="button" aria-label="ماه بعد" disabled={index >= maximum} onClick={() => setCursor(index+1)}>‹</button>
      </div>
      <div className={s.grid} role="group" aria-label={months(kind)[month-1] + " " + fa(year)}>
        {(kind === "persian" ? ["ش","ی","د","س","چ","پ","ج"] : ["ی","د","س","چ","پ","ج","ش"]).map(day => <span key={day}>{day}</span>)}
        {days.map(date => {
          const iso = date.toISOString().slice(0,10);
          const parts = calendarDate(date,kind);
          if (parts.month !== month) return <i key={iso} />;
          const marked = highlights?.has(iso);
          return <button key={iso} type="button" aria-label={humanDate(iso,kind) + (marked ? "، موجود" : "")}
            disabled={iso < lower || !!upper && iso > upper} aria-current={iso === min ? "date" : undefined}
            aria-pressed={iso === from || iso === to} data-middle={!!from && iso > from && iso < to || undefined}
            data-day={iso} data-available={marked || undefined} onClick={() => choose(iso)}>{fa(parts.day)}</button>;
        })}
      </div>
    </div>
  </MobileSearchSheet>;
}
