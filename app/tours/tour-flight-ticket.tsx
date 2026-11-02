"use client";

import type { ReactNode } from "react";
import type { DatedConfiguration } from "@/lib/dated-tour";
import { media, persianDate } from "./tour-model";
import { TourPhoto } from "./tour-interactions";
import s from "./tour-flight-ticket.module.css";

type Departure = DatedConfiguration["departures"][number];
type IconName = "plane" | "bed" | "calendar" | "clock" | "route";
function Icon({name}:{name:IconName}) {
  const paths: Record<IconName, ReactNode> = {
    plane: <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5L21 16Z"/>,
    bed: <><path d="M3 18v3m18-3v3M3 10v8h18v-8M3 14h18M5 10V5h14v5"/><path d="M7 10V8h4v2m2 0V8h4v2"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    route: <><circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h9a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h9"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function TourFlightTicket({departure}:{departure:Departure}) {
  const flight=departure.transport;
  const isFlight=!flight||["flight","mixed"].includes(flight.transport);
  const nights=Math.round((Date.parse(departure.return_date)-Date.parse(departure.date))/86_400_000);
  const carriers=[...new Set([flight?.carrier,flight?.return_carrier].filter(Boolean))];
  return <section className={s.ticket} aria-label="اطلاعات رفت‌وبرگشت تور">
    <header className={s.heading}>
      <div className={s.title}><span className={s.titleIcon}><Icon name={isFlight?"plane":"route"}/></span><div><h3>{isFlight?"اطلاعات پرواز":"اطلاعات رفت‌وبرگشت"}</h3><p>رفت‌وبرگشت تعیین‌شده برای این نوبت تور</p></div></div>
      {nights>0&&<span className={s.duration}><Icon name="bed"/><span>مدت سفر: <b>{nights.toLocaleString("fa-IR")} شب</b></span></span>}
    </header>
    <div className={s.airlineHeading}><strong>{carriers.join(" / ")||"اطلاعات شرکت در حال تکمیل"}</strong>{flight?.travel_class&&<span className={s.classBadge}>{flight.travel_class}</span>}</div>
    <div className={s.legs}>{[false,true].map(back=>{
      const carrier=(back?flight?.return_carrier:flight?.carrier)||"اطلاعات شرکت در حال تکمیل";
      const logo=(back?flight?.return_carrier_image:flight?.carrier_image)||"";
      const time=(back?flight?.return_time:flight?.outbound_time)||"";
      const arrival=back?flight?.return_arrival_time:flight?.outbound_arrival_time;
      const number=back?flight?.return_number:flight?.outbound_number;
      return <article className={s.leg} data-return={back} key={String(back)} aria-label={back?"اطلاعات برگشت":"اطلاعات رفت"}>
        <div className={s.legHeading}><span className={s.legBadge}><Icon name={isFlight?"plane":"route"}/>{back?"برگشت":"رفت"}</span>{number&&<small>شماره {isFlight?"پرواز":"سرویس"}: <bdi>{number}</bdi></small>}</div>
        <div className={s.route}>
          <div className={s.place}><small>مبدأ</small><strong>{(back?flight?.destination:flight?.origin)||"در حال تکمیل"}</strong><bdi>{(back?flight?.destination_airport:flight?.origin_airport)||""}</bdi></div>
          <div className={s.carrier}>{logo?<div className={s.logo}><TourPhoto src={media(logo)} alt={`نشان ${carrier}`}/></div>:<span className={s.logoPlaceholder}><Icon name={isFlight?"plane":"route"}/></span>}<strong>{carrier}</strong></div>
          <div className={s.place}><small>مقصد</small><strong>{(back?flight?.origin:flight?.destination)||"در حال تکمیل"}</strong><bdi>{(back?flight?.origin_airport:flight?.destination_airport)||""}</bdi></div>
          <div className={s.track} aria-hidden="true"><i/><span><Icon name={isFlight?"plane":"route"}/></span><i/></div>
        </div>
        <footer className={s.schedule}><span><Icon name="calendar"/><b>{persianDate(back?departure.return_date:departure.date)}</b></span><span><Icon name="clock"/><bdi>{time||"ساعت اعلام نشده"}{arrival&&` ← ${arrival}`}</bdi></span></footer>
      </article>;
    })}</div>
    {!!flight?.luggage&&<p className={s.luggage}>بار مجاز: {flight.luggage.toLocaleString("fa-IR")} کیلوگرم</p>}
  </section>;
}
