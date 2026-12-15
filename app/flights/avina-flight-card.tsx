"use client";

import { CompanyLogo } from "@/components/company-logo";
import { flightDate, type AvinaFlightLeg } from "@/lib/flights";
import { FlightIcon } from "./flight-browser";
import styles from "./flights.module.css";

export function AvinaLeg({ leg, returning = false }: { leg: AvinaFlightLeg; returning?: boolean }) {
  return <section className={styles.leg}>
    <div className={styles.legHeading}>
      <span>{returning ? "پرواز برگشت" : "پرواز رفت"}</span>
      <time dateTime={leg.date}>{flightDate(leg.date)}</time>
    </div>
    <div className={styles.route}>
      <div>
        <strong dir="ltr">{leg.time}</strong><span>{leg.origin}</span>
        {leg.originCode && <small dir="ltr">{leg.originCode}</small>}
        {leg.originAirport && <small>{leg.originAirport}</small>}
      </div>
      <div className={styles.routePath}>
        <small>{leg.duration.toLocaleString("fa-IR")} دقیقه</small>
        <span aria-hidden="true"><i /><FlightIcon /><i /></span>
      </div>
      <div>
        <strong dir="ltr">{leg.arrival}</strong><span>{leg.destination}</span>
        {leg.destinationCode && <small dir="ltr">{leg.destinationCode}</small>}
        {leg.destinationAirport && <small>{leg.destinationAirport}</small>}
        {leg.arrivalDate !== leg.date && <small>{flightDate(leg.arrivalDate)}</small>}
      </div>
    </div>
    <div className={styles.flightFacts}>
      <CompanyLogo src={leg.logo} name={leg.airline} fallback={<FlightIcon />} />
      <span>{leg.airline}</span>
      {leg.cabin && <span>{leg.cabin}</span>}
      {leg.number && <span>شمارهٔ پرواز <bdi>{leg.number}</bdi></span>}
      {leg.luggage !== null && <span><FlightIcon kind="bag" />{leg.luggage.toLocaleString("fa-IR")} کیلوگرم بار</span>}
    </div>
  </section>;
}
