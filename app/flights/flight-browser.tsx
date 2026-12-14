"use client";

import { MobileFilters } from "@/components/mobile-filters";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { FlightInquiry, PhoneTicket, FlightGuide } from "./phone-results";
import mobile from "./phone-results.module.css";
import { SearchOverview } from "@/components/search-overview";
import { homeFlightRoutes } from "@/lib/home-flight-search";
import { usePurchaseGuard } from "@/components/purchase-guard";

import { PaymentChoiceBox, PaymentEstimate } from "@/components/payment-choice";
import { CheckboxFilter } from "@/components/checkbox-filter";
import Image from "next/image";
import { HeroArtwork } from "@/components/hero-artwork";
import { CompanyLogo } from "@/components/company-logo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { canCompareFlightTotals, defaultFlightFilters, displayFare, exactComparableAmount, filterFlights, flightComparisonCurrency, flightCurrencyLabels, flightDate, flightMoney, flightWithPlan, parseFlightMonths, type FlightMonths, type FlightContent, type FlightFilters, type FlightLeg, type FlightOffer, type FlightScope, type SearchFlightOffer } from "@/lib/flights";
import { avinaMoney } from "@/lib/avina-order-view";
import { defaultPassengers, parsePassengers, passengerQuery, passengerTotal } from "@/lib/flight-passengers";
import { FlightSearchPanel } from "./flight-search-panel";
import { FlightDetails } from "./flight-details";
import { AvinaFlightCard, AvinaFlightDetails } from "./avina-flight-card";
import { durations, FlightDistribution, timePeriods } from "./flight-distribution";
import { FlightRequest } from "./flight-request";
import { recordTravelView, TravelViewTracker } from "@/components/travel-view-tracker";
import styles from "./flights.module.css";
import { useManagedSearch } from "@/components/managed-search";
import { cleanFlightValues } from "@/lib/search-box-filters";
import { TravelDiscovery, DestinationGuide } from "@/components/travel-discovery";
import { buildTravelRegions, emptyTravelDirectory, hasTravelSearch, type TravelDirectory } from "@/lib/travel-discovery";
import { calendarDate, calendarToDate, storedISODate } from "@/app/account/birth-date-calendar";

