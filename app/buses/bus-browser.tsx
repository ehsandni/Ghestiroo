"use client";

import { GroundHeading, GroundCatalog } from "@/components/ground-catalog";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileFilters } from "@/components/mobile-filters";
import { SearchOverview } from "@/components/search-overview";
import { useManagedSearch } from "@/components/managed-search";
import { useHomeOfferHighlight } from "@/components/use-home-offer-highlight";
import { cleanBusValues } from "@/lib/search-box-filters";
import { CheckboxFilter } from "@/components/checkbox-filter";
import Image from "next/image";
import { HeroArtwork } from "@/components/hero-artwork";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { recordTravelView, TravelViewTracker } from "@/components/travel-view-tracker";
import { BusIcon } from "@/components/buses/controls";
import { BusSearchPanel } from "@/components/buses/search-panel";
import { ServiceCard, ServiceDetails, Route } from "@/components/buses/service";
import { InstallmentPlan } from "@/components/buses/installment-plan";
import { BusRequest } from "@/components/buses/request";
import { compatibleReturn, returnFilters, searchError, availabilityLabels, comparisonCurrency, contentForScope, digits, filterOffers, initialFilters, installmentMonths, matchesRoute, placeOptions, restoreFilters, scopeLabels, switchScope, type BusCatalog, type BusOffer, type Filters } from "./model";
import s from "@/components/buses/buses.module.css";
import flightSearch from "@/app/flights/flights.module.css";
import search from "@/components/buses/search.module.css";
import { TravelDiscovery, DestinationResultsHeading, DestinationGuide } from "@/components/travel-discovery";
import { discoveryImage, buildTravelRegions, emptyTravelDirectory, hasTravelSearch, type TravelDirectory } from "@/lib/travel-discovery";

function routeView(filters: Filters, offers: BusOffer[]) {
  const scoped = offers.filter(offer => offer.scope === filters.scope);
  return {
    kind: "ticket" as const, transport: "bus" as const, scope: filters.scope,
    origin: placeOptions(scoped, "origin").find(option => option.id === filters.origin)?.label || "",
    destination: placeOptions(scoped, "destination").find(option => option.id === filters.destination)?.label || filters.destinationText,
  };
}

