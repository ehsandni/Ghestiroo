"use client";

import { useId } from "react";
import { installmentMonths, matchesPlace, placeOptions, searchError, validDate, type BusCatalog, type Filters } from "@/app/buses/model";
import { Counter, PlacePicker, TravelDate } from "./controls";
import s from "./buses.module.css";
import flightSearch from "@/app/flights/flights.module.css";
import search from "./search.module.css";

export function BusSearchForm({ catalog, filters, today, error, onChange, onError, onSubmit }: {
  catalog: BusCatalog;
  filters: Filters;
  today: string;
  error: string;
  onChange: (next: Filters) => void;
  onError: (message: string) => void;
  onSubmit: () => void;
}) {
  const passengerLimitId = useId();
  const scoped = catalog.offers.filter(offer => offer.scope === filters.scope);
  const origins = placeOptions(scoped, "origin");
  const destinations = placeOptions(scoped.filter(offer => matchesPlace(offer.origin, filters.origin)), "destination");
  const months = installmentMonths(filters.months);
  function change(next: Filters) {
    onError("");
    onChange(next);
  }

  return <form aria-label={`جست‌وجوی اتوبوس ${filters.scope === "domestic" ? "داخلی" : "خارجی"}`} onSubmit={event => {
    event.preventDefault();
    const problem = searchError(filters, today);
    onError(problem);
    if (!problem) onSubmit();
  }}>
    <div className={flightSearch.searchOptions}>
      <div role="group" aria-label="نوع سفر اتوبوس" className={flightSearch.tripSwitch}>
        {([["one-way", "یک‌طرفه"], ["round", "رفت‌وبرگشت"]] as const).map(([trip, label]) => <button type="button" key={trip} aria-pressed={filters.trip === trip} onClick={() => change({ ...filters, trip, return_date: trip === "round" ? filters.return_date : "", outbound: "" })}>{label}</button>)}
      </div>
      <span>پیش‌پرداخت + {months.toLocaleString("fa-IR")} قسط</span>
    </div>
    <div className={`${flightSearch.searchFields} ${search.fields}`} data-round-trip={filters.trip === "round"} key={filters.scope}>
      <div className={`${search.field} ${search.origin}`}><span>مبدأ</span>
        <PlacePicker label="مبدأ" value={filters.origin} options={origins} onChange={origin => change({ ...filters, origin, destination: "", destinationText: "", terminalFrom: "", terminalTo: "" })}/>
      </div>
      <button type="button" className={`${flightSearch.swap} ${search.swap}`} aria-label="جابه‌جایی مبدأ و مقصد" onClick={() => change({ ...filters, origin: filters.destination, destination: filters.origin, destinationText: "", terminalFrom: "", terminalTo: "" })}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/></svg></button>
      <div className={`${search.field} ${search.destination}`}><span>مقصد</span>
        <PlacePicker label="مقصد" value={filters.destination} options={destinations} onChange={destination => change({ ...filters, destination, destinationText: "", terminalTo: "" })}/>
      </div>
      <div className={`${search.field} ${search.date} ${search.departure}`}>
        <TravelDate value={validDate(filters.date) ? filters.date : ""} today={today} onChange={date => change({ ...filters, date, return_date: filters.return_date && filters.return_date < date ? "" : filters.return_date })}/>
      </div>
      {filters.trip === "round" && <div className={`${search.field} ${search.date} ${search.returnDate}`}>
        <TravelDate label="تاریخ برگشت" value={validDate(filters.return_date) ? filters.return_date : ""} today={filters.date > today ? filters.date : today} onChange={return_date => change({ ...filters, return_date })}/>
      </div>}
      <div className={`${flightSearch.travelerField} ${search.passengers}`} role="group" aria-label="تعداد مسافر" aria-describedby={passengerLimitId}>
        <span>تعداد مسافر</span><Counter count={Number(filters.travelers)} max={20} onChange={count => change({ ...filters, travelers: String(count) })}/><small id={passengerLimitId}>حداکثر ۲۰ مسافر</small>
      </div>
      <button className={`${flightSearch.primary} ${search.submit}`} type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>جست‌وجوی اتوبوس</button>
    </div>
    {filters.destinationText && <p className={s.note}>مقصد جست‌وجوشده: <strong>{filters.destinationText}</strong> <button type="button" className={s.textButton} onClick={() => change({ ...filters, destinationText: "" })}>حذف مقصد جست‌وجوشده</button></p>}
    {error && <p role="alert" className={s.error}>{error}</p>}
  </form>;
}
