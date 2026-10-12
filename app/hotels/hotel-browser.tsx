"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useHotelFilters } from "./use-hotel-filters";
import { currencyLabels, destinationMatch, fa, filterHotels, hotelDestinations, hotelQuery, initialHotelFilters, roomPlan, startingRoom, type Hotel, type HotelCatalog, type HotelContent, type HotelFilters, type HotelSearch, type HotelStay } from "./hotel-model";
import { CatalogError, HotelIcon, HotelImage, HotelStars, InstallmentPicker, PaymentSummary, StaySearch } from "./hotel-ui";
import styles from "./hotels.module.css";

export function HotelBrowser({ catalog, content, initial }: { catalog: HotelCatalog; content: HotelContent[]; initial: HotelSearch }) {
  const [filters, setFilters] = useHotelFilters(initial, catalog.stay);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const scoped = catalog.items.filter(hotel => hotel.scope === filters.scope);
  const regions = hotelDestinations(catalog.items, filters.scope, filters.scope === "domestic" ? "province" : "country");
  const cities = hotelDestinations(catalog.items, filters.scope, "city");
  const selectedRegion = filters.destination.startsWith("province:") || filters.destination.startsWith("country:");
  const quickCities = hotelDestinations(selectedRegion ? scoped.filter(hotel => destinationMatch(hotel, filters.destination)) : scoped, filters.scope, "city");
  const results = filterHotels(catalog.items, filters);
  const visibleContent = content.filter(item => !item.scope || item.scope === filters.scope);
  const intro = visibleContent.find(item => item.placement === "intro" && item.scope === filters.scope) || visibleContent.find(item => item.placement === "intro");
  const currencies = [...new Set(scoped.flatMap(hotel => hotel.rooms.filter(room => room.plans.length > 0).map(room => room.currency)))];
  const set = <K extends keyof HotelFilters>(key: K, value: HotelFilters[K]) => setFilters(current => ({ ...current, [key]: value }));
  function apply(stay: HotelStay) { startTransition(() => router.push(`/hotels?${hotelQuery(filters, stay)}#hotel-results`)); }
  function scope(value: HotelFilters["scope"]) { setFilters(current => ({ ...initialHotelFilters({ scope: value }), months: current.months })); }

  return <div className={styles.page}>
    <section className={styles.hero}><HotelImage hero id={intro?.image} className={styles.heroVisual} /><div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>هتل‌ها</span></nav>
      <div className={styles.heroCopy}><span className={styles.eyebrow}>اقامت با قسطی‌رو</span><h1>{intro?.title || "جایی برای آرام گرفتن؛\nبا پرداختی به انتخاب تو."}</h1><p>{intro?.summary || "از یک شهر آشنا تا مقصدی تازه؛ هتل و اتاقت را انتخاب کن، پرداخت را با برنامهٔ خودت پیش ببر."}</p>{intro?.body && <p>{intro.body}</p>}<div className={styles.heroPayment}><b>{fa(filters.months)}</b>یک پیش‌پرداخت + {fa(filters.months)} قسط ماهانه</div></div>
    </div></section>
      <section className={styles.searchPanel} aria-label="انتخاب مقصد و اقامت">
        <div className={styles.searchTop}><h2>کجا اقامت کنیم؟</h2><div className={styles.scopeSwitch} role="group" aria-label="محدوده هتل"><button type="button" aria-pressed={filters.scope === "domestic"} onClick={() => scope("domestic")}>هتل داخلی</button><button type="button" aria-pressed={filters.scope === "international"} onClick={() => scope("international")}>هتل خارجی</button></div></div>
        <div className={styles.searchOptions}><p><HotelIcon kind="bed" />انتخاب مقصد و مدت اقامت</p><span>پیش‌پرداخت + {fa(filters.months)} قسط</span></div>
        <StaySearch stay={catalog.stay} today={catalog.today} pending={pending} onApply={apply} destination={<label>شهر، استان یا کشور<select value={filters.destination} onChange={event => set("destination", event.target.value)}><option value="">همه مقصدها</option>{filters.destination && ![...cities, ...regions].some(item => item.value === filters.destination) && <option value={filters.destination}>{filters.destination}</option>}<optgroup label={filters.scope === "domestic" ? "استان‌ها" : "کشورها"}>{regions.map(item => <option key={item.value} value={item.value}>{item.name}</option>)}</optgroup><optgroup label="شهرها">{cities.map(item => <option key={item.value} value={item.value}>{item.name}</option>)}</optgroup></select></label>} />
      </section>

    <div className={styles.container}>
      {scoped.length > 0 && <section className={styles.destinations} aria-labelledby="hotel-destinations-title"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>از مقصد شروع کن</span><h2 id="hotel-destinations-title">{filters.scope === "domestic" ? "اقامت در شهرهای ایران" : "مقصد بعدی تو کجاست؟"}</h2></div><button className={styles.textLink} onClick={() => set("destination", "")}>همه مقصدها <HotelIcon kind="arrow" /></button></div>
        {regions.length > 0 && <div className={styles.regionList} role="group" aria-label={filters.scope === "domestic" ? "استان‌ها" : "کشورها"}>{regions.map(item => <button type="button" key={item.value} aria-pressed={filters.destination === item.value} onClick={() => set("destination", filters.destination === item.value ? "" : item.value)}>{item.name}<small>{fa(item.count)} هتل</small></button>)}</div>}
        <div className={styles.destinationList} role="region" tabIndex={0} aria-label="شهرهای دارای هتل؛ پیمایش افقی">{quickCities.map(item => <button type="button" className={styles.destination} key={item.value} aria-pressed={filters.destination === item.value} onClick={() => set("destination", item.value)}><span className={styles.destinationIcon}><HotelIcon kind="pin" /></span><span><strong>{item.name}</strong><small>{fa(item.count)} هتل</small></span><span className={styles.destinationArrow} aria-hidden="true">↗</span></button>)}</div>
      </section>}

      <section className={styles.resultsSection} aria-labelledby="hotel-results"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>{filters.scope === "domestic" ? "هتل‌های داخلی" : "هتل‌های خارجی"}</span><h2 id="hotel-results" tabIndex={-1}>اقامت دلخواهت را پیدا کن</h2><p>اتاق، خدمات و شرایط پرداخت را کنار هم ببین.</p></div></div>
        <div className={styles.resultsLayout}><aside className={styles.sidebar} aria-label="اقساط و فیلتر هتل‌ها"><InstallmentPicker months={filters.months} onChange={months => setFilters(current => ({ ...current, months, maxMonthly: "" }))} />
          <details className={styles.filterPanel} open><summary>فیلتر هتل‌ها</summary><div className={styles.filterBody}>
            <label>نام هتل یا منطقه<input value={filters.query} placeholder="جست‌وجو در هتل‌ها" onChange={event => set("query", event.target.value)} /></label>
            <label>درجه هتل<select value={filters.stars} onChange={event => set("stars", event.target.value)}><option value="">همه درجه‌ها</option>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{fa(value)} ستاره</option>)}</select></label>
            <label>واحد قیمت<select value={filters.currency} onChange={event => setFilters(current => ({ ...current, currency: event.target.value, maxMonthly: "", sort: "recommended" }))}><option value="">همه ارزها</option>{currencies.map(value => <option key={value} value={value}>{currencyLabels[value] || value}</option>)}</select></label>
            {filters.currency && <label>سقف هر قسط ({currencyLabels[filters.currency]})<input type="number" min="0" step="1" value={filters.maxMonthly} placeholder="بدون محدودیت" onChange={event => set("maxMonthly", event.target.value)} /></label>}
            {(filters.stars || filters.currency || filters.query) && <button type="button" className={styles.textLink} onClick={() => setFilters(current => ({ ...current, query: "", stars: "", currency: "", sort: "recommended", maxMonthly: "" }))}>پاک‌کردن فیلترها</button>}
          </div></details><div className={styles.sidebarNote}><HotelIcon /><h3>اقامتت را با خیال روشن انتخاب کن.</h3><p>پیش از درخواست، شرایط اتاق و کل مبلغ قابل پرداخت را بررسی کن.</p></div>
        </aside><div className={styles.results} aria-busy={pending}>
          <div className={styles.toolbar}><span role="status">{fa(results.length)} هتل مطابق انتخاب شما</span><label>مرتب‌سازی<select value={filters.sort} onChange={event => set("sort", event.target.value)}><option value="recommended">پیشنهاد قسطی‌رو</option><option value="stars">بیشترین ستاره</option><option value="total" disabled={!filters.currency}>کمترین مبلغ کل</option><option value="monthly" disabled={!filters.currency}>کمترین قسط</option></select></label></div>
          {catalog.unavailable || catalog.error ? <CatalogError message={catalog.error} retry={() => catalog.error ? router.push("/hotels") : router.refresh()} /> : results.length ? <div className={styles.hotelGrid}>{results.map(hotel => <HotelCard key={hotel.id} hotel={hotel} filters={filters} stay={catalog.stay} />)}</div> : <div className={styles.empty}><HotelIcon /><h3>{scoped.length ? "هتلی مطابق این انتخاب پیدا نشد" : "هنوز هتلی در این بخش قرار نگرفته"}</h3><p>{scoped.length ? "مقصد یا فیلترها را تغییر بده و دوباره بررسی کن." : "برای اقامت در مقصد دلخواهت با کارشناس سفر در ارتباط باش."}</p>{scoped.length > 0 && <button type="button" className={styles.primary} onClick={() => scope(filters.scope)}>نمایش همه هتل‌های این بخش</button>}<Link className={styles.textLink} href="/contact?product=hotel">مشاوره اقامت <HotelIcon kind="arrow" /></Link></div>}
        </div></div>
      </section>
      {visibleContent.some(item => item.placement === "guide" || !item.placement) && <section className={styles.guides} aria-label="راهنمای اقامت">{visibleContent.filter(item => item.placement === "guide" || !item.placement).map(item => <article key={item.id}><h2>{item.title}</h2><p>{item.summary}</p><p>{item.body}</p></article>)}</section>}
      {visibleContent.some(item => item.placement === "faq") && <section className={styles.faq} aria-label="پرسش‌های متداول هتل">{visibleContent.filter(item => item.placement === "faq").map(item => <details key={item.id}><summary>{item.title}</summary><p>{item.summary}</p><p>{item.body}</p></details>)}</section>}
    </div>
  </div>;
}

