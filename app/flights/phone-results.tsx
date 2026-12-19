import { appConfig } from "@/lib/config";
import { useId, useState } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { flightDate, flightMoney, flightSegment, type FlightContent, type SearchFlightOffer } from "@/lib/flights";
import Image from "next/image";
import { avinaMoney } from "@/lib/avina-order-view";
import s from "./phone-results.module.css";

const compact = new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC" });
const full = new Intl.DateTimeFormat("fa-IR", { dateStyle: "full", timeZone: "UTC" });
const digits = (value: string) => value.replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

function Segment({ offer, back = false, onDetails }: { offer: SearchFlightOffer; back?: boolean; onDetails?: () => void }) {
  const [open, toggle] = useState(false);
  const id = useId();
  const leg = flightSegment(offer, back);
  if (!leg) return null;
  const label = back ? "پرواز برگشت" : "پرواز رفت";
  const date = flightDate(leg.date) ? new Date(leg.date) : null;
  const info = [
    ["تاریخ پرواز", date && full.format(date)],
    ["نوع بلیط", label],
    ["کلاس پروازی", leg.cabin],
    ["شماره پرواز", leg.number],
    ["بار مجاز", leg.baggageText],
    ["فرودگاه مبدأ", leg.originAirport],
    ["فرودگاه مقصد", leg.destinationAirport],
    ["هواپیما", "aircraft" in offer && offer.aircraft],
    ["توقف", ("stopDescription" in leg && leg.stopDescription) || leg.stopsText],
  ];
  return <section className={s.segment} aria-label={label}>
    <div className={s.top}>
      <CompanyLogo className={s.logo} src={leg.logo} name={leg.airline} fallback="✈" />
      <div>{leg.airline}<small>{label}</small></div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => toggle(!open)}>جزئیات پرواز</button>
    </div>
    <div className={s.route}>
      <div><bdi>{digits(leg.time || "—")}</bdi>{leg.origin} <small>{leg.originCode}</small></div>
      <div className={s.track}>{leg.durationText}<i />{date && <bdi dir="ltr">{compact.format(date)}</bdi>}
        {!!leg.stops && <small>{digits(String(leg.stops))} توقف</small>}</div>
      <div><bdi>{digits(leg.arrival || "—")}</bdi>{leg.destination} <small>{leg.destinationCode}</small>
        {leg.arrivalDate && leg.arrivalDate !== leg.date && <div>{flightDate(leg.arrivalDate)}</div>}</div>
    </div>
    <div id={id} hidden={!open}>
      <dl>{info.map(([name,value]) => value && <div key={String(name)}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {onDetails && <button className={s.more} type="button" aria-haspopup="dialog" onClick={onDetails}>جزئیات پرواز و شرایط پرداخت</button>}
    </div>
  </section>;
}

export function FlightInquiry({ offer }: { offer: SearchFlightOffer }) {
  return <a className={s.inquiry} href={"tel:" + appConfig.supportPhoneE164}>
    <strong>تماس برای استعلام پرواز</strong>
    <span>{offer.origin} به {offer.destination}</span>
    <bdi dir="ltr">{appConfig.supportPhoneFooterDisplay.replaceAll("-", " ")}</bdi>
  </a>;
}

export function PhoneTicket({ offer, onDetails }: {
  offer: SearchFlightOffer; onDetails: () => void;
}) {
  const installment = "plans" in offer;
  const term = installment ? `کل اقساطی ${digits(String(offer.months))} ماهه` : "";
  const cash = installment && offer.cashPrice ? flightMoney(offer.cashPrice, offer.currency) : "";
  return <article className={s.ticket} id={'flight-offer-' + offer.id} aria-label={"پرواز " + offer.origin + " به " + offer.destination + " " + offer.outbound.airline} tabIndex={-1}>
    <Segment offer={offer} onDetails={installment ? onDetails : undefined} />
    {offer.inbound && <Segment offer={offer} back />}
    <div className={s.fare}>
      <div>
        {installment ? (cash ? "نرخ نقدی هر نفر" : term) : "نرخ هر بزرگسال"}
        <strong>{installment ? (cash || flightMoney(offer.price, offer.currency)) : avinaMoney(offer.amount, offer.currency)}</strong>
        {installment && cash && <small>{term}<br />{flightMoney(offer.price, offer.currency)}</small>}
        {installment && offer.availability === "on_request" && <small>نیازمند استعلام ظرفیت</small>}
      </div>
      <FlightInquiry offer={offer} />
    </div>
  </article>;
}

export function FlightGuide({ items = [] }: { items?: FlightContent[] }) {
  return <section className={s.guide}>
    <h2>راهنمای انتخاب پرواز<svg aria-hidden="true" viewBox="0 0 94 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path strokeDasharray="3 4" d="M5 38Q48 42 39 22C32 9 18 42 64 21"/>
      <circle cx="5" cy="38" r="4" fill="var(--pink-brand)" stroke="none"/>
      <path d="M60 14l6 2 7-5-11-6 4-2 15 4 7-4q6-1 3 4l-8 6-4 16-4 2 1-15-8 4-2 7-3 1-1-8-5-5z"/>
    </svg></h2>
    <ol>{items.length ? items.map(item => <li key={item.id}>
      {item.image && <Image src={item.image} alt={item.alt} width={360} height={190} unoptimized />}
      <strong>{item.title}</strong>{[item.summary, item.body].filter(Boolean).join("\n")}
    </li>) : <>
      <li><strong>زمان و فرودگاه را بررسی کن</strong>ساعت حرکت، کد فرودگاه و تاریخ رسیدن را برای هر مسیر جداگانه ببین.</li>
      <li><strong>بار مجاز را مقایسه کن</strong>«جزئیات پرواز» را باز کن. میزان بار مجاز در مسیر رفت و برگشت ممکن است متفاوت باشد.</li>
      <li><strong>مبلغ نهایی را پیش از خرید ببین</strong>نرخ بلیت را برای همهٔ مسافران بررسی کن. اگر خرید اقساطی فعال است، پیش‌پرداخت و مجموع اقساط را هم در نظر بگیر.</li>
    </>}</ol>
  </section>;
}
