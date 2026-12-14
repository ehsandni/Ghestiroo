"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { FlightSearchForm } from "@/app/flights/flight-search-form";
import { validPassengers, type FlightPassengers } from "@/lib/flight-passengers";
import type { FlightScope } from "@/lib/flights";
import { homeFlightSearchHref, type HomeFlightDraft, type HomeFlightSearchData } from "@/lib/home-flight-search";
import styles from "./home-flight-search.module.css";
import { useManagedSearch } from "./managed-search";
import { cleanFlightValues } from "@/lib/search-box-filters";
import { discoveryHref } from "@/lib/travel-discovery";
import Link from "next/link";
import Image from "next/image";

export function HomeFlightSearch({ scope, data, draft, onChange, passengers, onPassengersChange, onStart, onSubmit, scopeControl }: {
  scope: FlightScope;
  data: HomeFlightSearchData;
  draft: HomeFlightDraft;
  onChange: (draft: HomeFlightDraft) => void;
  passengers: FlightPassengers;
  onPassengersChange: (passengers: FlightPassengers) => void;
  onStart: () => void;
  onSubmit: (href: string) => void;
  scopeControl?: ReactNode;
}) {
  const [error, setError] = useState("");
  const management = useManagedSearch("flight");
  const effective = cleanFlightValues(management, { ...draft, scope, passengers });
  const countries = data.countries?.filter(country => country.scope === effective.scope) || [];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (effective.origin && effective.origin === effective.destination) {
      setError("مبدأ و مقصد را متفاوت انتخاب کن.");
      return;
    }
    if ((effective.departure && effective.departure < data.today) || (effective.tripType === "round-trip" && effective.returnDate && effective.returnDate < (effective.departure || data.today))) {
      setError("تاریخ رفت و برگشت را بررسی کن؛ برگشت باید پس از رفت یا در همان روز باشد.");
      return;
    }
    if (!validPassengers(effective.passengers)) { setError("ترکیب مسافران را بررسی کن."); return; }
    setError("");
    const mobile = window.matchMedia("(max-width: 639px)").matches;
    const { adults, children, infants } = effective.passengers;
    const browse = mobile && !effective.origin && !effective.destination && !effective.departure &&
      !effective.returnDate && effective.tripType === "one-way" && adults === 1 && !children && !infants;
    const href = homeFlightSearchHref(effective.scope, effective, effective.passengers, data.defaultMonths);
    onSubmit(management.cleanHref(browse ? "/flights?view=all&results=1" : href + (mobile ? "&results=1" : "")));
  }

  return <>
    <FlightSearchForm value={{ ...effective, months: data.defaultMonths }} routes={data.routes} today={data.today} onStart={onStart} onSubmit={submit} scopeControl={scopeControl} onChange={next => {
      setError("");
      onChange({ origin: next.origin, destination: next.destination, departure: next.departure, returnDate: next.returnDate, tripType: next.tripType });
      onPassengersChange(next.passengers);
    }} />
    {countries.length > 0 && <nav className={styles.countries} aria-label="کشورهای دارای پرواز">
      {countries.map(country => <Link key={country.id} href={discoveryHref("flights", country.scope, country.id)}>
        {country.image && <Image src={country.image} alt="" width={72} height={48} unoptimized />}
        <span>{country.name}</span>
      </Link>)}
    </nav>}
    {data.unavailable && <p className={styles.note} role="status">فهرست مسیرها فعلاً در دسترس نیست؛ می‌توانی با تاریخ و تعداد مسافران ادامه بدهی.</p>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </>;
}
