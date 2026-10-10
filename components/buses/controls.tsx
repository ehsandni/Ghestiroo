"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { calendarDate, monthDates, PERSIAN_MONTHS } from "@/app/account/birth-date-calendar";
import { dateLabel, normalize } from "@/app/buses/model";
import s from "./buses.module.css";

export function BusIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="4" y="3" width="16" height="17" rx="4"/><path d="M4 12h16M8 3v9m8-9v9M7 20v2m10-2v2M2 7v5m20-5v5"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/></svg>; }
export function PlacePicker({ label, value, options, onChange }: { label: string; value: string; options: { id: string; label: string; hint: string }[]; onChange: (v: string) => void }) {
  const id = useId(); const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<{ value: string; text: string } | null>(null), [active, setActive] = useState(0);
  const current = options.find(o => o.id === value);
  const text = draft?.value === value ? draft.text : current?.label || "";
  useEffect(() => { if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active, open, text, id]);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", close); return () => document.removeEventListener("pointerdown", close);
  }, []);
  const matches = options.filter(o => !text || current?.label === text || normalize(o.label).includes(normalize(text)));
  function pick(index: number) { const option = matches[index]; if (!option) return; onChange(option.id); setDraft(null); setOpen(false); }
  return <div className={s.place} ref={root} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <label htmlFor={id}>{label}</label><input id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined} value={text} placeholder="شهر یا پایانه" autoComplete="off"
      onFocus={() => { setOpen(true); setActive(0); }} onChange={e => { setDraft({ value: "", text: e.target.value }); if (value) onChange(""); setOpen(true); setActive(0); }} onKeyDown={e => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setActive(a => Math.max(0, Math.min(matches.length-1, a+(e.key === "ArrowDown" ? 1 : -1)))); }
        if (e.key === "Enter" && open) { e.preventDefault(); pick(active); }
        if (e.key === "Escape") { e.preventDefault(); setOpen(false); setDraft(null); }
      }} />
    {open && <ul role="listbox" id={`${id}-list`} className={s.options} aria-label={label}>{matches.map((o,i) => <li key={o.id} id={`${id}-${i}`} role="option" aria-selected={o.id === value} data-active={i === active} onMouseDown={e => e.preventDefault()} onClick={() => pick(i)} onMouseEnter={() => setActive(i)}><strong>{o.label}</strong><small>{o.hint}</small></li>)}{!matches.length && <li role="presentation">مسیر منتشرشده‌ای برای این انتخاب نیست.</li>}</ul>}
  </div>;
}

export function TravelDate({ value, today, onChange }: { value: string; today: string; onChange: (s: string) => void }) {
  const details = useRef<HTMLDetailsElement>(null), trigger = useRef<HTMLElement>(null);
  const base = calendarDate(new Date((value || today)+"T12:00:00Z"), "persian");
  const [month, setMonth] = useState({ year: base.year, month: base.month });
  const dates = monthDates(month.year, month.month, "persian");
  function move(delta: number) { setMonth(v => { const n=v.month-1+delta; return { year:v.year+Math.floor(n/12), month:(n+12)%12+1 }; }); }
  function close() { if (details.current) details.current.open=false; trigger.current?.focus(); }
  return <details className={s.calendar} ref={details} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget) && details.current) details.current.open=false; }} onKeyDown={e => { if(e.key === "Escape") { e.stopPropagation(); close(); } }}>
    <summary ref={trigger}><span>تاریخ حرکت</span><b>{value ? dateLabel(value) : "انتخاب تاریخ"}</b></summary>
    <div className={s.calendarPanel}><div className={s.calendarHeader}><button type="button" aria-label="ماه قبل" onClick={() => move(-1)}>‹</button><strong>{PERSIAN_MONTHS[month.month-1]} {month.year.toLocaleString("fa-IR", { useGrouping:false })}</strong><button type="button" aria-label="ماه بعد" onClick={() => move(1)}>›</button></div>
      <div className={s.dateGrid}>{["ش", "ی", "د", "س", "چ", "پ", "ج"].map((day,i) => <small key={i}>{day}</small>)}{dates.map(date => { const iso=date.toISOString().slice(0,10), p=calendarDate(date,"persian"); return <button key={iso} type="button" disabled={iso < today} aria-label={dateLabel(iso)} aria-pressed={iso === value} data-muted={p.month !== month.month} onClick={() => { onChange(iso); close(); }}>{p.day.toLocaleString("fa-IR")}</button>; })}</div>
      <button type="button" className={s.textButton} onClick={() => { onChange(""); close(); }}>همه تاریخ‌ها</button>
    </div>
  </details>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog=useRef<HTMLDialogElement>(null), heading=useRef<HTMLHeadingElement>(null), id=useId();
  useEffect(() => { const el=dialog.current, trigger=document.activeElement instanceof HTMLElement ? document.activeElement : null, overflow=document.body.style.overflow; el?.showModal(); document.body.style.overflow="hidden"; heading.current?.focus(); return () => { el?.close(); document.body.style.overflow=overflow; trigger?.focus(); }; }, []);
  return <dialog ref={dialog} className={s.dialog} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) { const box=e.currentTarget.getBoundingClientRect(); if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) onClose(); } }}>
    <header className={s.dialogHeader}><div><span className={s.eyebrow}>سفر با اتوبوس</span><h2 ref={heading} tabIndex={-1} id={id}>{title}</h2></div><button type="button" className={s.iconButton} aria-label="بستن پنجره" onClick={onClose}>×</button></header>{children}
  </dialog>;
}

export function Counter({ count, max, onChange }: { count: number; max: number; onChange: (n: number) => void }) {
  return <div className={s.counter}><button type="button" disabled={count >= max} aria-label="افزودن مسافر" onClick={() => onChange(count+1)}>+</button><output aria-live="polite">{count.toLocaleString("fa-IR")} مسافر</output><button type="button" disabled={count <= 1} aria-label="کم‌کردن مسافر" onClick={() => onChange(count-1)}>−</button></div>;
}