function HotelCard({ hotel, filters, stay }: { hotel: Hotel; filters: HotelFilters; stay: HotelStay }) {
  const baseRoom = startingRoom(hotel, filters);
  const href = `/hotels/${encodeURIComponent(hotel.id)}?${hotelQuery(filters, stay)}`;
  const mixed = !baseRoom && hotel.rooms.some(room => room.plans.length > 0);
  return <article className={styles.hotelCard} aria-label={hotel.title}>
    <Link href={href} className={styles.cardImageLink} aria-label={`مشاهده ${hotel.title}`}><HotelImage id={hotel.image} alt={hotel.alt || hotel.title} /><span className={styles.imageBadge}>{hotel.city || hotel.country}</span></Link>
    <div className={styles.cardBody}><div className={styles.location}><HotelIcon kind="pin" />{[hotel.city, hotel.scope === "domestic" ? hotel.province : hotel.country].filter(Boolean).join("، ")}</div><h3><Link href={href}><bdi>{hotel.title}</bdi></Link></h3>{hotel.latin_title && <p className={styles.latin} dir="ltr">{hotel.latin_title}</p>}<p className={styles.cardSummary}>{hotel.summary || hotel.district || hotel.address}</p><div className={styles.cardFacts}><HotelStars stars={hotel.stars} /><span><HotelIcon kind="bed" />{fa(hotel.rooms.length)} گزینهٔ اتاق</span></div>
      {mixed ? <div className={styles.inquiry}><strong>قیمت‌ها با ارزهای متفاوت</strong><p>برای مقایسه، ارز را انتخاب کن یا اتاق‌ها را ببین.</p></div> : <PaymentSummary starting plan={baseRoom && roomPlan(baseRoom, filters.months)} currency={baseRoom?.currency || "IRT"} stay={stay} />}
      <div className={styles.cardActions}><Link href={href} className={styles.secondary}>جزئیات هتل</Link><Link href={`${href}#rooms`} className={styles.primary}>انتخاب اتاق و رزرو <HotelIcon kind="arrow" /></Link></div>
    </div>
  </article>;
}
