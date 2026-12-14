"use client";

import { useState, type CSSProperties } from "react";
import { PhoneHotelFilters, emptyFilters, matchesStay } from "./phone-hotel-filters";
import filterStyles from "./phone-hotel-filters.module.css";
import Link from "next/link";
import { isAvinaTourImage } from "@/lib/catalog-image";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileHotelPackage } from "./mobile-hotel-package";
import { recordPath } from "@/lib/readable-record-path";
import { fareLabels } from "@/lib/dated-tour";
import { FarePrice } from "./tour-fare-price";
import { HotelPaymentDialog } from "./hotel-payment-dialog";
import layout from "./hotel-packages.module.css";
import { type Party } from "@/lib/dated-tour";
import { formattedTourPrice } from "./tour-price";
import { avinaMoney, avinaRateLabel, type AvinaTourOptions } from "./avina-tour-model";
import { media, persianDate } from "./tour-model";
import { TourPhoto } from "./tour-interactions";
import { PhoneTourFlight } from "./phone-tour-flight";
import { TourSymbol } from "./tour-symbol";
const emptyParty: Party = {double:0,single:0,extra:0,child_bed:0,child_no_bed:0,infant:0};
import { TourPartySelector } from "./tour-party-selector";
import phoneStyles from "./phone-tour.module.css";
import { TourFlightTicket } from "./tour-flight-ticket";
import { PublishedHotelBooking } from "./published-hotel-booking";
import s from "./dated-tour.module.css";

type Hotel = AvinaTourOptions["hotels"][number];
export function canChooseDate(c:AvinaTourOptions,id:string) {
  const date=c.departures.find(d=>d.id===id);
  return !!date && !["sold_out","closed"].includes(date.availability) && c.hotels.some(h=>h.departure_id===id);
}