export function FlightIcon({ kind = "plane" }: { kind?: "plane" | "search" | "swap" | "filter" | "arrow" | "bag" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "plane" ? <><path d="m22 2-7 20-4-9-9-4 20-7ZM11 13l6-6" /></> : kind === "search" ? <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></> : kind === "swap" ? <><path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4" /></> : kind === "filter" ? <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="white" /><circle cx="15" cy="17" r="2" fill="white" /></> : kind === "bag" ? <><rect x="5" y="7" width="14" height="14" rx="3" /><path d="M9 7V3h6v4M9 11v6m6-6v6" /></> : <path d="M20 12H4m6-6-6 6 6 6" />}
  </svg>;
}

function initialFilters(initial: Record<string, string>, defaultMonths: FlightMonths): FlightFilters {
  const defaults = defaultFlightFilters(initial.scope === "international" ? "international" : "domestic");
  const date = (value: string) => storedISODate(value) ? value : "";
  return { ...defaults, origin: initial.origin || "", destination: initial.destination || "", departure: date(initial.departure || initial.date),
    returnDate: date(initial.return_date), tripType: initial.trip_type === "round-trip" ? "round-trip" : "one-way",
    months: parseFlightMonths(initial.months, defaultMonths), passengers: parsePassengers(initial) || defaultPassengers(),
    airline: initial.airline || "", cabin: initial.cabin || "", period: initial.period || "", luggage: Number(initial.baggage) || 0,
    direct: initial.direct === "1", maxMonthly: initial.max_monthly || "", originAirport: initial.origin_airport,
    destinationAirport: initial.destination_airport, sameAirline: initial.same_airline === "1", arrivalPeriod: initial.arrival_period,
    durationRange: initial.duration_range,
    sort: initial.sort === "total" || initial.sort === "monthly" || initial.sort === "departure" ? initial.sort : "recommended",
  };
}

function FlightDays({ selected, today, faresByDay, onChange }: { selected: string; today: string; faresByDay: Map<string, Map<string, SearchFlightOffer>>; onChange: (day: string) => void }) {
  const [offset, setOffset] = useState(0);
  const base = new Date(`${selected || today}T12:00:00Z`);
  const persian = calendarDate(base, "persian");
  const month = persian.year * 12 + persian.month - 1 + offset;
  const firstOfMonth = calendarToDate({ year: Math.floor(month / 12), month: month % 12 + 1, day: 1 }, "persian");
  const start = (offset ? firstOfMonth : base) ?? base;
  const nextMonth = calendarToDate({ year: Math.floor((month + 1) / 12), month: (month + 1) % 12 + 1, day: 1 }, "persian");
  const days = Array.from({ length: offset && nextMonth ? Math.round((nextMonth.getTime() - start.getTime()) / 86_400_000) : 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return { date, value: date.toISOString().slice(0, 10) };
  });
  const gregorian = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return <div className={styles.flightDays} role="group" aria-label="روز پرواز">
    <button type="button" dir="ltr" aria-label="ماه قبل" disabled={Boolean(firstOfMonth && firstOfMonth.toISOString().slice(0, 10) <= today)} onClick={() => setOffset(value => value - 1)}>›</button>
    {days.map(({ date, value }) => <button key={value} type="button" aria-pressed={selected === value} data-available={faresByDay.has(value)} disabled={value < today} onClick={() => { setOffset(0); onChange(value); }}>
      <span>{flightDate(value)}</span><small lang="en" dir="ltr">{gregorian.format(date)}</small>
      {Array.from(faresByDay.get(value)?.values() ?? [], offer => {
        const fare = displayFare(offer);
        return <small key={fare.currency} className={styles.dayFare}>از {avinaMoney(fare.amount, fare.currency)}</small>;
      })}
    </button>)}
    <button type="button" dir="ltr" aria-label="ماه بعد" onClick={() => setOffset(value => value + 1)}>‹</button>
  </div>;
}

function FlightHeroImage({ src, alt }: { src?: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  const custom = Boolean(src) && !failed;
  return <HeroArtwork className={styles.heroImage} src={custom ? src! : "/images/home-hero/hero-flight.webp"} alt={custom ? alt || "" : ""} fill sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1168px) calc(100vw - 48px), 1120px" loading="lazy" unoptimized={custom} onError={custom ? () => setFailed(true) : undefined} />;
}

export function FlightBrowser({ offers, content, unavailable, avinaUnavailable = false, avinaOrders = false, initial, today, defaultMonths = 6, directory = emptyTravelDirectory, geography = [] }: { offers: SearchFlightOffer[]; content: FlightContent[]; unavailable: boolean; avinaUnavailable?: boolean; avinaOrders?: boolean; initial: Record<string, string>; today: string; defaultMonths?: FlightMonths; directory?: TravelDirectory; geography?: { id: string; cardImage?: string; province: string; country: string; featured: boolean }[] }) {
  const [allFlights,setAllFlights]=useState(initial.view==="all" || (initial.results==="1" && !initial.origin && !initial.destination && !initial.departure && !initial.region));
  const management = useManagedSearch("flight");
  const { run, pending: checkingAccount } = usePurchaseGuard();
  const [draftFilters, setFilters] = useState(() => {
    const regions = buildTravelRegions(offers.map(offer => ({ ...geography.find(item => item.id === offer.id), id: offer.id, title: offer.title, city: offer.destination, scope: offer.scope, href: "" })), directory);
    const region = regions.find(item => item.id === initial.region && item.scope === (initial.scope === "international" ? "international" : "domestic"));
    const onlyRoundTrip = region && offers.filter(offer => region.offerIds.includes(offer.id)).every(offer => offer.tripType === "round-trip");
    return initialFilters({ ...initial, trip_type: initial.trip_type || (onlyRoundTrip ? "round-trip" : "one-way") }, defaultMonths);
  });
  const filters = cleanFlightValues(management, draftFilters);
  const [showResults, setShowResults] = useState(() => hasTravelSearch(initial));
  const phone = usePhoneLayout();
  const [editing, setEditing] = useState(false);
  const [selectedRegionId, setRegionId] = useState(initial.region || "");
  const regionId = management.isShown("destination") ? selectedRegionId : "";
  const [detailOffer, setDetailOffer] = useState<SearchFlightOffer | null>(null);
  const [selected, setSelected] = useState<FlightOffer | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  function selectFlight(offer: FlightOffer) {
    const selectedOffer = flightWithPlan(offer, filters.months);
    void run(() => {setDetailOffer(null); setSelected(selectedOffer);}, {returnTo: `/flights/${encodeURIComponent(offer.id)}/passengers?${passengerQuery(filters.passengers)}&months=${selectedOffer.months}`});
  }
  const set = <K extends keyof FlightFilters>(key: K, value: FlightFilters[K]) => setFilters(current => ({ ...current, [key]: value }));
  const scoped = offers.filter(offer => offer.scope === filters.scope);
  const hasNative = scoped.some(offer => !offer.source);
  const hasAvina = scoped.some(offer => offer.source);
  const options = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const comparisonCurrency = flightComparisonCurrency(offers, filters.scope);
  const discoveryOffers = offers.map(offer => ({ ...geography.find(item => item.id === offer.id), id: offer.id, title: `${offer.origin} به ${offer.destination}`, city: offer.destination, scope: offer.scope, image: offer.image, href: `/flights?${new URLSearchParams({ scope: offer.scope, destination: offer.destination, origin: offer.origin, departure: offer.outbound.date, trip_type: offer.tripType, return_date: offer.inbound?.date || "", months: String(filters.months) })}#flight-results-title`, description: `${offer.outbound.airline} · ${flightDate(offer.outbound.date)}` }));
  const regions = buildTravelRegions(discoveryOffers, directory);
  const activeRegion = regions.find(region => region.id === regionId && region.scope === filters.scope);
  const regionOffers = regionId ? offers.filter(offer => activeRegion?.offerIds.includes(offer.id)) : offers;
  const results = useMemo(() => (allFlights ? offers : filterFlights(regionOffers, filters, { allTripTypes: !management.isShown("trip.one") && !management.isShown("trip.round") })), [regionOffers, filters, management.settings, allFlights, offers]);
  const airlineResults = filterFlights(regionOffers, { ...filters, airline: "" });
  const carrierOptions = options([...airlineResults.map(offer => offer.outbound.airline), ...scoped.map(offer => offer.outbound.airline)]).map(name => {
    const fares = airlineResults.filter(offer => offer.outbound.airline === name);
    if (!hasAvina || !canCompareFlightTotals(fares)) return [name, name] as const;
    const best = fares.reduce((previous, offer) => exactComparableAmount(offer) < exactComparableAmount(previous) ? offer : previous);
    const fare = displayFare(best);
    return [name, `${name} · از ${avinaMoney(fare.amount, fare.currency)}`] as const;
  });
  const originAirports = options(scoped.map(offer => offer.originCode));
  const destinationAirports = options(scoped.map(offer => offer.destinationCode));
  const faresByDay = useMemo(() => {
    const fares = new Map<string, Map<string, SearchFlightOffer>>();
    const matching = filterFlights(regionOffers, { ...filters, departure: "" }, { allTripTypes: !management.isShown("trip.one") && !management.isShown("trip.round") });
    for (const offer of matching) {
      if (!offer.source && offer.availability === "on_request") continue;
      const day = offer.outbound.date;
      const currencies = fares.get(day) ?? new Map<string, SearchFlightOffer>();
      const currency = offer.currency === "IRR" ? "IRT" : offer.currency;
      const current = currencies.get(currency);
      if (!current || exactComparableAmount(offer) < exactComparableAmount(current)) currencies.set(currency, offer);
      fares.set(day, currencies);
    }
    return fares;
  }, [regionOffers, filters, management.settings]);
  const highlightedOffer = results.some(offer => offer.id === initial.home_offer) ? initial.home_offer : "";
  useEffect(() => {
    if (!highlightedOffer || !showResults) return;
    const frame = requestAnimationFrame(() => {
      const card = document.getElementById(`flight-offer-${highlightedOffer}`);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [highlightedOffer, showResults]);
  const pageContent = content.filter(item => !item.scope || item.scope === filters.scope);
  const section = (placement: FlightContent["placement"]) => pageContent.find(item => item.placement === placement && item.scope === filters.scope) || pageContent.find(item => item.placement === placement);
  const intro = section("intro"), resultsCopy = section("results");
  const guides = pageContent.filter(item => item.placement === "guide");
  const questions = pageContent.filter(item => item.placement === "faq");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const update = () => setFiltersOpen(!media.matches || window.innerWidth <= 639);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const urlState = JSON.stringify([filters, regionId, showResults, allFlights]);
  const previousUrlState = useRef(urlState);
  useEffect(() => {
    // Retire the old currency parameter without rewriting the initial destination URL.
    if (!initial.currency || window.location.pathname !== "/flights") return;
    const query = new URLSearchParams(window.location.search);
    if (query.get("currency") !== initial.currency) return;
    query.delete("currency");
    window.history.replaceState(null, "", `/flights${query.size ? `?${query}` : ""}${window.location.hash}`);
  }, [initial.currency]);
  useEffect(() => {
    if (previousUrlState.current === urlState) return;
    previousUrlState.current = urlState;
    const query = new URLSearchParams(passengerQuery(filters.passengers));
    query.set("scope", filters.scope); query.set("trip_type", filters.tripType);
    query.set("months", String(filters.months));
    if (regionId) query.set("region", regionId);
    if (showResults) query.set("results", "1");
    if(allFlights) query.set("view","all");
    for (const [key, value] of [["origin", filters.origin], ["destination", filters.destination], ["departure", filters.departure], ["return_date", filters.tripType === "round-trip" ? filters.returnDate : ""]]) if (value) query.set(key, value);
    for (const [key, value] of [
      ["airline", filters.airline], ["cabin", filters.cabin], ["period", filters.period], ["baggage", filters.luggage || ""],
      ["direct", filters.direct ? "1" : ""], ["max_monthly", filters.maxMonthly], ["origin_airport", filters.originAirport],
      ["destination_airport", filters.destinationAirport], ["same_airline", filters.sameAirline ? "1" : ""],
      ["arrival_period", filters.arrivalPeriod], ["duration_range", filters.durationRange], ["sort", filters.sort],
    ]) if (value) query.set(String(key), String(value));
    window.history.replaceState(null, "", management.cleanHref(`/flights?${query}${window.location.hash}`));
  }, [filters, regionId, showResults, allFlights, management, urlState]);

  function changeScope(scope: FlightScope) { setRegionId(""); setFilters(current => ({ ...defaultFlightFilters(scope), passengers: current.passengers, months: current.months })); }
  function viewResults(event?: FormEvent) {
    event?.preventDefault();
    setAllFlights(false); setRegionId(""); setShowResults(true); setEditing(false);
    if (filters.destination) void recordTravelView({ kind: "ticket", transport: "flight", origin: filters.origin, destination: filters.destination, scope: filters.scope });
    requestAnimationFrame(() => {
      resultsRef.current?.focus({ preventScroll: true });
      searchRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
    });
  }
  const hasExtra = Boolean(filters.airline || filters.cabin || filters.direct || filters.luggage || filters.period || filters.maxMonthly || filters.originAirport || filters.destinationAirport || filters.arrivalPeriod || filters.durationRange || filters.sameAirline);
  function resetExtra() {
    setFilters(current => ({ ...current, airline: "", cabin: "", direct: false, luggage: 0, period: "", maxMonthly: "", sort: "recommended",
      originAirport: "", destinationAirport: "", sameAirline: false, arrivalPeriod: "", durationRange: "" }));
  }

  return <div className={styles.page}>
    {initial.destination && <TravelViewTracker kind="ticket" transport="flight" origin={initial.origin} destination={initial.destination} scope={initial.scope === "international" ? "international" : "domestic"} />}
    {!showResults && <section className={styles.hero} data-page-hero="flights">
      <div className={styles.heroVisual}><FlightHeroImage key={intro?.image || "default"} src={intro?.image} alt={intro?.alt} /></div>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>بلیط هواپیما</span></nav>
        <h1 className={styles.pageTitle}>بلیط هواپیما</h1>
      </div>
    </section>}

    <div ref={searchRef} className={showResults ? styles.resultsSearch : styles.searchContainer}>
      {showResults && phone && <header className={mobile.heading}>
        <h1 id="flight-results-title" tabIndex={-1} ref={resultsRef}>
          {allFlights ? "همه پروازهای قسطی‌رو" : <>پروازهای {filters.origin || "همهٔ شهرها"} به {filters.destination || activeRegion?.name || "همهٔ مقصدها"}</>}
        </h1>
        <span role="status">{results.length.toLocaleString("fa-IR")} پرواز موجود</span>
      </header>}
      {showResults && !phone && <SearchOverview title={activeRegion?.name || "جست‌وجوی پرواز"} origin={filters.origin} destination={filters.destination}
        start={filters.departure} end={filters.tripType === "round-trip" ? filters.returnDate : ""} people={passengerTotal(filters.passengers)}
        open={editing} onToggle={() => setEditing(current => !current)} />}
      <FlightSearchPanel value={filters} routes={homeFlightRoutes(offers)} today={today} onScopeChange={changeScope} onChange={next => setFilters(current => ({ ...current, ...next }))} onSubmit={viewResults} />
    </div>
    <div className={styles.container}>
      {!showResults && <TravelDiscovery service="flights" scope={filters.scope} regions={regions} offers={discoveryOffers} unavailable={unavailable} />}
      {showResults && <section className={styles.resultsSection} aria-labelledby="flight-results-title">
        {!phone && <div className={styles.sectionHeading}>
          <div>
            <h1 id="flight-results-title" className={styles.resultsTitle} tabIndex={-1} ref={resultsRef}>{activeRegion ? `پروازهای ${activeRegion.name}` : resultsCopy?.title || "نتایج پرواز"}</h1>
            {(activeRegion?.summary || resultsCopy?.summary) && <p>{activeRegion?.summary || resultsCopy?.summary}</p>}
          </div>
          <a className={styles.textButton} href={`/flights?scope=${filters.scope}`}>بازگشت به مقصدها ←</a>
        </div>}
        <div className={styles.resultsLayout}>
          {!phone && <MobileFilters title="فیلتر و شرایط پرداخت پرواز" count={results.length} live onReset={hasExtra ? resetExtra : undefined}><aside className={styles.filters} aria-label="فیلترهای پرواز">
            {hasNative && <PaymentChoiceBox months={filters.months} onMonthsChange={months => setFilters(current => ({ ...current, months: months as FlightMonths, maxMonthly: "" }))} />}
            <details open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}><summary><span><FlightIcon kind="filter" />فیلتر پروازها</span><span className={styles.filterChevron} aria-hidden="true">⌄</span></summary><div className={styles.filterBody}>
            {comparisonCurrency && <label>حداکثر مبلغ هر قسط<small> ({flightCurrencyLabels[comparisonCurrency]})</small><input type="number" min="0" step="1" inputMode="numeric" placeholder="بدون محدودیت" value={filters.maxMonthly} onChange={event => set("maxMonthly", event.target.value)} /></label>}
            <CheckboxFilter label="شرکت هواپیمایی" value={filters.airline} onChange={value=>set("airline",value)} options={carrierOptions} search={hasAvina}/>
            <CheckboxFilter label="ساعت حرکت" value={filters.period} onChange={value=>set("period",value)} options={[["0","بامداد · ۰۰ تا ۰۶"],["1","صبح · ۰۶ تا ۱۲"],["2","بعدازظهر · ۱۲ تا ۱۸"],["3","شب · ۱۸ تا ۲۴"]]}/>
            <CheckboxFilter label="کلاس پرواز" value={filters.cabin} onChange={value=>set("cabin",value)} options={options(scoped.map(offer=>offer.outbound.cabin)).map(name=>[name,name])}/>
            <CheckboxFilter label="حداقل بار مجاز" multiple={false} value={filters.luggage ? String(filters.luggage) : ""} onChange={value=>set("luggage",Number(value))} options={[15,20,25,30].map(n=>[String(n),`${n.toLocaleString("fa-IR")} کیلوگرم`])}/>
            {hasAvina && <CheckboxFilter label="ساعت رسیدن" value={filters.arrivalPeriod || ""} onChange={value=>set("arrivalPeriod",value)} options={timePeriods}/>}
            {hasAvina && <CheckboxFilter label="مدت پرواز رفت" value={filters.durationRange || ""} onChange={value=>set("durationRange",value)} options={durations}/>}
            {hasAvina && originAirports.length > 0 && <CheckboxFilter label="فرودگاه مبدأ" value={filters.originAirport || ""} onChange={value=>set("originAirport",value)} options={originAirports.map(code=>[code,code])}/>}
            {hasAvina && destinationAirports.length > 0 && <CheckboxFilter label="فرودگاه مقصد" value={filters.destinationAirport || ""} onChange={value=>set("destinationAirport",value)} options={destinationAirports.map(code=>[code,code])}/>}
            {hasAvina && filters.tripType === "round-trip" && <label className={styles.checkbox}><input type="checkbox" checked={filters.sameAirline || false} onChange={event => set("sameAirline", event.target.checked)} />یک ایرلاین برای رفت و برگشت</label>}
            {filters.scope === "international" && hasNative && <label className={styles.checkbox}><input type="checkbox" checked={filters.direct} onChange={event => set("direct", event.target.checked)} />فقط پرواز مستقیم</label>}
            {hasExtra && <button className={styles.textButton} onClick={resetExtra}>پاک‌کردن فیلترهای بیشتر</button>}
          </div></details></aside></MobileFilters>}
          <div className={styles.resultList}>
            {(!phone || results.length > 1) && <div className={styles.resultsToolbar}>{!phone && <span role="status" aria-live="polite">{results.length.toLocaleString("fa-IR")} پرواز مطابق انتخاب شما</span>}<label>مرتب‌سازی<select value={filters.sort} onChange={event => set("sort", event.target.value as FlightFilters["sort"])}><option value="recommended">پیشنهاد قسطی‌رو</option><option value="departure">زودترین حرکت</option><option value="monthly" disabled={!comparisonCurrency}>کمترین مبلغ قسط</option><option value="total" disabled={!canCompareFlightTotals(scoped)}>{hasAvina ? "کمترین نرخ نمایش‌داده‌شده" : "کمترین مبلغ کل"}</option></select></label></div>}
            {!phone && hasAvina && <FlightDays selected={filters.departure} today={today} faresByDay={faresByDay} onChange={day => set("departure", day)} />}
            {!phone && hasAvina && <FlightDistribution offers={results} />}
            {(unavailable || avinaUnavailable) && <div role="alert" className={styles.empty}>
              <p>{unavailable && avinaUnavailable ? "دریافت پروازها انجام نشد." : avinaUnavailable ? "دریافت پروازهای آوینا انجام نشد." : "دریافت پروازهای قسطی‌رو انجام نشد."}</p>
              <button className={styles.primary} onClick={() => router.refresh()}>تلاش دوباره</button>
            </div>}
            {results.length === 0 && !unavailable && !avinaUnavailable && <div className={styles.empty}><FlightIcon /><h3>{scoped.length ? "برای این انتخاب پروازی پیدا نشد" : "پروازهای این بخش به‌زودی اینجا قرار می‌گیرند"}</h3><p>{scoped.length ? "تاریخ یا مسیر دیگری را انتخاب کن، یا فیلترها را بردار." : "برای بررسی مسیر و تاریخ دلخواهت، با کارشناس سفر در ارتباط باش."}</p>{scoped.length > 0 && <button className={styles.primary} onClick={() => changeScope(filters.scope)}>نمایش همه پروازهای این بخش</button>}<Link className={styles.textButton} href="/contact?product=flight">مشاوره برای انتخاب پرواز <FlightIcon kind="arrow" /></Link></div>}
            {allFlights && (["domestic","international"] as const).map(scope=>{
              const list=results.filter(offer=>offer.scope===scope);
              const countryOf=(offer:SearchFlightOffer)=>{
                const city=offer.destination;
                const known=geography.find(g=>g.id===offer.id)?.country || directory.countries.find(c=>c.id===directory.cities.find(c=>c.name===city)?.country)?.name;
                const country=scope==="domestic"?"ایران":known || (/دبی|دبي|Dubai/i.test(city) || offer.destinationCode==="DXB" ? "امارات متحده عربی" : "");
                return country ? "پروازهای به "+country : "پروازهای با کشور مقصد نامشخص";
              };
              return list.length>0 && <section key={scope}><h2>{scope==="domestic"?"پروازهای داخلی":"پروازهای خارجی"}</h2>
                {[...new Set(list.map(countryOf))].map(country=><section key={country} style={{display:"grid",gap:16,marginBlock:24}}><h3>{country}</h3>
                  {list.filter(o=>countryOf(o)===country).map(offer=>offer.source ? phone ? <PhoneTicket key={offer.id} offer={offer} onDetails={()=>setDetailOffer(offer)}/> : <AvinaFlightCard key={offer.id} offer={offer} canOrder={avinaOrders} onDetails={()=>setDetailOffer(offer)}/> : <FlightCard key={offer.id} offer={offer} highlighted={false} onSelect={()=>selectFlight(offer)} onDetails={()=>setDetailOffer(offer)}/>)}
                </section>)}
              </section>;
            })}
            {!allFlights && results.map(offer => phone && offer.source
              ? <PhoneTicket key={offer.id} offer={offer} onDetails={() => setDetailOffer(offer)} />
              : offer.source
              ? <AvinaFlightCard key={offer.id} offer={offer} canOrder={avinaOrders} onDetails={() => setDetailOffer(offer)} />
              : <FlightCard key={offer.id} offer={offer} highlighted={offer.id === highlightedOffer} onSelect={() => selectFlight(offer)} onDetails={() => setDetailOffer(offer)} />)}
            {resultsCopy?.body && <p className={styles.muted}>{resultsCopy.body}</p>}
          </div>
        </div>
      </section>}
      {phone && showResults ? <FlightGuide /> : <DestinationGuide service="flights" region={activeRegion} />}

      {guides.length > 0 && <section className={styles.guideSection} aria-label="راهنمای پرواز"><div className={styles.guideGrid}>{guides.map((item, index) => <article key={item.id}><span className={styles.guideNumber}>{(index + 1).toLocaleString("fa-IR").padStart(2, "۰")}</span>{item.image && <Image loading="lazy" src={item.image} alt={item.alt} width={360} height={190} className={styles.contentImage} unoptimized />}<h2>{item.title}</h2><p>{item.summary}</p><p>{item.body}</p></article>)}</div></section>}
      {questions.length > 0 && <section className={styles.faq} aria-label="پرسش‌های پرواز">{questions.map(item => <details key={item.id}><summary>{item.title}</summary><p>{item.summary}</p><p>{item.body}</p></details>)}</section>}
    </div>
    {detailOffer && (detailOffer.source
      ? <AvinaFlightDetails offer={detailOffer} onClose={() => setDetailOffer(null)} onSelect={avinaOrders ? () => {
        const back = window.location.pathname + window.location.search + window.location.hash;
        const href = `/flights/${detailOffer.id}/passengers?${passengerQuery(filters.passengers)}&back=${encodeURIComponent(back)}`;
        void run(() => router.push(href), { returnTo: href });
      } : undefined} />
      : <FlightDetails inquiry={phone ? <FlightInquiry offer={detailOffer} /> : undefined} offer={detailOffer} onClose={() => setDetailOffer(null)} onSelect={() => selectFlight(detailOffer)} />)}
    {selected && <FlightRequest offer={selected} passengers={filters.passengers} onClose={() => setSelected(null)} />}
  </div>;
}

function Leg({ offer, leg, returning = false }: { offer: FlightOffer; leg: FlightLeg; returning?: boolean }) {
  return <div className={styles.leg}><div className={styles.legHeading}><span>{returning ? "پرواز برگشت" : "پرواز رفت"}</span><time dateTime={leg.date}>{flightDate(leg.date)}</time></div><div className={styles.route}>
    <div><strong dir="ltr">{leg.time || "—"}</strong><span>{returning ? offer.destination : offer.origin}</span><small dir="ltr">{returning ? offer.destinationCode : offer.originCode}</small></div>
    <div className={styles.routePath}><small>{leg.duration ? `${Math.floor(leg.duration / 60).toLocaleString("fa-IR")} ساعت${leg.duration % 60 ? ` و ${(leg.duration % 60).toLocaleString("fa-IR")} دقیقه` : ""}` : ""}</small><span aria-hidden="true"><i /><FlightIcon /><i /></span><small>{leg.stops ? `${leg.stops.toLocaleString("fa-IR")} توقف` : "مستقیم"}</small></div>
    <div><strong dir="ltr">{leg.arrival || "—"}</strong><span>{returning ? offer.origin : offer.destination}</span><small dir="ltr">{returning ? offer.originCode : offer.destinationCode}</small>{leg.arrivalDate && leg.arrivalDate !== leg.date && <small>{flightDate(leg.arrivalDate)}</small>}</div>
  </div>{returning && <p className={styles.returnCarrier}><CompanyLogo src={leg.logo} name={leg.airline} fallback={<FlightIcon />} />{leg.airline}{leg.cabin && ` · ${leg.cabin}`} · بار {leg.luggage.toLocaleString("fa-IR")} کیلوگرم</p>}</div>;
}

function FlightCard({ offer, onSelect, onDetails, highlighted = false }: { offer: FlightOffer; onSelect: () => void; onDetails: () => void; highlighted?: boolean }) {
  const phone = usePhoneLayout();
  const payment = <div className={styles.payment}>{offer.cashPrice && <small className={styles.cashFare}>قیمت نقدی بلیط: {flightMoney(offer.cashPrice, offer.currency)}</small>}<PaymentEstimate fixed={{total:offer.price,down:offer.downPayment,monthly:offer.monthly}} cash={offer.cashPrice} interestBps={offer.interestBps} currency={offer.currency} months={offer.months} variant="ticket" action={phone ? <FlightInquiry offer={offer} /> : <button className={styles.primary} onClick={onSelect}>انتخاب پرواز <FlightIcon kind="arrow" /></button>} />{offer.validity && <small>اعتبار قیمت تا {flightDate(offer.validity)}</small>}</div>;
  if (phone) return <PhoneTicket offer={offer} onDetails={onDetails}>{payment}</PhoneTicket>;
  return <article id={`flight-offer-${offer.id}`} tabIndex={-1} data-highlighted={highlighted || undefined} className={styles.card} aria-label={`پرواز ${offer.origin} به ${offer.destination} ${offer.outbound.airline}`}>
    <div className={styles.cardMain}>
      <div data-ticket-journey className={styles.flightInfo}><div className={styles.carrierRow}><div className={styles.carrier}><CompanyLogo src={offer.outbound.logo} name={offer.outbound.airline} className={styles.carrierIcon} fallback={<FlightIcon />} /><div><h3>{offer.outbound.airline}</h3><span>{[offer.aircraft, offer.outbound.cabin].filter(Boolean).join(" · ")}</span></div></div><span className={styles.tripBadge}>{offer.tripType === "round-trip" ? "رفت‌وبرگشت" : "یک‌طرفه"}</span></div>
        <Leg offer={offer} leg={offer.outbound} />{offer.inbound && <Leg offer={offer} leg={offer.inbound} returning />}
        <div className={styles.flightFacts}><span><FlightIcon kind="bag" />{offer.outbound.luggage.toLocaleString("fa-IR")} کیلوگرم بار</span>{offer.outbound.number && <span>شماره پرواز <bdi>{offer.outbound.number}</bdi></span>}{offer.availability === "on_request" && <span>نیازمند استعلام ظرفیت</span>}</div>
      </div>
      {payment}
    </div>
    <button className={styles.cardDetails} type="button" aria-haspopup="dialog" onClick={onDetails}><span>جزئیات پرواز و شرایط پرداخت</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
  </article>;
}
