"use client";

import Image from "next/image";
import { HeroArtwork } from "@/components/hero-artwork";
import { CompanyLogo } from "@/components/company-logo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { defaultFlightFilters, filterFlights, flightComparisonCurrency, flightCurrencyLabels, flightDate, flightMoney, flightWithPlan, isLegacyFlightPlan, parseFlightMonths, FLIGHT_PERIODS, type FlightMonths, type FlightContent, type FlightFilters, type FlightLeg, type FlightOffer, type FlightScope } from "@/lib/flights";
import { defaultPassengers, parsePassengers, passengerQuery } from "@/lib/flight-passengers";
import { FlightSearchForm } from "./flight-search-form";
import { FlightDetails } from "./flight-details";
import { FlightRequest } from "./flight-request";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { recordTravelView, TravelViewTracker } from "@/components/travel-view-tracker";
import styles from "./flights.module.css";
import { TravelDiscovery, DestinationResultsHeading, DestinationGuide } from "@/components/travel-discovery";
import { buildTravelRegions, emptyTravelDirectory, hasTravelSearch, type TravelDirectory } from "@/lib/travel-discovery";

export function FlightIcon({ kind = "plane" }: { kind?: "plane" | "search" | "swap" | "filter" | "arrow" | "bag" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "plane" ? <><path d="m22 2-7 20-4-9-9-4 20-7ZM11 13l6-6" /></> : kind === "search" ? <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></> : kind === "swap" ? <><path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4" /></> : kind === "filter" ? <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="white" /><circle cx="15" cy="17" r="2" fill="white" /></> : kind === "bag" ? <><rect x="5" y="7" width="14" height="14" rx="3" /><path d="M9 7V3h6v4M9 11v6m6-6v6" /></> : <path d="M20 12H4m6-6-6 6 6 6" />}
  </svg>;
}

function initialFilters(initial: Record<string, string>, defaultMonths: FlightMonths): FlightFilters {
  const defaults = defaultFlightFilters(initial.scope === "international" ? "international" : "domestic");
  const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : "";
  return { ...defaults, origin: initial.origin || "", destination: initial.destination || "", departure: date(initial.departure || initial.date),
    returnDate: date(initial.return_date), tripType: initial.trip_type === "round-trip" ? "round-trip" : "one-way",
    months: parseFlightMonths(initial.months, defaultMonths), passengers: parsePassengers(initial) || defaultPassengers() };
}

function FlightHeroImage({ src, alt }: { src?: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  const custom = Boolean(src) && !failed;
  return <HeroArtwork className={styles.heroImage} src={custom ? src! : "/images/home-hero/hero-flight.webp"} alt={custom ? alt || "" : ""} fill sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1168px) calc(100vw - 48px), 1120px" loading="lazy" unoptimized={custom} onError={custom ? () => setFailed(true) : undefined} />;
}

export function FlightBrowser({ offers, content, unavailable, initial, today, defaultMonths = 6, directory = emptyTravelDirectory, geography = [] }: { offers: FlightOffer[]; content: FlightContent[]; unavailable: boolean; initial: Record<string, string>; today: string; defaultMonths?: FlightMonths; directory?: TravelDirectory; geography?: { id: string; cardImage?: string; province: string; country: string; featured: boolean }[] }) {
  const [filters, setFilters] = useState(() => {
    const regions = buildTravelRegions(offers.map(offer => ({ ...geography.find(item => item.id === offer.id), id: offer.id, title: offer.title, city: offer.destination, scope: offer.scope, href: "" })), directory);
    const region = regions.find(item => item.id === initial.region && item.scope === (initial.scope === "international" ? "international" : "domestic"));
    const onlyRoundTrip = region && offers.filter(offer => region.offerIds.includes(offer.id)).every(offer => offer.tripType === "round-trip");
    return initialFilters({ ...initial, trip_type: initial.trip_type || (onlyRoundTrip ? "round-trip" : "one-way") }, defaultMonths);
  });
  const [showResults, setShowResults] = useState(() => hasTravelSearch(initial));
  const [regionId, setRegionId] = useState(initial.region || "");
  const [detailOffer, setDetailOffer] = useState<FlightOffer | null>(null);
  const [selected, setSelected] = useState<FlightOffer | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const { run } = usePurchaseGuard();
  function selectFlight(offer: FlightOffer) {
    const selectedOffer = flightWithPlan(offer, filters.months);
    void run(() => { setDetailOffer(null); setSelected(selectedOffer); }, { returnTo: `/flights/${encodeURIComponent(offer.id)}/passengers?${passengerQuery(filters.passengers)}&months=${selectedOffer.months}` });
  }
  const set = <K extends keyof FlightFilters>(key: K, value: FlightFilters[K]) => setFilters(current => ({ ...current, [key]: value }));
  const scoped = offers.filter(offer => offer.scope === filters.scope);
  const options = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const comparisonCurrency = flightComparisonCurrency(offers, filters.scope);
  const discoveryOffers = offers.map(offer => ({ ...geography.find(item => item.id === offer.id), id: offer.id, title: `${offer.origin} به ${offer.destination}`, city: offer.destination, scope: offer.scope, image: offer.image, href: `/flights?${new URLSearchParams({ scope: offer.scope, destination: offer.destination, origin: offer.origin, departure: offer.outbound.date, trip_type: offer.tripType, return_date: offer.inbound?.date || "", months: String(filters.months) })}#flight-results-title`, description: `${offer.outbound.airline} · ${flightDate(offer.outbound.date)}` }));
  const regions = buildTravelRegions(discoveryOffers, directory);
  const activeRegion = regions.find(region => region.id === regionId && region.scope === filters.scope);
  const regionOffers = regionId ? offers.filter(offer => activeRegion?.offerIds.includes(offer.id)) : offers;
  const results = useMemo(() => filterFlights(regionOffers, filters), [regionOffers, filters]);
  const pageContent = content.filter(item => !item.scope || item.scope === filters.scope);
  const section = (placement: FlightContent["placement"]) => pageContent.find(item => item.placement === placement && item.scope === filters.scope) || pageContent.find(item => item.placement === placement);
  const intro = section("intro"), resultsCopy = section("results");
  const guides = pageContent.filter(item => item.placement === "guide");
  const questions = pageContent.filter(item => item.placement === "faq");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const update = () => setFiltersOpen(!media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const urlState = JSON.stringify([filters.scope, filters.tripType, filters.origin, filters.destination, filters.departure, filters.returnDate, filters.passengers, filters.months, regionId, showResults]);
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
    for (const [key, value] of [["origin", filters.origin], ["destination", filters.destination], ["departure", filters.departure], ["return_date", filters.tripType === "round-trip" ? filters.returnDate : ""]]) if (value) query.set(key, value);
    window.history.replaceState(null, "", `/flights?${query}${window.location.hash}`);
  }, [filters.scope, filters.tripType, filters.origin, filters.destination, filters.departure, filters.returnDate, filters.passengers, filters.months, regionId, showResults, urlState]);

  function changeScope(scope: FlightScope) { setRegionId(""); setFilters(current => ({ ...defaultFlightFilters(scope), passengers: current.passengers, months: current.months })); }
  function viewResults(event?: FormEvent) {
    event?.preventDefault();
    setRegionId(""); setShowResults(true);
    if (filters.destination) void recordTravelView({ kind: "ticket", transport: "flight", origin: filters.origin, destination: filters.destination, scope: filters.scope });
    requestAnimationFrame(() => { resultsRef.current?.focus({ preventScroll: true }); resultsRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); });
  }
  const hasExtra = Boolean(filters.airline || filters.cabin || filters.direct || filters.luggage || filters.period || filters.maxMonthly);
  function resetExtra() { setFilters(current => ({ ...current, airline: "", cabin: "", direct: false, luggage: 0, period: "", maxMonthly: "", sort: "recommended" })); }

  return <div className={styles.page}>
    {initial.destination && <TravelViewTracker kind="ticket" transport="flight" origin={initial.origin} destination={initial.destination} scope={initial.scope === "international" ? "international" : "domestic"} />}
    <section className={styles.hero} data-page-hero="flights">
      <div className={styles.heroVisual}><FlightHeroImage key={intro?.image || "default"} src={intro?.image} alt={intro?.alt} /></div>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>بلیط هواپیما</span></nav>
        <h1 className={styles.pageTitle}>بلیط هواپیما</h1>
      </div>
    </section>

    <div className={styles.container}>
      <section className={styles.searchPanel} role="region" aria-labelledby="flight-search-title">
        <div className={styles.searchTop}><h2 id="flight-search-title">مشاهده پروازها</h2><div className={styles.scopeSwitch} role="group" aria-label="محدوده پرواز">
          <button type="button" aria-pressed={filters.scope === "domestic"} onClick={() => changeScope("domestic")}>پرواز داخلی</button>
          <button type="button" aria-pressed={filters.scope === "international"} onClick={() => changeScope("international")}>پرواز خارجی</button>
        </div></div>
        <FlightSearchForm value={filters} routes={offers} today={today} onChange={next => setFilters(current => ({ ...current, ...next }))} onSubmit={viewResults} />
      </section>

      {!showResults && <TravelDiscovery service="flights" scope={filters.scope} regions={regions} offers={discoveryOffers} unavailable={unavailable} />}
      {showResults && <DestinationResultsHeading service="flights" scope={filters.scope} region={activeRegion} />}
      {showResults && <section className={styles.resultsSection} aria-labelledby="flight-results-title">
        <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>{filters.scope === "domestic" ? "پروازهای داخلی" : "پروازهای خارجی"}</span><h2 id="flight-results-title" tabIndex={-1} ref={resultsRef}>{resultsCopy?.title || "پرواز مناسب تو، با پرداخت ماهانه"}</h2><p>{resultsCopy?.summary || "مسیر، زمان و شرایط پرواز را کنار مبلغ پرداختت مقایسه کن."}</p></div></div>
        <div className={styles.resultsLayout}>
          <aside className={styles.filters} aria-label="فیلترهای پرواز">
            <section className={styles.installmentPanel} aria-labelledby="flight-installment-title">
              <span className={styles.installmentEyebrow}>پرداخت، به انتخاب تو</span>
              <h3 id="flight-installment-title">چند ماهه پرداخت می‌کنی؟</h3>
              <p>پیش‌پرداخت ثابت است؛ با انتخاب دوره، مبلغ هر قسط و جمع کل بلیط به‌روز می‌شود.</p>
              <div className={styles.installmentOptions} role="group" aria-label="دوره اقساط پرواز">
                {FLIGHT_PERIODS.map(months => <button type="button" key={months} aria-pressed={filters.months === months} aria-label={`اقساط ${months.toLocaleString("fa-IR")} ماهه`} onClick={() => setFilters(current => ({ ...current, months, maxMonthly: "" }))}>
                  <span className={styles.installmentCheck} aria-hidden="true">{filters.months === months ? "✓" : ""}</span>
                  <strong>{months.toLocaleString("fa-IR")}</strong><span>ماهه</span>
                  {months === defaultMonths && <small>پیش‌فرض</small>}
                </button>)}
              </div>
              <div className={styles.installmentStatus} role="status">انتخاب شما: <b>{filters.months.toLocaleString("fa-IR")} قسط ماهانه</b></div>
              {scoped.some(isLegacyFlightPlan) && <small className={styles.legacyNote}>بلیط‌های «طرح ثابت ۱۲ماهه» با شرایط قبلی نمایش داده می‌شوند.</small>}
            </section>
            <details open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}><summary><span><FlightIcon kind="filter" />فیلتر پروازها</span><span className={styles.filterChevron} aria-hidden="true">⌄</span></summary><div className={styles.filterBody}>
            {comparisonCurrency && <label>حداکثر مبلغ هر قسط<small> ({flightCurrencyLabels[comparisonCurrency]})</small><input type="number" min="0" step="1" inputMode="numeric" placeholder="بدون محدودیت" value={filters.maxMonthly} onChange={event => set("maxMonthly", event.target.value)} /></label>}
            <label>شرکت هواپیمایی<select value={filters.airline} onChange={event => set("airline", event.target.value)}><option value="">همه ایرلاین‌ها</option>{options(scoped.map(offer => offer.outbound.airline)).map(name => <option key={name}>{name}</option>)}</select></label>
            <label>ساعت حرکت<select value={filters.period} onChange={event => set("period", event.target.value)}><option value="">تمام ساعت‌ها</option><option value="0">بامداد · ۰۰ تا ۰۶</option><option value="1">صبح · ۰۶ تا ۱۲</option><option value="2">بعدازظهر · ۱۲ تا ۱۸</option><option value="3">شب · ۱۸ تا ۲۴</option></select></label>
            <label>کلاس پرواز<select value={filters.cabin} onChange={event => set("cabin", event.target.value)}><option value="">همه کلاس‌ها</option>{options(scoped.map(offer => offer.outbound.cabin)).map(cabin => <option key={cabin}>{cabin}</option>)}</select></label>
            <label>حداقل بار مجاز<select value={filters.luggage} onChange={event => set("luggage", Number(event.target.value))}><option value="0">مهم نیست</option>{[15, 20, 25, 30].map(weight => <option value={weight} key={weight}>{weight.toLocaleString("fa-IR")} کیلوگرم</option>)}</select></label>
            {filters.scope === "international" && <label className={styles.checkbox}><input type="checkbox" checked={filters.direct} onChange={event => set("direct", event.target.checked)} />فقط پرواز مستقیم</label>}
            {hasExtra && <button className={styles.textButton} onClick={resetExtra}>پاک‌کردن فیلترهای بیشتر</button>}
          </div></details><div className={styles.filterNote}><strong>یک پیش‌پرداخت.<br />یک برنامه متناسب با تو.</strong><p>مبلغ کل و جزئیات پرداخت هر پرواز را پیش از انتخاب ببین.</p></div></aside>
          <div className={styles.resultList}>
            <div className={styles.resultsToolbar}><span role="status" aria-live="polite">{results.length.toLocaleString("fa-IR")} پرواز مطابق انتخاب شما</span><label>مرتب‌سازی<select value={filters.sort} onChange={event => set("sort", event.target.value as FlightFilters["sort"])}><option value="recommended">پیشنهاد قسطی‌رو</option><option value="departure">زودترین حرکت</option><option value="monthly" disabled={!comparisonCurrency}>کمترین مبلغ قسط</option><option value="total" disabled={!comparisonCurrency}>کمترین مبلغ کل</option></select></label></div>
            {unavailable ? <div className={styles.empty} role="alert"><FlightIcon /><h3>دریافت پروازها انجام نشد</h3><p>لطفاً چند لحظه بعد دوباره تلاش کن.</p><button className={styles.primary} onClick={() => router.refresh()}>تلاش دوباره</button></div> : results.length === 0 ? <div className={styles.empty}><FlightIcon /><h3>{scoped.length ? "برای این انتخاب پروازی پیدا نشد" : "پروازهای این بخش به‌زودی اینجا قرار می‌گیرند"}</h3><p>{scoped.length ? "تاریخ یا مسیر دیگری را انتخاب کن، یا فیلترها را بردار." : "برای بررسی مسیر و تاریخ دلخواهت، با کارشناس سفر در ارتباط باش."}</p>{scoped.length > 0 && <button className={styles.primary} onClick={() => changeScope(filters.scope)}>نمایش همه پروازهای این بخش</button>}<Link className={styles.textButton} href="/contact?product=flight">مشاوره برای انتخاب پرواز <FlightIcon kind="arrow" /></Link></div> : results.map(offer => <FlightCard key={offer.id} offer={offer} onSelect={() => selectFlight(offer)} onDetails={() => setDetailOffer(offer)} />)}
            {resultsCopy?.body && <p className={styles.muted}>{resultsCopy.body}</p>}
          </div>
        </div>
      </section>}
      <DestinationGuide service="flights" region={activeRegion} />

      {guides.length > 0 && <section className={styles.guideSection} aria-label="راهنمای پرواز"><div className={styles.guideGrid}>{guides.map((item, index) => <article key={item.id}><span className={styles.guideNumber}>{(index + 1).toLocaleString("fa-IR").padStart(2, "۰")}</span>{item.image && <Image loading="lazy" src={item.image} alt={item.alt} width={360} height={190} className={styles.contentImage} unoptimized />}<h2>{item.title}</h2><p>{item.summary}</p><p>{item.body}</p></article>)}</div></section>}
      {questions.length > 0 && <section className={styles.faq} aria-label="پرسش‌های پرواز">{questions.map(item => <details key={item.id}><summary>{item.title}</summary><p>{item.summary}</p><p>{item.body}</p></details>)}</section>}
    </div>
    {detailOffer && <FlightDetails offer={detailOffer} onClose={() => setDetailOffer(null)} onSelect={() => selectFlight(detailOffer)} />}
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

