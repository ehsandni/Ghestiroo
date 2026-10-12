"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { recordTravelView, TravelViewTracker } from "@/components/travel-view-tracker";
import { BusIcon, BusPassengerPicker, PlacePicker, TravelDate } from "@/components/buses/controls";
import { ServiceCard, ServiceDetails, Route } from "@/components/buses/service";
import { InstallmentPlan } from "@/components/buses/installment-plan";
import { BusRequest } from "@/components/buses/request";
import { compatibleReturn, returnFilters, searchError, availabilityLabels, comparisonCurrency, contentForScope, digits, filterOffers, initialFilters, installmentMonths, matchesPlace, matchesRoute, placeOptions, restoreFilters, scopeLabels, switchScope, validDate, type BusCatalog, type BusOffer, type BusScope, type Filters } from "./model";
import s from "@/components/buses/buses.module.css";
import flightSearch from "@/app/flights/flights.module.css";
import search from "@/components/buses/search.module.css";

function routeView(filters: Filters, offers: BusOffer[]) {
  const scoped = offers.filter(offer => offer.scope === filters.scope);
  return {
    kind: "ticket" as const, transport: "bus" as const, scope: filters.scope,
    origin: placeOptions(scoped, "origin").find(option => option.id === filters.origin)?.label || "",
    destination: placeOptions(scoped, "destination").find(option => option.id === filters.destination)?.label || filters.destinationText,
  };
}

