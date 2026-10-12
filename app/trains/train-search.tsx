"use client";

import { useId } from "react";
import { PassengerPicker, RailIcon, StationPicker, TravelDatePicker } from "./train-controls";
import { fa, quotaLabels, searchError, type Catalog, type Filters } from "./train-model";
import s from "./trains.module.css";

export function TrainSearchForm({
  catalog,
  filters,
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
    <form
      className={s.searchForm}
      aria-labelledby={headingId}
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
        const message = searchError(filters, today);
        onError(message);
        if (!message) onSubmit({ ...filters, outbound: "" });
      }}
    >
      <div className={s.searchTop}>
        <h2 id={headingId}>جست‌وجوی بلیط قطار</h2>
        <div className={s.quotaSwitch} role="group" aria-label="سهمیه مسافران">
          {["general", ...new Set(offers.map((offer) => offer.quota).filter((quota) => quota !== "general"))].map((quota) => (
            <button type="button" key={quota} aria-pressed={filters.quota === quota} onClick={() => onChange({ quota })}>
              {quotaLabels[quota]}
            </button>
          ))}
        </div>
      </div>
      <div className={s.settings}>
        <div className={s.segments} role="group" aria-label="نوع سفر">
          {[["one", "یک‌طرفه"], ["round", "رفت‌وبرگشت"]].map(([value, label]) => (
            <button type="button" key={value} aria-pressed={filters.trip === value} onClick={() => onChange({ trip: value })}>
              {label}
            </button>
          ))}
        </div>
        {offers.some((offer) => offer.private_compartment) && (
          <label className={s.checkbox}>
            <input type="checkbox" checked={filters.private} onChange={(event) => onChange({ private: event.target.checked })} />
            کوپه دربست می‌خواهم
          </label>
        )}
        <span className={s.settingsNote}>پیش‌پرداخت + {fa(filters.months)} قسط</span>
      </div>
      <div className={`${s.searchFields} ${filters.trip === "round" ? s.roundSearch : ""}`}>
        <StationPicker label="مبدأ" value={filters.origin} options={origins} onChange={(origin) => onChange({ origin, destination: "" })} />
        <button
          type="button"
          className={s.swap}
          aria-label="جابه‌جایی مبدأ و مقصد"
          onClick={() => onChange({ origin: filters.destination, destination: filters.origin })}
        >
          <RailIcon kind="swap" />
        </button>
        <StationPicker label="مقصد" value={filters.destination} options={destinations} onChange={(destination) => onChange({ destination })} />
        <TravelDatePicker
          label="تاریخ رفت"
          value={filters.date}
          min={today}
          onChange={(date) => onChange({ date, return_date: filters.return_date < date ? "" : filters.return_date })}
        />
        {filters.trip === "round" && (
          <TravelDatePicker label="تاریخ برگشت" value={filters.return_date} min={filters.date || today} onChange={(return_date) => onChange({ return_date })} />
        )}
        <PassengerPicker value={filters.counts} onChange={(counts) => onChange({ counts })} policy={policy} seatSupported={policies.some((item) => item.infant_seat)} />
        <button className={s.primary} type="submit" disabled={disabled}>
          <RailIcon kind="search" />جست‌وجو
        </button>
      </div>
    </form>
  );
}
