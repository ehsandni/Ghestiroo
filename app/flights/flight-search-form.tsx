"use client";

import type { FormEvent, ReactNode } from "react";
import type { FlightFilters, FlightOffer } from "@/lib/flights";
import { FlightCityPicker, FlightDatePicker } from "./flight-search-controls";
import { FlightPassengerPicker } from "./flight-passenger-picker";
import styles from "./flights.module.css";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";
import { cleanFlightValues } from "@/lib/search-box-filters";

export type FlightSearchValues = Pick<FlightFilters, "scope" | "origin" | "destination" | "departure" | "returnDate" | "tripType" | "months" | "passengers">;
export type FlightSearchRoute = Pick<FlightOffer, "scope" | "origin" | "destination" | "originCode" | "destinationCode">;

function SearchIcon({ swap = false }: { swap?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {swap ? <path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4" /> : <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>}
  </svg>;
}

export function FlightSearchForm({ value: rawValue, routes, today, onChange, onSubmit, onStart, scopeControl }: {
  value: FlightSearchValues;
  routes: FlightSearchRoute[];
  today: string;
  onChange: (value: FlightSearchValues) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onStart?: () => void;
  scopeControl?: ReactNode;
}) {
  const management = useManagedSearch("flight");
  const { editing } = management;
  const value = cleanFlightValues(management, rawValue);
  const roundTrip = value.tripType === "round-trip";
  const showReturn = editing || (management.isShown("return_date") && management.isShown("trip.round"));
  const scoped = routes.filter(route => route.scope === value.scope);
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const origins = unique(scoped.map(route => route.origin));
  const destinations = unique(scoped.filter(route => !value.origin || route.origin === value.origin).map(route => route.destination));
  const change = (patch: Partial<FlightSearchValues>) => onChange({ ...value, ...patch });

  return <ManagedSearchBox service="flight"><form className={`${styles.searchForm} ${styles.page}`} onFocus={onStart} onSubmit={onSubmit} aria-label={`جست‌وجوی پرواز ${value.scope === "domestic" ? "داخلی" : "خارجی"}`}>
    <div className={styles.searchOptions}><div className={styles.searchModes}>{scopeControl}<div className={styles.tripSwitch} role="group" aria-label="نوع مسیر">
      <SearchItem service="flight" field="trip.one"><button type="button" aria-pressed={value.tripType === "one-way"} onClick={() => change({ tripType: "one-way", returnDate: "" })}>یک‌طرفه</button></SearchItem>
      <SearchItem service="flight" field="trip.round"><button type="button" aria-pressed={value.tripType === "round-trip"} onClick={() => change({ tripType: "round-trip" })}>رفت‌وبرگشت</button></SearchItem>
    </div></div><SearchItem service="flight" field="payment_note"><span>پیش‌پرداخت + {value.months.toLocaleString("fa-IR")} قسط</span></SearchItem></div>
    <div className={styles.searchFields} data-has-return={showReturn} data-managed-grid data-ticket-search-grid>
      <SearchItem service="flight" field="origin"><div className={styles.searchField} data-field="origin"><FlightCityPicker label="مبدأ" value={value.origin} options={origins.map(city => ({ city, codes: unique(scoped.filter(route => route.origin === city).map(route => route.originCode)) }))} onChange={origin => change({ origin, destination: "" })} /></div></SearchItem>
      <SearchItem service="flight" field="swap"><button className={styles.swap} type="button" aria-label="جابه‌جایی مبدأ و مقصد" onClick={() => change({ origin: value.destination, destination: value.origin })}><SearchIcon swap /></button></SearchItem>
      <SearchItem service="flight" field="destination"><div className={styles.searchField} data-field="destination"><FlightCityPicker label="مقصد" value={value.destination} options={destinations.map(city => ({ city, codes: unique(scoped.filter(route => route.destination === city && (!value.origin || route.origin === value.origin)).map(route => route.destinationCode)) }))} onChange={destination => change({ destination })} /></div></SearchItem>
      <SearchItem service="flight" field="departure"><div className={styles.searchField} data-field="departure"><FlightDatePicker label="تاریخ رفت" value={value.departure} min={today} onChange={departure => change({ departure, returnDate: value.returnDate && value.returnDate < departure ? "" : value.returnDate })} /></div></SearchItem>
      {showReturn && <SearchItem service="flight" field="return_date"><div className={styles.searchField} data-field="return"><FlightDatePicker label="تاریخ برگشت" value={value.returnDate} min={value.departure > today ? value.departure : today} onChange={returnDate => change({ returnDate, tripType: "round-trip" })} /></div></SearchItem>}
      <SearchItem service="flight" field="passengers"><div className={styles.travelerField}><span>تعداد مسافر</span><FlightPassengerPicker value={value.passengers} onChange={passengers => change({ passengers })} /></div></SearchItem>
      <SearchItem service="flight" field="submit"><button className={styles.primary} type="submit"><SearchIcon />مشاهده پروازها</button></SearchItem>
    </div>
  </form></ManagedSearchBox>;
}
