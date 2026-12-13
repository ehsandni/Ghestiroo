"use client";
import { fareLabels, partySchema, type FareGroup, type Party, type DatedConfiguration } from "@/lib/dated-tour";
import { FarePrice } from "./tour-fare-price";
import s from "./dated-tour.module.css";

const countWords = ["صفر", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"];

export function TourPartySelector({ hotel, party, onChange, disabled }: { hotel: DatedConfiguration["hotels"][number]; party: Party; onChange: (party: Party) => void; disabled: boolean }) {
  const total = Object.values(party).reduce((a,b) => a+b,0);
  const needsAdult = party.double + party.single + party.extra === 0;
  return <fieldset className={s.party} disabled={disabled}><legend>{hotel.stays?"تعداد مسافران پکیج ترکیبی":"تعداد مسافران این اتاق"} · <span aria-live="polite">{countWords[total]} نفر</span></legend><p>بزرگسال: ۱۵ سال به بالا · کودک: ۲ تا زیر ۱۵ سال · نوزاد: زیر ۲ سال در تاریخ حرکت</p><div className={s.partyGrid}>{(Object.keys(fareLabels) as FareGroup[]).filter(group => group !== "extra" || hotel.categories.some(c => c.group === group)).map(group => {
    const step = group === "double" ? 2 : 1;
    const rate = hotel.categories.find(c => c.group === group);
    const update = (delta: number) => { const next = {...party, [group]: party[group]+delta}; if (partySchema.safeParse(next).success || (needsAdult && delta < 0 && next[group] >= 0)) onChange(next); };
    const canReduce = (needsAdult && party[group] >= step) || partySchema.safeParse({...party, [group]: party[group]-step}).success;
    return <div className={s.partyItem} key={group} data-unavailable={!rate}><div className={s.partyPrice}><strong>{fareLabels[group]}</strong>{rate ? <FarePrice components={rate.components}/> : <span>نرخ اعلام نشده؛ قابل انتخاب نیست</span>}</div><div className={s.stepper} role="group" aria-label={`تعداد ${fareLabels[group]}`}><button type="button" aria-label={`افزایش ${fareLabels[group]}`} disabled={!rate || total >= 9 || !partySchema.safeParse({...party,[group]:party[group]+step}).success} onClick={()=>update(step)}>+</button><output aria-live="polite" aria-label={`تعداد ${fareLabels[group]}`}>{party[group].toLocaleString("fa-IR")}</output><button type="button" aria-label={`کاهش ${fareLabels[group]}`} disabled={!rate || !canReduce} onClick={()=>update(-step)}>−</button></div></div>;
  })}</div><p>حداکثر ۹ نفر و حداقل یک بزرگسال. نرخ‌ها برای هر نفر است.</p></fieldset>;
}
