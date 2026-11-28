"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { RailDialog, RailIcon, TravelDatePicker } from "@/app/trains/train-controls";
import rail from "@/app/trains/trains.module.css";
import { MAX_PASSENGERS, normalize } from "@/app/buses/model";
import s from "./buses.module.css";

export function BusIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="4" y="3" width="16" height="17" rx="4"/><path d="M4 12h16M8 3v9m8-9v9M7 20v2m10-2v2M2 7v5m20-5v5"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/></svg>; }
export function PlacePicker({ label, value, options, onChange }: { label: string; value: string; options: { id: string; label: string; hint: string }[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false), [term, setTerm] = useState("");
  const current = options.find(option => option.id === value);
  const matches = options.filter(option => normalize(option.label + " " + option.hint).includes(normalize(term)));
  return <>
    <button type="button" className={s.fieldButton} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${current?.label || "انتخاب شهر یا پایانه"}`} onClick={() => { setTerm(""); setOpen(true); }}>
      <span><RailIcon kind="pin"/>{label}</span><strong>{current?.label || "انتخاب شهر"}</strong><small>{current?.hint || "شهر و پایانه"}</small>
    </button>
    {open && <RailDialog title={`انتخاب ${label}`} onClose={() => setOpen(false)}>
      <label className={rail.inputLabel}>جست‌وجوی شهر یا پایانه<input autoFocus value={term} placeholder="نام شهر یا پایانه" onChange={e => setTerm(e.target.value)} onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); e.currentTarget.closest("dialog")?.querySelector<HTMLButtonElement>("[data-place]")?.focus(); } }}/></label>
        <div className={rail.stationList}>{matches.map((option, index) => <button type="button" data-place key={option.id} aria-pressed={value === option.id} onClick={() => { onChange(option.id); setOpen(false); }} onKeyDown={e => {
          if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); const buttons=e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button"); buttons?.[(index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length]?.focus(); }
        }}><BusIcon/><span><strong>{option.label}</strong><small>{option.hint}</small></span><span aria-hidden="true">←</span></button>)}{!matches.length && <p role="status" className={rail.note}>شهر یا پایانه‌ای برای این مسیر پیدا نشد.</p>}</div>
        {value && <button type="button" className={rail.textButton} onClick={() => { onChange(""); setOpen(false); }}>پاک کردن انتخاب</button>}
    </RailDialog>}
  </>;
}

export function TravelDate({ label = "تاریخ رفت", value, today, onChange }: { label?: string; value: string; today: string; onChange: (s: string) => void }) {
  return <TravelDatePicker label={label} value={value} min={today} onChange={onChange}/>;
}

export function BusPassengerPicker({ count, onChange }: { count: number; onChange: (value: number) => void }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(count);
  return <>
    <button type="button" className={s.fieldButton} aria-haspopup="dialog" aria-expanded={open} aria-label={`تعداد مسافران: ${count.toLocaleString("fa-IR")} نفر`} onClick={() => { setDraft(count); setOpen(true); }}>
      <span><RailIcon kind="people"/>تعداد مسافر</span><strong>{count.toLocaleString("fa-IR")} مسافر</strong><small>حداکثر ۲۰ مسافر</small>
    </button>
    {open && <RailDialog title="تعداد مسافران" onClose={() => setOpen(false)}>
      <div className={rail.counterRow}><div><strong>مسافران اتوبوس</strong><small>حداکثر ۲۰ نفر در هر درخواست</small></div><Counter count={draft} max={MAX_PASSENGERS} onChange={setDraft}/></div>
      <button type="button" className={rail.primary} onClick={() => { onChange(draft); setOpen(false); }}>تأیید مسافران</button>
    </RailDialog>}
  </>;
}

export function Dialog({ title, onClose, children, compact = false }: { compact?: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const dialog=useRef<HTMLDialogElement>(null), heading=useRef<HTMLHeadingElement>(null), id=useId();
  useEffect(() => { const el=dialog.current, trigger=document.activeElement instanceof HTMLElement ? document.activeElement : null, overflow=document.body.style.overflow; el?.showModal(); document.body.style.overflow="hidden"; if(compact)el?.querySelector<HTMLInputElement>("input")?.focus();else heading.current?.focus(); return () => { el?.close(); document.body.style.overflow=overflow; trigger?.focus(); }; }, [compact]);
  return <dialog ref={dialog} className={`${s.dialog} ${compact ? s.compactDialog : ""}`} aria-labelledby={id} onKeyDown={event => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
  }} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) { const box=e.currentTarget.getBoundingClientRect(); if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) onClose(); } }}>
    <header className={s.dialogHeader}><div><span className={s.eyebrow}>سفر با اتوبوس</span><h2 ref={heading} tabIndex={-1} id={id}>{title}</h2></div><button type="button" className={s.iconButton} aria-label="بستن پنجره" onClick={onClose}>×</button></header>{children}
  </dialog>;
}

export function Counter({ count, max, onChange }: { count: number; max: number; onChange: (n: number) => void }) {
  return <div className={s.counter}><button type="button" disabled={count >= Math.min(max, MAX_PASSENGERS)} aria-label="افزودن مسافر" onClick={() => onChange(Math.min(count+1, max, MAX_PASSENGERS))}>+</button><output aria-live="polite">{count.toLocaleString("fa-IR")} مسافر</output><button type="button" disabled={count <= 1} aria-label="کم‌کردن مسافر" onClick={() => onChange(Math.max(1,count-1))}>−</button></div>;
}
