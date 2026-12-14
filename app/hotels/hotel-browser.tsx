"use client";
import {PhoneHotelGuide} from "./phone-hotel-guide";


import {PhoneHotelFilters} from "./listing-filter-panel";
import {emptyFilters,matchesHotel} from "./listing-filters";
import { MobileFilters } from "@/components/mobile-filters";
import { PhoneHotelResults } from "./phone-hotel-results";
import phoneStyles from "./phone-hotel-results.module.css";
import { usePhoneLayout } from "@/components/use-phone-layout";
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
import cityStyles from "./hotel-city.module.css";
import { normalizePlace } from "@/lib/travel-discovery";
import { useManagedSearch } from "@/components/managed-search";

export function HotelBrowser({ catalog, content, initial, directory = emptyTravelDirectory }: { catalog: HotelCatalog; content: HotelContent[]; initial: HotelSearch; directory?: TravelDirectory }) {
  const management = useManagedSearch("hotel");
  const [filters, setFilters] = useHotelFilters(initial, catalog.stay);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const phone = usePhoneLayout();
  const regionId = management.isShown("destination") ? searchParams.get("region") || "" : "";
  const allHotels = searchParams.get("view") === "all" && !initial.destination && !regionId;
  const showResults = allHotels || submitted || hasTravelSearch(initial);
  const discoveryOffers = catalog.items.map(hotel => ({ id: hotel.id, title: hotel.title, cardImage: discoveryImage(hotel.discovery_image), featured: hotel.featured, city: hotel.city, country: hotel.country, province: hotel.province, scope: hotel.scope, image: hotel.image ? (/^https?:\/\//i.test(hotel.image) ? hotel.image : `/api/catalog/media/${encodeURIComponent(hotel.image)}`) : "", href: `${recordPath("hotels", hotel.id, hotel.title, hotel.latin_title)}?${hotelQuery(filters, catalog.stay)}`, description: hotel.summary }));
  const destinationRegions = buildTravelRegions(discoveryOffers, directory);
  const activeRegion = destinationRegions.find(region => region.id === regionId && region.scope === filters.scope);
  const scoped = catalog.items.filter(hotel => allHotels || hotel.scope === filters.scope);
  const options = allHotelSearchOptions({
    domestic: { regions: hotelDestinations(catalog.items, "domestic", "province"), cities: hotelDestinations(catalog.items, "domestic", "city") },
    international: { regions: hotelDestinations(catalog.items, "international", "country"), cities: hotelDestinations(catalog.items, "international", "city") },
  }, filters.scope);
  const cityGroups = [...new Map(catalog.items.filter(h => h.scope === filters.scope && h.city).map(h => [normalizePlace(h.city), h.city])).values()];
  const selectedCity = cityGroups.find(city => normalizePlace(city) === normalizePlace(filters.destination.replace(/^city:/, "")));
  const [selection,select] = useState({key:"",value:emptyFilters});
  const key = JSON.stringify([regionId,filters.scope,filters.destination]);
  const applied = selection.key===key ? selection.value : emptyFilters;
  const candidates = allHotels ? catalog.items : filterHotels(regionId && !filters.destination ? catalog.items.filter(hotel => activeRegion?.offerIds.includes(hotel.id)) : catalog.items, filters);
  const results = phone ? candidates.filter(h=>matchesHotel(h,applied)) : candidates;
  const destinationName = selectedCity || filters.destination.replace(/^(city|country|province):/, "") || activeRegion?.name || "";
  const resultCities = new Set(results.map(h=>normalizePlace(h.city)).filter(Boolean));
  const resultCountry = directory.countries.find(country => normalizePlace(country.name) === normalizePlace(destinationName));
  const flag = resultCountry?.flagImage || activeRegion?.flagImage;
  const flagSrc = flag ? (/^(https?:\/\/|\/)/.test(flag) ? flag : "/api/catalog/media/"+encodeURIComponent(flag)) : "";
  const searchFilters = {...filters,destination: filters.destination || (activeRegion ? activeRegion.kind+":"+activeRegion.name : "")};
  const visibleContent = content.filter(item => !item.scope || item.scope === filters.scope);
  const intro = visibleContent.find(item => item.placement === "intro" && item.scope === filters.scope) || visibleContent.find(item => item.placement === "intro");
  const currencies = [...new Set(scoped.flatMap(hotel => hotel.rooms.filter(room => room.plans.length > 0).map(room => room.currency)))];
  const set = <K extends keyof HotelFilters>(key: K, value: HotelFilters[K]) => setFilters(current => ({ ...current, [key]: value }));
  function apply(stay: HotelStay) { setSubmitted(true); startTransition(() => router.push(management.cleanHref(`/hotels?${hotelQuery(searchFilters, stay)}&results=1${allHotels && !searchFilters.destination ? "&view=all" : ""}#hotel-results`))); }
  function scope(value: HotelFilters["scope"]) { setSubmitted(false); startTransition(() => router.push(`/hotels?scope=${value}&months=${filters.months}${showResults ? "&results=1" : ""}`)); }

  return <div className={`${styles.page} ${styles.listingPage} ${cityStyles.page}`}>
    {!showResults && <><section className={styles.hero} data-page-hero="hotels"><HotelImage hero id={intro?.image} className={styles.heroVisual} /><div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>هتل‌ها</span></nav>
      <h1 className={styles.srOnly}>هتل‌های داخلی و خارجی</h1>
    </div></section>
    </>}
    {showResults && phone && <header className={phoneStyles.heading}>
      <div className={phoneStyles.title}>{flagSrc && <img src={flagSrc} alt={"پرچم "+destinationName} />}<h1>{allHotels ? "همه هتل‌های قسطی‌رو" : destinationName ? "هتل‌های "+destinationName : "هتل‌ها"}</h1></div>
      <p role="status">{fa(results.length)} هتل{resultCities.size > 1 ? " در "+fa(resultCities.size)+" شهر" : " موجود"}</p>
    </header>}
    {(!showResults || phone) && <><HotelSearchForm filters={searchFilters} options={options} stay={catalog.stay} today={catalog.today} pending={pending}
        onDestinationChange={destination => setFilters(current => ({ ...current, destination, scope: hotelDestinationScope(options, destination) ?? current.scope }))} onApply={apply} /></>}

    <div className={styles.container}>
      {!showResults && <section className={cityStyles.destinations}><h2>هتل‌های کدام شهر را ببینیم؟</h2><div className={cityStyles.cities}>{cityGroups.map((city,index) => {
        const hotels = catalog.items.filter(h => h.scope === filters.scope && normalizePlace(h.city) === normalizePlace(city));
        const photo = directory.cities.find(place => normalizePlace(place.name) === normalizePlace(city))?.image || hotels[0]?.image;
        return <Link key={city} className={cityStyles.city} data-featured={index === 0} href={`/hotels?scope=${filters.scope}&destination=${encodeURIComponent("city:"+city)}&results=1`}>
          {photo ? <img className={cityStyles.cityPhoto} src={/^(https?:\/\/|\/)/.test(photo) ? photo : `/api/catalog/media/${encodeURIComponent(photo)}`} alt={city} loading="lazy"/> : <HotelImage alt={city}/>}<strong>{city}</strong><span>{fa(hotels.length)} هتل</span>
        </Link>;
      })}</div>{!cityGroups.length && <p role="status">هنوز هتلی برای این محدوده منتشر نشده است.</p>}</section>}
      {showResults && !phone && <div className={cityStyles.heading}><h2>{selectedCity ? `هتل‌های ${selectedCity}` : activeRegion ? `هتل‌های ${activeRegion.name}` : "نتایج جستجوی هتل"}</h2><Link href={`/hotels?scope=${filters.scope}`}>شهرهای دیگر ←</Link></div>}
      {showResults && <section className={styles.resultsSection} aria-labelledby="hotel-results"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>{filters.scope === "domestic" ? "هتل‌های داخلی" : "هتل‌های خارجی"}</span><h2 id="hotel-results" tabIndex={-1}>اقامت دلخواهت را پیدا کن</h2><p>اتاق، خدمات و شرایط پرداخت را کنار هم ببین.</p></div></div>
        <div className={styles.resultsLayout}>{phone ? <PhoneHotelFilters key={key} stays={candidates} applied={applied} apply={value=>select({key,value})}/> : <MobileFilters title="فیلتر هتل‌ها" count={results.length} live><aside className={styles.sidebar} aria-label={phone ? "فیلتر هتل‌ها" : "اقساط و فیلتر هتل‌ها"}>{!phone && <InstallmentPicker months={filters.months} onChange={months => setFilters(current => ({ ...current, months, maxMonthly: "" }))} />}
          <details className={styles.filterPanel} open><summary>فیلتر هتل‌ها</summary><div className={styles.filterBody}>
            <label>نام هتل یا منطقه<input value={filters.query} placeholder="جست‌وجو در هتل‌ها" onChange={event => set("query", event.target.value)} /></label>
            <label>درجه هتل<select value={filters.stars} onChange={event => set("stars", event.target.value)}><option value="">همه درجه‌ها</option>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{fa(value)} ستاره</option>)}</select></label>
            <label>واحد قیمت<select value={filters.currency} onChange={event => setFilters(current => ({ ...current, currency: event.target.value, maxMonthly: "", sort: "recommended" }))}><option value="">همه ارزها</option>{currencies.map(value => <option key={value} value={value}>{currencyLabels[value] || value}</option>)}</select></label>
            {filters.currency && <label>سقف هر قسط ({currencyLabels[filters.currency]})<input type="number" min="0" step="1" value={filters.maxMonthly} placeholder="بدون محدودیت" onChange={event => set("maxMonthly", event.target.value)} /></label>}
            {(filters.stars || filters.currency || filters.query) && <button type="button" className={styles.textLink} onClick={() => setFilters(current => ({ ...current, query: "", stars: "", currency: "", sort: "recommended", maxMonthly: "" }))}>پاک‌کردن فیلترها</button>}
          </div></details>
        </aside></MobileFilters>}<div className={styles.results} aria-busy={pending}>
          {!phone && <div className={styles.toolbar}><span role="status">{fa(results.length)} هتل مطابق انتخاب شما</span><label>مرتب‌سازی<select value={filters.sort} onChange={event => set("sort", event.target.value)}><option value="recommended">پیشنهاد قسطی‌رو</option><option value="stars">بیشترین ستاره</option><option value="total" disabled={!filters.currency}>کمترین مبلغ کل</option><option value="monthly" disabled={!filters.currency}>کمترین قسط</option></select></label></div>}
          {catalog.unavailable || catalog.error ? <CatalogError message={catalog.error} retry={() => catalog.error ? router.push("/hotels") : router.refresh()} /> : results.length ? phone ? <PhoneHotelResults byCountry={allHotels} hotels={results} filters={filters} stay={catalog.stay} /> : <div className={styles.hotelGrid}>{results.map(hotel => <HotelCard key={hotel.id} hotel={hotel} filters={filters} stay={catalog.stay} />)}</div> : <div className={styles.empty}><HotelIcon /><h3>{scoped.length ? "هتلی مطابق این انتخاب پیدا نشد" : "هنوز هتلی در این بخش قرار نگرفته"}</h3><p>{scoped.length ? "مقصد یا فیلترها را تغییر بده و دوباره بررسی کن." : "برای اقامت در مقصد دلخواهت با کارشناس سفر در ارتباط باش."}</p>{scoped.length > 0 && <button type="button" className={styles.primary} onClick={() => {select({key,value:emptyFilters});scope(filters.scope)}}>نمایش همه هتل‌های این بخش</button>}<Link className={styles.textLink} href="/contact?product=hotel">مشاوره اقامت <HotelIcon kind="arrow" /></Link></div>}
        </div></div>
      </section>}
      {phone ? <PhoneHotelGuide region={activeRegion} /> : <DestinationGuide service="hotels" region={activeRegion} />}
      {visibleContent.some(item => item.placement === "guide" || !item.placement) && <section className={styles.guides} aria-label="راهنمای اقامت">{visibleContent.filter(item => item.placement === "guide" || !item.placement).map(item => <article key={item.id}><h2>{item.title}</h2><p>{item.summary}</p><p>{item.body}</p></article>)}</section>}
      {visibleContent.some(item => item.placement === "faq") && <section className={styles.faq} aria-label="پرسش‌های متداول هتل">{visibleContent.filter(item => item.placement === "faq").map(item => <details key={item.id}><summary>{item.title}</summary><p>{item.summary}</p><p>{item.body}</p></details>)}</section>}
    </div>
  </div>;
}

function HotelCard({ hotel, filters, stay }: { hotel: Hotel; filters: HotelFilters; stay: HotelStay }) {
  const href = `${recordPath("hotels", hotel.id, hotel.title, hotel.latin_title)}?${hotelQuery(filters, stay)}`;
  const rating = hotel.extra_fields?.find(field => /^(rating|review_score|guest_rating)$/.test(field.key));
  const reviewCount = hotel.extra_fields?.find(field => /^(review_count|reviews_count)$/.test(field.key));
  return <article className={cityStyles.hotel} aria-label={hotel.title}>
    <Link href={href} className={cityStyles.photo} aria-label={`مشاهده ${hotel.title}`}><HotelImage id={hotel.image} alt={hotel.alt || hotel.title}/>{hotel.featured && <span className={cityStyles.featured}>منتخب</span>}</Link>
    <div className={cityStyles.hotelInfo}><h3><Link href={href}>{hotel.title}</Link></h3>
      {hotel.latin_title && hotel.latin_title !== hotel.title && <p className={cityStyles.latin} dir="ltr">{hotel.latin_title}</p>}
      <div className={cityStyles.meta}>{hotel.stars > 0 && <span className={cityStyles.stars} role="img" aria-label={`هتل ${fa(hotel.stars)} ستاره`}>{"★".repeat(Math.min(5,hotel.stars))}</span>}
      {rating && <span className={cityStyles.rating}>{String(rating.value)}{reviewCount && <small>{reviewCount.value} نظر</small>}</span>}</div>
      <p className={cityStyles.location}><HotelIcon kind="pin"/>{hotel.district || hotel.city}{hotel.district && hotel.city && ` · ${hotel.city}`}</p>
    </div>
  </article>;
}
