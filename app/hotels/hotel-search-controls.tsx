"use client";
import { PassengerPopover, PassengerCountRow } from "@/components/passenger-popover";
import { usePhoneLayout } from "@/components/use-phone-layout";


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

function SearchField({ id, label, value, kind, open, dialogId, onOpen }: { id?: string; label: string; value: string; kind: "pin" | "calendar" | "guests"; open: boolean; dialogId: string; onOpen: React.MouseEventHandler<HTMLButtonElement> }) {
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

type GuestSelection = Pick<HotelStay, "guests" | "rooms" | "party" | "roomGuests">;

export function HotelGuestPicker({ guests, rooms, party, roomGuests, onChange }: GuestSelection & { onChange: (value: GuestSelection) => void }) {
  const phone = usePhoneLayout();
  const totalGuests = (selection: {adults:number; childAges:number[]}[]) =>
    selection.reduce((sum,room) => sum + room.adults + room.childAges.length, 0);
  const initial = roomGuests || Array.from({length: rooms}, (_, index) => ({
    adults: index === 0 ? Math.max(1, (party?.adults ?? guests) - rooms + 1) : 1,
    childAges: index === 0 ? [...Array.from({length:party?.children || 0}, () => -1), ...Array.from({length:party?.infants || 0}, () => 0)] : [],
  }));
  return <PassengerPopover fixedPanel title="مهمانان و اتاق‌ها" closeLabel="بستن پنجره" confirmLabel="تأیید مهمانان و اتاق‌ها"
    roomControls={{
      subtitle: rows => `${fa(rows.length)} اتاق · ${fa(totalGuests(rows))} مهمان`,
      add: rows => rows.length >= 5 || totalGuests(rows) >= 20 ? null : [...rows,{adults:1,childAges:[]}]
    }}
    value={initial} canConfirm={rows => rows.every(room => room.childAges.every(age => age >= 0))}
    onChange={rows => {
      const ages = rows.flatMap(room => room.childAges);
      const adults = rows.reduce((sum,room) => sum + room.adults, 0);
      onChange({rooms:rows.length, guests:adults+ages.length, roomGuests:rows,
        party:{adults,children:ages.filter(age => age >= 2).length,infants:ages.filter(age => age < 2).length}});
    }}
    trigger={({id,open,toggle}) => <SearchField label="مهمانان و اتاق‌ها" value={`${fa(guests)} مهمان، ${fa(rooms)} اتاق`} kind="guests" open={open} dialogId={id} onOpen={toggle}/>}>
    {(rows,setRows) => {
      const total = totalGuests(rows);
      const removeAge = (ages:number[], infant:boolean) => {
        const index = ages.reduce((last, age, index) => (infant ? age >= 0 && age < 2 : age === -1 || age >= 2) ? index : last, -1);
        return ages.filter((_,i) => i !== index);
      };
      const update = (index:number, next:typeof rows[number]) => setRows(rows.map((room,i) => i === index ? next : room));
      return <div className={s.roomGuests}>{rows.map((room,index) => <section key={index}>
        <header><h3 tabIndex={phone ? -1 : undefined}>اتاق {fa(index+1)}</h3>{(index > 0 || phone && rows.length > 1) && <button type="button" onClick={() => setRows(rows.filter((_,i) => i !== index))} aria-label={`حذف اتاق ${index+1}`}>حذف اتاق</button>}</header>
        <PassengerCountRow label="بزرگسال" age="۱۲ سال و بیشتر" count={room.adults} canIncrease={total<20} canDecrease={room.adults>1}
          increaseLabel={`افزایش بزرگسال اتاق ${index+1}`} decreaseLabel={`کاهش بزرگسال اتاق ${index+1}`} onStep={step => update(index,{...room,adults:room.adults+step})}/>
        <PassengerCountRow label="کودک" age="۲ تا ۱۱ سال" count={room.childAges.filter(age => age === -1 || age >= 2).length} canIncrease={total<20} canDecrease={room.childAges.some(age => age === -1 || age >= 2)}
          increaseLabel={`افزایش کودک اتاق ${index+1}`} decreaseLabel={`کاهش کودک اتاق ${index+1}`} onStep={step => update(index,{...room,childAges:step>0?[...room.childAges,-1]:removeAge(room.childAges,false)})}/>
        <PassengerCountRow label="نوزاد" age="زیر ۲ سال" count={room.childAges.filter(age => age >= 0 && age < 2).length} canIncrease={total<20} canDecrease={room.childAges.some(age => age >= 0 && age < 2)}
          increaseLabel={`افزایش نوزاد اتاق ${index+1}`} decreaseLabel={`کاهش نوزاد اتاق ${index+1}`} onStep={step => update(index,{...room,childAges:step>0?[...room.childAges,0]:removeAge(room.childAges,true)})}/>
        <div className={s.childAges}>{room.childAges.map((age,child) => (age < 2 && age >= 0) ? null : <label key={child}>سن کودک {fa(child+1)} در زمان ورود
          <select value={age} onChange={event => update(index,{...room,childAges:room.childAges.map((value,i) => i===child?Number(event.target.value):value)})}>
            <option value={-1}>انتخاب سن</option>{Array.from({length:10},(_,index) => <option key={index+2} value={index+2}>{fa(index+2)} سال</option>)}
          </select></label>)}</div>
      </section>)}
      {!phone && <button type="button" className={s.addRoom} disabled={rows.length>=5 || total>=20} onClick={() => setRows([...rows,{adults:1,childAges:[]}])}>+ افزودن اتاق</button>}
      {rows.some(room => room.childAges.includes(-1)) && <p role="status">سن هر کودک را انتخاب کنید.</p>}
      </div>;
    }}
  </PassengerPopover>;
}
