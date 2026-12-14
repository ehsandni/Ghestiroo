"use client";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { TourSymbol } from "../tours/tour-symbol";
import m from "./phone-profile.module.css";
import { displayValue } from "@/lib/display-value";
import { SectionNavigation } from "@/components/section-navigation";
import { PaymentModeChoice, type PaymentMode } from "@/components/payment-mode-choice";
import { checkoutPath } from "@/lib/checkout-path";
import { createSubmissionKey } from "@/lib/submission-key";
import { recordPath } from "@/lib/readable-record-path";

import Link from "next/link";
import { mixedMoney } from "@/lib/dated-tour";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useHotelFilters } from "./use-hotel-filters";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { currencyLabels, fa, hotelDate, hotelQuery, roomPlan, type Hotel, type HotelCatalog, type HotelMonths, type HotelRoom, type HotelSearch, type HotelStay } from "./hotel-model";
import { CatalogError, HotelDialog, HotelIcon, HotelImage, HotelStars, InstallmentPicker, PaymentSummary, StaySearch } from "./hotel-ui";
import styles from "./hotels.module.css";

function PhoneHotelHeader({hotel,photos}:{hotel:Hotel;photos:string[]}) {
  const [index,setIndex]=useState<number|null>(null);
  const [message,setMessage]=useState("");
  const start=useRef(0), lightbox=useRef<HTMLDialogElement>(null);
  const move=(step:number)=>setIndex(i=>((i??0)+step+photos.length)%photos.length);
  async function share(){
    const url=location.origin+location.pathname;
    try {
      if(navigator.share) {await navigator.share({title:hotel.title,url});return;}
      await navigator.clipboard.writeText(url);
      setMessage("پیوند هتل کپی شد");
    } catch(error){if((error as Error).name!=="AbortError") setMessage(url);}
  }
  return <>
    {!!photos.length && <div className={m.gallery} data-count={Math.min(3,photos.length)}>
      {photos.slice(0,3).map((photo,i)=><button type="button" key={photo} aria-label={i?"تصویر "+fa(i+1):"همه تصاویر ("+fa(photos.length)+")"} onClick={()=>{setIndex(i);lightbox.current?.showModal()}}>
        <HotelImage id={photo} alt={hotel.title}/>
        {!i && <span><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none" aria-hidden="true">{[1,9].flatMap(x=>[1,9].map(y=><rect key={x+"-"+y} x={x} y={y} width="6" height="6" rx="1"/>))}</svg>همه تصاویر ({fa(photos.length)})</span>}
      </button>)}
    </div>}
    <header className={m.identity} dir="ltr">
      <button type="button" aria-label="اشتراک‌گذاری هتل" onClick={share}><TourSymbol name="share" size={20}/></button>
      <HotelStars stars={hotel.stars}/>
      <h1 dir="auto">{hotel.title}</h1>
      {hotel.latin_title && hotel.latin_title.trim().toLowerCase()!==hotel.title.trim().toLowerCase() && <p>{hotel.latin_title}</p>}
      {hotel.city && <a href="#hotel-location"><HotelIcon kind="pin"/>{hotel.city}</a>}
      {message && <p role="status">{message}</p>}
    </header>
    <dialog className={m.lightbox} aria-label="تصاویر هتل" ref={lightbox} onClose={()=>setIndex(null)}><button type="button" aria-label="بستن تصاویر" onClick={()=>lightbox.current?.close()}>×</button>{index!==null && <>
      <div className={m.viewer} onTouchStart={e=>{start.current=e.touches[0].clientX}} onTouchEnd={e=>{const d=e.changedTouches[0].clientX-start.current;if(Math.abs(d)>50)move(Math.sign(d))}}>
        <HotelImage id={photos[index]} alt={hotel.title}/>
        {photos.length>1 && <><button type="button" onClick={()=>move(-1)}>قبلی</button><span aria-live="polite">{fa(index+1)} از {fa(photos.length)}</span><button type="button" onClick={()=>move(1)}>بعدی</button></>}
      </div>
    </>}</dialog>
  </>;
}

export function HotelDetail({ hotel, catalog, initial, publishedTours, resumeRoom = null }: { resumeRoom?: HotelRoom | null; hotel?: Hotel; catalog: HotelCatalog; initial: HotelSearch; publishedTours?: {id: string; title: string; englishName?: string}[] }) {
  const phone=usePhoneLayout();
  const [filters, setFilters] = useHotelFilters(initial, catalog.stay, hotel?.scope);
  const [selected, setSelected] = useState<HotelRoom | null>(resumeRoom), [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter(), pathname = usePathname(), { run, pending: checking } = usePurchaseGuard();
  const query = hotelQuery(filters, catalog.stay, selected?.external_id || initial.room);
  function reserve(room: HotelRoom) {
    if (!catalog.stay.checkin || !catalog.stay.checkout) {
      setNotice("برای ادامه رزرو، تاریخ ورود و خروج را انتخاب کن و جست‌وجوی اقامت را بزن.");
      document.getElementById("hotel-checkin")?.focus(); return;
    }
    setNotice("");
    void run(() => setSelected(room), { returnTo: `${pathname}?${hotelQuery(filters, catalog.stay, room.external_id)}#rooms` });
  }
  if (!hotel) return <div className={`${styles.page} ${styles.container}`}><CatalogError message={catalog.error} retry={() => catalog.error ? router.push(pathname) : router.refresh()} /><Link className={styles.textLink} href="/hotels">بازگشت به هتل‌ها</Link></div>;
  const gallery = [...new Set([hotel.image, ...(Array.isArray(hotel.gallery) ? hotel.gallery : [])].filter(Boolean))];
  const amenities = phone ? [...new Set(hotel.amenities.split(/[،,؛;•\n]+/).map(displayValue).filter(Boolean))] : hotel.amenities.split(/\r?\n/).filter(Boolean);
  const address=[...new Set([hotel.country,hotel.province,hotel.city,hotel.address].map(displayValue).filter(Boolean))].join("، ");
  const description=hotel.body || hotel.summary || "برای اطلاعات تکمیلی این هتل با کارشناس سفر در ارتباط باش.";
  const locationHeading=/(?:^|\n)[ \t]*موقعیت\s*(?:و\s*)?دسترسی[ \t]*[:：]?[ \t]*(?:\r?\n|$)/;
  const marker=locationHeading.exec(description);
  const about=marker ? description.slice(0,marker.index).trim() : description;
  const locationDescription=marker ? description.slice(marker.index+marker[0].length).trim() : "";
  const information=<><section className={phone?m.info:styles.infoSection} id="hotel-about">{!phone && <span className={styles.eyebrow}>بیشتر آشنا شو</span>}<h2>{phone?"درباره هتل":"دربارهٔ "+hotel.title}</h2><p>{phone ? about : description}</p>{Boolean(hotel.extra_fields?.length) && <dl className={styles.extraFields}>{hotel.extra_fields!.map(field => <div key={field.key}><dt>{field.label}</dt><dd>{typeof field.value === "number" ? fa(field.value) : field.value}</dd></div>)}</dl>}</section>
    {(!phone || amenities.length>0) && <section className={phone?m.info:styles.infoSection} id="hotel-amenities"><h2>امکانات هتل</h2>{amenities.length ? <ul className={phone?undefined:styles.amenities}>{amenities.map((item, index) => <li key={index}><span aria-hidden="true">✓</span>{item}</li>)}</ul> : <p>امکانات تکمیلی هنگام بررسی اقامت اعلام می‌شود.</p>}</section>}</>;
  return <div className={`${styles.page} ${styles.detailPage} ${phone?m.page:""}`}><div className={styles.container}>
    <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><Link href={`/hotels?${hotelQuery(filters, catalog.stay)}`}>هتل‌ها</Link><span aria-hidden="true">/</span><span><bdi>{hotel.title}</bdi></span></nav>
    {phone ? <PhoneHotelHeader hotel={hotel} photos={gallery}/> : <>
    <header className={styles.detailHeader}><div><HotelStars stars={hotel.stars} /><h1><bdi>{hotel.title}</bdi></h1>{hotel.latin_title && <p dir="ltr" className={styles.latin}>{hotel.latin_title}</p>}<p className={styles.location}><HotelIcon kind="pin" />{[hotel.country, hotel.province, hotel.city, hotel.address].filter(Boolean).join("، ")}</p></div><a className={styles.primary} href={publishedTours ? "#linked-tours" : "#rooms"}>{publishedTours ? "تورهای این هتل" : "مشاهده اتاق‌ها"} <HotelIcon kind="arrow" /></a></header>
    <div className={styles.gallery} data-multiple={gallery.length > 1}>{gallery.length ? gallery.slice(0, 3).map((id, index) => <HotelImage key={id} id={id} alt={index === 0 ? hotel.alt || hotel.title : `تصویر ${fa(index + 1)} از ${hotel.title}`} />) : <HotelImage />}</div>
    </>}
    {phone ? <>
      <SectionNavigation className={m.nav} label="بخش‌های هتل" sections={[
        
        {id:"hotel-about",label:"درباره هتل"},
        ...(amenities.length?[{id:"hotel-amenities",label:"امکانات"}]:[]),
        ...((address || locationDescription)?[{id:"hotel-location",label:"موقعیت"}]:[]),publishedTours ? {id:"linked-tours",label:"تورهای هتل"} : {id:"hotel-book",label:"رزرو هتل"}
      ]}/>
      {information}
      {(address || locationDescription) && <section className={m.info} id="hotel-location"><h2>موقعیت و دسترسی</h2>{locationDescription && <p>{locationDescription}</p>}{address && <><p dir="auto">{address}</p><a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(hotel.title+" "+address)} target="_blank" rel="noopener noreferrer"><HotelIcon kind="pin"/>نمایش روی نقشه</a></>}</section>}
    </> : <SectionNavigation className={styles.detailNav} label="بخش‌های هتل" sections={[
      publishedTours ? { id: "linked-tours", label: "تورهای این هتل" } : { id: "rooms", label: "اتاق‌ها و قیمت" },
      { id: "hotel-about", label: "دربارهٔ هتل" },
      { id: "hotel-amenities", label: "امکانات" },
      { id: "hotel-rules", label: "قوانین و شرایط" }
    ]} />}
    {publishedTours ? <section className={styles.infoSection} id="linked-tours"><h2>تورهای این هتل</h2><ul>{publishedTours.map(tour => <li key={tour.id}><Link href={recordPath("tours", tour.id, tour.title, tour.englishName) + "#choose-tour"}>{tour.title}</Link></li>)}</ul><p>اتاق‌ها و نرخ‌های مربوط به این هتل را در نوبت موردنظر تور ببین.</p></section> : <><section id="hotel-book" className={styles.stayPanel+" "+m.booking} aria-label="تاریخ و مهمانان اقامت"><div className={styles.sectionHeading}><div>{phone?<h2>تاریخ اقامت و مهمانان</h2>:<><span className={styles.eyebrow}>اقامت را به انتخابت نزدیک کن</span><h2>چه زمانی مهمان این هتل هستی؟</h2></>}</div></div><StaySearch stay={catalog.stay} today={catalog.today} pending={pending} onApply={stay => startTransition(() => router.push(`${pathname}?${hotelQuery(filters, stay)}#rooms`))} /><p className={styles.muted}>با جست‌وجو، قیمت کل برای تعداد شب‌ها، اتاق‌ها و مهمانان انتخاب‌شده به‌روز می‌شود.</p>{notice && <p className={styles.error} role="alert">{notice}</p>}</section>
    <section className={styles.resultsSection+" "+m.rooms} aria-labelledby="rooms"><div className={styles.sectionHeading}><div>{!phone && <span className={styles.eyebrow}>اتاقی متناسب با سفر تو</span>}<h2 id="rooms" tabIndex={-1}>اتاق‌ها و شرایط اقامت</h2><p>{catalog.stay.checkin ? `${hotelDate(catalog.stay.checkin)} تا ${hotelDate(catalog.stay.checkout)} · ${fa(catalog.stay.nights)} شب` : "برای دیدن قیمت کل اقامت، تاریخ ورود و خروج را انتخاب کن."}</p></div></div>
      <div className={styles.resultsLayout}><aside className={styles.sidebar}><InstallmentPicker months={filters.months} onChange={months => setFilters(current => ({ ...current, months }))} /><div className={styles.sidebarNote}><HotelIcon kind="bed" /><h3>{fa(catalog.stay.rooms)} اتاق برای {fa(catalog.stay.guests)} مهمان</h3><p>ظرفیت و خدمات هر گزینه را ببین؛ مبلغ نمایش‌داده‌شده برای کل اتاق است.</p></div></aside>
        <div className={styles.roomList} aria-busy={pending}>{hotel.rooms.length ? hotel.rooms.map(room => <article id={`room-${room.external_id}`} className={styles.roomCard} key={room.external_id} data-selected={initial.room === room.external_id} aria-label={room.room}>
          <div className={styles.roomMain}><span className={styles.roomIcon}><HotelIcon kind="bed" /></span><div><h3>{room.room}</h3><p className={displayValue(room.board) ? styles.muted : styles.muted+" desktop-only"}>{room.board || "خدمات پذیرایی ثبت نشده"}</p><div className={styles.roomFacts}><span>تا {fa(room.occupancy)} مهمان در هر اتاق</span>{room.bed && <span>{room.bed}</span>}{room.area > 0 && <span>{fa(room.area)} متر مربع</span>}</div>{room.amenities && <p className={styles.preserve}>{room.amenities}</p>}<span className={styles.badge}>{room.availability === "sold_out" ? "ظرفیت کافی موجود نیست" : room.availability === "on_request" ? "ظرفیت با استعلام" : "قابل درخواست"}</span></div></div>
          <div className={styles.roomPayment+" "+m.payment}><PaymentSummary plan={roomPlan(room, filters.months)} currency={room.currency} stay={catalog.stay} /><button type="button" className={styles.primary} disabled={!room.requestable || checking || pending} onClick={() => reserve(room)}>{room.requestable ? "رزرو این اتاق" : "غیرقابل درخواست"}<HotelIcon kind="arrow" /></button>{roomPlan(room, filters.months) && <small>اعتبار قیمت تا {hotelDate(room.valid_until)}</small>}</div>
          <details className={styles.roomDetails}><summary>جزئیات اتاق و شرایط رزرو <span aria-hidden="true">⌄</span></summary><div><h4>شرایط اقامت</h4><p>{room.conditions || "شرایط تکمیلی این اتاق هنگام بررسی درخواست اعلام می‌شود."}</p><h4>لغو و استرداد</h4><p>{room.refund_rules || hotel.refund_rules || "قوانین لغو باید پیش از تأیید رزرو از کارشناس دریافت شود."}</p><p>بازهٔ اقامت: {hotelDate(room.starts)} تا {hotelDate(room.ends)}</p>{hotel.local_charges && <><h4>هزینه‌های جداگانه</h4><p>{hotel.local_charges}</p></>}</div></details>
        </article>) : <div className={styles.empty}><HotelIcon kind="bed" /><h3>برای این انتخاب، اتاقی ثبت نشده است</h3><p>تاریخ یا تعداد مهمانان را تغییر بده یا شرایط اقامت را از کارشناس بپرس.</p><Link className={styles.primary} href="/contact?product=hotel">استعلام اقامت</Link></div>}</div>
      </div>
    </section>
    </>}
    {!!hotel.tour_rates?.length&&<section className={styles.infoSection}><h2>تورهای این هتل و تعرفه مسافران</h2><p>این مبالغ برای تمام شب‌های تور و شامل پرواز مطابق گروه مسافر هستند؛ با نرخ هر اتاق در هر شب تفاوت دارند.</p>{hotel.tour_rates.map(rate=><article className={styles.roomCard} key={`${rate.tour_id}-${rate.id}`}><div className={styles.roomMain}><div><h3>{rate.tour_title}</h3>{rate.stays&&<p><strong>قیمت مشترک پکیج ترکیبی</strong> · {rate.stays.map(s=>`${s.title} (${s.nights.toLocaleString("fa-IR")} شب)`).join(" + ")}</p>}<p>{hotelDate(rate.departure.date)} تا {hotelDate(rate.departure.return_date)} · {rate.room} · {rate.board}</p><dl>{rate.categories.map(c=><div key={c.group}><dt>{c.label}</dt><dd><bdi>{mixedMoney(c.components)}</bdi></dd></div>)}</dl><Link className={styles.primary} href={`${recordPath("tours", rate.tour_id, rate.tour_title)}?departure=${rate.departure_id}&hotel=${rate.id}#choose-tour`}>انتخاب تور و ترکیب مسافران</Link></div></div></article>)}</section>}
    {!phone && information}
    <section className={phone?m.info:styles.infoSection} id="hotel-rules"><h2>قوانین و شرایط هتل</h2><div className={styles.times}><span>تحویل اتاق <b dir="ltr">{hotel.check_in || "نیازمند استعلام"}</b></span><span>تخلیه اتاق <b dir="ltr">{hotel.check_out || "نیازمند استعلام"}</b></span></div><p>{hotel.rules || "قوانین پذیرش پیش از تأیید رزرو بررسی می‌شوند."}</p>{hotel.refund_rules && <><h3>لغو و استرداد</h3><p>{hotel.refund_rules}</p></>}{[hotel.reception_documents, hotel.passport_notes, hotel.entry_requirements, hotel.local_charges].filter(Boolean).map((text, index) => <p key={index}>{text}</p>)}</section>
  </div>{selected && <HotelRequest hotel={hotel} room={selected} months={filters.months} stay={catalog.stay} returnTo={`${pathname}?${query}#rooms`} onClose={() => setSelected(null)} />}</div>;
}

function HotelRequest({ hotel, room, months, stay, returnTo, onClose }: { hotel: Hotel; room: HotelRoom; months: HotelMonths; stay: HotelStay; returnTo: string; onClose: () => void }) {
  const [paymentMode,setPaymentMode]=useState<PaymentMode>("installments");
  const [sending, setSending] = useState(false), [error, setError] = useState(""), [stale, setStale] = useState(false), [result, setResult] = useState("");
  const key = useRef<string | null>(null), inFlight = useRef(false);
  const { run } = usePurchaseGuard(), router = useRouter();
  const plan = roomPlan(room, months);
  async function submit() {
    if (inFlight.current) return;
    inFlight.current = true; setSending(true); setError("");
    try {
      key.current ||= createSubmissionKey();
      const response = await fetch("/hotels/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ submission_key: key.current, hotel_id: hotel.id, version: hotel.version, room_id: room.external_id, checkin: stay.checkin, checkout: stay.checkout, rooms: stay.rooms, guests: stay.guests, ...(stay.roomGuests ? {room_guests:stay.roomGuests} : {}), months, quote: plan || null }) });
      const body = await response.json();
      if (!response.ok) { setStale(response.status === 409 || response.status === 410); throw new Error(typeof body.detail === "string" ? body.detail : "ثبت درخواست انجام نشد."); }
      if (!body.ok || typeof body.id !== "string") throw new Error("تأیید ثبت دریافت نشد؛ دوباره تلاش کن.");
      const next = checkoutPath(body.id, paymentMode);
      setResult(body.id);
      router.push(next);
    } catch (error) { setError(error instanceof Error ? error.message : "ارتباط کامل نشد؛ دوباره تلاش کن."); }
    finally { inFlight.current = false; setSending(false); }
  }
  return <HotelDialog title={result ? "درخواست اقامت ثبت شد" : "خلاصهٔ درخواست رزرو"} onClose={onClose}>{result ? <div className={styles.success} role="status"><span aria-hidden="true">✓</span><h3>انتخابت به کارشناس سفر رسید.</h3><p>پاسخ و ادامهٔ مراحل رزرو را در درخواست‌های حساب خودت پیگیری کن.</p><p className={styles.muted}>ثبت درخواست به معنی رزرو قطعی یا پرداخت نیست.</p><Link className={styles.primary} href="/dashboard/requests">پیگیری درخواست</Link></div> : <><h3><bdi>{hotel.title}</bdi> · {room.room}</h3><p>{hotelDate(stay.checkin)} تا {hotelDate(stay.checkout)}</p><p className={styles.muted}>{room.board}</p><PaymentModeChoice value={paymentMode} onChange={setPaymentMode} disabled={sending}/>{paymentMode==="cash" ? <p>{plan ? `قیمت نقدی ${plan.cash.toLocaleString("fa-IR")} ${currencyLabels[room.currency]||room.currency}` : "قیمت نقدی پس از تأیید کارشناس"} · بدون سود و چک</p> : <PaymentSummary plan={plan} currency={room.currency} stay={stay} />}<p className={styles.preserve}>{room.conditions}</p><p className={styles.preserve}>{room.refund_rules || hotel.refund_rules || "شرایط لغو باید از کارشناس تأیید شود."}</p>{hotel.local_charges && <p>{hotel.local_charges}</p>}<p className={styles.requestNote}>درخواست برای بررسی ظرفیت و هماهنگی رزرو ارسال می‌شود. تأیید نهایی پس از بررسی شرایط و طی مراحل قرارداد است.</p>{error && <p className={styles.error} role="alert">{error}</p>}{stale ? <button type="button" className={styles.primary} onClick={() => { onClose(); router.refresh(); }}>دریافت قیمت و شرایط تازه</button> : <button type="button" className={styles.primary} aria-busy={sending} disabled={sending} onClick={() => void run(submit, { returnTo })}>{sending ? "در حال ثبت درخواست…" : plan ? "تأیید و ارسال درخواست رزرو" : "ارسال درخواست استعلام و رزرو"}</button>}</>}</HotelDialog>;
}
