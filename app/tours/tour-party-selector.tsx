"use client";
import { fareLabels, partySchema, type FareGroup, type Party, type DatedConfiguration } from "@/lib/dated-tour";
import { FarePrice } from "./tour-fare-price";
import s from "./dated-tour.module.css";

const ageLabel = (group: FareGroup) => group==="child_bed" ? " (۶ تا ۱۲ سال)" : group==="child_no_bed" ? " (۲ تا ۶ سال)" : group==="infant" ? " (زیر ۲ سال)" : "";

const countWords = ["صفر", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"];

export function TourPartySelector({ hotel, party, onChange, disabled, inline = false }: { inline?: boolean; hotel: DatedConfiguration["hotels"][number]; party: Party; onChange: (party: Party) => void; disabled: boolean }) {
  const total = Object.values(party).reduce((a,b) => a+b,0);
  const needsAdult = party.double + party.single + party.extra === 0;
  if (inline) {
    const labels = {...fareLabels, double:"اتاق دوتخته", single:"اتاق یک‌تخته", extra:"تخت اضافه"};
    return <fieldset className={s.party} disabled={disabled} aria-label="انتخاب مسافر">
      <div className={s.partyGrid}>
        {(Object.keys(labels) as FareGroup[]).map(group=>{
          const rate = hotel.categories.find(item=>item.group===group);
          if (!rate && group==="extra") return null;
          const step = group==="double" ? 2 : 1;
          const plus = {...party,[group]:party[group]+step};
          const minus = {...party,[group]:party[group]-step};
          const name = group==="double" ? "یک اتاق دوتخته" : labels[group];
          return <div key={group} className={s.partyItem}>
            <div className={s.partyPrice}><strong>{labels[group]}{ageLabel(group)}</strong>{rate ? <FarePrice components={rate.components}/> : <span>به‌دلیل نبود نرخ، قابل انتخاب نیست</span>}</div>
            <div className={s.stepper} role="group" aria-label={labels[group]}>
              <button type="button" aria-label={"افزودن "+name} disabled={!rate || !partySchema.safeParse(plus).success} onClick={()=>onChange(plus)}>+</button>
              <output aria-live="polite" aria-label={"تعداد مسافران "+labels[group]}>{party[group].toLocaleString("fa-IR")}</output>
              <button type="button" aria-label={"کم کردن "+name} disabled={!rate || party[group]<step || (total!==step && !partySchema.safeParse(minus).success)} onClick={()=>onChange(minus)}>−</button>
            </div>
          </div>;
        })}
      </div>
      {total>0 && <p>حداکثر ۹ نفر با حداقل یک بزرگسال. کودک با تخت ۶ تا ۱۲ سال، کودک بدون تخت ۲ تا ۶ سال و نوزاد زیر ۲ سال در تاریخ حرکت.</p>}
    </fieldset>;
  }
  return <fieldset className={s.party} disabled={disabled}><legend>{hotel.stays?"تعداد مسافران پکیج ترکیبی":"تعداد مسافران این اتاق"} · <span aria-live="polite">{countWords[total]} نفر</span></legend><p>سن در تاریخ حرکت: کودک با تخت ۶ تا ۱۲ سال · کودک بدون تخت ۲ تا ۶ سال · نوزاد زیر ۲ سال</p><div className={s.partyGrid}>{(Object.keys(fareLabels) as FareGroup[]).filter(group => group !== "extra" || hotel.categories.some(c => c.group === group)).map(group => {
    const step = group === "double" ? 2 : 1;
    const rate = hotel.categories.find(c => c.group === group);
    const update = (delta: number) => { const next = {...party, [group]: party[group]+delta}; if (partySchema.safeParse(next).success || (needsAdult && delta < 0 && next[group] >= 0)) onChange(next); };
    const canReduce = (needsAdult && party[group] >= step) || partySchema.safeParse({...party, [group]: party[group]-step}).success;
    return <div className={s.partyItem} key={group} data-unavailable={!rate}><div className={s.partyPrice}><strong>{fareLabels[group]}{ageLabel(group)}</strong>{rate ? <FarePrice components={rate.components}/> : <span>نرخ اعلام نشده؛ قابل انتخاب نیست</span>}</div><div className={s.stepper} role="group" aria-label={`تعداد ${fareLabels[group]}`}><button type="button" aria-label={`افزایش ${fareLabels[group]}`} disabled={!rate || total >= 9 || !partySchema.safeParse({...party,[group]:party[group]+step}).success} onClick={()=>update(step)}>+</button><output aria-live="polite" aria-label={`تعداد ${fareLabels[group]}`}>{party[group].toLocaleString("fa-IR")}</output><button type="button" aria-label={`کاهش ${fareLabels[group]}`} disabled={!rate || !canReduce} onClick={()=>update(-step)}>−</button></div></div>;
  })}</div><p>حداکثر ۹ نفر و حداقل یک بزرگسال. نرخ‌ها برای هر نفر است.</p></fieldset>;
}
