"use client";

import { flightDate, flightMoney, type FlightLeg, type FlightOffer } from "@/lib/flights";
import { FlightDialog } from "./flight-dialog";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import styles from "./flights.module.css";

function LegDetails({ offer, leg, returning = false }: { offer: FlightOffer; leg: FlightLeg; returning?: boolean }) {
  const facts = [
    ["ایرلاین", leg.airline], ["شماره پرواز", leg.number], ["کلاس پرواز", leg.cabin],
    ["مدت پرواز", leg.duration ? `${Math.floor(leg.duration / 60).toLocaleString("fa-IR")} ساعت و ${(leg.duration % 60).toLocaleString("fa-IR")} دقیقه` : ""],
    ["بار مجاز", `${leg.luggage.toLocaleString("fa-IR")} کیلوگرم`], ["توقف", leg.stops ? `${leg.stops.toLocaleString("fa-IR")} توقف` : "مستقیم"],
  ];
  return <section className={styles.detailSection}><h3>{returning ? "مسیر برگشت" : "مسیر رفت"}</h3><div className={styles.detailRoute}>
    <div><b>{returning ? offer.destination : offer.origin} <bdi>{returning ? offer.destinationCode : offer.originCode}</bdi></b><strong dir="ltr">{leg.time}</strong><span>{flightDate(leg.date)}</span></div><span aria-hidden="true">←</span>
    <div><b>{returning ? offer.origin : offer.destination} <bdi>{returning ? offer.originCode : offer.destinationCode}</bdi></b><strong dir="ltr">{leg.arrival || "—"}</strong><span>{flightDate(leg.arrivalDate || leg.date)}</span></div>
  </div><dl className={styles.detailFacts}>{facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{leg.stopDescription && <p>{leg.stopDescription}</p>}</section>;
}

export function FlightDetails({ offer, onClose, onSelect }: { offer: FlightOffer; onClose: () => void; onSelect?: () => void }) {
  return <FlightDialog wide title={`${offer.origin} به ${offer.destination}`} eyebrow="جزئیات پرواز" onClose={onClose}>
    <TravelViewTracker kind="ticket" itemId={offer.id} transport="flight" />
    <p className={styles.muted}>{offer.title} · {offer.tripType === "round-trip" ? "رفت‌وبرگشت" : "یک‌طرفه"}</p>
    <div className={styles.detailsLayout}><div><LegDetails offer={offer} leg={offer.outbound} />{offer.inbound && <LegDetails offer={offer} leg={offer.inbound} returning />}
      <p className={styles.muted}>ساعت‌ها به وقت محلی هر فرودگاه است.</p>
      <section className={styles.detailSection}><h3>اطلاعات تکمیلی</h3>{offer.body && <p>{offer.body}</p>}<p>بار دستی: {offer.cabinBaggage.toLocaleString("fa-IR")} کیلوگرم</p>{offer.aircraft && <p>هواپیما: {offer.aircraft}</p>}{offer.custom.map(field => <p key={field.label}><strong>{field.label}:</strong> {field.value}</p>)}</section>
      <section className={styles.detailSection}><h3>استرداد و تغییر تاریخ</h3><p>{offer.refund || "برای اطلاع از شرایط استرداد، با کارشناس سفر هماهنگ کن."}</p>{offer.changes && <p>{offer.changes}</p>}</section>
      {(offer.documents || offer.entry) && <section className={styles.detailSection}><h3>مدارک و شرایط سفر</h3>{offer.documents && <p>{offer.documents}</p>}{offer.entry && <p>{offer.entry}</p>}</section>}
    </div><aside className={styles.detailPayment}><span className={styles.eyebrow}>برنامهٔ پرداخت هر مسافر</span><h3>یک پیش‌پرداخت + {offer.months.toLocaleString("fa-IR")} قسط</h3><dl className={styles.paymentFacts}><div><dt>پیش‌پرداخت</dt><dd>{flightMoney(offer.downPayment, offer.currency)}</dd></div><div><dt>مبلغ هر قسط</dt><dd>{flightMoney(offer.monthly, offer.currency)}</dd></div><div><dt>جمع کل</dt><dd>{flightMoney(offer.price, offer.currency)}</dd></div></dl>{offer.terms && <p>{offer.terms}</p>}{offer.validity && <p>اعتبار قیمت تا {flightDate(offer.validity)}</p>}<p>{offer.availability === "on_request" ? "ظرفیت این پرواز نیازمند استعلام است." : offer.capacity ? `ظرفیت اعلام‌شده: ${offer.capacity.toLocaleString("fa-IR")} نفر` : "ظرفیت هنگام ثبت درخواست بررسی می‌شود."}</p></aside></div>
    <footer className={styles.dialogFooter}><span>{onSelect ? "مسیر را انتخاب کن؛ در قدم بعد تعداد مسافران را مشخص کن." : "شرایط پرواز انتخابی را پیش از ثبت اطلاعات بررسی کن."}</span><button className={styles.primary} onClick={onSelect || onClose}>{onSelect ? "انتخاب این پرواز ←" : "بازگشت به فرم مسافران"}</button></footer>
  </FlightDialog>;
}
