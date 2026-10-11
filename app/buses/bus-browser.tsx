"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { BusIcon, PlacePicker, TravelDate } from "@/components/buses/controls";
import { ServiceCard, ServiceDetails } from "@/components/buses/service";
import { BusRequest } from "@/components/buses/request";
import { availabilityLabels, comparisonCurrency, digits, filterOffers, initialFilters, matchesPlace, placeOptions, validDate, type BusCatalog, type BusOffer, type Filters } from "./model";
import s from "@/components/buses/buses.module.css";

export function BusBrowser({ catalog, initial, today, unavailable }: { catalog:BusCatalog; initial:Record<string,string>; today:string; unavailable:boolean }) {
  const [filters,setFilters]=useState(()=>initialFilters(initial)), [details,setDetails]=useState<BusOffer|null>(null), [selected,setSelected]=useState<BusOffer|null>(null), [error,setError]=useState("");
  const results=useRef<HTMLHeadingElement>(null);
  const lastService=useRef("");
  const [serviceChanged,setServiceChanged]=useState(false);
  const { run } = usePurchaseGuard();
  function selectService(offer:BusOffer) {
    const query = new URLSearchParams(Object.entries(filters).filter(([,v])=>!!v)); query.set("service", offer.id);
    void run(() => { setServiceChanged(!!lastService.current && lastService.current!==offer.id); lastService.current=offer.id; setDetails(null); setSelected(offer); }, { returnTo: `/buses?${query}` });
  }
  useEffect(() => {
    const offer = catalog.offers.find(o => o.id === initial.service && !["closed", "sold_out"].includes(o.availability));
    if (offer) selectService(offer);
    // Resume the selected service once on return from account completion, not on filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.service]);
  const intro=catalog.content.find(c=>c.section === "intro");
  const scoped=catalog.offers.filter(o=>o.scope === filters.scope);
  const routeScoped=scoped.filter(o=>matchesPlace(o.origin,filters.origin)&&matchesPlace(o.destination,filters.destination)&&(!filters.date||o.departure_date===filters.date));
  const currency=comparisonCurrency(routeScoped), found=filterOffers(catalog.offers,filters);
  const origins=placeOptions(scoped,"origin"), destinations=placeOptions(scoped.filter(o=>matchesPlace(o.origin,filters.origin)),"destination");
  const foreign=catalog.offers.some(o=>o.scope === "international");
  const destinationsContent=catalog.content.filter(c=>c.section === "destination" && scoped.some(o=>o.destination.city_id===c.city));
  const quick=destinationsContent.length ? destinationsContent.map(c=>({id:c.city,title:c.title,body:c.body,image:c.image,alt:c.alt})) : [...new Map(scoped.map(o=>[o.destination.city_id,{id:o.destination.city_id,title:o.destination.city,body:o.destination.title,image:"",alt:""}])).values()];
  function commit(next:Filters) { setFilters(next); setError(""); const query=new URLSearchParams(Object.entries(next).filter(([,v])=>!!v)); window.history.pushState(null,"",`/buses?${query}`); }
  function change<K extends keyof Filters>(key:K,value:Filters[K]) { commit({...filters,[key]:value}); }
  useEffect(()=>{ const restore=()=>{ setFilters(initialFilters(Object.fromEntries(new URLSearchParams(window.location.search)))); setSelected(null); setDetails(null); }; window.addEventListener("popstate",restore); return()=>window.removeEventListener("popstate",restore); },[]);
  const options=(pairs:[string,string][])=>[...new Map(pairs).entries()];
  const selectFilter=(label:string,key:keyof Filters,values:[string,string][]) => <label>{label}<select value={filters[key]} onChange={e=>change(key,e.target.value)}><option value="">همه</option>{options(values).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
  return <div className={s.page}><section className={s.hero}><div className={s.heroText}><span className={s.eyebrow}><BusIcon/> سفر زمینی، با خیال روشن</span><h1>{intro?.title || "مسیر بعدی‌ات را انتخاب کن"}</h1><p>{intro?.body || "بلیط اتوبوس با یک پیش‌پرداخت و ۱۲ قسط ماهانه؛ مسیر، پایانه و شرایط سفر را کنار هم ببین."}</p><div className={s.heroBadges}><span>۱۲ قسط ماهانه</span><span>انتخاب آگاهانه مسیر و صندلی</span></div></div><div className={s.heroArt}><Image src={intro?.image ? `/api/catalog/media/${intro.image}` : "/images/home-hero/hero-bus.webp"} alt={intro?.alt || "اتوبوس در مسیر سفر"} fill sizes="(max-width: 700px) 100vw, 440px" priority /></div></section>
    <section className={s.search} aria-label="جست‌وجوی اتوبوس"><div className={s.searchTop}><strong><BusIcon/> جست‌وجوی سرویس</strong>{foreign && <div className={s.scope}>{[["domestic","داخلی"],["international","خارجی"]].map(([id,label])=><button key={id} type="button" aria-pressed={filters.scope===id} onClick={()=>commit({...initialFilters(),scope:id,travelers:filters.travelers})}>{label}</button>)}</div>}<small>هر مسیر، یک سرویس مستقل</small></div>
      <form onSubmit={e=>{e.preventDefault();if(!filters.origin||!filters.destination) {setError("شهر یا پایانه معتبر مبدأ و مقصد را از پیشنهادها انتخاب کنید.");return;}if(filters.date&&(!validDate(filters.date)||filters.date<today)){setError("تاریخ حرکت معتبر و از امروز به بعد باشد.");return;} if(!scoped.some(o=>matchesPlace(o.origin,filters.origin)&&matchesPlace(o.destination,filters.destination))){setError("این مسیر سرویس منتشرشده ندارد.");return;}results.current?.focus();}}>
        <div className={s.searchFields}><PlacePicker label="مبدأ" value={filters.origin} options={origins} onChange={value=>commit({...filters,origin:value,destination:"",terminalFrom:"",terminalTo:""})}/><button type="button" className={s.swap} aria-label="جابه‌جایی مبدأ و مقصد" onClick={()=>commit({...filters,origin:filters.destination,destination:filters.origin,terminalFrom:"",terminalTo:""})}>⇄</button><PlacePicker label="مقصد" value={filters.destination} options={destinations} onChange={v=>change("destination",v)}/><TravelDate value={validDate(filters.date)?filters.date:""} today={today} onChange={v=>change("date",v)}/><button className={s.primary}>مشاهده سرویس‌ها <span aria-hidden="true">←</span></button></div>
        {error && <p role="alert" className={s.error}>{error}</p>}
      </form></section>
    {quick.length>0 && <section className={s.quickSection}><div className={s.sectionTitle}><h2>مقصد بعدی کجاست؟</h2><span>مسیرهای منتشرشده</span></div><div className={s.quickScroll} tabIndex={0} aria-label="مقصدهای پیشنهادی؛ با لمس یا کلیدهای جهت پیمایش کنید">{quick.map(q=><button key={q.id} type="button" className={s.quickCard} onClick={()=>commit({...initialFilters(),scope:filters.scope,destination:"city:"+q.id,travelers:filters.travelers})}>{q.image ? <Image src={`/api/catalog/media/${q.image}`} alt={q.alt} width={56} height={56}/> : <span className={s.quickIcon}><BusIcon/></span>}<span><strong>{q.title}</strong><small>{q.body || "مشاهده مسیرها"}</small></span><span aria-hidden="true">←</span></button>)}</div></section>}
    <div className={s.sectionTitle}><h2 ref={results} tabIndex={-1}>سرویس‌های اتوبوس <small>{found.length.toLocaleString("fa-IR")} سرویس</small></h2><label className={s.sort}>مرتب‌سازی<select value={filters.sort} onChange={e=>change("sort",e.target.value)}><option value="departure">ساعت حرکت</option><option value="duration">مدت سفرِ معلوم</option><option disabled={!currency} value="monthly">کمترین قسط</option><option disabled={!currency} value="total">کمترین جمع کل</option></select></label></div>
    <div className={s.listing}><aside className={s.filters}><details open><summary>فیلتر سرویس‌ها <span aria-hidden="true">☷</span></summary><div className={s.filterFields}>
      {selectFilter("شرکت یا تعاونی","company",scoped.map(o=>[o.company.id,o.company.title]))}{selectFilter("پایانه مبدأ","terminalFrom",scoped.map(o=>[o.origin.id,o.origin.city+"، "+o.origin.title]))}{selectFilter("پایانه مقصد","terminalTo",scoped.map(o=>[o.destination.id,o.destination.city+"، "+o.destination.title]))}
      {selectFilter("نوع اتوبوس","vehicle",scoped.flatMap(o=>o.vehicle?[[o.vehicle.id,o.vehicle.title]]:[]))}{selectFilter("رده خدمات","grade",scoped.flatMap(o=>o.vehicle?.grade?[[o.vehicle.grade,o.vehicle.grade]]:[]))}{selectFilter("ساعت حرکت","time",[["0","بامداد · ۰۰ تا ۰۶"],["1","صبح · ۰۶ تا ۱۲"],["2","بعدازظهر · ۱۲ تا ۱۸"],["3","شب · ۱۸ تا ۲۴"]])}{selectFilter("امکانات","amenity",scoped.flatMap(o=>o.amenities.map(a=>[a,a] as [string,string])))}{selectFilter("وضعیت عرضه","availability",Object.entries(availabilityLabels))}
      <label>سقف قسط هر صندلی<input inputMode="numeric" maxLength={13} value={filters.budget} disabled={!currency} placeholder="بدون محدودیت" onChange={e=>{const value=digits(e.target.value);if(/^\d*$/.test(value))change("budget",value);}}/><small>{currency ? ({IRT:"تومان",USD:"دلار",EUR:"یورو"}[currency] || currency) : "مقایسه مبلغ فقط بین سرویس‌های هم‌ارز"}</small></label><button type="button" className={s.textButton} onClick={()=>commit({...initialFilters(),scope:filters.scope,origin:filters.origin,destination:filters.destination,date:filters.date,travelers:filters.travelers})}>پاک کردن فیلترها</button>
    </div></details></aside><section className={s.results} aria-label="نتایج جست‌وجو">{unavailable ? <div className={s.empty}><BusIcon/><h3>دریافت سرویس‌ها کامل نشد</h3><p>کمی بعد دوباره تلاش کنید.</p><a className={s.secondary} href="/buses">تلاش دوباره</a></div> : !found.length ? <div className={s.empty}><BusIcon/><h3>سرویسی برای این انتخاب پیدا نشد</h3><p>مسیر، تاریخ یا فیلترها را تغییر دهید؛ نبود سرویس به معنی تکمیل ظرفیت نیست.</p></div> : found.map(o=><ServiceCard key={o.id} offer={o} details={()=>setDetails(o)} select={()=>selectService(o)}/>)}<p className={s.note}>ثبت درخواست، پس از بررسی شرکت و طی فرایند فعلی قسطی‌رو پیگیری می‌شود. رزرو یا صدور قطعی در این مرحله انجام نمی‌شود.</p></section></div>
    {catalog.content.some(c=>c.section==="guide") && <section className={s.guides}>{catalog.content.filter(c=>c.section==="guide").map((c,i)=><article key={c.id}><span>{(i+1).toLocaleString("fa-IR")}</span><h3>{c.title}</h3><p>{c.body}</p></article>)}</section>}
    {catalog.content.some(c=>c.section==="faq") && <section className={s.faq}><h2>پرسش‌های سفر با اتوبوس</h2>{catalog.content.filter(c=>c.section==="faq").map(c=><details key={c.id}><summary>{c.title}</summary><p>{c.body}</p></details>)}</section>}
    {details && <ServiceDetails offer={details} onClose={()=>setDetails(null)} onSelect={()=>selectService(details)}/>}
    {selected && <BusRequest key={selected.id+selected.revision} offer={selected} initialCount={Number(filters.travelers)} serviceChanged={serviceChanged} today={today} onClose={()=>setSelected(null)}/>}
  </div>;
}
