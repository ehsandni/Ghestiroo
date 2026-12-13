"use client";
import { fareLabels, partySchema, type FareGroup, type Party, type DatedConfiguration } from "@/lib/dated-tour";
import { FarePrice } from "./tour-fare-price";
import s from "./dated-tour.module.css";

export function TourPartySelector({ hotel, party, onChange, disabled }: { hotel: DatedConfiguration["hotels"][number]; party: Party; onChange: (party: Party) => void; disabled: boolean }) {
  const total = Object.values(party).reduce((a,b) => a+b,0);
  return <fieldset className={s.party} disabled={disabled}><legend>{hotel.stays?"تعداد مسافران پکیج ترکیبی":"تعداد مسافران این اتاق"}</legend><p>بزرگسال: ۱۲ سال به بالا · کودک: ۲ تا زیر ۱۲ سال · نوزاد: زیر ۲ سال در تاریخ حرکت</p><div className={s.partyGrid}>{(Object.keys(fareLabels) as FareGroup[]).filter(group => group !== "extra" || hotel.categories.some(c => c.group === group)).map(group => {
    const rate = hotel.categories.find(c => c.group === group);
    const update = (delta: number) => { const next = {...party, [group]: party[group]+delta}; if (partySchema.safeParse(next).success) onChange(next); };
    const canReduce = partySchema.safeParse({...party, [group]: party[group]-1}).success;
    return <div className={s.partyItem} key={group} data-unavailable={!rate}><div className={s.partyPrice}><strong>{fareLabels[group]}</strong>{rate ? <FarePrice components={rate.components}/> : <span>نرخ اعلام نشده؛ قابل انتخاب نیست</span>}</div><div className={s.stepper} role="group" aria-label={`تعداد ${fareLabels[group]}`}><button type="button" aria-label={`افزایش ${fareLabels[group]}`} disabled={!rate || total >= 9 || !partySchema.safeParse({...party,[group]:party[group]+1}).success} onClick={()=>update(1)}>+</button><output aria-live="polite" aria-label={`تعداد ${fareLabels[group]}`}>{party[group].toLocaleString("fa-IR")}</output><button type="button" aria-label={`کاهش ${fareLabels[group]}`} disabled={!rate || !canReduce} onClick={()=>update(-1)}>−</button></div></div>;
  })}</div><p>جمع: {total.toLocaleString("fa-IR")} مسافر · حداکثر ۹ نفر و حداقل یک بزرگسال. نرخ‌ها برای هر نفر است.</p></fieldset>;
}
