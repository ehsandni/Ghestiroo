"use client";

import Image from "next/image";
import { CompanyLogo } from "@/components/company-logo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { defaultFlightFilters, filterFlights, flightComparisonCurrency, flightCurrencyLabels, flightDate, flightMoney, flightWithPlan, isLegacyFlightPlan, parseFlightMonths, FLIGHT_PERIODS, type FlightMonths, type FlightContent, type FlightFilters, type FlightLeg, type FlightOffer, type FlightScope } from "@/lib/flights";
import { defaultPassengers, parsePassengers, passengerQuery } from "@/lib/flight-passengers";
import { FlightPassengerPicker } from "./flight-passenger-picker";
import { FlightCityPicker, FlightDatePicker } from "./flight-search-controls";
import { FlightDetails } from "./flight-details";
import { FlightRequest } from "./flight-request";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { recordTravelView, TravelViewTracker } from "@/components/travel-view-tracker";
import styles from "./flights.module.css";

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
  return <Image className={styles.heroImage} src={custom ? src! : "/images/home-hero/hero-flight.webp"} alt={custom ? alt || "" : ""} fill sizes="(max-width: 760px) 100vw, (max-width: 900px) 75vw, 65vw" loading="eager" fetchPriority="high" unoptimized={custom} onError={custom ? () => setFailed(true) : undefined} />;
}

