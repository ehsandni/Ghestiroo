"use client";
import Link from "next/link";
import { useId } from "react";
import { recordPath } from "@/lib/readable-record-path";
import { normalizePlace } from "@/lib/travel-discovery";
import { fa, hotelQuery, type Hotel, type HotelFilters, type HotelStay } from "./hotel-model";
import { HotelIcon, HotelImage } from "./hotel-ui";
import s from "./phone-hotel-results.module.css";

export function PhoneHotelResults({ hotels, filters, stay, byCountry=false }: { byCountry?: boolean; hotels: Hotel[]; filters: HotelFilters; stay: HotelStay }) {
  const id = useId();
  if(byCountry) {
    const countries=[...new Set(hotels.map(h=>h.country || (h.scope==="domestic"?"ایران":"سایر کشورها")))].sort((a,b)=>a.localeCompare(b,"fa"));
    return <div className={s.groups}>{countries.map(country=>{
      const items=hotels.filter(h=>(h.country || (h.scope==="domestic"?"ایران":"سایر کشورها"))===country);
      return <section key={country} aria-label={"هتل‌های "+country}><header className={s.countryHeading}><h2>{country}</h2><span>{fa(items.length)} هتل</span></header>
        <PhoneHotelResults hotels={items} filters={filters} stay={stay}/>
      </section>;
    })}</div>;
  }
  const groups = new Map<string, {name:string;items:Hotel[]}>();
  for (const hotel of hotels) {
    const name=hotel.city || hotel.province || hotel.country || "سایر هتل‌ها";
    const key=normalizePlace(name);
    if (!groups.has(key)) groups.set(key,{name,items:[]});
    groups.get(key)!.items.push(hotel);
  }
  return <div className={s.groups}>{[...groups.values()].map(({name,items},index) => <section key={name} className={s.city} aria-labelledby={id+index}>
    <header><h2 id={id+index}><HotelIcon kind="pin" />{name}</h2><span>{fa(items.length)} هتل</span></header>
    <div className={s.rail} role="region" aria-label={"هتل‌های "+name} tabIndex={0}>
      {items.map(hotel => <article key={hotel.id} className={s.card} aria-label={hotel.title}>
        <HotelImage id={hotel.image} alt={hotel.alt || hotel.title} className={s.image}/>
        <div className={s.content}>
          {hotel.stars > 0 && <span className={s.stars} role="img" aria-label={fa(hotel.stars)+" ستاره"}><span aria-hidden="true">{"★".repeat(Math.min(5,hotel.stars))}</span></span>}
          <h3 dir="auto">{hotel.title || hotel.latin_title}</h3>
          <Link href={recordPath("hotels",hotel.id,hotel.title,hotel.latin_title)+"?"+hotelQuery(filters,stay)} aria-label={"مشاهده "+hotel.title}>مشاهده هتل <span aria-hidden="true">←</span></Link>
        </div>
      </article>)}
    </div>
  </section>)}</div>;
}
