"use client";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileDateRange } from "@/components/mobile-date-range";
import { cleanHotelStay } from "@/lib/search-box-filters";
import { SearchItem, useManagedSearch } from "@/components/managed-search";
import { PaymentChoiceBox, PaymentEstimate } from "@/components/payment-choice";
import { TomanEquivalent } from "@/components/toman-equivalent";

import Image from "next/image";
import { catalogImage, isAvinaTourImage } from "@/lib/catalog-image";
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
  const imageSrc = id ? ((/^https?:\/\//i.test(id) || isAvinaTourImage(id)) ? id : `/api/catalog/media/${encodeURIComponent(id)}`) : "/images/home-hero/hero-hotel.webp";
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const Photo = hero ? HeroArtwork : Image;
  return <div className={`${styles.image} ${className}`}>
    {failedSource !== source && (id || hero) ? <Photo quality={75} src={catalogImage(imageSrc,hero?1600:640)} alt={alt} fill sizes={hero ? "100vw" : "(max-width: 760px) 100vw, 40vw"} unoptimized={Boolean(id) && !isAvinaTourImage(imageSrc)} loading="lazy" onError={() => setFailedSource(source)} /> : <div className={styles.imageFallback}><HotelIcon /><span>تصویر هتل</span></div>}
  </div>;
}
export function HotelStars({ stars }: { stars: number }) { return stars > 0 && stars <= 5 ? <span className={styles.stars} aria-label={`${fa(stars)} ستاره`}><span aria-hidden="true">{"★".repeat(stars)}</span><small>{fa(stars)} ستاره</small></span> : null; }

export function InstallmentPicker({ months, onChange }: { months: HotelMonths; onChange: (months: HotelMonths) => void }) {
  return <PaymentChoiceBox months={months} onMonthsChange={value => onChange(value as HotelMonths)} />;
}
export function PaymentSummary({ plan, currency, stay, starting = false, compact = false }: { plan?: HotelPlan; currency: string; stay: HotelStay; starting?: boolean; compact?: boolean }) {
  if (!plan) return <div className={styles.inquiry}><strong>قیمت با استعلام</strong><p>شرایط پرداخت پس از بررسی تاریخ و اتاق اعلام می‌شود.</p></div>;
  return <div className={styles.payment}><PaymentEstimate cash={plan.cash} interestBps={plan.interest_bps} currency={currency} months={plan.months} upfront={plan.upfront_extra || 0} /><p className={styles.priceBasis}>{stay.checkin && stay.checkout ? `${fa(stay.rooms)} اتاق × ${fa(stay.nights)} شب · ${fa(stay.guests)} مهمان` : "قیمت هر شب؛ تاریخ اقامت را انتخاب کن"}</p></div>;
}
export function StaySearch({ stay, today, destination, onApply, pending = false, idPrefix = "hotel" }: { stay: HotelStay; today: string; destination?: ReactNode; onApply: (stay: HotelStay) => void; pending?: boolean; idPrefix?: string }) {
  return <StaySearchForm key={`${stay.checkin}:${stay.checkout}:${stay.rooms}:${stay.guests}:${JSON.stringify(stay.roomGuests)}`} stay={stay} today={today} destination={destination} onApply={onApply} pending={pending} idPrefix={idPrefix} />;
}
function StaySearchForm({ stay, today, destination, onApply, pending, idPrefix }: { stay: HotelStay; today: string; destination?: ReactNode; onApply: (stay: HotelStay) => void; pending: boolean; idPrefix: string }) {
  const management = useManagedSearch("hotel");
  const phone = usePhoneLayout();
  const [rawDraft, setDraft] = useState(stay);
  const draft = cleanHotelStay(management, rawDraft);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  function submit(event: FormEvent) {
    event.preventDefault();
    if ((management.isShown("checkin") && management.isShown("checkout") && Boolean(draft.checkin) !== Boolean(draft.checkout)) || (draft.checkin && draft.checkin < today) || (draft.checkout && draft.checkout <= today) || (draft.checkin && draft.checkout && (draft.checkout <= draft.checkin || (Date.parse(draft.checkout) - Date.parse(draft.checkin)) / 86400000 > 30))) { setError("ورود و خروج را برای اقامت بین ۱ تا ۳۰ شب انتخاب کن."); return; }
    if (draft.guests < draft.rooms) { setError("برای هر اتاق حداقل یک مهمان انتخاب کن."); return; }
    setError(""); onApply(draft);
  }
  return <form id={`${idPrefix}-search`} className={styles.searchForm} onSubmit={submit} aria-label="جست‌وجوی اقامت">
    <fieldset className={styles.searchFields} disabled={!ready || pending} data-managed-grid data-phone-fields="hotel"><SearchItem service="hotel" field="destination">{destination}</SearchItem>
      {phone && !management.editing && management.isShown("checkin") && management.isShown("checkout") ?
        <SearchItem service="hotel" field="checkin"><MobileDateRange min={today} hotel range start={draft.checkin} end={draft.checkout}
          onChange={(checkin,checkout) => setDraft(current => ({...current,checkin,checkout}))}/></SearchItem>
        : <>
      <SearchItem service="hotel" field="checkin"><HotelDatePicker id={`${idPrefix}-checkin`} label="تاریخ ورود" value={draft.checkin} min={today} onChange={checkin => setDraft(current => ({ ...current, checkin, checkout: !checkin || current.checkout <= checkin || current.checkout > hotelDayAfter(checkin, 30) ? "" : current.checkout }))} /></SearchItem>
      <SearchItem service="hotel" field="checkout"><HotelDatePicker label="تاریخ خروج" value={draft.checkout} min={hotelDayAfter(draft.checkin || today, 1)} max={draft.checkin ? hotelDayAfter(draft.checkin, 30) : undefined} onChange={checkout => setDraft(current => ({ ...current, checkout }))} /></SearchItem>
      </>}
      <SearchItem service="hotel" field="guests"><HotelGuestPicker guests={draft.guests} rooms={draft.rooms} roomGuests={draft.roomGuests} onChange={selection => setDraft(current => ({ ...current, ...selection }))} /></SearchItem>
      <SearchItem service="hotel" field="submit"><button aria-label={phone ? "جست‌وجوی هتل" : "جست‌وجوی اقامت"} className={styles.primary} type="submit" aria-busy={pending} disabled={pending}><HotelIcon kind="search" />{pending ? "در حال جست‌وجو…" : <><span className="desktop-only">جستجو</span><span className="phone-only">جست‌وجوی هتل</span></>}</button></SearchItem>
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
