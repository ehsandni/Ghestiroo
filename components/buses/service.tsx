"use client";
import { appConfig } from "@/lib/config";
import { PaymentEstimate } from "@/components/payment-choice";
import { GroundTicketCard } from "@/components/ground-ticket-card";
import { companyLogoUrl } from "@/components/company-logo";
import { availabilityLabels, quoteForMonths, dateLabel, localDay, money, termLabels, timeLabel, type BusOffer, type Money } from "@/app/buses/model";
import { BusIcon, Dialog } from "./controls";
import s from "./buses.module.css";

export function Price({ quote, currency, label, interestBps }: { quote: Money | null; currency: string; label: string; interestBps?: number }) {
  return <div className={s.price}><small>{label}</small><PaymentEstimate cash={quote?.cash} interestBps={interestBps} currency={currency} months={quote?.months || 6} upfront={quote?.upfront_extra || 0} /></div>;
}
export function Route({ offer:o }: { offer: BusOffer }) {
  const nextDay=o.arrival && localDay(o.arrival,o.destination.timezone)>o.departure_date;
  return <div className={s.route}><div><strong>{timeLabel(o.departure,o.origin.timezone)}</strong><b>{o.origin.city}</b><small>{o.origin.title}</small></div><div className={s.routeLine}><span>{o.duration_minutes ? `${Math.floor(o.duration_minutes/60).toLocaleString("fa-IR")} ساعت ${o.duration_minutes%60 ? (o.duration_minutes%60).toLocaleString("fa-IR")+" دقیقه" : ""} · تقریبی` : "سفر زمینی"}</span><i aria-hidden="true">● ─────── ←</i><small>{dateLabel(o.departure,o.origin.timezone)}</small></div><div><strong>{o.arrival ? timeLabel(o.arrival,o.destination.timezone) : "—"}</strong><b>{o.destination.city}</b><small>{o.destination.title}</small>{o.arrival && <small>{o.arrival_approximate ? "رسیدن تقریبی" : "رسیدن"}{nextDay ? " · "+dateLabel(o.arrival,o.destination.timezone) : ""}</small>}</div></div>;
}
export function ServiceCard({ offer:o, months, details, select, highlighted = false }: { offer:BusOffer; months:number; highlighted?:boolean; details:()=>void; select:()=>void }) {
  const quote = quoteForMonths(o, months);
  const nextDay = o.arrival && localDay(o.arrival, o.destination.timezone) > o.departure_date;
  const duration = o.duration_minutes
    ? `${Math.floor(o.duration_minutes / 60).toLocaleString("fa-IR")} ساعت${o.duration_minutes % 60 ? ` و ${(o.duration_minutes % 60).toLocaleString("fa-IR")} دقیقه` : ""} · تقریبی`
    : "سفر زمینی";

  return <GroundTicketCard
    id={`bus-offer-${o.id}`} label={o.title} highlighted={highlighted}
    carrier={{ title: o.company.title, logo: companyLogoUrl(o.company.image), details: [o.vehicle?.title, o.vehicle?.model, o.vehicle?.grade].filter(Boolean).join(" · ") }}
    icon={<BusIcon />} status={availabilityLabels[o.availability]}
    departure={{ date: o.departure_date, label: dateLabel(o.departure, o.origin.timezone) }}
    origin={{ time: timeLabel(o.departure, o.origin.timezone), city: o.origin.city, station: o.origin.title }}
    destination={{ time: o.arrival ? timeLabel(o.arrival, o.destination.timezone) : undefined, city: o.destination.city, station: o.destination.title,
      note: o.arrival ? [o.arrival_approximate ? "رسیدن تقریبی" : "", nextDay ? dateLabel(o.arrival, o.destination.timezone) : ""].filter(Boolean).join(" · ") : undefined }}
    duration={duration}
    facts={[...(o.boarding ? [`سوارشدن: ${o.boarding.title}`] : []), ...o.amenities.slice(0, 3),
      o.capacity === null ? "ظرفیت نیازمند تأیید" : `${o.capacity.toLocaleString("fa-IR")} صندلی قابل درخواست`]}
    payment={{ cash: quote?.cash, interestBps: o.interest_bps, currency: o.currency, months, upfront: quote?.upfront_extra || 0,
      cashLabel: o.inquiry?.amount ? `قیمت پایه بلیط: ${money(o.inquiry.amount, o.currency)}` : quote ? `قیمت نقدی بلیط: ${money(quote.cash, o.currency)}` : undefined }}
    action={{ inquiryOnly: !!o.inquiry, label: o.availability === "on_request" ? "درخواست استعلام" : "انتخاب سرویس", disabled: o.availability === "closed" || o.availability === "sold_out", select }}
    details={{ label: "جزئیات و قوانین ↗", open: details }}
  />;
}