export function BusBrowser({ catalog, initial, today, unavailable, directory = emptyTravelDirectory }: { catalog:BusCatalog; initial:Record<string,string>; today:string; unavailable:boolean; directory?: TravelDirectory }) {
  const management = useManagedSearch("bus");
  const [draftFilters,setFilters]=useState(()=>restoreFilters(initial,catalog.offers)), [details,setDetails]=useState<BusOffer|null>(null), [selected,setSelected]=useState<BusOffer|null>(null), [error,setError]=useState("");
  const filters = cleanBusValues(management, draftFilters);
  const [showResults, setShowResults] = useState(() => hasTravelSearch(initial));
  const [editing, setEditing] = useState(false);
  const [selectedRegionId, setRegionId] = useState(initial.region || "");
  const regionId = management.isShown("destination") ? selectedRegionId : "";
  const [returnSelected,setReturnSelected]=useState<BusOffer|null>(null);
  const outbound=filters.trip === "round" ? catalog.offers.find(o=>!o.inquiry && o.id===filters.outbound && matchesRoute(o,filters) && !["closed","sold_out"].includes(o.availability)) : undefined;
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
    if (offer.inquiry) { setDetails(offer); return; }
    const limit=Math.min(20,offer.max_passengers,outbound?.max_passengers || 20);
    if(Number(filters.travelers)>limit){setError(`سقف مسافران این سرویس ${limit.toLocaleString("fa-IR")} نفر است؛ تعداد را تغییر دهید یا سرویس دیگری انتخاب کنید.`);return;}
    if (filters.trip === "round") {
      const problem=searchError(filters,today, { origin: !management.isShown("origin"), destination: !management.isShown("destination"), departure: !management.isShown("departure"), return_date: !management.isShown("return_date") }); if(problem){setError(problem);return;}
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
    const offer = catalog.offers.find(o => !o.inquiry && o.id === initial.service && !["closed", "sold_out"].includes(o.availability));
    const back=catalog.offers.find(o=>!o.inquiry && o.id===initial.return_service);
    if (offer && (filters.trip !== "round" || back)) selectService(back || offer);
    // Resume the selected service once on return from account completion, not on filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.service]);
  const content=contentForScope(catalog.content,filters.scope);
  const intro=content.find(c=>c.section === "intro" && c.scope === filters.scope) || content.find(c=>c.section === "intro");
  const months=installmentMonths(filters.months);
  const scopeLabel=scopeLabels[filters.scope];
  const scoped=catalog.offers.filter(o=>o.scope === filters.scope);
  const discoveryOffers = catalog.offers.filter(offer => !["closed", "sold_out"].includes(offer.availability)).map(offer => ({ id: offer.id, cardImage: discoveryImage(offer.discovery_image), title: `${offer.origin.city} به ${offer.destination.city}`, city: offer.destination.city, cityId: offer.destination.city_id, country: offer.destination.country, province: offer.destination.province, scope: offer.scope, featured: offer.featured, image: catalog.content.find(item => item.section === "destination" && item.city === offer.destination.city_id)?.image ? `/api/catalog/media/${catalog.content.find(item => item.section === "destination" && item.city === offer.destination.city_id)!.image}` : "", href: `/buses?${new URLSearchParams({ scope: offer.scope, origin: "city:" + offer.origin.city_id, destination: "city:" + offer.destination.city_id, date: offer.departure_date, months: filters.months })}#bus-results`, description: offer.company.title }));
  const regions = buildTravelRegions(discoveryOffers, directory);
  const activeRegion = regions.find(region => region.id === regionId && region.scope === filters.scope);
  const regionOffers = regionId ? catalog.offers.filter(offer => activeRegion?.offerIds.includes(offer.id)) : catalog.offers;
  const effectiveFilters=outbound ? returnFilters(filters,outbound) : filters;
  const routeScoped=scoped.filter(o=>matchesRoute(o,effectiveFilters) && (!outbound || compatibleReturn(outbound,o)));
  const currency=comparisonCurrency(routeScoped), found=filterOffers(outbound ? scoped.filter(o=>compatibleReturn(outbound,o)) : regionOffers,effectiveFilters);
  const highlightedOffer = showResults && found.some(offer => offer.id === initial.home_offer) ? initial.home_offer : "";
  useHomeOfferHighlight("bus", highlightedOffer);
  function commit(next:Filters) { next = cleanBusValues(management, next); const changedRoute = ["origin", "destination", "date", "scope"].some(key => next[key as keyof Filters] !== filters[key as keyof Filters]); if (changedRoute) setRegionId(""); if (["origin","destination","date","return_date","trip","travelers","scope"].some(key=>next[key as keyof Filters] !== filters[key as keyof Filters])) next={...next,outbound:""}; setFilters(next); setError(""); const query=new URLSearchParams(Object.entries(next).filter(([,v])=>!!v)); if (regionId && !changedRoute) query.set("region", regionId); if (showResults) query.set("results", "1"); window.history.pushState(null,"",management.cleanHref(`/buses?${query}`)); }
  function change<K extends keyof Filters>(key:K,value:Filters[K]) { commit({...filters,[key]:value}); }
  function clearSearch() { commit(initialFilters({scope:filters.scope,travelers:filters.travelers,months:filters.months,trip:filters.trip})); }
  useEffect(()=>{ const restore=()=>{ const query = Object.fromEntries(new URLSearchParams(window.location.search)); setShowResults(hasTravelSearch(query)); setRegionId(query.region || ""); setFilters(restoreFilters(Object.fromEntries(new URLSearchParams(window.location.search)),catalog.offers)); setError(""); setSelected(null); setDetails(null); }; window.addEventListener("popstate",restore); return()=>window.removeEventListener("popstate",restore); },[catalog.offers]);
  const options=(pairs:[string,string][])=>[...new Map(pairs).entries()];
  const selectFilter=(label:string,key:keyof Filters,values:[string,string][]) => <CheckboxFilter label={label} value={String(filters[key])} onChange={value=>change(key,value)} options={options(values)}/>;
  const phone = usePhoneLayout();
  const allRoutes = phone && showResults && !regionId && !filters.origin && !filters.destination && !filters.destinationText && !filters.date && !filters.return_date && !outbound;
  const renderCard = (o: BusOffer) => (
    <ServiceCard key={o.id} offer={o} highlighted={o.id === highlightedOffer} months={months} details={()=>setDetails(o)} select={()=>selectService(o)}/>
  );
  return <>
    {initialView.destination && <TravelViewTracker {...initialView} />}
    <section className={s.hero} data-page-hero="buses" data-results={showResults || undefined}>
      <div className={s.heroArt}>
        <HeroArtwork loading="lazy" src={intro?.image ? `/api/catalog/media/${intro.image}` : "/images/home-hero/hero-bus.webp"}
          alt={intro?.alt || "اتوبوس در مسیر سفر"} fill sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1168px) calc(100vw - 48px), 1120px" />
      </div>
      <div className={s.heroContainer}>
        <nav className={s.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>اتوبوس</span></nav><h1 className={flightSearch.pageTitle}>{intro?.title || "بلیط اتوبوس داخلی و خارجی"}</h1>
      </div>
    </section>
    <div className={s.searchContainer}>
      {allRoutes && <GroundHeading service="bus" offers={catalog.offers} unavailable={!!unavailable} />}
      {showResults && !allRoutes && <SearchOverview title={activeRegion?.name || "جست‌وجوی اتوبوس"} {...routeView(filters, catalog.offers)}
        start={filters.date} end={filters.trip === "round" ? filters.return_date : ""} people={Number(filters.travelers)}
        open={editing} onToggle={() => setEditing(current => !current)} />}
      <BusSearchPanel onScopeChange={scope => {setError("");setRegionId("");commit(switchScope(filters, scope));}} catalog={catalog} filters={filters} today={today} error={error} onChange={next => { if (allRoutes) setEditing(true); commit(next); }} onError={setError} onSubmit={() => { setShowResults(true); setEditing(false); setRegionId(""); const query = new URLSearchParams(window.location.search); query.delete("region"); query.set("results", "1"); window.history.replaceState(null, "", management.cleanHref(`/buses?${query}#bus-results`)); recordRoute(filters); requestAnimationFrame(() => { results.current?.focus(); results.current?.scrollIntoView({ block: "start" }); }); }} />
    </div>
    <div className={s.page}>
    {filters.trip==="round" && <div className={s.journeyProgress}><strong>{outbound?"۲. انتخاب اتوبوس برگشت":"۱. انتخاب اتوبوس رفت"}</strong><span>رفت و برگشت در یک درخواست، با شرایط و صندلی جداگانه</span>{outbound && <><Route offer={outbound}/><button type="button" className={s.textButton} onClick={()=>commit({...filters,outbound:""})}>تغییر سرویس رفت</button></>}</div>}
    {!showResults && <TravelDiscovery service="buses" scope={filters.scope} regions={regions} offers={discoveryOffers} unavailable={unavailable} />}
    {allRoutes && <GroundCatalog service="bus" offers={catalog.offers} unavailable={!!unavailable} renderCard={renderCard} />}
    {showResults && !allRoutes && <DestinationResultsHeading service="buses" scope={filters.scope} region={activeRegion} />}
    {showResults && !allRoutes && <>
    <div className={s.sectionTitle}><h2 ref={results} tabIndex={-1}>سرویس‌های اتوبوس {scopeLabel}{filters.trip==="round"?(outbound?" · برگشت":" · رفت"):""} <small role="status">{found.length.toLocaleString("fa-IR")} سرویس</small></h2><label className={s.sort}>مرتب‌سازی<select value={filters.sort} onChange={e=>change("sort",e.target.value)}><option value="departure">ساعت حرکت</option><option value="duration">مدت سفرِ معلوم</option><option disabled={!currency} value="monthly">کمترین قسط</option><option disabled={!currency} value="total">کمترین جمع کل</option></select></label></div>
    <div className={s.listing}><MobileFilters title="فیلتر و شرایط پرداخت اتوبوس" live count={found.length}><aside className={s.sidebar}><InstallmentPlan months={months} onChange={value=>change("months",String(value))}/><div className={s.filters}><details open><summary>فیلتر سرویس‌ها <span aria-hidden="true">☷</span></summary><div className={s.filterFields}>
      {selectFilter("شرکت یا تعاونی","company",scoped.map(o=>[o.company.id,o.company.title]))}{selectFilter("پایانه مبدأ","terminalFrom",scoped.map(o=>[o.origin.id,o.origin.city+"، "+o.origin.title]))}{selectFilter("پایانه مقصد","terminalTo",scoped.map(o=>[o.destination.id,o.destination.city+"، "+o.destination.title]))}
      {selectFilter("نوع اتوبوس","vehicle",scoped.flatMap(o=>o.vehicle?[[o.vehicle.id,o.vehicle.title]]:[]))}{selectFilter("رده خدمات","grade",scoped.flatMap(o=>o.vehicle?.grade?[[o.vehicle.grade,o.vehicle.grade]]:[]))}{selectFilter("ساعت حرکت","time",[["0","بامداد · ۰۰ تا ۰۶"],["1","صبح · ۰۶ تا ۱۲"],["2","بعدازظهر · ۱۲ تا ۱۸"],["3","شب · ۱۸ تا ۲۴"]])}{selectFilter("امکانات","amenity",scoped.flatMap(o=>o.amenities.map(a=>[a,a] as [string,string])))}{selectFilter("وضعیت عرضه","availability",Object.entries(availabilityLabels))}
      <label>سقف قسط هر صندلی<input inputMode="numeric" maxLength={13} value={filters.budget} disabled={!currency} placeholder="بدون محدودیت" onChange={e=>{const value=digits(e.target.value);if(/^\d*$/.test(value))change("budget",value);}}/><small>{currency ? ({IRT:"تومان",USD:"دلار",EUR:"یورو"}[currency] || currency) : "مقایسه مبلغ فقط بین سرویس‌های هم‌ارز"}</small></label><button type="button" className={s.textButton} onClick={()=>commit({...initialFilters({trip:filters.trip,return_date:filters.return_date,outbound:filters.outbound}),scope:filters.scope,origin:filters.origin,destination:filters.destination,destinationText:filters.destinationText,date:filters.date,travelers:filters.travelers,months:filters.months})}>پاک کردن فیلترها</button>
    </div></details></div></aside></MobileFilters><section id="bus-results" className={s.results} aria-label={`نتایج اتوبوس ${scopeLabel}`}>{unavailable ? <div className={s.empty}><BusIcon/><h3>دریافت سرویس‌ها کامل نشد</h3><p>کمی بعد دوباره تلاش کنید.</p><a className={s.secondary} href={`/buses?${new URLSearchParams(Object.entries(filters).filter(([,value])=>!!value))}`}>تلاش دوباره</a></div> : !scoped.length ? <div className={s.empty}><BusIcon/><h3>هنوز سرویس اتوبوس {scopeLabel} منتشر نشده است</h3><p>پس از انتشار برنامهٔ حرکت و شرایط شرکت، سرویس‌های {scopeLabel} در همین بخش نمایش داده می‌شوند.</p></div> : !found.length ? <div className={s.empty}><BusIcon/><h3>سرویس {outbound?"برگشت ":""}{scopeLabel} برای این انتخاب پیدا نشد</h3><p>مسیر، تاریخ یا فیلترها را تغییر دهید؛ نبود سرویس به معنی تکمیل ظرفیت نیست.</p><button type="button" className={s.secondary} onClick={clearSearch}>مشاهده همه سرویس‌های {scopeLabel}</button></div> : found.map(renderCard)}<p className={s.note}>ثبت درخواست، پس از بررسی شرکت و طی فرایند فعلی قسطی‌رو پیگیری می‌شود. رزرو یا صدور قطعی در این مرحله انجام نمی‌شود.</p></section></div>
    </>}
    <DestinationGuide service="buses" region={activeRegion} />
    {content.some(c=>c.section==="guide") && <section className={s.guides}>{content.filter(c=>c.section==="guide").map((c,i)=><article key={c.id}><span>{(i+1).toLocaleString("fa-IR")}</span><h3>{c.title}</h3><p>{c.body}</p></article>)}</section>}
    {content.some(c=>c.section==="faq") && <section className={s.faq}><h2>پرسش‌های سفر با اتوبوس {scopeLabel}</h2>{content.filter(c=>c.section==="faq").map(c=><details key={c.id}><summary>{c.title}</summary><p>{c.body}</p></details>)}</section>}
    {details && <><TravelViewTracker kind="ticket" transport="bus" itemId={details.id} /><ServiceDetails offer={details} months={months} onClose={()=>setDetails(null)} onSelect={()=>selectService(details)}/></>}
    {selected && <BusRequest key={selected.id+selected.revision+(returnSelected?.id||"")+months} offer={selected} returnOffer={returnSelected} months={months} initialCount={Number(filters.travelers)} serviceChanged={serviceChanged} today={today} onClose={()=>setSelected(null)}/>}
    </div>
  </>;
}
