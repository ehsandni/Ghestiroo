import { roomDescription, tourGuests, type TourRoom } from "@/lib/tour-search-rooms";
import s from "./hotel-packages.module.css";

export function RequestedTourRooms({rooms, selected}: {rooms: TourRoom[] | null; selected: number}) {
  if (!rooms) return null;
  const {total} = tourGuests(rooms);
  return <section className={`phone-only ${s.requestedRooms}`} aria-label="ترکیب درخواستی مسافران">
    <strong>درخواست اولیهٔ اقامت</strong>
    {rooms.map((room,i) => <p key={i}>اتاق {(i+1).toLocaleString("fa-IR")} · {roomDescription(room)}</p>)}
    {selected === total ? <small>اتاق و نرخ هر مسافر را با گزینه‌های این هتل تطبیق دهید.</small>
      : <small role="alert">در جست‌وجو {total.toLocaleString("fa-IR")} نفر انتخاب کرده‌اید. تعداد فعلی {selected.toLocaleString("fa-IR")} نفر است. ترکیب مسافران را بررسی کنید.</small>}
  </section>;
}