export function ServiceDetails({ offer:o, months, onClose, onSelect }: { offer:BusOffer; months:number; onClose:()=>void; onSelect:()=>void }) {
  return <Dialog title={o.title} onClose={onClose}><div className={s.dialogBody}><Route offer={o}/><p>{o.company.title} {o.vehicle && `· ${o.vehicle.title} ${o.vehicle.model}`}</p><div className={s.detailGrid}><section><h3>سوارشدن</h3><p>{o.boarding?.title || o.origin.title}</p><p>{o.boarding?.address || o.origin.address}</p><small>ساعت حرکت به وقت {o.origin.city}: {timeLabel(o.departure,o.origin.timezone)}</small></section><section><h3>پیاده‌شدن</h3><p>{o.alighting?.title || o.destination.title}</p><p>{o.alighting?.address || o.destination.address}</p>{o.arrival && <small>{o.arrival_approximate && "تقریبی · "}{dateLabel(o.arrival,o.destination.timezone)}، {timeLabel(o.arrival,o.destination.timezone)} به وقت مقصد</small>}</section></div>
    {!!o.amenities.length && <section><h3>امکانات این سرویس</h3><div className={s.chips}>{o.amenities.map(a=><span key={a}>{a}</span>)}</div></section>}
    {!!o.stops.length && <section><h3>توقف‌ها</h3>{o.stops.map((stop,i)=><p key={i}>{stop.place} · {stop.note}</p>)}</section>}
    {Object.entries(o.terms).filter(([,value])=>value).map(([key,value])=><section key={key}><h3>{termLabels[key]}</h3><p className={s.preserve}>{value}</p></section>)}
    <section><h3>مسافران و صندلی</h3><p>{o.policy?.terms || "قواعد این سرویس نیازمند تأیید شرکت است؛ تعرفه گروه با استعلام مشخص می‌شود."}</p>{o.policy && <small>اعتبار تا {dateLabel(o.policy.valid_until)} · <a href={o.policy.source} target="_blank" rel="noreferrer">منبع قواعد</a></small>}<p>{o.inquiry ? "برای بررسی ظرفیت و زمان حرکت با پشتیبانی تماس بگیرید." : o.inventory_mode === "manual" ? "تعداد صندلی و ترجیح شما برای بررسی ثبت می‌شود." : "نقشه بر اساس آخرین موجودی تأییدشده است. انتخاب صندلی، رزرو یا قفل نزد شرکت ایجاد نمی‌کند."}</p>{o.inventory_updated && <small>به‌روزرسانی موجودی: {dateLabel(o.inventory_updated)}، {timeLabel(o.inventory_updated,o.origin.timezone)}</small>}</section>
    <PaymentEstimate cash={quoteForMonths(o,months)?.cash} interestBps={o.interest_bps} currency={o.currency} months={months} upfront={quoteForMonths(o,months)?.upfront_extra || 0} /><p className={s.note}>استرداد بلیط تابع شرایط شرکت است؛ تسویه قرارداد اقساط جداگانه بررسی می‌شود.</p>
    {o.inquiry ? <a className={s.primary} href={"tel:" + appConfig.supportPhoneE164}>تماس برای استعلام</a> : <button className={s.primary} disabled={["closed","sold_out"].includes(o.availability)} onClick={onSelect}>انتخاب سرویس و مسافران</button>}</div></Dialog>;
}
