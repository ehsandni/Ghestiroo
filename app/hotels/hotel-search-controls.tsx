"use client";

import { TravelDropdown } from "@/components/travel-search-fields";
import { TravelDateField } from "@/components/travel-date-field";

import { useEffect, useId, useRef, useState, type ReactNode, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { DAY_MS } from "@/app/account/birth-date-calendar";
import { fa, type HotelStay } from "./hotel-model";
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
export function HotelDestinationPicker({ value, regions, cities, onChange }: { value: string; regions: Destination[]; cities: Destination[]; onChange: (value: string) => void }) {
  const options = [...regions.map(option => ({ ...option, group: option.value.startsWith("country:") ? "کشورها" : "استان‌ها" })), ...cities.map(option => ({ ...option, group: "شهرها" }))];
  return <div className={styles.searchControl}><TravelDropdown label="مقصد اقامت" value={value} clearLabel="همه مقصدها" onChange={onChange}
    choices={options.map(({ value, name, count, group }) => ({ value, label: name, detail: `${fa(count)} هتل`, group }))} /></div>;
}

export function HotelDatePicker(props: ComponentProps<typeof TravelDateField>) {
  return <div className={styles.searchControl}><TravelDateField {...props} /></div>;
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
