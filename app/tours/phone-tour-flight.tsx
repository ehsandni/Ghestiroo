"use client";
import { displayValue } from "@/lib/display-value";

import { useId, useState } from "react";
import type { DatedConfiguration } from "@/lib/dated-tour";
import { media, persianDate } from "./tour-model";
import { TourSymbol } from "./tour-symbol";
import s from "./phone-tour.module.css";

type Departure = DatedConfiguration["departures"][number];

export function PhoneTourFlight({departure}: {departure:Departure}) {
  const flight = departure.transport;
  if (!flight) return null;
  const air = ["flight","mixed"].includes(flight.transport);
  return <section id="tour-flight" className={s.air} aria-label="اطلاعات رفت‌وبرگشت تور" data-program>
    <h2>{air ? "اطلاعات پرواز" : "اطلاعات رفت‌وبرگشت"}</h2>
    <div className={s.ticket}>{[false,true].map(back=>
      <Leg key={departure.id+String(back)} flight={flight} back={back} air={air} date={back ? departure.return_date : departure.date}/>
    )}</div>
  </section>;
}

function Leg({flight,back,air,date}: {flight:NonNullable<Departure["transport"]>;back:boolean;air:boolean;date:string}) {
  const [open,setOpen]=useState(false);
  const id=useId();
  const carrier = displayValue(back ? flight.return_carrier : flight.carrier);
  const logo = media(back ? flight.return_carrier_image : flight.carrier_image);
  const origin = displayValue(back ? flight.destination : flight.origin);
  const destination = displayValue(back ? flight.origin : flight.destination);
  const start = displayValue(back ? flight.return_time : flight.outbound_time);
  const end = displayValue(back ? flight.return_arrival_time : flight.outbound_arrival_time);
  const label = air ? "پرواز" : "سرویس";
  const direction = back ? "برگشت" : "رفت";
  const fields = [
    ["تاریخ " + label,persianDate(date)],["نوع بلیط",label+" "+direction],
    [air ? "کلاس پروازی" : "کلاس سفر", flight.travel_class],
    ["شماره " + label,back ? flight.return_number : flight.outbound_number],
    ["بار مجاز",flight.luggage ? flight.luggage.toLocaleString("fa-IR")+" کیلوگرم" : ""],
    [air ? "فرودگاه مبدأ" : "پایانه مبدأ",back ? flight.destination_airport : flight.origin_airport],
    [air ? "فرودگاه مقصد" : "پایانه مقصد",back ? flight.origin_airport : flight.destination_airport],
  ].filter(([,value])=>displayValue(value));
  return <article className={s.leg} aria-label={"اطلاعات "+direction}>
    <header>
      {logo ? <img src={logo} alt="" width="34" height="34"/> : <TourSymbol name={air?"plane":"map"} size={24}/>}
      <div data-leg>{carrier}<small>{label} {direction}</small></div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>جزئیات {label}<TourSymbol name="down" size={14}/></button>
    </header>
    <div className={s.times} data-leg>
      <div>{start ? <><bdi>{start}</bdi>{origin}</> : <bdi>{origin}</bdi>}</div>
      <div className={s.track}>{persianDate(date)}</div>
      <div>{end ? <><bdi>{end}</bdi>{destination}</> : <bdi>{destination}</bdi>}</div>
    </div>
    <dl id={id} hidden={!open}>{fields.map(([name,value])=><div key={name}><dt>{name}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
  </article>;
}
