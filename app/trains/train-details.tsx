"use client";
import {
  displayDate,
  fa,
  money,
  quotaLabels,
  stateLabels,
  type Money,
  type Offer,
} from "./train-model";
import { RailDialog, RailIcon } from "./train-controls";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import s from "./trains.module.css";
export function PriceSummary({
  quote,
  label,
}: {
  quote: Money;
  label: string;
}) {
  return (
    <div className={s.priceSummary}>
      <span className={s.note}>{label}</span>
      <strong>جمع کل {money(quote.total)}</strong>
      <div>
        <span>
          پیش‌پرداخت <b>{money(quote.down_payment)}</b>
        </span>
        <span>
          هر یک از {fa(quote.months)} قسط <b>{money(quote.monthly_installment)}</b>
        </span>
      </div>
      {quote.upfront_extras > 0 && (
        <small>
          {money(quote.upfront_extras)} خدمات خارج از اقساط، در پیش‌پرداخت
          محاسبه شده است.
        </small>
      )}
    </div>
  );
}
export function RouteLine({ offer: o }: { offer: Offer }) {
  return (
    <div className={s.routeLine}>
      <div>
        <strong>{o.time}</strong>
        <b>{o.origin.city}</b>
        <small>{o.origin.title}</small>
      </div>
      <div className={s.routeMiddle}>
        <small>
          {fa(Math.floor(o.duration_minutes / 60))} ساعت
          {o.duration_minutes % 60
            ? ` و ${fa(o.duration_minutes % 60)} دقیقه`
            : ""}
        </small>
        <div>
          <i />
          <span />
          <RailIcon />
          <span />
          <i />
        </div>
        <small>{displayDate(o.departure)}</small>
      </div>
      <div>
        <strong>{o.arrival}</strong>
        <b>{o.destination.city}</b>
        <small>{o.destination.title}</small>
        {o.days > 0 && <em>{fa(o.days)} روز بعد</em>}
      </div>
    </div>
  );
}
export function TrainDetails({
  offer: o,
  onClose,
  onSelect,
}: {
  offer: Offer;
  onClose: () => void;
  onSelect?: () => void;
}) {
  const textFields: [[string, string], ...Array<[string, string]>] = [
    ["catering", "پذیرایی"],
    ["luggage", "بار مجاز"],
    ["documents", "مدارک مسافران"],
    ["station_rules", "حضور در ایستگاه"],
    ["refund_rules", "استرداد"],
    ["change_rules", "تغییر سفر"],
    ["body", "توضیحات تکمیلی"],
  ];
  return (
    <RailDialog title="جزئیات قطار و شرایط سفر" onClose={onClose} wide>
      <TravelViewTracker kind="ticket" itemId={o.id} transport="train" />
      <div className={s.detailTitle}>
        <RailIcon />
        <div>
          <h3>
            {o.vehicle.title} · {o.carrier.title}
          </h3>
          <p>
            قطار {o.vehicle.number} · {o.vehicle.grade} ·{" "}
            {o.vehicle.wagon === "saloon"
              ? "سالنی"
              : `کوپه ${fa(o.vehicle.beds || 0)} تخته`}
          </p>
        </div>
      </div>
      <RouteLine offer={o} />
      <p className={s.note}>
        رسیدن: {displayDate(o.arrival_date)} · سهمیه {quotaLabels[o.quota]} ·{" "}
        {stateLabels[o.availability]}
      </p>
      {o.vehicle.amenities && (
        <div className={s.tags}>
          {o.vehicle.amenities
            .split("\n")
            .filter(Boolean)
            .map((a) => (
              <span key={a}>{a}</span>
            ))}
        </div>
      )}
      {o.adult_quote && (
        <PriceSummary
          quote={o.adult_quote}
          label="برای یک بزرگسال، یک مسیر، بدون خدمات اختیاری"
        />
      )}
      {o.stops?.length > 0 && (
        <section className={s.detailSection}>
          <h3>توقف‌های ثبت‌شده</h3>
          {o.stops.map((stop, i) => (
            <p key={i}>
              {stop.station} · {stop.time} {stop.description}
            </p>
          ))}
        </section>
      )}
      {textFields.map(([key, label]) => {
        const value = o[key as keyof Offer];
        return typeof value === "string" && value ? (
          <section className={s.detailSection} key={key}>
            <h3>{label}</h3>
            <p>{value}</p>
          </section>
        ) : null;
      })}
      {o.policy && (
        <section className={s.detailSection}>
          <h3>سن، سهمیه و کوپه دربست</h3>
          <p>{o.policy.body}</p>
          {o.policy.finance_terms && <p>{o.policy.finance_terms}</p>}
          <a href={o.policy.source} target="_blank" rel="noopener noreferrer">
            منبع شرایط
          </a>
          <small> · بررسی {displayDate(o.policy.reviewed_on)}</small>
        </section>
      )}
      <p className={s.note}>
        تخصیص شماره کوپه و هم‌کوپه بودن پس از بررسی عملیات مشخص می‌شود. انتخاب
        در این صفحه، درخواست بررسی سفر است.
      </p>
      {onSelect && (
        <button
          className={s.primary}
          type="button"
          disabled={["closed", "sold_out"].includes(o.availability)}
          onClick={onSelect}
        >
          انتخاب این قطار
        </button>
      )}
    </RailDialog>
  );
}
