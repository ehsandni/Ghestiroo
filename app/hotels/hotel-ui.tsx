"use client";
import { TomanEquivalent } from "@/components/toman-equivalent";

import Image from "next/image";
import { HeroArtwork } from "@/components/hero-artwork";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { HOTEL_PERIODS, fa, money, type HotelMonths, type HotelPlan, type HotelStay } from "./hotel-model";
import { HotelDatePicker, HotelGuestPicker, hotelDayAfter } from "./hotel-search-controls";
import styles from "./hotels.module.css";

export function HotelIcon({ kind = "hotel" }: { kind?: "hotel" | "pin" | "arrow" | "bed" | "search" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "pin" ? <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></> : kind === "bed" ? <><path d="M3 20V5m0 11h18v4m0-4V9H10v7M3 9h7" /><path d="M6 10v3" /></> : kind === "arrow" ? <path d="M20 12H4m6-6-6 6 6 6" /> : kind === "search" ? <><circle cx="10" cy="10" r="6" /><path d="m15 15 6 6" /></> : <><path d="M5 22V3h14v19M2 22h20M10 22v-5h4v5M9 7h1m4 0h1M9 11h1m4 0h1" /></>}
  </svg>;
}
export function HotelImage({ id, alt = "", className = "", hero = false }: { id?: string; alt?: string; className?: string; hero?: boolean }) {
  const source = id || (hero ? "hotel-hero" : "");
  const imageSrc = id ? (/^https?:\/\//i.test(id) ? id : `/api/catalog/media/${encodeURIComponent(id)}`) : "/images/home-hero/hero-hotel.webp";
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const Photo = hero ? HeroArtwork : Image;
  return <div className={`${styles.image} ${className}`}>
    {failedSource !== source && (id || hero) ? <Photo quality={95} src={imageSrc} alt={alt} fill sizes={hero ? "100vw" : "(max-width: 760px) 100vw, 40vw"} unoptimized={Boolean(id)} loading="lazy" onError={() => setFailedSource(source)} /> : <div className={styles.imageFallback}><HotelIcon /><span>تصویر هتل</span></div>}
  </div>;
}
export function HotelStars({ stars }: { stars: number }) { return stars > 0 && stars <= 5 ? <span className={styles.stars} aria-label={`${fa(stars)} ستاره`}><span aria-hidden="true">{"★".repeat(stars)}</span><small>{fa(stars)} ستاره</small></span> : null; }

export function InstallmentPicker({ months, onChange }: { months: HotelMonths; onChange: (months: HotelMonths) => void }) {
  const titleId = useId();
  return <section className={styles.installmentPanel} aria-labelledby={titleId}>
    <span className={styles.eyebrow}>پرداخت، به انتخاب تو</span><h3 id={titleId}>چند ماهه پرداخت می‌کنی؟</h3>
    <p>پیش‌پرداخت ثابت است؛ با انتخاب دوره، مبلغ هر قسط و جمع کل اقامت به‌روز می‌شود.</p>
    <div className={styles.installmentOptions} role="group" aria-label="دوره اقساط هتل">
      {HOTEL_PERIODS.map(value => <button type="button" key={value} aria-pressed={months === value} aria-label={`اقساط ${fa(value)} ماهه`} onClick={() => onChange(value)}><span className={styles.check} aria-hidden="true">{months === value ? "✓" : ""}</span><strong>{fa(value)}</strong><span>ماهه</span>{value === 6 && <small>پیش‌فرض</small>}</button>)}
    </div><p className={styles.installmentStatus} role="status">انتخاب شما: <b>{fa(months)} قسط ماهانه</b></p>
  </section>;
}
export function PaymentSummary({ plan, currency, stay, starting = false, compact = false }: { plan?: HotelPlan; currency: string; stay: HotelStay; starting?: boolean; compact?: boolean }) {
  if (!plan) return <div className={styles.inquiry}><strong>قیمت با استعلام</strong><p>شرایط پرداخت پس از بررسی تاریخ و اتاق اعلام می‌شود.</p></div>;
  return <div className={styles.payment}>
    <div className={styles.total}><span>{starting ? "شروع مبلغ کل اقساطی از" : "مبلغ کل اقساطی"}</span><strong>{money(plan.total, currency)}<TomanEquivalent amount={plan.total} currency={currency} /></strong></div>
    <p className={styles.priceBasis}>{stay.checkin ? `${fa(stay.rooms)} اتاق × ${fa(stay.nights)} شب · برای ${fa(stay.guests)} مهمان` : `${fa(stay.rooms)} اتاق، هر شب · تاریخ را انتخاب کن`}</p>
    <div className={styles.paymentBoxes}><div><span>پیش‌پرداخت</span><strong>{money(plan.down_payment, currency)}<TomanEquivalent amount={plan.down_payment} currency={currency} /></strong><small>ابتدای مسیر رزرو</small></div><div><span>{fa(plan.months)} قسط ماهانه</span><strong>{money(plan.monthly_installment, currency)}<TomanEquivalent amount={plan.monthly_installment} currency={currency} /></strong><small>مبلغ هر قسط</small></div></div>
    {!compact && <details className={styles.calculation}><summary>جزئیات محاسبه</summary><dl><div><dt>قیمت نقدی اقامت</dt><dd>{money(plan.cash, currency)}</dd></div><div><dt>مانده پس از پیش‌پرداخت</dt><dd>{money(plan.cash - plan.down_payment, currency)}</dd></div><div><dt>جمع اقساط</dt><dd>{money(plan.monthly_installment * plan.months, currency)}</dd></div><div><dt>کل مبلغ قابل پرداخت</dt><dd>{money(plan.total, currency)}</dd></div></dl></details>}
  </div>;
}
export function StaySearch({ stay, today, destination, onApply, pending = false, idPrefix = "hotel" }: { stay: HotelStay; today: string; destination?: ReactNode; onApply: (stay: HotelStay) => void; pending?: boolean; idPrefix?: string }) {
  return <StaySearchForm key={`${stay.checkin}:${stay.checkout}:${stay.rooms}:${stay.guests}`} stay={stay} today={today} destination={destination} onApply={onApply} pending={pending} idPrefix={idPrefix} />;
}
function StaySearchForm({ stay, today, destination, onApply, pending, idPrefix }: { stay: HotelStay; today: string; destination?: ReactNode; onApply: (stay: HotelStay) => void; pending: boolean; idPrefix: string }) {
  const [draft, setDraft] = useState(stay);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (Boolean(draft.checkin) !== Boolean(draft.checkout) || draft.checkin && (draft.checkin < today || draft.checkout <= draft.checkin || (Date.parse(draft.checkout) - Date.parse(draft.checkin)) / 86400000 > 30)) { setError("ورود و خروج را برای اقامت بین ۱ تا ۳۰ شب انتخاب کن."); return; }
    if (draft.guests < draft.rooms) { setError("برای هر اتاق حداقل یک مهمان انتخاب کن."); return; }
    setError(""); onApply(draft);
  }
  return <form id={`${idPrefix}-search`} className={styles.searchForm} onSubmit={submit} aria-label="جست‌وجوی اقامت">
    <fieldset className={styles.searchFields} disabled={!ready || pending}>{destination}
      <HotelDatePicker id={`${idPrefix}-checkin`} label="تاریخ ورود" value={draft.checkin} min={today} onChange={checkin => setDraft(current => ({ ...current, checkin, checkout: !checkin || current.checkout <= checkin || current.checkout > hotelDayAfter(checkin, 30) ? "" : current.checkout }))} />
      <HotelDatePicker label="تاریخ خروج" value={draft.checkout} min={hotelDayAfter(draft.checkin || today, 1)} max={draft.checkin ? hotelDayAfter(draft.checkin, 30) : undefined} onChange={checkout => setDraft(current => ({ ...current, checkout }))} />
      <HotelGuestPicker guests={draft.guests} rooms={draft.rooms} onChange={selection => setDraft(current => ({ ...current, ...selection }))} />
      <button className={styles.primary} type="submit" disabled={pending}><HotelIcon kind="search" />{pending ? "در حال جست‌وجو…" : "جست‌وجوی اقامت"}</button>
    </fieldset>{error && <p className={styles.error} role="alert">{error}</p>}
  </form>;
}
export function HotelDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), heading = useRef<HTMLHeadingElement>(null), id = useId();
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = ref.current, overflow = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = "hidden"; heading.current?.focus();
    return () => { element?.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus(); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={id} onClose={onClose}>
    <header><div><span className={styles.eyebrow}>یک قدم تا درخواست اقامت</span><h2 id={id} ref={heading} tabIndex={-1}>{title}</h2></div><button type="button" onClick={onClose} aria-label="بستن خلاصه رزرو">×</button></header>{children}
  </dialog>;
}
export function CatalogError({ message, retry }: { message?: string; retry: () => void }) { return <div className={styles.empty} role="alert"><HotelIcon /><h2>{message ? "انتخاب اقامت را بررسی کن" : "دریافت هتل‌ها انجام نشد"}</h2><p>{message || "لطفاً چند لحظه بعد دوباره تلاش کن."}</p><button type="button" className={styles.primary} onClick={retry}>{message ? "اصلاح جست‌وجو" : "تلاش دوباره"}</button><Link className={styles.textLink} href="/contact?product=hotel">ارتباط با کارشناس</Link></div>; }
