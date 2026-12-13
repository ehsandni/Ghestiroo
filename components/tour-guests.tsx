"use client";

import { useEffect,useState } from "react";
import { useSearchParams } from "next/navigation";
import { encodeTourRooms, readTourRooms, tourGuests, type TourRoom } from "@/lib/tour-search-rooms";
import { PassengerPopover, PassengerCountRow } from "./passenger-popover";
import { usePhoneLayout } from "./use-phone-layout";
import s from "./tour-guests.module.css";

const fa = (n: number) => n.toLocaleString("fa-IR");
const roomNames = ["اول","دوم","سوم","چهارم","پنجم","ششم","هفتم","هشتم","نهم"];
const summary = (rows: TourRoom[]) => `${fa(rows.length)} اتاق · ${fa(tourGuests(rows).total)} مسافر`;

export function TourGuests({value, onChange, resultsMode = false}: {
  value: number; onChange: (count: number) => void; resultsMode?: boolean;
}) {
  const [enhanced,setEnhanced]=useState(false);
  useEffect(()=>setEnhanced(true),[]);
  const query = useSearchParams();
  const phone = usePhoneLayout();
  const [confirmed, setRooms] = useState<TourRoom[] | null>(null);
  const [restored] = useState<TourRoom[]>(() => {
    const saved = readTourRooms(query.get("tour_rooms"), value);
    if (saved) return saved;
    let ages: number[] = [];
    try {
      const input = JSON.parse(query.get("child_ages") || "[]");
      if (Array.isArray(input) && input.every(age => Number.isInteger(age) && age >= 2 && age <= 11)) ages = input;
    } catch { /* Older searches may only have a passenger count. */ }
    const infants = Math.max(0, Math.min(8, Math.floor(Number(query.get("infants")) || 0)));
    return ages.length + infants < value ? [{adults: value-ages.length-infants, ages, infants}] : [{adults: value, ages: [], infants: 0}];
  });
  // Result URLs omit travelers=1. Editing must retain the count used for availability.
  const fresh = !resultsMode && !query.has("travelers") && !query.has("tour_rooms") && value === 1;
  const rooms = confirmed ?? (phone && fresh ? [{adults:2, ages:[], infants:0}] : restored);
  const party = tourGuests(rooms);
  if(!enhanced) return <label className={s.trigger}>تعداد مسافر<select aria-label="تعداد مسافر" name="travelers" value={value} onChange={event=>onChange(Number(event.target.value))}>{Array.from({length:9},(_,i)=><option key={i+1} value={i+1}>{fa(i+1)} نفر</option>)}</select></label>;
  return <>
    <input type="hidden" name="travelers" value={party.total}/>
    <input type="hidden" name="child_ages" value={JSON.stringify(party.ages)}/>
    <input type="hidden" name="children_under_six" value={party.ages.filter(age => age < 6).length}/>
    <input type="hidden" name="children_six_to_eleven" value={party.ages.filter(age => age >= 6).length}/>
    <input type="hidden" name="infants" value={party.infants}/>
    {phone && <input type="hidden" name="tour_rooms" value={encodeTourRooms(rooms)}/>}
    <PassengerPopover fixedPanel value={rooms} title={phone ? "اتاق‌ها و مسافران" : "مسافران تور"}
      roomControls={{subtitle:summary, add: draft => {
        const free = 9 - tourGuests(draft).total;
        return free > 0 ? [...draft,{adults: Math.min(free,2),ages:[],infants:0}] : null;
      }}}
      canConfirm={draft => tourGuests(draft).ages.every(age => age >= 2)}
      onChange={next => {setRooms(next); onChange(tourGuests(next).total);}}
      trigger={({id,open,toggle}) => <button className={s.trigger} type="button" aria-label={phone ? `اتاق‌ها و مسافران: ${summary(rooms)}` : `تعداد مسافر: ${fa(party.total)} نفر`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={toggle}>
        <span className="desktop-only">تعداد مسافر · {fa(party.total)} نفر⌄</span>
        <span className="phone-only">{summary(rooms)}</span>
      </button>}>
      {(draft,setDraft) => {
        const {total,ages,adults,infants} = tourGuests(draft);
        const visible = phone ? draft : [{adults,ages,infants}];
        const change = (index: number, room: TourRoom) => setDraft(visible.map((row,i) => i === index ? room : row));
        return <div className={s.body}>
          {visible.map((room,i) => <section key={i} className={s.room} aria-label={phone ? `اتاق ${fa(i+1)}` : undefined}>
            {phone && <header><h3 tabIndex={-1}>اتاق {roomNames[i]}</h3>
              {draft.length > 1 && <button type="button" aria-label={`حذف اتاق ${roomNames[i]}`} onClick={() => setDraft(draft.filter((_,idx) => i !== idx))}>حذف اتاق</button>}
            </header>}
            <PassengerCountRow label="بزرگسال" age="۱۲ سال و بیشتر" count={room.adults}
              canIncrease={total < 9 && (!phone || room.adults < 5)} canDecrease={room.adults > 1}
              onStep={step => change(i,{...room,adults: room.adults+step})}/>
            <PassengerCountRow label="کودک" age="۲ تا ۱۱ سال" count={room.ages.length}
              canIncrease={total < 9 && (!phone || room.ages.length < 3)} canDecrease={room.ages.length > 0}
              onStep={step => change(i,{...room,ages: step > 0 ? [...room.ages,-1] : room.ages.slice(0,-1)})}/>
            <PassengerCountRow label="نوزاد" age="زیر ۲ سال" count={room.infants}
              canIncrease={total < 9} canDecrease={room.infants > 0}
              onStep={step => change(i,{...room,infants: room.infants+step})}/>
            <div className={s.ages}>{room.ages.map((age,index) => <label key={index}>سن کودک {fa(index+1)} در زمان سفر
              <select value={age} onChange={event => change(i,{...room,ages:room.ages.map((current,j) => j === index ? Number(event.target.value) : current)})}>
                <option value={-1}>انتخاب سن</option>
                {Array.from({length:10},(_,j) => <option key={j} value={j+2}>{fa(j+2)} سال</option>)}
              </select></label>)}</div>
            {room.ages.includes(-1) && <p role="status">سن همهٔ کودکان را انتخاب کنید.</p>}
          </section>)}
          {phone && total >= 9 && <p role="status">حداکثر ۹ مسافر می‌توانید انتخاب کنید.</p>}
        </div>;
      }}
    </PassengerPopover>
  </>;
}
