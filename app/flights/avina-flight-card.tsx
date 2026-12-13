"use client";

import { CompanyLogo } from "@/components/company-logo";
import { flightDate, type AvinaFlightLeg, type AvinaFlightOffer } from "@/lib/flights";
import { FlightDialog } from "./flight-dialog";
import { FlightIcon } from "./flight-browser";
import { avinaMoney } from "@/lib/avina-order-view";
import styles from "./flights.module.css";

export function AvinaLeg({ leg, returning = false }: { leg: AvinaFlightLeg; returning?: boolean }) {
  return <section className={styles.leg}>
    <div className={styles.legHeading}>
      <span>{returning ? "پرواز برگشت" : "پرواز رفت"}</span>
      <time dateTime={leg.date}>{flightDate(leg.date)}</time>
    </div>
    <div className={styles.route}>
      <div>
        <strong dir="ltr">{leg.time}</strong><span>{leg.origin}</span>
        {leg.originCode && <small dir="ltr">{leg.originCode}</small>}
        {leg.originAirport && <small>{leg.originAirport}</small>}
      </div>
      <div className={styles.routePath}>
        <small>{leg.duration.toLocaleString("fa-IR")} دقیقه</small>
        <span aria-hidden="true"><i /><FlightIcon /><i /></span>
      </div>
      <div>
        <strong dir="ltr">{leg.arrival}</strong><span>{leg.destination}</span>
        {leg.destinationCode && <small dir="ltr">{leg.destinationCode}</small>}
        {leg.destinationAirport && <small>{leg.destinationAirport}</small>}
        {leg.arrivalDate !== leg.date && <small>{flightDate(leg.arrivalDate)}</small>}
      </div>
    </div>
    <div className={styles.flightFacts}>
      <CompanyLogo src={leg.logo} name={leg.airline} fallback={<FlightIcon />} />
      <span>{leg.airline}</span>
      {leg.cabin && <span>{leg.cabin}</span>}
      {leg.number && <span>شمارهٔ پرواز <bdi>{leg.number}</bdi></span>}
      {leg.luggage !== null && <span><FlightIcon kind="bag" />{leg.luggage.toLocaleString("fa-IR")} کیلوگرم بار</span>}
    </div>
  </section>;
}

export function AvinaFlightCard({ offer, canOrder, onDetails }: { offer: AvinaFlightOffer; canOrder: boolean; onDetails: () => void }) {
  return <article id={`flight-offer-${offer.id}`} tabIndex={-1} className={`${styles.card} ${styles.boardingCard}`} aria-label={offer.title}>
    <div className={styles.cardMain}>
      <div className={styles.flightInfo}>
        <div className={styles.carrierRow}><h3>{offer.title}</h3><span className={styles.tripBadge}>{offer.inbound ? "رفت‌وبرگشت" : "یک‌طرفه"}</span></div>
        <AvinaLeg leg={offer.outbound} />
        {offer.inbound && <AvinaLeg leg={offer.inbound} returning />}
      </div>
      <div className={styles.payment}>
        <small>نرخ هر بزرگسال</small><strong>{avinaMoney(offer.amount, offer.currency)}</strong>
        <small>{offer.capacity.toLocaleString("fa-IR")} صندلی</small>
        <button className={styles.ticketAction} type="button" aria-haspopup="dialog" onClick={onDetails}>
      {canOrder ? "مشاهده و خرید بلیت" : "جزئیات پرواز"}
    </button>
      </div>
    </div>

  </article>;
}

export function AvinaFlightDetails({ offer, onClose, onSelect, pending = false }: { offer: AvinaFlightOffer; onClose: () => void; onSelect?: () => void; pending?: boolean }) {
  return <FlightDialog wide title={offer.title} eyebrow="جزئیات پرواز" onClose={onClose}>
    <AvinaLeg leg={offer.outbound} />
    {offer.inbound && <AvinaLeg leg={offer.inbound} returning />}
    <p>ساعت‌ها به وقت تهران است.</p>
    <p>نرخ هر بزرگسال {offer.inbound ? "برای رفت‌وبرگشت" : "برای مسیر رفت"} <strong>{avinaMoney(offer.amount, offer.currency)}</strong></p>
    {!onSelect && <p>ثبت سفارش آنلاین این پرواز در حال حاضر در دسترس نیست.</p>}
    <footer className={styles.dialogFooter}><button className={styles.primary} disabled={pending} aria-busy={pending} onClick={onSelect || onClose}>{onSelect ? "انتخاب بلیت و ادامه" : "بازگشت به نتایج"}</button></footer>
  </FlightDialog>;
}