export function FlightBrowser({ offers, content, unavailable, initial, today, defaultMonths = 6 }: { offers: FlightOffer[]; content: FlightContent[]; unavailable: boolean; initial: Record<string, string>; today: string; defaultMonths?: FlightMonths }) {
  const [filters, setFilters] = useState(() => initialFilters(initial, defaultMonths));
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
  const origins = options(scoped.map(offer => offer.origin));
  const destinations = options(scoped.filter(offer => !filters.origin || offer.origin === filters.origin).map(offer => offer.destination));
  const results = useMemo(() => filterFlights(offers, filters), [offers, filters]);
  const pageContent = content.filter(item => !item.scope || item.scope === filters.scope);
  const section = (placement: FlightContent["placement"]) => pageContent.find(item => item.placement === placement && item.scope === filters.scope) || pageContent.find(item => item.placement === placement);
  const intro = section("intro"), resultsCopy = section("results"), destinationsCopy = section("destinations");
  const guides = pageContent.filter(item => item.placement === "guide");
  const questions = pageContent.filter(item => item.placement === "faq");
  const quickDestinations = options(scoped.map(offer => offer.destination)).map(city => ({ city, offers: scoped.filter(offer => offer.destination === city) })).sort((a, b) => b.offers.length - a.offers.length);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const update = () => setFiltersOpen(!media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const query = new URLSearchParams(passengerQuery(filters.passengers));
    query.set("scope", filters.scope); query.set("trip_type", filters.tripType);
    query.set("months", String(filters.months));
    for (const [key, value] of [["origin", filters.origin], ["destination", filters.destination], ["departure", filters.departure], ["return_date", filters.tripType === "round-trip" ? filters.returnDate : ""]]) if (value) query.set(key, value);
    window.history.replaceState(null, "", `/flights?${query}${window.location.hash}`);
  }, [filters.scope, filters.tripType, filters.origin, filters.destination, filters.departure, filters.returnDate, filters.passengers, filters.months]);

  function changeScope(scope: FlightScope) { setFilters(current => ({ ...defaultFlightFilters(scope), passengers: current.passengers, months: current.months })); }
  function viewResults(event?: FormEvent) {
    event?.preventDefault();
    if (filters.destination) void recordTravelView({ kind: "ticket", transport: "flight", origin: filters.origin, destination: filters.destination, scope: filters.scope });
    resultsRef.current?.focus({ preventScroll: true });
    resultsRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
  }
  const hasExtra = Boolean(filters.airline || filters.cabin || filters.direct || filters.luggage || filters.period || filters.maxMonthly);
  function resetExtra() { setFilters(current => ({ ...current, airline: "", cabin: "", direct: false, luggage: 0, period: "", maxMonthly: "", sort: "recommended" })); }

  return <div className={styles.page}>
    {initial.destination && <TravelViewTracker kind="ticket" transport="flight" origin={initial.origin} destination={initial.destination} scope={initial.scope === "international" ? "international" : "domestic"} />}
    <section className={styles.hero}>
      <div className={styles.heroVisual}><FlightHeroImage key={intro?.image || "default"} src={intro?.image} alt={intro?.alt} /></div>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>بلیط هواپیما</span></nav>
        <div className={styles.heroCopy}><span className={styles.eyebrow}>پرواز با قسطی‌رو</span><h1>{intro?.title || "مقصد را تو انتخاب کن؛ سبک‌تر سفر کن."}</h1><p>{intro?.summary || "پروازهای داخلی و خارجی، با یک پیش‌پرداخت و دورهٔ اقساط دلخواه تو."}</p>{intro?.body && <p>{intro.body}</p>}
          <div className={styles.heroPayment}><span aria-hidden="true">{filters.months.toLocaleString("fa-IR")}</span>یک پیش‌پرداخت + {filters.months.toLocaleString("fa-IR")} قسط ماهانه</div>
        </div>
      </div>
    </section>

    <div className={styles.container}>
      <section className={styles.searchPanel} role="region" aria-labelledby="flight-search-title">
        <div className={styles.searchTop}><h2 id="flight-search-title">مشاهده پروازها</h2><div className={styles.scopeSwitch} role="group" aria-label="محدوده پرواز">
          <button type="button" aria-pressed={filters.scope === "domestic"} onClick={() => changeScope("domestic")}>پرواز داخلی</button>
          <button type="button" aria-pressed={filters.scope === "international"} onClick={() => changeScope("international")}>پرواز خارجی</button>
        </div></div>
        <form onSubmit={viewResults}>
          <div className={styles.searchOptions}><div className={styles.tripSwitch} role="group" aria-label="نوع مسیر"><button type="button" aria-pressed={filters.tripType === "one-way"} onClick={() => setFilters(current => ({ ...current, tripType: "one-way", returnDate: "" }))}>یک‌طرفه</button><button type="button" aria-pressed={filters.tripType === "round-trip"} onClick={() => set("tripType", "round-trip")}>رفت‌وبرگشت</button></div><span>پیش‌پرداخت + {filters.months.toLocaleString("fa-IR")} قسط</span></div>
          <div className={styles.searchFields} data-round-trip={filters.tripType === "round-trip"}>
            <div className={styles.searchField} data-field="origin"><span>مبدأ</span><FlightCityPicker label="مبدأ" value={filters.origin} options={origins.map(city => ({ city, codes: options(scoped.filter(offer => offer.origin === city).map(offer => offer.originCode)) }))} onChange={origin => setFilters(current => ({ ...current, origin, destination: "" }))} /></div>
            <button className={styles.swap} type="button" aria-label="جابه‌جایی مبدأ و مقصد" onClick={() => setFilters(current => ({ ...current, origin: current.destination, destination: current.origin }))}><FlightIcon kind="swap" /></button>
            <div className={styles.searchField} data-field="destination"><span>مقصد</span><FlightCityPicker label="مقصد" value={filters.destination} options={destinations.map(city => ({ city, codes: options(scoped.filter(offer => offer.destination === city && (!filters.origin || offer.origin === filters.origin)).map(offer => offer.destinationCode)) }))} onChange={value => set("destination", value)} /></div>
            <div className={styles.searchField} data-field="departure"><span>تاریخ رفت</span><FlightDatePicker label="تاریخ رفت" value={filters.departure} min={today} onChange={departure => setFilters(current => ({ ...current, departure, returnDate: current.returnDate && current.returnDate < departure ? "" : current.returnDate }))} /></div>
            {filters.tripType === "round-trip" && <div className={styles.searchField} data-field="return"><span>تاریخ برگشت</span><FlightDatePicker label="تاریخ برگشت" value={filters.returnDate} min={filters.departure > today ? filters.departure : today} onChange={value => set("returnDate", value)} /></div>}
            <div className={styles.travelerField}><span>تعداد مسافر</span><FlightPassengerPicker value={filters.passengers} onChange={value => set("passengers", value)} /></div>
            <button className={styles.primary} type="submit"><FlightIcon kind="search" />مشاهده پروازها</button>
          </div>
        </form>
      </section>

      {quickDestinations.length > 0 && <section className={styles.destinations} aria-labelledby="flight-destinations-title"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>یک انتخاب نزدیک‌تر به سفر</span><h2 id="flight-destinations-title">{destinationsCopy?.title || "به کجا پرواز کنیم؟"}</h2>{destinationsCopy?.summary && <p>{destinationsCopy.summary}</p>}</div><button className={styles.textButton} onClick={() => changeScope(filters.scope)}>همه مسیرها <FlightIcon kind="arrow" /></button></div>
        <div className={styles.destinationList} role="region" aria-label="مسیرهای پیشنهادی؛ پیمایش افقی" tabIndex={0}>{quickDestinations.map(({ city, offers: cityOffers }) => <button key={city} className={styles.destination} aria-pressed={filters.destination === city} onClick={() => { setFilters(current => ({ ...defaultFlightFilters(current.scope), passengers: current.passengers, months: current.months, destination: city, tripType: cityOffers.some(offer => offer.tripType === "one-way") ? "one-way" : "round-trip" })); void recordTravelView({ kind: "ticket", transport: "flight", destination: city, scope: filters.scope }); }}>
          {cityOffers.some(offer => offer.image) ? <Image src={cityOffers.find(offer => offer.image)!.image} alt="" width={64} height={64} unoptimized /> : <span className={styles.cityIcon}><FlightIcon /></span>}<span><strong>{city}</strong><small>{cityOffers.length.toLocaleString("fa-IR")} پرواز</small></span><span className={styles.cityArrow} aria-hidden="true">↗</span>
        </button>)}</div>{destinationsCopy?.body && <p className={styles.muted}>{destinationsCopy.body}</p>}
      </section>}

      <section className={styles.resultsSection} aria-labelledby="flight-results-title">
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
      </section>

      {guides.length > 0 && <section className={styles.guideSection} aria-label="راهنمای پرواز"><div className={styles.guideGrid}>{guides.map((item, index) => <article key={item.id}><span className={styles.guideNumber}>{(index + 1).toLocaleString("fa-IR").padStart(2, "۰")}</span>{item.image && <Image src={item.image} alt={item.alt} width={360} height={190} className={styles.contentImage} unoptimized />}<h2>{item.title}</h2><p>{item.summary}</p><p>{item.body}</p></article>)}</div></section>}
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
