"use client";
import { displayValue } from "@/lib/display-value";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { TourSymbol } from "./tour-symbol";
import { MobileSearchSheet } from "@/components/mobile-search-sheet";
import { isAvinaTourImage } from "@/lib/catalog-image";
import { recordPath } from "@/lib/readable-record-path";
import { TourPhoto } from "./tour-interactions";
import { boards, media } from "./tour-model";
import s from "./mobile-hotel-package.module.css";

type Stay = {
  title: string; image: string; room: string; board: string; stars: number;
  hotel_id: string; gallery?: string[]; location?: string; destination?: string; nights?: number;
  summary?: string; amenities?: string; rules?: string; profileId?: string; profileEnglishName?: string;
};
type PackageProps = {
  stays: Stay[]; passengers?: number; children: ReactNode; selected: boolean; disabled: boolean; onSelect: () => void;
};

const fa = (value: number) => value.toLocaleString("fa-IR");
const place = (stay: Stay) => [...new Set([stay.destination, stay.location].map(displayValue).filter(Boolean))].join(" · ");
const images = (stay: Stay) => [...new Set([stay.image, ...(stay.gallery || [])]
  .map(source => isAvinaTourImage(source) ? source : media(source)).filter(Boolean))];

function RoomFacts({stay}: {stay: Stay}) {
  const room = displayValue(stay.room), board = displayValue(stay.board);
  if (!room && !board) return null;
  return <div className={s.facts}>
    {room && <span><small>نوع اتاق</small><bdi>{stay.room}</bdi></span>}
    {board && <span><TourSymbol name="meal" size={14}/><small>خدمات</small><bdi title={boards[stay.board]}>{stay.board}</bdi></span>}
  </div>;
}