export function DatedTourOptions({configuration:c,departure,hotel,party,onParty,onDate,onHotel,disabled,readOnly = false,applicationPath,bookingStatus}:{configuration:AvinaTourOptions;departure:string;hotel:string;party:Party;onParty:(party:Party)=>void;onDate:(id:string)=>void;onHotel:(h:Hotel,party?:Party)=>void;disabled:boolean;readOnly?:boolean;applicationPath?:string;bookingStatus?:string}) {
  const [search,setSearch]=useState(""),[stars,setStars]=useState(""),[board,setBoard]=useState(""),[region,setRegion]=useState("");
  const [viewHotel,setViewHotel]=useState<Hotel|null>(null);
  const phone = usePhoneLayout();
  const selected=c.departures.find(d=>d.id===departure);
  const nights = selected ? Math.round((Date.parse(selected.return_date)-Date.parse(selected.date))/86400000) : undefined;
  const available=c.hotels.filter(h=>h.departure_id===departure);
  const members=(h:Hotel)=>h.stays||[h];
  const [mobileFilters,setMobileFilters] = useState(emptyFilters);
  const filtered = available.filter(h => {
    if (phone) return members(h).some(stay=>matchesStay(stay,mobileFilters));
    const matches = !search || `${h.title} ${h.room}`.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim());
    return matches && (!stars || members(h).some(stay => String(stay.stars) === stars))
      && (!board || members(h).some(stay => stay.board === board))
      && (!region || members(h).some(stay => stay.location === region));
  });
  const [drafts,setDrafts] = useState<Record<string, Party>>({});
  function chooseHotel(h: Hotel) {
    if (readOnly) setViewHotel(h);
    else onHotel(h);
  }
  function selectDate(id:string){onDate(id);setDrafts({});setSearch("");setStars("");setBoard("");setRegion("");setMobileFilters(emptyFilters);}
  const dateField = <>
          {!readOnly && (!phone || c.departures.length > 1 || !selected) && <label className={layout.departureFilter}>تاریخ برگزاری
            <select value={selected?.id ?? ""} disabled={disabled || !c.departures.some(d => canChooseDate(c, d.id))} onChange={event => selectDate(event.target.value)}>
              <option value="" disabled>{c.departures.length ? "انتخاب تاریخ سفر" : "تاریخی اعلام نشده است"}</option>
              {c.departures.map(d => {
                const selectable = canChooseDate(c, d.id);
                const status = d.availability === "sold_out" ? "تکمیل ظرفیت" : d.availability === "closed" ? "بسته" : "نرخ در حال تکمیل";
                return <option key={d.id} value={d.id} disabled={!selectable}>
                  {`${persianDate(d.date)} تا ${persianDate(d.return_date)}${selectable ? "" : ` · ${status}`}`}
                </option>;
              })}
            </select>
          </label>}
  </>;
  const filters = <div className={layout.filters}>{dateField}
          {available.length > 0 && <>
            {!phone && <h3>فیلتر هتل‌ها</h3>}
        <label>جست‌وجوی هتل<input type="search" placeholder="نام هتل یا اتاق" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label>درجه هتل<select value={stars} onChange={e=>setStars(e.target.value)}><option value="">همه درجه‌ها</option>{[...new Set(available.flatMap(h=>members(h).map(s=>s.stars)))].filter(n=>!phone || n>0).sort().map(n=><option key={n} value={n}>{n?`${n.toLocaleString("fa-IR")} ستاره`:"درجه اعلام نشده"}</option>)}</select></label>
        <label>خدمات<select value={board} onChange={e=>setBoard(e.target.value)}><option value="">همه خدمات</option>{[...new Set(available.flatMap(h=>members(h).map(s=>s.board)))].sort().map(b=><option key={b}>{b}</option>)}</select></label>
        <label>منطقه<select value={region} onChange={e=>setRegion(e.target.value)}><option value="">همه مناطق</option>{[...new Set(available.flatMap(h=>members(h).map(s=>s.location)).filter(Boolean))].sort().map(r=><option key={r}>{r}</option>)}</select></label>
          </>}
        </div>;
  return <div className={s.options}>
    <section className={s.section} aria-labelledby="dated-hotels-title">
      {phone ? <>
        {selected?.transport && <PhoneTourFlight departure={selected}/>}
        <header className={phoneStyles.hotelHeading} id="tour-hotels" data-program>
          <h2 id="dated-hotels-title">انتخاب هتل و اتاق</h2>
          <p><TourSymbol name="calendar"/>{selected ? "تاریخ سفر: "+persianDate(selected.date)+" تا "+persianDate(selected.return_date) : "ابتدا تاریخ سفر را انتخاب کنید."}</p>
        </header>
      </> : <header className={s.heading}><div><h2 id="dated-hotels-title">هتل‌ها و قیمت این نوبت</h2><p>{selected?`${persianDate(selected.date)} تا ${persianDate(selected.return_date)} · قیمت هر نفر برای تمام شب‌های تور، همراه هزینه پرواز همان گروه` : "ابتدا تاریخ سفر را انتخاب کن."}</p></div></header>}
      <div className={layout.columns}>{!phone ? <aside className={layout.sidebar}>
        {selected?.transport && <div className={layout.flight}><TourFlightTicket departure={selected}/></div>}
        {(!readOnly || available.length > 0) && filters}
      </aside> : (available.length > 1 || (!readOnly && (c.departures.length > 1 || !selected))) &&
        <details className={filterStyles.panel} open={!selected}>
          <summary>{available.length > 1 ? "فیلتر هتل‌ها" : "انتخاب تاریخ سفر"}</summary>
          {!readOnly && (c.departures.length > 1 || !selected) && <div className={layout.filters}>{dateField}</div>}
          {available.length > 1 && <PhoneHotelFilters key={departure+JSON.stringify(mobileFilters)} stays={available.map(members).flat()}
            applied={mobileFilters} apply={setMobileFilters}/>}
        </details>}
      <div className={layout.results}><div data-tour-hotel-list className={s.hotels}>{filtered.map(h=>{
        const guests = !phone || readOnly || hotel === h.id ? party : drafts[h.id] ?? emptyParty;
        return phone ?
        <MobileHotelPackage key={h.id} stays={h.stays || [{ ...h, nights }]} selected={h.id === hotel}
          passengers={readOnly ? undefined : Object.values(guests).reduce((a,b)=>a+b,0)} disabled={disabled} onSelect={() => readOnly ? chooseHotel(h) : onHotel(h, guests)}>
          {readOnly ? <PublishedRates hotel={h}/> : <TourPartySelector inline hotel={h} party={guests} disabled={disabled}
            onChange={next=>{
              setDrafts(previous=>({...previous,[h.id]:next}));
              if (hotel===h.id) {
                if (next.double + next.single + next.extra) onParty(next);
                else onDate(departure);
              }
            }}/>}
        </MobileHotelPackage> : <article key={h.id} className={s.hotel} data-selected={h.id===hotel}>
        {h.stays?<div className={s.combinedPackage}>{h.stays.map((stay,index)=><section key={`${stay.hotel_id}-${index}`} className={s.packageStay}><HotelOverview nights={stay.nights} hotel={{...h,...stay}}/></section>)}</div>:<HotelOverview nights={nights} hotel={h}/>}
        <PublishedRates hotel={h}/>
        <footer className={layout.actions}>
          <button type="button" disabled={disabled} onClick={() => chooseHotel(h)}>خرید</button>
        </footer>
      </article>;})}</div>
      {departure&&!filtered.length&&<div className={s.empty}>{available.length?<>هتلی با این فیلترها پیدا نشد. <button type="button" onClick={()=>{setSearch("");setStars("");setBoard("");setRegion("");setMobileFilters(emptyFilters);}}>پاک‌کردن فیلترها</button></>:"نرخ هتل منتشرشده‌ای برای این تاریخ موجود نیست."}</div>}
      </div></div>
    </section>
    {viewHotel && <HotelPaymentDialog title={viewHotel.title} onClose={()=>setViewHotel(null)}>
      <PublishedHotelBooking hotel={viewHotel} applicationPath={applicationPath} status={bookingStatus} capacity={selected?.capacity ?? 0}/>
    </HotelPaymentDialog>}
  </div>;
}

