"use client";

import { useRef, useState, type CSSProperties } from "react";
import { type DatedConfiguration, type Party } from "@/lib/dated-tour";
import { media, persianDate } from "./tour-model";
import { TourPhoto } from "./tour-interactions";
import { TourHotelDialog } from "./tour-hotel-dialog";
import { TourPartySelector } from "./tour-party-selector";
import s from "./dated-tour.module.css";

type Hotel = DatedConfiguration["hotels"][number];
export function canChooseDate(c:DatedConfiguration,id:string) {
  const date=c.departures.find(d=>d.id===id);
  return !!date && !["sold_out","closed"].includes(date.availability) && c.hotels.some(h=>h.departure_id===id);
}

export function DatedTourOptions({configuration:c,departure,hotel,party,onParty,onDate,onHotel,disabled}:{configuration:DatedConfiguration;departure:string;hotel:string;party:Party;onParty:(party:Party)=>void;onDate:(id:string)=>void;onHotel:(h:Hotel,party?:Party)=>void;disabled:boolean}) {
  const [search,setSearch]=useState(""),[stars,setStars]=useState(""),[board,setBoard]=useState(""),[region,setRegion]=useState("");
  const [details,setDetails]=useState<Hotel|null>(null);
  const trigger=useRef<HTMLButtonElement|null>(null);
  const selected=c.departures.find(d=>d.id===departure),flight=selected?.transport;
  const available=c.hotels.filter(h=>h.departure_id===departure);
  const members=(h:Hotel)=>h.stays||[h];
  const filtered=available.filter(h=>(!search||`${h.title} ${h.room}`.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim()))&&(!stars||members(h).some(s=>String(s.stars)===stars))&&(!board||members(h).some(s=>s.board===board))&&(!region||members(h).some(s=>s.location===region)));
  function close(){setDetails(null);trigger.current?.focus();}
  function selectDate(id:string){onDate(id);setSearch("");setStars("");setBoard("");setRegion("");}
  return <div className={s.options}>
    <section className={s.section} aria-labelledby="dated-dates-title">
      <header className={s.heading}><div><small>مرحله اول · زمان سفر</small><h2 id="dated-dates-title">تاریخ برگزاری را انتخاب کن</h2><p>پرواز و هتل‌های هر نوبت مطابق همان تاریخ نمایش داده می‌شوند.</p></div><span className={s.count}>{c.departures.length.toLocaleString("fa-IR")} نوبت</span></header>
      <div className={s.dates}>{c.departures.map(d=>{const selectable=canChooseDate(c,d.id);return <label key={d.id} className={s.date} data-selected={departure===d.id} data-disabled={!selectable}>
        <input type="radio" name="dated-departure" checked={departure===d.id} disabled={disabled||!selectable} onChange={()=>selectDate(d.id)}/>
        <span className={s.dateStatus}>{d.availability==="sold_out"?"تکمیل ظرفیت":d.availability==="closed"?"بسته":selectable?"قابل درخواست":"نرخ در حال تکمیل"}</span>
        <strong>{persianDate(d.date)}</strong><span>تا {persianDate(d.return_date)}</span>
      </label>;})}</div>
      {!c.departures.length&&<p className={s.empty}>در حال حاضر تاریخ آینده‌ای برای این تور اعلام نشده است.</p>}
      {selected&&<div className={s.flight} aria-label="رفت‌وبرگشت ثابت نوبت">
        <header><div><small>رفت‌وبرگشت تعیین‌شده برای این نوبت</small><h3>{flight?.carrier||"برنامه رفت‌وبرگشت تور"}</h3></div><span className={s.fixed}>پروازِ همین نوبت</span></header>
        <div className={s.legs}>{[false,true].map(back=><div className={s.leg} key={String(back)}>
          <div className={s.legHeading}><strong>{back?"برگشت":"رفت"}</strong></div>
          <div className={s.route}><div><small>مبدأ</small><b>{(back?flight?.destination:flight?.origin)||"در حال تکمیل"}</b><bdi>{(back?flight?.destination_airport:flight?.origin_airport)||""}</bdi></div><div className={s.routeCenter}><div className={s.carrier}>{(back?flight?.return_carrier_image:flight?.carrier_image)&&<div className={s.logo}><TourPhoto src={media((back?flight?.return_carrier_image:flight?.carrier_image)||"")} alt=""/></div>}<strong>{(back?flight?.return_carrier:flight?.carrier)||"اطلاعات شرکت در حال تکمیل"}</strong></div><span className={s.routeArrow} aria-hidden="true">←</span></div><div><small>مقصد</small><b>{(back?flight?.origin:flight?.destination)||"در حال تکمیل"}</b><bdi>{(back?flight?.origin_airport:flight?.destination_airport)||""}</bdi></div></div>
          <footer><span>{persianDate(back?selected.return_date:selected.date)}</span><bdi>{(back?flight?.return_time:flight?.outbound_time)||"ساعت اعلام نشده"}{(back?flight?.return_arrival_time:flight?.outbound_arrival_time)&&` ← ${back?flight?.return_arrival_time:flight?.outbound_arrival_time}`}</bdi></footer>
          {(back?flight?.return_number:flight?.outbound_number)&&<small>شماره سرویس: <bdi>{back?flight?.return_number:flight?.outbound_number}</bdi></small>}
        </div>)}</div>
        {(flight?.travel_class||!!flight?.luggage)&&<p className={s.flightFacts}>{flight?.travel_class&&<span>کلاس {flight.travel_class}</span>}{!!flight?.luggage&&<span>بار مجاز {flight.luggage.toLocaleString("fa-IR")} کیلوگرم</span>}</p>}
      </div>}
    </section>
    <section className={s.section} aria-labelledby="dated-hotels-title">
      <header className={s.heading}><div><small>مرحله دوم · انتخاب اقامت</small><h2 id="dated-hotels-title">هتل‌ها و قیمت این نوبت</h2><p>{selected?`${persianDate(selected.date)} تا ${persianDate(selected.return_date)} · قیمت هر نفر برای تمام شب‌های تور، همراه هزینه پرواز همان گروه` : "ابتدا تاریخ سفر را انتخاب کن."}</p></div></header>
      {!!available.length&&<div className={s.filters}>
        <label>جست‌وجوی هتل<input type="search" placeholder="نام هتل یا اتاق" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label>درجه هتل<select value={stars} onChange={e=>setStars(e.target.value)}><option value="">همه درجه‌ها</option>{[...new Set(available.flatMap(h=>members(h).map(s=>s.stars)))].sort().map(n=><option key={n} value={n}>{n?`${n.toLocaleString("fa-IR")} ستاره`:"درجه اعلام نشده"}</option>)}</select></label>
        <label>خدمات<select value={board} onChange={e=>setBoard(e.target.value)}><option value="">همه خدمات</option>{[...new Set(available.flatMap(h=>members(h).map(s=>s.board)))].sort().map(b=><option key={b}>{b}</option>)}</select></label>
        <label>منطقه<select value={region} onChange={e=>setRegion(e.target.value)}><option value="">همه مناطق</option>{[...new Set(available.flatMap(h=>members(h).map(s=>s.location)).filter(Boolean))].sort().map(r=><option key={r}>{r}</option>)}</select></label>
      </div>}
      <div className={s.hotels}>{filtered.map(h=><article key={h.id} className={s.hotel} data-selected={h.id===hotel}>
        {h.stays?<div className={s.combinedPackage}><header className={s.packageHeading}><strong>پکیج ترکیبی · {h.stays.length.toLocaleString("fa-IR")} اقامت</strong><span>قیمت مشترک برای تمام هتل‌ها و شب‌های این پکیج</span></header>{h.stays.map((stay,index)=><section key={`${stay.hotel_id}-${index}`} className={s.packageStay}><div className={s.stayHeading}><b>اقامت {(index+1).toLocaleString("fa-IR")}</b><span>{stay.destination} · {stay.nights.toLocaleString("fa-IR")} شب</span></div><HotelOverview hotel={{...h,...stay}} onDetails={(selected,button)=>{trigger.current=button;setDetails(selected);}}/></section>)}</div>:<HotelOverview hotel={h} onDetails={(selected,button)=>{trigger.current=button;setDetails(selected);}}/>}
        {h.stays&&<p className={s.packagePriceLabel}>تعداد مسافران و قیمت کل پکیج ترکیبی</p>}
        <TourPartySelector hotel={h} party={h.id===hotel?party:{double:0,single:0,extra:0,child_bed:0,child_no_bed:0,infant:0}} onChange={value=>h.id===hotel?onParty(value):onHotel(h,value)} disabled={disabled}/>
      </article>)}</div>
      {departure&&!filtered.length&&<div className={s.empty}>{available.length?<>هتلی با این فیلترها پیدا نشد. <button type="button" onClick={()=>{setSearch("");setStars("");setBoard("");setRegion("");}}>پاک‌کردن فیلترها</button></>:"نرخ هتل منتشرشده‌ای برای این تاریخ موجود نیست."}</div>}
    </section>
    {details&&<TourHotelDialog id={details.hotel_id} title={details.title} preview={details} onClose={close}/>}
  </div>;
}

