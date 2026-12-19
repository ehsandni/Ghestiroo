"use client";
import { PaymentEstimate } from "@/components/payment-choice";

import { flightDate, flightSegment, type SearchFlightOffer } from "@/lib/flights";
import { avinaMoney } from "@/lib/avina-order-view";
import { FlightDialog } from "./flight-dialog";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import styles from "./flights.module.css";

function LegDetails({ offer, returning = false }: { offer: SearchFlightOffer; returning?: boolean }) {
  const leg = flightSegment(offer, returning);
  if (!leg) return null;
  const facts = [
    ["ایرلاین", leg.airline], ["شماره پرواز", leg.number], ["کلاس پرواز", leg.cabin],
    ["مدت پرواز", leg.durationText], ["بار مجاز", leg.baggageText], ["توقف", leg.stopsText],
    ["فرودگاه مبدأ", leg.originAirport], ["فرودگاه مقصد", leg.destinationAirport],
  ];
  return <section className={styles.detailSection}><h3>{returning ? "مسیر برگشت" : "مسیر رفت"}</h3><div className={styles.detailRoute}>
    <div><b>{leg.origin} <bdi>{leg.originCode}</bdi></b><strong dir="ltr">{leg.time}</strong><span>{flightDate(leg.date)}</span></div><span aria-hidden="true">←</span>
    <div><b>{leg.destination} <bdi>{leg.destinationCode}</bdi></b><strong dir="ltr">{leg.arrival || "—"}</strong><span>{flightDate(leg.arrivalDate || leg.date)}</span></div>
  </div><dl className={styles.detailFacts}>{facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{"stopDescription" in leg && leg.stopDescription && <p>{leg.stopDescription}</p>}</section>;
}

export function FlightDetails({ inquiry, offer, onClose, onSelect, pending = false }: { inquiry?: React.ReactNode; offer: SearchFlightOffer; pending?: boolean; onClose: () => void; onSelect?: () => void }) {
  const installment = "plans" in offer;
  return <FlightDialog wide title={`${offer.origin} به ${offer.destination}`} eyebrow="جزئیات پرواز" onClose={onClose}>
    {installment && <TravelViewTracker kind="ticket" itemId={offer.id} transport="flight" />}
    <p className={styles.muted}>{offer.title} · {offer.tripType === "round-trip" ? "رفت‌وبرگشت" : "یک‌طرفه"}</p>
    <div className={styles.detailsLayout}><div><LegDetails offer={offer} />{offer.inbound && <LegDetails offer={offer} returning />}
      <p className={styles.muted}>{installment ? "ساعت‌ها به وقت محلی هر فرودگاه است." : "ساعت‌ها به وقت تهران است."}</p>
      {installment && <>
      <section className={styles.detailSection}><h3>اطلاعات تکمیلی</h3>{offer.body && <p>{offer.body}</p>}{offer.cabinBaggage != null && <p>بار دستی: {offer.cabinBaggage.toLocaleString("fa-IR")} کیلوگرم</p>}{offer.aircraft && <p>هواپیما: {offer.aircraft}</p>}{offer.custom.map(field => <p key={field.label}><strong>{field.label}:</strong> {field.value}</p>)}</section>
      <section className={styles.detailSection}><h3>استرداد و تغییر تاریخ</h3><p>{offer.refund || "برای اطلاع از شرایط استرداد، با کارشناس سفر هماهنگ کن."}</p>{offer.changes && <p>{offer.changes}</p>}</section>
      {(offer.documents || offer.entry) && <section className={styles.detailSection}><h3>مدارک و شرایط سفر</h3>{offer.documents && <p>{offer.documents}</p>}{offer.entry && <p>{offer.entry}</p>}</section>}
      </>}
    </div><aside className={styles.detailPayment}>{installment ? <><span className={styles.eyebrow}>برنامهٔ پرداخت هر مسافر</span><PaymentEstimate fixed={{total:offer.price,down:offer.downPayment,monthly:offer.monthly}} cash={offer.cashPrice} interestBps={offer.interestBps} currency={offer.currency} months={offer.months} />{offer.terms && <p>{offer.terms}</p>}{offer.validity && <p>اعتبار قیمت تا {flightDate(offer.validity)}</p>}<p>{offer.availability === "on_request" ? "ظرفیت این پرواز نیازمند استعلام است." : !inquiry && offer.capacity ? `ظرفیت اعلام‌شده: ${offer.capacity.toLocaleString("fa-IR")} نفر` : "ظرفیت هنگام ثبت درخواست بررسی می‌شود."}</p></> : <>
      <span className={styles.eyebrow}>نرخ هر بزرگسال {offer.inbound ? "برای رفت‌وبرگشت" : "برای مسیر رفت"}</span>
      <strong>{avinaMoney(offer.amount, offer.currency)}</strong>
      {!onSelect && !inquiry && <p>ثبت سفارش آنلاین این پرواز در حال حاضر در دسترس نیست.</p>}
    </>}</aside></div>
    <footer className={styles.dialogFooter}>{inquiry ?? <>{installment && <span>{onSelect ? "مسیر را انتخاب کن؛ در قدم بعد تعداد مسافران را مشخص کن." : "شرایط پرواز انتخابی را پیش از ثبت اطلاعات بررسی کن."}</span>}
      <button className={styles.primary} disabled={pending} aria-busy={pending} onClick={onSelect || onClose}>
        {installment ? (onSelect ? "انتخاب این پرواز ←" : "بازگشت به فرم مسافران") : (onSelect ? "انتخاب بلیت و ادامه" : "بازگشت به نتایج")}
      </button></>}</footer>
  </FlightDialog>;
}
