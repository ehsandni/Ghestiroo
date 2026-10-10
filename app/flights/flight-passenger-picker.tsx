"use client";

import { useEffect, useId, useRef, useState } from "react";
import { passengerSeats, passengerSummary, passengerTotal, validPassengers, type FlightPassengers } from "@/lib/flight-passengers";
import styles from "./passenger-picker.module.css";

const groups = [
  { key: "adults", label: "بزرگسال", age: "۱۲ سال و بیشتر" },
  { key: "children", label: "کودک", age: "از ۲ تا کمتر از ۱۲ سال" },
  { key: "infants", label: "نوزاد", age: "کمتر از ۲ سال · بدون صندلی" },
] as const;

export function FlightPassengerCounters({ value, onChange, maxSeats = 9 }: { value: FlightPassengers; onChange: (value: FlightPassengers) => void; maxSeats?: number }) {
  const rules = useId();
  return <div className={styles.counters} role="group" aria-label="ترکیب مسافران" aria-describedby={rules}>
    {groups.map(({ key, label, age }) => <div key={key} className={styles.row}>
      <div><strong>{label}</strong><small>{age}</small></div>
      <div className={styles.stepper} role="group" aria-label={`تعداد ${label}`}>
        <button type="button" aria-label={`افزایش تعداد ${label}`} disabled={!validPassengers({ ...value, [key]: value[key] + 1 }, maxSeats)} onClick={() => onChange({ ...value, [key]: value[key] + 1 })}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M10 4v12" /></svg></button>
        <output aria-live="polite" aria-label={`تعداد ${label}`}>{value[key].toLocaleString("fa-IR")}</output>
        <button type="button" aria-label={`کاهش تعداد ${label}`} disabled={!validPassengers({ ...value, [key]: value[key] - 1 }, maxSeats)} onClick={() => onChange({ ...value, [key]: value[key] - 1 })}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg></button>
      </div>
    </div>)}
    <div className={styles.rules} id={rules}><p>حداقل یک بزرگسال؛ هر بزرگسال همراه حداکثر یک نوزاد.</p><p>مجموع بزرگسال و کودک حداکثر {Math.min(9, maxSeats).toLocaleString("fa-IR")} نفر{maxSeats < 9 ? "، مطابق ظرفیت این پرواز" : ""} است. نوزاد صندلی جدا ندارد.</p></div>
    <div className={styles.summary} aria-live="polite"><strong>{passengerTotal(value).toLocaleString("fa-IR")} مسافر</strong><span>{passengerSeats(value).toLocaleString("fa-IR")} صندلی</span></div>
  </div>;
}

export function FlightPassengerPicker({ value, onChange }: { value: FlightPassengers; onChange: (value: FlightPassengers) => void }) {
  const id = useId(), titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(value);
  useEffect(() => {
    if (!open) return;
    const position = () => {
      const button = trigger.current, popup = panel.current;
      if (!button || !popup) return;
      const bounds = button.getBoundingClientRect(), width = popup.offsetWidth, height = popup.offsetHeight;
      popup.style.left = `${Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12))}px`;
      popup.style.top = `${Math.max(12, Math.min(bounds.bottom + 8, window.innerHeight - height - 12))}px`;
    };
    position();
    panel.current?.querySelector<HTMLHeadingElement>("h3")?.focus({ preventScroll: true });
    window.addEventListener("resize", position); window.addEventListener("scroll", position, true);
    return () => { window.removeEventListener("resize", position); window.removeEventListener("scroll", position, true); };
  }, [open]);
  function close() { panel.current?.hidePopover(); trigger.current?.focus({ preventScroll: true }); }
  return <>
    <button ref={trigger} type="button" className={styles.trigger} popoverTarget={id} aria-haspopup="dialog" aria-expanded={open} aria-label={`تعداد مسافران: ${passengerSummary(value)}`} onClick={() => { if (!open) setDraft(value); }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3" /><path d="M3 21v-4a6 6 0 0 1 12 0v4M16 4a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 5v3" /></svg><span>{passengerTotal(value).toLocaleString("fa-IR")} مسافر</span><span aria-hidden="true">⌄</span>
    </button>
    <div ref={panel} id={id} popover="auto" role="dialog" aria-labelledby={titleId} className={styles.popover} onToggle={event => setOpen(event.newState === "open")}>
      <header><h3 id={titleId} tabIndex={-1}>هم‌سفرهای شما</h3><button type="button" aria-label="بستن انتخاب مسافران" onClick={close}>×</button></header>
      <FlightPassengerCounters value={draft} onChange={setDraft} />
      <button type="button" className={styles.confirm} onClick={() => { onChange(draft); close(); }}>تأیید مسافران</button>
    </div>
  </>;
}
