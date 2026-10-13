"use client";

import { useState, type FormEvent } from "react";
import { FlightSearchForm } from "@/app/flights/flight-search-form";
import { validPassengers, type FlightPassengers } from "@/lib/flight-passengers";
import type { FlightScope } from "@/lib/flights";
import { homeFlightSearchHref, type HomeFlightDraft, type HomeFlightSearchData } from "@/lib/home-flight-search";
import styles from "./home-flight-search.module.css";

export function HomeFlightSearch({ scope, data, draft, onChange, passengers, onPassengersChange, onStart, onSubmit }: {
  scope: FlightScope;
  data: HomeFlightSearchData;
  draft: HomeFlightDraft;
  onChange: (draft: HomeFlightDraft) => void;
  passengers: FlightPassengers;
  onPassengersChange: (passengers: FlightPassengers) => void;
  onStart: () => void;
  onSubmit: (href: string) => void;
}) {
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.origin && draft.origin === draft.destination) {
      setError("مبدأ و مقصد را متفاوت انتخاب کن.");
      return;
    }
    if ((draft.departure && draft.departure < data.today) || (draft.tripType === "round-trip" && draft.returnDate && draft.returnDate < (draft.departure || data.today))) {
      setError("تاریخ رفت و برگشت را بررسی کن؛ برگشت باید پس از رفت یا در همان روز باشد.");
      return;
    }
    if (!validPassengers(passengers)) { setError("ترکیب مسافران را بررسی کن."); return; }
    setError("");
    onSubmit(homeFlightSearchHref(scope, draft, passengers, data.defaultMonths));
  }

  return <>
    <FlightSearchForm value={{ ...draft, scope, passengers, months: data.defaultMonths }} routes={data.routes} today={data.today} onStart={onStart} onSubmit={submit} onChange={next => {
      setError("");
      onChange({ origin: next.origin, destination: next.destination, departure: next.departure, returnDate: next.returnDate, tripType: next.tripType });
      onPassengersChange(next.passengers);
    }} />
    {data.unavailable && <p className={styles.note} role="status">فهرست مسیرها فعلاً در دسترس نیست؛ می‌توانی با تاریخ و تعداد مسافران ادامه بدهی.</p>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </>;
}