function HotelOverview({hotel:h,onDetails}:{hotel:Hotel;onDetails:(hotel:Hotel,button:HTMLButtonElement)=>void}) {
  return <div className={s.hotelTop}><HotelCardGallery hotel={h} onDetails={button=>onDetails(h,button)}/><div className={s.hotelCopy}><div className={s.hotelHeading}><h3><bdi>{h.title}</bdi></h3>{h.stars>0&&<span className={s.stars}>{"★".repeat(h.stars)} <small>{h.stars.toLocaleString("fa-IR")} ستاره</small></span>}</div><p className={s.hotelLocation}>{h.location&&`${h.location} · `}<b><bdi>{h.board}</bdi></b> · <bdi>{h.room}</bdi></p>{h.summary&&<p className={s.description}>{h.summary}</p>}{h.amenities&&<ul className={s.chips}>{h.amenities.split(/\r?\n/).filter(Boolean).slice(0,5).map((a,i)=><li key={i}><span aria-hidden="true">✓</span>{a}</li>)}</ul>}</div></div>;
}

function HotelCardGallery({hotel:h,onDetails}:{hotel:Hotel;onDetails:(button:HTMLButtonElement)=>void}) {
  const images=[...new Set([h.image,...(h.gallery||[])].filter(Boolean))];
  const [index,setIndex]=useState(0);
  const active=Math.min(index,Math.max(0,images.length-1));
  return <div className={s.hotelGallery}><div className={s.hotelPhoto}><TourPhoto key={images[active]||h.id} src={media(images[active]||"")} alt={h.title}/>{images.length>1&&<div className={s.galleryArrows}><button type="button" aria-label={`تصویر قبلی ${h.title}`} onClick={()=>setIndex((active+images.length-1)%images.length)}>‹</button><button type="button" aria-label={`تصویر بعدی ${h.title}`} onClick={()=>setIndex((active+1)%images.length)}>›</button></div>}<button type="button" className={s.photoDetails} aria-haspopup="dialog" onClick={e=>onDetails(e.currentTarget)}>مشاهده جزئیات</button></div>{images.length>1&&<><div className={s.cardThumbnails} data-count={images.length} role="group" aria-label={`گالری تصاویر ${h.title}`}>{images.map((image,i)=>{let offset=(i-active+images.length)%images.length;if(offset>images.length/2)offset-=images.length;const visible=Math.abs(offset)<=2;return <button type="button" key={image} aria-label={`انتخاب تصویر ${(i+1).toLocaleString("fa-IR")} ${h.title}`} aria-pressed={i===active} aria-hidden={!visible} tabIndex={visible?0:-1} data-visible={visible} style={{"--offset":offset,"--depth":Math.abs(offset),zIndex:3-Math.abs(offset)} as CSSProperties} onClick={()=>setIndex(i)}><TourPhoto src={media(image)} alt="" thumbnail/></button>;})}</div><p className={s.galleryPosition} aria-live="polite">{(active+1).toLocaleString("fa-IR")} از {images.length.toLocaleString("fa-IR")} تصویر</p></>}</div>;
}
