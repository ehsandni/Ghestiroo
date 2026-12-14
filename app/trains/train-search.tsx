"use client";

import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileDateRange } from "@/components/mobile-date-range";
import { useId } from "react";
import { cleanTrainValues } from "@/lib/search-box-filters";
import { PassengerPicker, RailIcon, StationPicker, TravelDatePicker } from "./train-controls";
import { fa, quotaLabels, searchError, type Catalog, type Filters } from "./train-model";
import s from "./trains.module.css";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";

export function TrainSearchForm({
  catalog,
  filters: rawFilters,
  onChange,
  onSubmit,
  onError,
  disabled = false,
}: {
  catalog: Catalog;
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  onSubmit: (filters: Filters) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const headingId = useId();
  const phone = usePhoneLayout();
  const management = useManagedSearch("train");
  const { editing } = management;
  const showReturn = editing || (management.isShown("return_date") && management.isShown("trip.round"));
  const filters = cleanTrainValues(management, rawFilters);
  const { offers, today } = catalog;
  const stations = [
    ...new Map(
      offers.flatMap((offer) => [offer.origin, offer.destination]).map((station) => [station.id, station]),
    ).values(),
  ];
  const origins = stations.filter((station) =>
    offers.some((offer) => offer.origin.id === station.id) || station.id === filters.origin,
  );
  const destinations = stations.filter((station) =>
    !filters.origin ||
    offers.some((offer) => offer.origin.id === filters.origin && offer.destination.id === station.id) ||
    station.id === filters.destination,
  );
  const policies = offers
    .filter((offer) =>
      (!filters.origin || offer.origin.id === filters.origin) &&
      (!filters.destination || offer.destination.id === filters.destination),
    )
    .map((offer) => offer.policy)
    .filter((policy) => policy !== null);
  const policy = policies.length && policies.every((item) =>
    item.infant_months === policies[0].infant_months &&
    item.child_months === policies[0].child_months &&
    item.max_people === policies[0].max_people &&
    item.companion_years === policies[0].companion_years &&
    item.infants_per_companion === policies[0].infants_per_companion,
  ) ? policies[0] : null;

  return (
    <ManagedSearchBox service="train"><form
      className={s.searchForm}
      aria-labelledby={headingId}
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
        const browse = phone && !filters.origin && !filters.destination && !filters.date && !filters.return_date;
        const message = browse ? "" : searchError(filters, today, { return_date: !management.isShown("return_date") });
        onError(message);
        if (!message) onSubmit({ ...filters, outbound: "" });
      }}
    >
      <div className={s.searchTop}>
        <SearchItem service="train" field="heading"><h2 id={headingId}>جست‌وجوی بلیط قطار</h2></SearchItem>
        <SearchItem service="train" field="quota"><div className={s.quotaSwitch} role="group" aria-label="سهمیه مسافران">
          {["general", ...new Set(offers.map((offer) => offer.quota).filter((quota) => quota !== "general"))].map((quota) => (
            <button type="button" key={quota} aria-pressed={filters.quota === quota} onClick={() => onChange({ quota })}>
              {quotaLabels[quota]}
            </button>
          ))}
        </div></SearchItem>
      </div>
      <div className={s.settings}>
        <div className={s.segments} role="group" aria-label="نوع سفر">
          {[["one", "یک‌طرفه"], ["round", "رفت‌وبرگشت"]].map(([value, label]) => (
            <SearchItem service="train" field={`trip.${value}`} key={value}><button type="button" aria-pressed={filters.trip === value} onClick={() => onChange({ trip: value, return_date: value === "round" ? filters.return_date : "" })}>
              {label}
            </button></SearchItem>
          ))}
        </div>
        {(editing || offers.some((offer) => offer.private_compartment)) && (
          <SearchItem service="train" field="private"><label className={s.checkbox}>
            <input type="checkbox" checked={filters.private} onChange={(event) => onChange({ private: event.target.checked })} />
            کوپه دربست می‌خواهم
          </label></SearchItem>
        )}
        <SearchItem service="train" field="payment_note"><span className={s.settingsNote}>پیش‌پرداخت + {fa(filters.months)} قسط</span></SearchItem>
      </div>
      <div className={`${s.searchFields} ${showReturn ? s.roundSearch : ""}`} data-managed-grid data-phone-fields="train" data-ticket-search-grid>
        <SearchItem service="train" field="origin"><StationPicker label="مبدأ" value={filters.origin} options={origins} onChange={(origin) => onChange({ origin, destination: "" })} /></SearchItem>
        <SearchItem service="train" field="swap"><button
          type="button"
          className={s.swap}
          aria-label="جابه‌جایی مبدأ و مقصد"
          onClick={() => onChange({ origin: filters.destination, destination: filters.origin })}
        >
          <RailIcon kind="swap" />
        </button></SearchItem>
        <SearchItem service="train" field="destination"><StationPicker label="مقصد" value={filters.destination} options={destinations} onChange={(destination) => onChange({ destination })} /></SearchItem>
        {phone && !management.editing && management.isShown("departure") ?
        <SearchItem service="train" field="departure"><MobileDateRange min={today} start={filters.date} end={filters.return_date}
          range={showReturn && filters.trip === "round"} onChange={(date,return_date) => onChange({date,return_date})}/></SearchItem>
        : <>
      <SearchItem service="train" field="departure"><TravelDatePicker
          label="تاریخ رفت"
          value={filters.date}
          min={today}
          onChange={(date) => onChange({ date, return_date: filters.return_date < date ? "" : filters.return_date })}
        /></SearchItem>
        {showReturn && (
          <SearchItem service="train" field="return_date"><TravelDatePicker label="تاریخ برگشت" value={filters.return_date} min={filters.date > today ? filters.date : today} onChange={(return_date) => onChange({ return_date, trip: "round" })} /></SearchItem>
        )}
        </>}
      <SearchItem service="train" field="passengers"><PassengerPicker value={filters.counts} onChange={(counts) => onChange({ counts })} policy={policy} seatSupported={policies.some((item) => item.infant_seat)} /></SearchItem>
        <SearchItem service="train" field="submit"><button aria-label={phone ? "جست‌وجوی قطار" : "جست‌وجو"} className={s.primary} type="submit" disabled={disabled}>
          <RailIcon kind="search" /><span className="desktop-only">جستجو</span><span className="phone-only">جست‌وجوی قطار</span>
        </button></SearchItem>
      </div>
    </form></ManagedSearchBox>
  );
}
