"use client";
import { PaymentEstimate } from "@/components/payment-choice";
import {
  displayDate,
  durationLabel,
  wagonLabel,
  fa,
  money,
  quotaLabels,
  stateLabels,
  type Money,
  type Offer,
} from "./train-model";
import { RailDialog, RailIcon } from "./train-controls";
import { appConfig } from "@/lib/config";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import s from "./trains.module.css";
export function PriceSummary({
  quote,
  label,
  interestBps,
}: {
  quote: Money;
  interestBps?: number;
  label: string;
}) {
  return <div className={s.priceSummary}><span className={s.note}>{label}</span><PaymentEstimate cash={quote.principal} interestBps={interestBps} currency={quote.currency} months={quote.months} upfront={quote.upfront_extras} /></div>;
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
          {durationLabel(o.duration_minutes)}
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
        <strong>{o.arrival || "—"}</strong>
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
            {[...new Set([o.vehicle.title, o.carrier.title])].filter(Boolean).join(" · ")}
          </h3>
          <p>
            {[o.vehicle.number && `قطار ${o.vehicle.number}`, o.vehicle.grade, wagonLabel(o.vehicle)].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <RouteLine offer={o} />
      <p className={s.note}>
        {o.arrival_date && `رسیدن: ${displayDate(o.arrival_date)} · `}{!o.inquiry && `سهمیه ${quotaLabels[o.quota]} · `}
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
          quote={o.adult_quote} interestBps={o.interest_bps}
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
      {!o.inquiry && <p className={s.note}>
        تخصیص شماره کوپه و هم‌کوپه بودن پس از بررسی عملیات مشخص می‌شود. انتخاب
        در این صفحه، درخواست بررسی سفر است.
      </p>}
      {o.inquiry ? <a className={s.primary} href={"tel:" + appConfig.supportPhoneE164}>تماس برای استعلام</a> : onSelect && (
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