function HotelPhotos({stay, cover = false}: {stay: Stay; cover?: boolean}) {
  const photos = images(stay);
  const [position, setIndex] = useState(0);
  const index = position % (photos.length || 1);
  const touch = useRef<{x: number; y: number} | null>(null);
  const step = (delta: number) => setIndex(current => (current + delta + photos.length) % photos.length);
  if (!photos.length) return cover ? <div className={s.cover}>بدون تصویر</div> : null;
  return <div className={s.photos} role="group" aria-label="تصاویر هتل"
        onTouchStart={event => {
          const point = event.touches[0];
          touch.current = event.touches.length === 1 ? {x:point.clientX, y:point.clientY} : null;
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={event => {
          const start = touch.current;
          touch.current = null;
          if (!start || photos.length < 2) return;
          const point = event.changedTouches[0];
          const dx = point.clientX - start.x, dy = point.clientY - start.y;
          if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) step(dx > 0 ? 1 : -1);
        }}>
        <TourPhoto key={photos[index]} src={photos[index]} alt={`${stay.title}، تصویر ${fa(index+1)}`} eager={!cover} />
        {photos.length > 1 && <>
          <button type="button" aria-label="تصویر قبلی" onClick={() => step(-1)}>›</button>
          <button type="button" aria-label="تصویر بعدی" onClick={() => step(1)}>‹</button>
          <span role="status">{fa(index+1)} از {fa(photos.length)}</span>
        </>}
      </div>;
}

function StayDetails({stay, id, close}: {stay: Stay; id: string; close: () => void}) {
  return <MobileSearchSheet id={id} title={stay.title} kind="hotel" close={close}
    subtitle={<small>{[place(stay), stay.stars && fa(stay.stars) + " ستاره", stay.nights && fa(stay.nights) + " شب"].filter(Boolean).join(" · ")}</small>}>
    <div className={s.details}>
      <HotelPhotos stay={stay} />
      <RoomFacts stay={stay} />
      {displayValue(stay.summary) && <section><h3>دربارهٔ هتل</h3><p>{stay.summary}</p></section>}
      {displayValue(stay.amenities) && <section><h3>امکانات هتل</h3><p>{stay.amenities}</p></section>}
      {displayValue(stay.rules) && <section><h3>قوانین اقامت</h3><p>{stay.rules}</p></section>}
      {stay.profileId && <Link href={recordPath("hotels", stay.profileId, stay.title, stay.profileEnglishName)}
        prefetch={false}>مشاهدهٔ صفحهٔ هتل ←</Link>}
    </div>
  </MobileSearchSheet>;
}

export function MobileHotelPackage({stays, passengers, selected, disabled, onSelect, children}: PackageProps) {
  const [details, setDetails] = useState<Stay | null>(null);
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const combined = stays.length > 1;
  return <article className={s.package} data-single={!combined} data-selected={selected}>
    {combined && <header className={s.summary}>اقامت ترکیبی
      <span>{stays.map(stay => [stay.nights && fa(stay.nights) + " شب", place(stay) || stay.title].filter(Boolean).join(" ")).join(" + ")}</span>
    </header>}
    <ol className={s.stays} aria-label={combined ? "هتل‌ها به ترتیب اقامت" : "هتل تور"}>
      {stays.map((stay, index) => {
        const image = combined && images(stay)[0];
        const href = !combined && stay.profileId ? recordPath("hotels", stay.profileId, stay.title, stay.profileEnglishName) : "";
        const linkContent = <><span>جزئیات هتل</span><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="m10 4-4 4 4 4"/></svg></>;
        return <li key={`${stay.hotel_id}-${index}`} className={s.stay}>
          {!combined ? <HotelPhotos stay={stay} cover /> : <div className={s.cover}>{image ? <TourPhoto src={image} alt="" /> :
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 20V4m18 16v-8a3 3 0 0 0-3-3h-6v7M3 16h18"/><circle cx="7.5" cy="10" r="2.5"/></svg>}
          </div>}
          <div className={s.info}>
            {combined && <p>{[combined && "اقامت " + fa(index+1), stay.nights && fa(stay.nights) + " شب"].filter(Boolean).join(" · ")}</p>}
            <h3 dir={combined ? "auto" : "rtl"}>{href ? <Link href={href} prefetch={false}><bdi>{stay.title}</bdi></Link> : <bdi>{stay.title}</bdi>}</h3>
            {stay.stars > 0 && <span className={s.stars} role="img" aria-label={fa(stay.stars) + " ستاره"}>{"★".repeat(stay.stars)}</span>}
            <div className={s.location}>
              {place(stay) && (combined ? <span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>{place(stay)}</span> :
                <a className={s.map} href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(stay.title + " " + place(stay))} target="_blank" rel="noopener noreferrer"><span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>{place(stay)}</span></a>)}
              {href ? <Link href={href} prefetch={false} aria-label={`جزئیات هتل ${stay.title}`}>{linkContent}</Link> :
              <button type="button" aria-label={`جزئیات هتل ${stay.title}`} aria-haspopup="dialog"
                aria-expanded={details === stay} onClick={() => setDetails(stay)}>{linkContent}</button>}
            </div>
            <RoomFacts stay={stay} />
          </div>
        </li>;
      })}
    </ol>
    <button className={s.toggle} type="button" aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>
      مشاهده قیمت و انتخاب مسافر
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <div className={s.rates} id={id} hidden={!expanded}>{expanded && <>
      <p>{combined ? "قیمت‌ها برای هر نفر و کل این ترکیب اقامت است." : "قیمت‌ها برای هر نفر است."}
        {passengers !== undefined && <span>تعداد مسافران را با دکمه‌های + و − انتخاب کنید.</span>}
      </p>
      {children}
      {passengers !== 0 && <button className={s.select} type="button" disabled={disabled} onClick={onSelect}>{passengers ? "بررسی قیمت برای " + fa(passengers) + " نفر" : "انتخاب مسافران و بررسی قیمت"}</button>}
    </>}</div>
    {details && <StayDetails stay={details} id={id + "-hotel"} close={() => setDetails(null)} />}
  </article>;
}
