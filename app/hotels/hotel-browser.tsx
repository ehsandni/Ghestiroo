"use client";

import Link from "next/link";
import { recordPath } from "@/lib/readable-record-path";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { TravelDiscovery, DestinationResultsHeading, DestinationGuide } from "@/components/travel-discovery";
import { discoveryImage, buildTravelRegions, emptyTravelDirectory, hasTravelSearch, type TravelDirectory } from "@/lib/travel-discovery";
import { allHotelSearchOptions, hotelDestinationScope } from "@/lib/home-stay-search";
import { useHotelFilters } from "./use-hotel-filters";
import { HotelSearchForm } from "./hotel-search-form";
import { currencyLabels, fa, filterHotels, hotelDestinations, hotelQuery, roomPlan, startingRoom, type Hotel, type HotelCatalog, type HotelContent, type HotelFilters, type HotelSearch, type HotelStay } from "./hotel-model";
import { CatalogError, HotelIcon, HotelImage, HotelStars, InstallmentPicker, PaymentSummary } from "./hotel-ui";
import styles from "./hotels.module.css";
import { useManagedSearch } from "@/components/managed-search";

export function HotelBrowser({ catalog, content, initial, directory = emptyTravelDirectory }: { catalog: HotelCatalog; content: HotelContent[]; initial: HotelSearch; directory?: TravelDirectory }) {
  const management = useManagedSearch("hotel");
  const [filters, setFilters] = useHotelFilters(initial, catalog.stay);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const regionId = management.isShown("destination") ? searchParams.get("region") || "" : "";
  const showResults = submitted || hasTravelSearch(Object.fromEntries(searchParams.entries()));
  const discoveryOffers = catalog.items.map(hotel => ({ id: hotel.id, title: hotel.title, cardImage: discoveryImage(hotel.discovery_image), featured: hotel.featured, city: hotel.city, country: hotel.country, province: hotel.province, scope: hotel.scope, image: hotel.image ? (/^https?:\/\//i.test(hotel.image) ? hotel.image : `/api/catalog/media/${encodeURIComponent(hotel.image)}`) : "", href: `${recordPath("hotels", hotel.id, hotel.title, hotel.latin_title)}?${hotelQuery(filters, catalog.stay)}`, description: hotel.summary }));
  const destinationRegions = buildTravelRegions(discoveryOffers, directory);
  const activeRegion = destinationRegions.find(region => region.id === regionId && region.scope === filters.scope);
  const scoped = catalog.items.filter(hotel => hotel.scope === filters.scope);
  const options = allHotelSearchOptions({
    domestic: { regions: hotelDestinations(catalog.items, "domestic", "province"), cities: hotelDestinations(catalog.items, "domestic", "city") },
    international: { regions: hotelDestinations(catalog.items, "international", "country"), cities: hotelDestinations(catalog.items, "international", "city") },
  }, filters.scope);
  const results = filterHotels(regionId ? catalog.items.filter(hotel => activeRegion?.offerIds.includes(hotel.id)) : catalog.items, filters);
  const visibleContent = content.filter(item => !item.scope || item.scope === filters.scope);
  const intro = visibleContent.find(item => item.placement === "intro" && item.scope === filters.scope) || visibleContent.find(item => item.placement === "intro");
  const currencies = [...new Set(scoped.flatMap(hotel => hotel.rooms.filter(room => room.plans.length > 0).map(room => room.currency)))];
  const set = <K extends keyof HotelFilters>(key: K, value: HotelFilters[K]) => setFilters(current => ({ ...current, [key]: value }));
  function apply(stay: HotelStay) { setSubmitted(true); startTransition(() => router.push(management.cleanHref(`/hotels?${hotelQuery(filters, stay)}&results=1#hotel-results`))); }
  function scope(value: HotelFilters["scope"]) { setSubmitted(false); startTransition(() => router.push(`/hotels?scope=${value}&months=${filters.months}${showResults ? "&results=1" : ""}`)); }

  return <div className={`${styles.page} ${styles.listingPage}`}>
    <section className={styles.hero} data-page-hero="hotels"><HotelImage hero id={intro?.image} className={styles.heroVisual} /><div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>هتل‌ها</span></nav>
      <h1 className={styles.srOnly}>هتل‌های داخلی و خارجی</h1>
    </div></section>
      <HotelSearchForm filters={filters} options={options} stay={catalog.stay} today={catalog.today} pending={pending}
        onDestinationChange={destination => setFilters(current => ({ ...current, destination, scope: hotelDestinationScope(options, destination) ?? current.scope }))} onApply={apply} onScopeChange={scope} />

    <div className={styles.container}>
      {!showResults && <TravelDiscovery service="hotels" scope={filters.scope} regions={destinationRegions} offers={discoveryOffers} unavailable={catalog.unavailable} />}
      {showResults && <DestinationResultsHeading service="hotels" region={activeRegion} scope={filters.scope} />}
      {showResults && <section className={styles.resultsSection} aria-labelledby="hotel-results"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>{filters.scope === "domestic" ? "هتل‌های داخلی" : "هتل‌های خارجی"}</span><h2 id="hotel-results" tabIndex={-1}>اقامت دلخواهت را پیدا کن</h2><p>اتاق، خدمات و شرایط پرداخت را کنار هم ببین.</p></div></div>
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
      </section>}
      <DestinationGuide service="hotels" region={activeRegion} />
      {visibleContent.some(item => item.placement === "guide" || !item.placement) && <section className={styles.guides} aria-label="راهنمای اقامت">{visibleContent.filter(item => item.placement === "guide" || !item.placement).map(item => <article key={item.id}><h2>{item.title}</h2><p>{item.summary}</p><p>{item.body}</p></article>)}</section>}
      {visibleContent.some(item => item.placement === "faq") && <section className={styles.faq} aria-label="پرسش‌های متداول هتل">{visibleContent.filter(item => item.placement === "faq").map(item => <details key={item.id}><summary>{item.title}</summary><p>{item.summary}</p><p>{item.body}</p></details>)}</section>}
    </div>
  </div>;
}

function HotelCard({ hotel, filters, stay }: { hotel: Hotel; filters: HotelFilters; stay: HotelStay }) {
  const baseRoom = startingRoom(hotel, filters);
  const href = `${recordPath("hotels", hotel.id, hotel.title, hotel.latin_title)}?${hotelQuery(filters, stay)}`;
  const mixed = !baseRoom && hotel.rooms.some(room => room.plans.length > 0);
  const latinTitle = hotel.latin_title?.trim();
  return <article className={styles.hotelCard} aria-label={hotel.title}>
    <Link href={href} className={styles.cardImageLink} aria-label={`مشاهده ${hotel.title}`}><HotelImage id={hotel.image} alt={hotel.alt || hotel.title} /><span className={styles.imageBadge}>{hotel.scope === "domestic" ? "هتل داخلی" : "هتل خارجی"}</span></Link>
    <div className={styles.cardBody}><div className={styles.location}><HotelIcon kind="pin" />{[hotel.city, hotel.scope === "domestic" ? hotel.province : hotel.country].filter(Boolean).join(" · ")}</div><h3><Link href={href}><bdi>{hotel.title}</bdi></Link></h3>{latinTitle && latinTitle.toLocaleLowerCase() !== hotel.title.trim().toLocaleLowerCase() && <p className={styles.latin} dir="ltr">{latinTitle}</p>}<p className={styles.cardSummary}>{hotel.summary || hotel.district || hotel.address}</p><div className={styles.cardFacts}><HotelStars stars={hotel.stars} /></div>
      {mixed ? <div className={styles.inquiry}><strong>قیمت‌ها با ارزهای متفاوت</strong><p>برای مقایسه، ارز را انتخاب کن یا اتاق‌ها را ببین.</p></div> : <PaymentSummary compact starting plan={baseRoom && roomPlan(baseRoom, filters.months)} currency={baseRoom?.currency || "IRT"} stay={stay} />}
      <div className={styles.cardActions}><Link href={href} className={styles.primary} aria-label={`بررسی هتل ${hotel.title}`}>بررسی هتل <HotelIcon kind="arrow" /></Link></div>
    </div>
  </article>;
}