function FlightCard({ offer, onSelect, onDetails }: { offer: FlightOffer; onSelect: () => void; onDetails: () => void }) {
  return <article className={styles.card} aria-label={`پرواز ${offer.origin} به ${offer.destination} ${offer.outbound.airline}`}>
    <div className={styles.cardMain}>
      <div className={styles.flightInfo}><div className={styles.carrierRow}><div className={styles.carrier}><CompanyLogo src={offer.outbound.logo} name={offer.outbound.airline} className={styles.carrierIcon} fallback={<FlightIcon />} /><div><h3>{offer.outbound.airline}</h3><span>{[offer.aircraft, offer.outbound.cabin].filter(Boolean).join(" · ")}</span></div></div><span className={styles.tripBadge}>{offer.tripType === "round-trip" ? "رفت‌وبرگشت" : "یک‌طرفه"}</span></div>
        <Leg offer={offer} leg={offer.outbound} />{offer.inbound && <Leg offer={offer} leg={offer.inbound} returning />}
        <div className={styles.flightFacts}><span><FlightIcon kind="bag" />{offer.outbound.luggage.toLocaleString("fa-IR")} کیلوگرم بار</span>{offer.outbound.number && <span>شماره پرواز <bdi>{offer.outbound.number}</bdi></span>}{offer.availability === "on_request" && <span>نیازمند استعلام ظرفیت</span>}</div>
      </div>
      <div className={styles.payment}><span className={styles.priceLabel}>مبلغ کل برای هر نفر</span><strong className={styles.total}>{flightMoney(offer.price, offer.currency)}</strong><div className={styles.paymentLine}><span>پیش‌پرداخت</span><b>{flightMoney(offer.downPayment, offer.currency)}</b></div><div className={styles.monthly}><span>{isLegacyFlightPlan(offer) ? "طرح ثابت ۱۲ماهه؛ هر قسط" : `${offer.months.toLocaleString("fa-IR")} قسط ماهانه، هر قسط`}</span><strong>{flightMoney(offer.monthly, offer.currency)}</strong></div><button className={styles.primary} onClick={onSelect}>انتخاب پرواز <FlightIcon kind="arrow" /></button>{offer.validity && <small>اعتبار قیمت تا {flightDate(offer.validity)}</small>}</div>
    </div>
    <button className={styles.cardDetails} type="button" aria-haspopup="dialog" onClick={onDetails}><span>جزئیات پرواز و شرایط پرداخت</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
  </article>;
}