function PublishedRates({hotel}: {hotel: Hotel}) {
  const rates = hotel.publishedRates?.map(rate => ({key:rate.id,label:avinaRateLabel(rate),price:formattedTourPrice(rate.total, avinaMoney)}))
    ?? hotel.categories.map(rate => ({key:rate.group,label:fareLabels[rate.group],price:<FarePrice components={rate.components}/>}));
  if (!rates.length) return <p className={s.empty}>استعلام نرخ</p>;
  return <dl className={layout.prices}>{rates.map(rate=><div key={rate.key}><dt>{rate.label}</dt><dd>{rate.price}</dd></div>)}</dl>;
}

function HotelOverview({hotel:h,nights}:{hotel:Hotel;nights?:number}) {
  return <div className={layout.overview}><HotelCardGallery hotel={h}/><div className={s.hotelCopy}><div className={s.hotelHeading}><h3>{h.profileId ? <Link href={recordPath("hotels", h.profileId, h.title, h.profileEnglishName)}><bdi>{h.title}</bdi></Link> : <bdi>{h.title}</bdi>}</h3>{h.stars>0&&<span className={layout.hotelStars} role="img" aria-label={`هتل ${h.stars.toLocaleString("fa-IR")} ستاره`}><span aria-hidden="true">{"★".repeat(h.stars)}</span></span>}</div><p className={s.hotelLocation}>{h.location&&`${h.location} · `}<b><bdi>{h.board}</bdi></b> · <bdi>{h.room}</bdi>{!!nights && nights>0 && <> · {nights.toLocaleString("fa-IR")} شب</>}</p></div></div>;
}

function HotelCardGallery({hotel:h}:{hotel:Hotel}) {
  const images=[...new Set([h.image,...(h.gallery||[])].filter(Boolean))];
  const [index,setIndex]=useState(0);
  const active=Math.min(index,Math.max(0,images.length-1));
  const source = (image: string) => isAvinaTourImage(image) ? image : media(image);
  return <div className={s.hotelGallery}><div className={s.hotelPhoto}><TourPhoto key={images[active]||h.id} src={source(images[active]||"")} alt={h.title} eager={Boolean(h.publishedRates)}/>{images.length>1&&<div className={s.galleryArrows}><button type="button" aria-label={`تصویر قبلی ${h.title}`} onClick={()=>setIndex((active+images.length-1)%images.length)}>‹</button><button type="button" aria-label={`تصویر بعدی ${h.title}`} onClick={()=>setIndex((active+1)%images.length)}>›</button></div>}</div>{images.length>1&&<><div className={s.cardThumbnails} data-count={images.length} role="group" aria-label={`گالری تصاویر ${h.title}`}>{images.map((image,i)=>{let offset=(i-active+images.length)%images.length;if(offset>images.length/2)offset-=images.length;const visible=Math.abs(offset)<=2;return <button type="button" key={image} aria-label={`انتخاب تصویر ${(i+1).toLocaleString("fa-IR")} ${h.title}`} aria-pressed={i===active} aria-hidden={!visible} tabIndex={visible?0:-1} data-visible={visible} style={{"--offset":offset,"--depth":Math.abs(offset),zIndex:3-Math.abs(offset)} as CSSProperties} onClick={()=>setIndex(i)}><TourPhoto src={source(image)} alt="" thumbnail/></button>;})}</div><p className={s.galleryPosition} aria-live="polite">{(active+1).toLocaleString("fa-IR")} از {images.length.toLocaleString("fa-IR")} تصویر</p></>}</div>;
}
