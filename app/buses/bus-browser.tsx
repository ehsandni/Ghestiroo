"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { BusIcon, Counter, PlacePicker, TravelDate } from "@/components/buses/controls";
import { ServiceCard, ServiceDetails } from "@/components/buses/service";
import { InstallmentPlan } from "@/components/buses/installment-plan";
import { BusRequest } from "@/components/buses/request";
import { availabilityLabels, comparisonCurrency, contentForScope, digits, filterOffers, initialFilters, installmentMonths, matchesPlace, matchesRoute, placeOptions, restoreFilters, scopeLabels, switchScope, validDate, type BusCatalog, type BusOffer, type BusScope, type Filters } from "./model";
import s from "@/components/buses/buses.module.css";

export function BusBrowser({ catalog, initial, today, unavailable }: { catalog:BusCatalog; initial:Record<string,string>; today:string; unavailable:boolean }) {
  const [filters,setFilters]=useState(()=>restoreFilters(initial,catalog.offers)), [details,setDetails]=useState<BusOffer|null>(null), [selected,setSelected]=useState<BusOffer|null>(null), [error,setError]=useState("");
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
  const content=contentForScope(catalog.content,filters.scope);
  const intro=content.find(c=>c.section === "intro" && c.scope === filters.scope) || content.find(c=>c.section === "intro");
  const months=installmentMonths(filters.months);
  const scopeLabel=scopeLabels[filters.scope];
  const scoped=catalog.offers.filter(o=>o.scope === filters.scope);
  const routeScoped=scoped.filter(o=>matchesRoute(o,filters));
  const currency=comparisonCurrency(routeScoped), found=filterOffers(catalog.offers,filters);
  const origins=placeOptions(scoped,"origin"), destinations=placeOptions(scoped.filter(o=>matchesPlace(o.origin,filters.origin)),"destination");
  const destinationsContent=content.filter(c=>c.section === "destination" && scoped.some(o=>o.destination.city_id===c.city));
  const quick=destinationsContent.length ? destinationsContent.map(c=>({id:c.city,title:c.title,body:c.body,image:c.image,alt:c.alt})) : [...new Map(scoped.map(o=>[o.destination.city_id,{id:o.destination.city_id,title:o.destination.city,body:o.destination.title,image:"",alt:""}])).values()];
  function commit(next:Filters) { setFilters(next); setError(""); const query=new URLSearchParams(Object.entries(next).filter(([,v])=>!!v)); window.history.pushState(null,"",`/buses?${query}`); }
  function change<K extends keyof Filters>(key:K,value:Filters[K]) { commit({...filters,[key]:value}); }
  function selectScope(scope:BusScope) {
    if (scope===filters.scope) return;
    setSelected(null);
    setDetails(null);
    commit(switchScope(filters,scope));
  }
  function clearSearch() { commit(initialFilters({scope:filters.scope,travelers:filters.travelers,months:filters.months})); }
  useEffect(()=>{ const restore=()=>{ setFilters(restoreFilters(Object.fromEntries(new URLSearchParams(window.location.search)),catalog.offers)); setError(""); setSelected(null); setDetails(null); }; window.addEventListener("popstate",restore); return()=>window.removeEventListener("popstate",restore); },[catalog.offers]);
  const options=(pairs:[string,string][])=>[...new Map(pairs).entries()];
  const selectFilter=(label:string,key:keyof Filters,values:[string,string][]) => <label>{label}<select value={filters[key]} onChange={e=>change(key,e.target.value)}><option value="">همه</option>{options(values).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
  return <>
    <section className={s.hero}>
      <div className={s.heroArt}>
        <Image src={intro?.image ? `/api/catalog/media/${intro.image}` : "/images/home-hero/hero-bus.webp"}
          alt={intro?.alt || "اتوبوس در مسیر سفر"} fill sizes="(max-width: 760px) 100vw, (max-width: 900px) 75vw, 65vw" preload />
      </div>
      <div className={s.heroContainer}>
        <nav className={s.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>اتوبوس</span></nav>
        <div className={s.heroText}>
          <span className={s.eyebrow}><BusIcon/> سفر زمینی، با خیال روشن</span>
          <h1>{intro?.title || "مسیر بعدی‌ات را انتخاب کن"}</h1>
          <p>{intro?.body || "بلیط اتوبوس با پیش‌پرداخت و اقساط ۳ تا ۹ ماهه؛ مسیر، پایانه و شرایط سفر را کنار هم ببین."}</p>
          <div className={s.heroBadges}><span>{months.toLocaleString("fa-IR")} قسط ماهانه</span><span>انتخاب آگاهانه مسیر و صندلی</span></div>
        </div>
      </div>
    </section>
    <div className={s.page}>
    <section className={s.search} aria-label="جست‌وجوی اتوبوس"><div className={s.searchTop}><strong><BusIcon/> جست‌وجوی سرویس</strong><div className={s.scope} role="group" aria-label="محدودهٔ سفر اتوبوس">{(Object.keys(scopeLabels) as BusScope[]).map(scope=><button key={scope} type="button" aria-pressed={filters.scope===scope} aria-controls="bus-results" onClick={()=>selectScope(scope)}>{scopeLabels[scope]}</button>)}</div><small>اتوبوس {scopeLabel}</small></div>
      <form onSubmit={e=>{e.preventDefault();if(!filters.origin||!filters.destination) {setError("شهر یا پایانه معتبر مبدأ و مقصد را از پیشنهادها انتخاب کنید.");return;}if(filters.date&&(!validDate(filters.date)||filters.date<today)){setError("تاریخ حرکت معتبر و از امروز به بعد باشد.");return;} if(!scoped.some(o=>matchesPlace(o.origin,filters.origin)&&matchesPlace(o.destination,filters.destination))){setError("این مسیر سرویس منتشرشده ندارد.");return;}results.current?.focus();}}>
        <div className={s.searchFields} key={filters.scope}><PlacePicker label="مبدأ" value={filters.origin} options={origins} onChange={value=>commit({...filters,origin:value,destination:"",destinationText:"",terminalFrom:"",terminalTo:""})}/><button type="button" className={s.swap} aria-label="جابه‌جایی مبدأ و مقصد" onClick={()=>commit({...filters,origin:filters.destination,destination:filters.origin,destinationText:"",terminalFrom:"",terminalTo:""})}>⇄</button><PlacePicker label="مقصد" value={filters.destination} options={destinations} onChange={value=>commit({...filters,destination:value,destinationText:"",terminalTo:""})}/><TravelDate key={filters.date} value={validDate(filters.date)?filters.date:""} today={today} onChange={v=>change("date",v)}/><button className={s.primary}>مشاهده سرویس‌ها <span aria-hidden="true">←</span></button></div>
        <div className={s.searchMeta}><p className={s.note}>{filters.scope==="international" ? "مسیرهای بین دو کشور؛ ساعت حرکت و رسیدن به وقت محلی هر پایانه است. مدارک و شرایط مرزی را در جزئیات سرویس ببینید." : "مسیرهای بین‌شهری ایران؛ شهر یا پایانه را انتخاب کنید و شرایط شرکت را پیش از درخواست ببینید."}</p><Counter count={Number(filters.travelers)} max={20} onChange={count=>change("travelers",String(count))}/></div>
        {filters.destinationText && <p className={s.note}>مقصد جست‌وجوشده: <strong>{filters.destinationText}</strong> <button type="button" className={s.textButton} onClick={()=>change("destinationText","")}>حذف مقصد جست‌وجوشده</button></p>}
        {error && <p role="alert" className={s.error}>{error}</p>}
      </form></section>
    {quick.length>0 && <section className={s.quickSection}><div className={s.sectionTitle}><h2>مقصد بعدی کجاست؟</h2><span>مسیرهای {scopeLabel} منتشرشده</span></div><div className={s.quickScroll} tabIndex={0} aria-label="مقصدهای پیشنهادی؛ با لمس یا کلیدهای جهت پیمایش کنید">{quick.map(q=><button key={q.id} type="button" className={s.quickCard} onClick={()=>commit({...initialFilters(),scope:filters.scope,destination:"city:"+q.id,date:filters.date,travelers:filters.travelers,months:filters.months})}>{q.image ? <Image src={`/api/catalog/media/${q.image}`} alt={q.alt} width={56} height={56}/> : <span className={s.quickIcon}><BusIcon/></span>}<span><strong>{q.title}</strong><small>{q.body || "مشاهده مسیرها"}</small></span><span aria-hidden="true">←</span></button>)}</div></section>}
    <div className={s.sectionTitle}><h2 ref={results} tabIndex={-1}>سرویس‌های اتوبوس {scopeLabel} <small role="status">{found.length.toLocaleString("fa-IR")} سرویس</small></h2><label className={s.sort}>مرتب‌سازی<select value={filters.sort} onChange={e=>change("sort",e.target.value)}><option value="departure">ساعت حرکت</option><option value="duration">مدت سفرِ معلوم</option><option disabled={!currency} value="monthly">کمترین قسط</option><option disabled={!currency} value="total">کمترین جمع کل</option></select></label></div>
    <div className={s.listing}><aside className={s.sidebar}><InstallmentPlan months={months} onChange={value=>change("months",String(value))}/><div className={s.filters}><details open><summary>فیلتر سرویس‌ها <span aria-hidden="true">☷</span></summary><div className={s.filterFields}>
      {selectFilter("شرکت یا تعاونی","company",scoped.map(o=>[o.company.id,o.company.title]))}{selectFilter("پایانه مبدأ","terminalFrom",scoped.map(o=>[o.origin.id,o.origin.city+"، "+o.origin.title]))}{selectFilter("پایانه مقصد","terminalTo",scoped.map(o=>[o.destination.id,o.destination.city+"، "+o.destination.title]))}
      {selectFilter("نوع اتوبوس","vehicle",scoped.flatMap(o=>o.vehicle?[[o.vehicle.id,o.vehicle.title]]:[]))}{selectFilter("رده خدمات","grade",scoped.flatMap(o=>o.vehicle?.grade?[[o.vehicle.grade,o.vehicle.grade]]:[]))}{selectFilter("ساعت حرکت","time",[["0","بامداد · ۰۰ تا ۰۶"],["1","صبح · ۰۶ تا ۱۲"],["2","بعدازظهر · ۱۲ تا ۱۸"],["3","شب · ۱۸ تا ۲۴"]])}{selectFilter("امکانات","amenity",scoped.flatMap(o=>o.amenities.map(a=>[a,a] as [string,string])))}{selectFilter("وضعیت عرضه","availability",Object.entries(availabilityLabels))}
      <label>سقف قسط هر صندلی<input inputMode="numeric" maxLength={13} value={filters.budget} disabled={!currency} placeholder="بدون محدودیت" onChange={e=>{const value=digits(e.target.value);if(/^\d*$/.test(value))change("budget",value);}}/><small>{currency ? ({IRT:"تومان",USD:"دلار",EUR:"یورو"}[currency] || currency) : "مقایسه مبلغ فقط بین سرویس‌های هم‌ارز"}</small></label><button type="button" className={s.textButton} onClick={()=>commit({...initialFilters(),scope:filters.scope,origin:filters.origin,destination:filters.destination,destinationText:filters.destinationText,date:filters.date,travelers:filters.travelers,months:filters.months})}>پاک کردن فیلترها</button>
    </div></details></div></aside><section id="bus-results" className={s.results} aria-label={`نتایج اتوبوس ${scopeLabel}`}>{unavailable ? <div className={s.empty}><BusIcon/><h3>دریافت سرویس‌ها کامل نشد</h3><p>کمی بعد دوباره تلاش کنید.</p><a className={s.secondary} href={`/buses?${new URLSearchParams(Object.entries(filters).filter(([,value])=>!!value))}`}>تلاش دوباره</a></div> : !scoped.length ? <div className={s.empty}><BusIcon/><h3>هنوز سرویس اتوبوس {scopeLabel} منتشر نشده است</h3><p>پس از انتشار برنامهٔ حرکت و شرایط شرکت، سرویس‌های {scopeLabel} در همین بخش نمایش داده می‌شوند.</p></div> : !found.length ? <div className={s.empty}><BusIcon/><h3>سرویس {scopeLabel} برای این انتخاب پیدا نشد</h3><p>مسیر، تاریخ یا فیلترها را تغییر دهید؛ نبود سرویس به معنی تکمیل ظرفیت نیست.</p><button type="button" className={s.secondary} onClick={clearSearch}>مشاهده همه سرویس‌های {scopeLabel}</button></div> : found.map(o=><ServiceCard key={o.id} offer={o} months={months} details={()=>setDetails(o)} select={()=>selectService(o)}/>)}<p className={s.note}>ثبت درخواست، پس از بررسی شرکت و طی فرایند فعلی قسطی‌رو پیگیری می‌شود. رزرو یا صدور قطعی در این مرحله انجام نمی‌شود.</p></section></div>
    {content.some(c=>c.section==="guide") && <section className={s.guides}>{content.filter(c=>c.section==="guide").map((c,i)=><article key={c.id}><span>{(i+1).toLocaleString("fa-IR")}</span><h3>{c.title}</h3><p>{c.body}</p></article>)}</section>}
    {content.some(c=>c.section==="faq") && <section className={s.faq}><h2>پرسش‌های سفر با اتوبوس {scopeLabel}</h2>{content.filter(c=>c.section==="faq").map(c=><details key={c.id}><summary>{c.title}</summary><p>{c.body}</p></details>)}</section>}
    {details && <ServiceDetails offer={details} months={months} onClose={()=>setDetails(null)} onSelect={()=>selectService(details)}/>}
    {selected && <BusRequest key={selected.id+selected.revision+months} offer={selected} months={months} initialCount={Number(filters.travelers)} serviceChanged={serviceChanged} today={today} onClose={()=>setSelected(null)}/>}
    </div>
  </>;
}