export function BusBrowser({ catalog, initial, today, unavailable }: { catalog:BusCatalog; initial:Record<string,string>; today:string; unavailable:boolean }) {
  const [filters,setFilters]=useState(()=>restoreFilters(initial,catalog.offers)), [details,setDetails]=useState<BusOffer|null>(null), [selected,setSelected]=useState<BusOffer|null>(null), [error,setError]=useState("");
  const [returnSelected,setReturnSelected]=useState<BusOffer|null>(null);
  const outbound=filters.trip === "round" ? catalog.offers.find(o=>o.id===filters.outbound && matchesRoute(o,filters) && !["closed","sold_out"].includes(o.availability)) : undefined;
  const results=useRef<HTMLHeadingElement>(null);
  const lastService=useRef("");
  const [serviceChanged,setServiceChanged]=useState(false);
  const { run } = usePurchaseGuard();
  const initialView = routeView(restoreFilters(initial, catalog.offers), catalog.offers);
  function recordRoute(next: Filters) {
    const view = routeView(next, catalog.offers);
    if (view.destination) void recordTravelView(view);
  }
  function selectService(offer:BusOffer) {
    const limit=Math.min(20,offer.max_passengers,outbound?.max_passengers || 20);
    if(Number(filters.travelers)>limit){setError(`سقف مسافران این سرویس ${limit.toLocaleString("fa-IR")} نفر است؛ تعداد را تغییر دهید یا سرویس دیگری انتخاب کنید.`);return;}
    if (filters.trip === "round") {
      const problem=searchError(filters,today); if(problem){setError(problem);return;}
      if (!outbound) {
        setDetails(null);
        commit({...filters,outbound:offer.id,company:"",terminalFrom:"",terminalTo:"",vehicle:"",grade:"",time:"",amenity:"",budget:"",availability:""});
        results.current?.focus();return;
      }
      if(!compatibleReturn(outbound,offer)){setError("این سرویس برای برگشت مسیر انتخاب‌شده معتبر نیست.");return;}
    }
    const first=outbound || offer;
    const query = new URLSearchParams(Object.entries(filters).filter(([,v])=>!!v)); query.set("service", first.id);
    if(outbound)query.set("return_service",offer.id);
    void run(() => { setServiceChanged(!!lastService.current && lastService.current!==first.id); lastService.current=first.id; setDetails(null);setReturnSelected(outbound?offer:null);setSelected(first); }, { returnTo: `/buses?${query}` });
  }
  useEffect(() => {
    const offer = catalog.offers.find(o => o.id === initial.service && !["closed", "sold_out"].includes(o.availability));
    const back=catalog.offers.find(o=>o.id===initial.return_service);
    if (offer && (filters.trip !== "round" || back)) selectService(back || offer);
    // Resume the selected service once on return from account completion, not on filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.service]);
  const content=contentForScope(catalog.content,filters.scope);
  const intro=content.find(c=>c.section === "intro" && c.scope === filters.scope) || content.find(c=>c.section === "intro");
  const months=installmentMonths(filters.months);
  const scopeLabel=scopeLabels[filters.scope];
  const scoped=catalog.offers.filter(o=>o.scope === filters.scope);
  const effectiveFilters=outbound ? returnFilters(filters,outbound) : filters;
  const routeScoped=scoped.filter(o=>matchesRoute(o,effectiveFilters) && (!outbound || compatibleReturn(outbound,o)));
  const currency=comparisonCurrency(routeScoped), found=filterOffers(outbound ? scoped.filter(o=>compatibleReturn(outbound,o)) : catalog.offers,effectiveFilters);
  const origins=placeOptions(scoped,"origin"), destinations=placeOptions(scoped.filter(o=>matchesPlace(o.origin,filters.origin)),"destination");
  const destinationsContent=content.filter(c=>c.section === "destination" && scoped.some(o=>o.destination.city_id===c.city));
  const quick=destinationsContent.length ? destinationsContent.map(c=>({id:c.city,title:c.title,body:c.body,image:c.image,alt:c.alt})) : [...new Map(scoped.map(o=>[o.destination.city_id,{id:o.destination.city_id,title:o.destination.city,body:o.destination.title,image:"",alt:""}])).values()];
  function commit(next:Filters) { if (["origin","destination","date","return_date","trip","travelers","scope"].some(key=>next[key as keyof Filters] !== filters[key as keyof Filters])) next={...next,outbound:""}; setFilters(next); setError(""); const query=new URLSearchParams(Object.entries(next).filter(([,v])=>!!v)); window.history.pushState(null,"",`/buses?${query}`); }
  function change<K extends keyof Filters>(key:K,value:Filters[K]) { commit({...filters,[key]:value}); }
  function selectScope(scope:BusScope) {
    if (scope===filters.scope) return;
    setSelected(null);
    setDetails(null);
    commit(switchScope(filters,scope));
  }
  function clearSearch() { commit(initialFilters({scope:filters.scope,travelers:filters.travelers,months:filters.months,trip:filters.trip})); }
  function selectDestination(cityId: string) {
    const next = {...initialFilters({trip:filters.trip,return_date:filters.return_date,outbound:filters.outbound}),scope:filters.scope,destination:"city:"+cityId,date:filters.date,travelers:filters.travelers,months:filters.months};
    commit(next);
    recordRoute(next);
  }
  useEffect(()=>{ const restore=()=>{ setFilters(restoreFilters(Object.fromEntries(new URLSearchParams(window.location.search)),catalog.offers)); setError(""); setSelected(null); setDetails(null); }; window.addEventListener("popstate",restore); return()=>window.removeEventListener("popstate",restore); },[catalog.offers]);
  const options=(pairs:[string,string][])=>[...new Map(pairs).entries()];
  const selectFilter=(label:string,key:keyof Filters,values:[string,string][]) => <label>{label}<select value={filters[key]} onChange={e=>change(key,e.target.value)}><option value="">همه</option>{options(values).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
  return <>
    {initialView.destination && <TravelViewTracker {...initialView} />}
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
    <div className={flightSearch.container}>
    <section className={`${flightSearch.searchPanel} ${search.panel}`} aria-label="جست‌وجوی اتوبوس">
      <div className={flightSearch.searchTop}><h2>جست‌وجوی بلیط اتوبوس</h2><div className={flightSearch.scopeSwitch} role="group" aria-label="محدودهٔ سفر اتوبوس">{(Object.keys(scopeLabels) as BusScope[]).map(scope=><button key={scope} type="button" aria-pressed={filters.scope===scope} aria-controls="bus-results" onClick={()=>selectScope(scope)}>اتوبوس {scopeLabels[scope]}</button>)}</div></div>
      <form onSubmit={e=>{e.preventDefault();const problem=searchError(filters,today);if(problem){setError(problem);return;}setError("");recordRoute(filters);results.current?.focus();}}>
        <div className={flightSearch.searchOptions}><div role="group" aria-label="نوع سفر اتوبوس" className={flightSearch.tripSwitch}>{([["one-way","یک‌طرفه"],["round","رفت‌وبرگشت"]] as const).map(([trip,label])=><button type="button" key={trip} aria-pressed={filters.trip===trip} onClick={()=>commit({...filters,trip,return_date:trip==="round"?filters.return_date:"",outbound:""})}>{label}</button>)}</div><span>پیش‌پرداخت + {months.toLocaleString("fa-IR")} قسط</span></div>
        <div className={`${flightSearch.searchFields} ${search.fields}`} data-round-trip={filters.trip==="round"} key={filters.scope}>
          <div className={`${search.field} ${search.origin}`}><span>مبدأ</span>
          <PlacePicker label="مبدأ" value={filters.origin} options={origins} onChange={value=>commit({...filters,origin:value,destination:"",destinationText:"",terminalFrom:"",terminalTo:""})}/>
          </div>
          <button type="button" className={flightSearch.swap} aria-label="جابه‌جایی مبدأ و مقصد" onClick={()=>commit({...filters,origin:filters.destination,destination:filters.origin,destinationText:"",terminalFrom:"",terminalTo:""})}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/></svg></button>
          <div className={`${search.field} ${search.destination}`}><span>مقصد</span>
          <PlacePicker label="مقصد" value={filters.destination} options={destinations} onChange={value=>commit({...filters,destination:value,destinationText:"",terminalTo:""})}/>
          </div>
          <div className={`${search.field} ${search.date} ${search.departure}`}><span>تاریخ رفت</span>
          <TravelDate value={validDate(filters.date)?filters.date:""} today={today} onChange={date=>commit({...filters,date,return_date:filters.return_date && filters.return_date<date ? "" : filters.return_date})}/>
          </div>
          {filters.trip==="round" && <div className={`${search.field} ${search.date} ${search.returnDate}`}><span>تاریخ برگشت</span><TravelDate label="تاریخ برگشت" value={validDate(filters.return_date)?filters.return_date:""} today={filters.date>today?filters.date:today} onChange={value=>change("return_date",value)}/></div>}
          <div className={`${flightSearch.travelerField} ${search.field} ${search.passengers}`}><span>تعداد مسافر</span><BusPassengerPicker count={Number(filters.travelers)} onChange={count=>change("travelers",String(count))}/></div>
          <button className={flightSearch.primary} type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>جست‌وجوی اتوبوس</button>
        </div>
        {filters.destinationText && <p className={s.note}>مقصد جست‌وجوشده: <strong>{filters.destinationText}</strong> <button type="button" className={s.textButton} onClick={()=>change("destinationText","")}>حذف مقصد جست‌وجوشده</button></p>}
        {error && <p role="alert" className={s.error}>{error}</p>}
      </form></section>
    </div>
    <div className={s.page}>
    {filters.trip==="round" && <div className={s.journeyProgress}><strong>{outbound?"۲. انتخاب اتوبوس برگشت":"۱. انتخاب اتوبوس رفت"}</strong><span>رفت و برگشت در یک درخواست، با شرایط و صندلی جداگانه</span>{outbound && <><Route offer={outbound}/><button type="button" className={s.textButton} onClick={()=>commit({...filters,outbound:""})}>تغییر سرویس رفت</button></>}</div>}
    {quick.length>0 && <section className={s.quickSection}><div className={s.sectionTitle}><h2>مقصد بعدی کجاست؟</h2><span>مسیرهای {scopeLabel} منتشرشده</span></div><div className={s.quickScroll} tabIndex={0} aria-label="مقصدهای پیشنهادی؛ با لمس یا کلیدهای جهت پیمایش کنید">{quick.map(q=><button key={q.id} type="button" className={s.quickCard} onClick={()=>selectDestination(q.id)}>{q.image ? <Image src={`/api/catalog/media/${q.image}`} alt={q.alt} width={56} height={56}/> : <span className={s.quickIcon}><BusIcon/></span>}<span><strong>{q.title}</strong><small>{q.body || "مشاهده مسیرها"}</small></span><span aria-hidden="true">←</span></button>)}</div></section>}
    <div className={s.sectionTitle}><h2 ref={results} tabIndex={-1}>سرویس‌های اتوبوس {scopeLabel}{filters.trip==="round"?(outbound?" · برگشت":" · رفت"):""} <small role="status">{found.length.toLocaleString("fa-IR")} سرویس</small></h2><label className={s.sort}>مرتب‌سازی<select value={filters.sort} onChange={e=>change("sort",e.target.value)}><option value="departure">ساعت حرکت</option><option value="duration">مدت سفرِ معلوم</option><option disabled={!currency} value="monthly">کمترین قسط</option><option disabled={!currency} value="total">کمترین جمع کل</option></select></label></div>
    <div className={s.listing}><aside className={s.sidebar}><InstallmentPlan months={months} onChange={value=>change("months",String(value))}/><div className={s.filters}><details open><summary>فیلتر سرویس‌ها <span aria-hidden="true">☷</span></summary><div className={s.filterFields}>
      {selectFilter("شرکت یا تعاونی","company",scoped.map(o=>[o.company.id,o.company.title]))}{selectFilter("پایانه مبدأ","terminalFrom",scoped.map(o=>[o.origin.id,o.origin.city+"، "+o.origin.title]))}{selectFilter("پایانه مقصد","terminalTo",scoped.map(o=>[o.destination.id,o.destination.city+"، "+o.destination.title]))}
      {selectFilter("نوع اتوبوس","vehicle",scoped.flatMap(o=>o.vehicle?[[o.vehicle.id,o.vehicle.title]]:[]))}{selectFilter("رده خدمات","grade",scoped.flatMap(o=>o.vehicle?.grade?[[o.vehicle.grade,o.vehicle.grade]]:[]))}{selectFilter("ساعت حرکت","time",[["0","بامداد · ۰۰ تا ۰۶"],["1","صبح · ۰۶ تا ۱۲"],["2","بعدازظهر · ۱۲ تا ۱۸"],["3","شب · ۱۸ تا ۲۴"]])}{selectFilter("امکانات","amenity",scoped.flatMap(o=>o.amenities.map(a=>[a,a] as [string,string])))}{selectFilter("وضعیت عرضه","availability",Object.entries(availabilityLabels))}
      <label>سقف قسط هر صندلی<input inputMode="numeric" maxLength={13} value={filters.budget} disabled={!currency} placeholder="بدون محدودیت" onChange={e=>{const value=digits(e.target.value);if(/^\d*$/.test(value))change("budget",value);}}/><small>{currency ? ({IRT:"تومان",USD:"دلار",EUR:"یورو"}[currency] || currency) : "مقایسه مبلغ فقط بین سرویس‌های هم‌ارز"}</small></label><button type="button" className={s.textButton} onClick={()=>commit({...initialFilters({trip:filters.trip,return_date:filters.return_date,outbound:filters.outbound}),scope:filters.scope,origin:filters.origin,destination:filters.destination,destinationText:filters.destinationText,date:filters.date,travelers:filters.travelers,months:filters.months})}>پاک کردن فیلترها</button>
    </div></details></div></aside><section id="bus-results" className={s.results} aria-label={`نتایج اتوبوس ${scopeLabel}`}>{unavailable ? <div className={s.empty}><BusIcon/><h3>دریافت سرویس‌ها کامل نشد</h3><p>کمی بعد دوباره تلاش کنید.</p><a className={s.secondary} href={`/buses?${new URLSearchParams(Object.entries(filters).filter(([,value])=>!!value))}`}>تلاش دوباره</a></div> : !scoped.length ? <div className={s.empty}><BusIcon/><h3>هنوز سرویس اتوبوس {scopeLabel} منتشر نشده است</h3><p>پس از انتشار برنامهٔ حرکت و شرایط شرکت، سرویس‌های {scopeLabel} در همین بخش نمایش داده می‌شوند.</p></div> : !found.length ? <div className={s.empty}><BusIcon/><h3>سرویس {outbound?"برگشت ":""}{scopeLabel} برای این انتخاب پیدا نشد</h3><p>مسیر، تاریخ یا فیلترها را تغییر دهید؛ نبود سرویس به معنی تکمیل ظرفیت نیست.</p><button type="button" className={s.secondary} onClick={clearSearch}>مشاهده همه سرویس‌های {scopeLabel}</button></div> : found.map(o=><ServiceCard key={o.id} offer={o} months={months} details={()=>setDetails(o)} select={()=>selectService(o)}/>)}<p className={s.note}>ثبت درخواست، پس از بررسی شرکت و طی فرایند فعلی قسطی‌رو پیگیری می‌شود. رزرو یا صدور قطعی در این مرحله انجام نمی‌شود.</p></section></div>
    {content.some(c=>c.section==="guide") && <section className={s.guides}>{content.filter(c=>c.section==="guide").map((c,i)=><article key={c.id}><span>{(i+1).toLocaleString("fa-IR")}</span><h3>{c.title}</h3><p>{c.body}</p></article>)}</section>}
    {content.some(c=>c.section==="faq") && <section className={s.faq}><h2>پرسش‌های سفر با اتوبوس {scopeLabel}</h2>{content.filter(c=>c.section==="faq").map(c=><details key={c.id}><summary>{c.title}</summary><p>{c.body}</p></details>)}</section>}
    {details && <><TravelViewTracker kind="ticket" transport="bus" itemId={details.id} /><ServiceDetails offer={details} months={months} onClose={()=>setDetails(null)} onSelect={()=>selectService(details)}/></>}
    {selected && <BusRequest key={selected.id+selected.revision+(returnSelected?.id||"")+months} offer={selected} returnOffer={returnSelected} months={months} initialCount={Number(filters.travelers)} serviceChanged={serviceChanged} today={today} onClose={()=>setSelected(null)}/>}
    </div>
  </>;
}
