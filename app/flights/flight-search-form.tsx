"use client";

import type { FormEvent } from "react";
import type { FlightFilters, FlightOffer } from "@/lib/flights";
import { FlightCityPicker, FlightDatePicker } from "./flight-search-controls";
import { FlightPassengerPicker } from "./flight-passenger-picker";
import styles from "./flights.module.css";

export type FlightSearchValues = Pick<FlightFilters, "scope" | "origin" | "destination" | "departure" | "returnDate" | "tripType" | "months" | "passengers">;
export type FlightSearchRoute = Pick<FlightOffer, "scope" | "origin" | "destination" | "originCode" | "destinationCode">;

function SearchIcon({ swap = false }: { swap?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {swap ? <path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4" /> : <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>}
  </svg>;
}

export function FlightSearchForm({ value, routes, today, onChange, onSubmit, onStart }: {
  value: FlightSearchValues;
  routes: FlightSearchRoute[];
  today: string;
  onChange: (value: FlightSearchValues) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onStart?: () => void;
}) {
  const scoped = routes.filter(route => route.scope === value.scope);
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const origins = unique(scoped.map(route => route.origin));
  const destinations = unique(scoped.filter(route => !value.origin || route.origin === value.origin).map(route => route.destination));
  const change = (patch: Partial<FlightSearchValues>) => onChange({ ...value, ...patch });

  return <form className={`${styles.searchForm} ${styles.page}`} onFocus={onStart} onSubmit={onSubmit} aria-label={`جست‌وجوی پرواز ${value.scope === "domestic" ? "داخلی" : "خارجی"}`}>
    <div className={styles.searchOptions}><div className={styles.tripSwitch} role="group" aria-label="نوع مسیر">
      <button type="button" aria-pressed={value.tripType === "one-way"} onClick={() => change({ tripType: "one-way", returnDate: "" })}>یک‌طرفه</button>
      <button type="button" aria-pressed={value.tripType === "round-trip"} onClick={() => change({ tripType: "round-trip" })}>رفت‌وبرگشت</button>
    </div><span>پیش‌پرداخت + {value.months.toLocaleString("fa-IR")} قسط</span></div>
    <div className={styles.searchFields} data-round-trip={value.tripType === "round-trip"}>
      <div className={styles.searchField} data-field="origin"><span>مبدأ</span><FlightCityPicker label="مبدأ" value={value.origin} options={origins.map(city => ({ city, codes: unique(scoped.filter(route => route.origin === city).map(route => route.originCode)) }))} onChange={origin => change({ origin, destination: "" })} /></div>
      <button className={styles.swap} type="button" aria-label="جابه‌جایی مبدأ و مقصد" onClick={() => change({ origin: value.destination, destination: value.origin })}><SearchIcon swap /></button>
      <div className={styles.searchField} data-field="destination"><span>مقصد</span><FlightCityPicker label="مقصد" value={value.destination} options={destinations.map(city => ({ city, codes: unique(scoped.filter(route => route.destination === city && (!value.origin || route.origin === value.origin)).map(route => route.destinationCode)) }))} onChange={destination => change({ destination })} /></div>
      <div className={styles.searchField} data-field="departure"><span>تاریخ رفت</span><FlightDatePicker label="تاریخ رفت" value={value.departure} min={today} onChange={departure => change({ departure, returnDate: value.returnDate && value.returnDate < departure ? "" : value.returnDate })} /></div>
      {value.tripType === "round-trip" && <div className={styles.searchField} data-field="return"><span>تاریخ برگشت</span><FlightDatePicker label="تاریخ برگشت" value={value.returnDate} min={value.departure > today ? value.departure : today} onChange={returnDate => change({ returnDate })} /></div>}
      <div className={styles.travelerField}><span>تعداد مسافر</span><FlightPassengerPicker value={value.passengers} onChange={passengers => change({ passengers })} /></div>
      <button className={styles.primary} type="submit"><SearchIcon />مشاهده پروازها</button>
    </div>
  </form>;
}
