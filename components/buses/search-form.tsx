"use client";

import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileDateRange } from "@/components/mobile-date-range";
import { useId } from "react";
import { cleanBusValues } from "@/lib/search-box-filters";
import { installmentMonths, matchesPlace, placeOptions, searchError, validDate, type BusCatalog, type Filters } from "@/app/buses/model";
import { BusPassengerPicker, PlacePicker, TravelDate } from "./controls";
import s from "./buses.module.css";
import flightSearch from "@/app/flights/flights.module.css";
import search from "./search.module.css";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";

export function BusSearchForm({ catalog, filters: rawFilters, today, error, onChange, onError, onSubmit }: {
  catalog: BusCatalog;
  filters: Filters;
  today: string;
  error: string;
  onChange: (next: Filters) => void;
  onError: (message: string) => void;
  onSubmit: (filters: Filters) => void;
}) {
  const passengerLimitId = useId();
  const phone = usePhoneLayout();
  const management = useManagedSearch("bus");
  const { editing } = management;
  const showReturn = editing || (management.isShown("return_date") && management.isShown("trip.round"));
  const filters = cleanBusValues(management, rawFilters);
  const origins = placeOptions(catalog.offers, "origin");
  const destinations = placeOptions(catalog.offers.filter(offer => matchesPlace(offer.origin, filters.origin)), "destination");
  const months = installmentMonths(filters.months);
  function change(next: Filters) {
    onError("");
    const matches = catalog.offers.filter(offer => matchesPlace(offer.origin, next.origin) && matchesPlace(offer.destination, next.destination));
    const scope = matches.some(offer => offer.scope === next.scope) ? next.scope : matches[0]?.scope ?? next.scope;
    onChange({ ...next, scope });
  }

  return <ManagedSearchBox service="bus"><form aria-label={`جست‌وجوی اتوبوس ${filters.scope === "domestic" ? "داخلی" : "خارجی"}`} onSubmit={event => {
    event.preventDefault();
    const browse = phone && !filters.origin && !filters.destination && !filters.destinationText && !filters.date && !filters.return_date;
    const problem = browse ? "" : searchError(filters, today, { origin: !management.isShown("origin"), destination: !management.isShown("destination"), departure: !management.isShown("departure"), return_date: !management.isShown("return_date") });
    onError(problem);
    if (!problem) onSubmit(filters);
  }}>
    <div className={flightSearch.searchOptions}>
      <div role="group" aria-label="نوع سفر اتوبوس" className={flightSearch.tripSwitch}>
        {([["one-way", "یک‌طرفه"], ["round", "رفت‌وبرگشت"]] as const).map(([trip, label]) => <SearchItem service="bus" field={`trip.${trip === "round" ? "round" : "one"}`} key={trip}><button type="button" aria-pressed={filters.trip === trip} onClick={() => change({ ...filters, trip, return_date: trip === "round" ? filters.return_date : "", outbound: "" })}>{label}</button></SearchItem>)}
      </div>
      <SearchItem service="bus" field="payment_note"><span>پیش‌پرداخت + {months.toLocaleString("fa-IR")} قسط</span></SearchItem>
    </div>
    <div className={`${flightSearch.searchFields} ${search.fields}`} key={filters.scope} data-managed-grid data-phone-fields="bus" data-ticket-search-grid>
      <SearchItem service="bus" field="origin"><div className={`${search.field} ${search.origin}`}>
        <PlacePicker label="مبدأ" value={filters.origin} options={origins} onChange={origin => change({ ...filters, origin, destination: "", destinationText: "", terminalFrom: "", terminalTo: "" })}/>
      </div></SearchItem>
      <SearchItem service="bus" field="swap"><button type="button" className={`${flightSearch.swap} ${search.swap}`} aria-label="جابه‌جایی مبدأ و مقصد" onClick={() => change({ ...filters, origin: filters.destination, destination: filters.origin, destinationText: "", terminalFrom: "", terminalTo: "" })}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/></svg></button></SearchItem>
      <SearchItem service="bus" field="destination"><div className={`${search.field} ${search.destination}`}>
        <PlacePicker label="مقصد" value={filters.destination} options={destinations} onChange={destination => change({ ...filters, destination, destinationText: "", terminalTo: "" })}/>
      </div></SearchItem>
      {phone && !management.editing && management.isShown("departure") ?
        <SearchItem service="bus" field="departure"><MobileDateRange min={today} start={filters.date} end={filters.return_date}
          range={showReturn && filters.trip === "round"}
          available={new Set(catalog.offers.filter(o => matchesPlace(o.origin,filters.origin) && matchesPlace(o.destination,filters.destination)).map(o => o.departure_date))}
          onChange={(date,return_date) => change({...filters,date,return_date})}/></SearchItem>
        : <>
      <SearchItem service="bus" field="departure"><div className={`${search.field} ${search.date} ${search.departure}`}>
        <TravelDate value={validDate(filters.date) ? filters.date : ""} today={today} onChange={date => change({ ...filters, date, return_date: filters.return_date && filters.return_date < date ? "" : filters.return_date })}/>
      </div></SearchItem>
      {showReturn && <SearchItem service="bus" field="return_date"><div className={`${search.field} ${search.date} ${search.returnDate}`}>
        <TravelDate label="تاریخ برگشت" value={validDate(filters.return_date) ? filters.return_date : ""} today={filters.date > today ? filters.date : today} onChange={return_date => change({ ...filters, return_date, trip: "round", outbound: "" })}/>
      </div></SearchItem>}
      </>}
      <SearchItem service="bus" field="passengers"><div className={`${flightSearch.travelerField} ${search.passengers}`}>
        <span>تعداد مسافر</span><BusPassengerPicker count={Number(filters.travelers)} onChange={count => change({ ...filters, travelers: String(count) })}/>
      </div></SearchItem>
      <SearchItem service="bus" field="submit"><button className={`${flightSearch.primary} ${search.submit}`} type="submit" aria-label="جست‌وجوی اتوبوس"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><span className="desktop-only">جستجو</span><span className="phone-only">جست‌وجوی اتوبوس</span></button></SearchItem>
    </div>
    {filters.destinationText && <p className={s.note}>مقصد جست‌وجوشده: <strong>{filters.destinationText}</strong> <button type="button" className={s.textButton} onClick={() => change({ ...filters, destinationText: "" })}>حذف مقصد جست‌وجوشده</button></p>}
    {error && <p role="alert" className={s.error}>{error}</p>}
  </form></ManagedSearchBox>;
}
