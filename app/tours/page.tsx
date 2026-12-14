import { AllTourSearch } from "./all-tour-search";
import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import Link from "next/link";
import { loadTours } from "./tour-data";
import { filtersFrom, selectTours, todayInTehran, tourUrl, type Filters, type Query, type TourItem } from "./tour-model";
import { TourPhoto } from "./tour-interactions";
import { CountryTours } from "./country-tours";
import { TourSearch, TourResultsSearch } from "./tour-search";
import { SearchSettingsProvider } from "@/components/managed-search";
import { TourCard, Editorial } from "./tour-sections";
import styles from "./tours.module.css";
import { loadTravelDirectory } from "@/lib/travel-directory";
import { recordPath } from "@/lib/readable-record-path";
import { buildTravelRegions, hasTravelSearch } from "@/lib/travel-discovery";
import { TravelDiscovery, DestinationResultsHeading, DestinationGuide } from "@/components/travel-discovery";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("tours", await searchParams); }

function HiddenFilters({ filters, except = [] }: { filters: Filters; except?: string[] }) {
  return Object.entries(filters).filter(([key, value]) => !except.includes(key) && value && key !== "page").map(([key, value]) => <input key={key} type="hidden" name={key} value={value === true ? "1" : String(value)} />);
}
function unique(items: TourItem[], key: "origin" | "carrier" | "destination") { return [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa")); }

export default async function ToursPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [rawQuery, data, directory, settings] = await Promise.all([searchParams, loadTours(), loadTravelDirectory(), loadSearchSettings("tours")]);
  const query = cleanSearchQuery({ surface: "tours", settings }, "tour", rawQuery);
  const allTours = rawQuery.view === "all";
  const filters = filtersFrom(allTours ? {} : query);
  const travelerQuery = filters.travelers === 1 ? "" : `?travelers=${filters.travelers}`;
  const discoveryOffers = data.items.map(item => ({ id: item.id, title: item.title, city: item.destination, country: item.country, province: item.province, scope: item.scope, image: item.image, cardImage: item.discoveryImage, featured: item.featured, href: `${recordPath("tours", item.id, item.title, item.englishName)}${travelerQuery}`, description: item.summary }));
  const regions = buildTravelRegions(discoveryOffers, directory);
  const regionId = typeof query.region === "string" ? query.region : "";
  const showResults = hasTravelSearch(Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string")));
  const activeRegion = regions.find(region => region.id === regionId && (filters.type === "all" || region.scope === filters.type));
  const destinationResults = /^(country|province|city):/.test(regionId);
  const choices = data.items.filter(item => filters.type === "all" || item.scope === filters.type);
  if (allTours) return <CountryTours searchForm={<SearchSettingsProvider surface="tours" settings={settings}><AllTourSearch/></SearchSettingsProvider>} allTours name="قسطی‌رو" regionId="" items={data.items} filters={{...filters,type:"all"}} unavailable={data.unavailable} preview={data.preview}/>;
  if (destinationResults || showResults) return <CountryTours name={activeRegion?.name || filters.destination || (destinationResults ? regionId.slice(regionId.indexOf(":") + 1) : filters.type === "domestic" ? "داخلی" : filters.type === "international" ? "خارجی" : "همهٔ مقصدها")}
    regionId={regionId} flag={activeRegion?.flagImage} items={destinationResults ? data.items.filter(item => activeRegion?.offerIds.includes(item.id)) : data.items} filters={filters}
    unavailable={Boolean(data.unavailable)} preview={data.preview}
    editor={!regionId && <SearchSettingsProvider surface="tours" settings={settings}>
      <TourResultsSearch key={tourUrl(filters)} filters={filters} today={todayInTehran()}
        options={{destinations:unique(choices,"destination"),origins:unique(choices,"origin"),carriers:unique(choices,"carrier")}} />
    </SearchSettingsProvider>} />;
  const selected = selectTours(regionId ? data.items.filter(item => activeRegion?.offerIds.includes(item.id)) : data.items, filters);
  const content = data.content.filter((section) => section.scope === "all" || section.scope === filters.type);
  const hero = content.find((section) => section.section === "hero" && section.scope === filters.type) || content.find((section) => section.section === "hero");
  const heading = hero?.title || (filters.type === "domestic" ? "ایران را جور دیگری ببین" : filters.type === "international" ? "دنیا به سفرت نزدیک‌تر است" : "تورهای داخلی و خارجی");
  const baseReset = tourUrl(filtersFrom({ type: filters.type }));
  const reset = `${baseReset}${baseReset.includes("?") ? "&" : "?"}results=1`;
  const resultsUrl = (changes: Partial<Filters> = {}) => {
    const url = tourUrl(filters, changes);
    return `${url}${url.includes("?") ? "&" : "?"}${regionId ? `region=${encodeURIComponent(regionId)}&` : ""}results=1`;
  };
  const chips = [
    { label: "همه تورها", active: !filters.featured && !filters.direct && !filters.stars, changes: { featured: false, direct: false, stars: "" } },
    { label: "پیشنهادهای منتخب", active: filters.featured, changes: { featured: !filters.featured } },
    { label: "هتل ۵ ستاره", active: filters.stars === "5", changes: { stars: filters.stars === "5" ? "" : "5" } },
    { label: "پرواز مستقیم", active: filters.direct, changes: { direct: !filters.direct } },
  ];
  return <SearchSettingsPage surface="tours"><div className={styles.page}>
    <section className={styles.hero} data-page-hero="tours">
      <div className={styles.heroVisual} data-default-hero={!hero?.image || undefined} data-scope={filters.type}><TourPhoto key={hero?.image || filters.type} src={hero?.image || `/images/home-hero/hero-tour-${filters.type === "domestic" ? "domestic" : "international"}.webp`} alt={hero?.alt || ""} hero /></div>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>تورها</span></nav>
        <h1 className={styles.screenReaderHeading}>{heading}</h1>
      </div>
    </section>
    <div className={styles.container}>
      {!regionId && <TourSearch resultsMode={showResults} key={tourUrl(filters)} filters={filters} title={hero?.searchTitle || "سفر بعدی‌ات را پیدا کن"} today={todayInTehran()}
        options={{ destinations: unique(selected.scopeItems, "destination"), origins: unique(selected.scopeItems, "origin"), carriers: unique(selected.scopeItems, "carrier") }} />}
      {showResults && !regionId && <div className={styles.quickFilters}><nav aria-label="انتخاب سریع تور">{chips.map((chip) => <Link href={resultsUrl({ ...chip.changes, page: 1 })} key={chip.label} aria-current={chip.active ? "true" : undefined}>{chip.label}</Link>)}</nav><Link className={styles.reset} href={reset}>پاک‌کردن فیلترها</Link></div>}
      {data.preview && <p className={styles.previewNote}>پیش‌نمایش طراحی · تصاویر و مبلغ‌های این پیشنهادها نمونه‌اند.</p>}
      {!showResults && <TravelDiscovery service="tours" scope={filters.type} regions={regions} offers={discoveryOffers} unavailable={data.unavailable} />}
      {showResults && <DestinationResultsHeading service="tours" scope={filters.type} region={activeRegion} />}
      {showResults && <section className={styles.results} id="tour-results" aria-labelledby="tour-results-title">
        <div className={styles.resultsHeading}><div><span className={styles.eyebrow}>انتخاب‌های قسطی رو</span><h2 id="tour-results-title">{hero?.resultsTitle || "یک مقصد تازه، یک حال خوب"}</h2><p role="status">{data.unavailable ? "دریافت تورها انجام نشد" : `${selected.total.toLocaleString("fa-IR")} تور مطابق انتخاب شما`}</p></div>
          <form action="/tours" className={styles.sort}>{regionId && <input type="hidden" name="region" value={regionId} />}<input type="hidden" name="results" value="1" /><HiddenFilters filters={filters} except={["sort"]} /><label>مرتب‌سازی<select name="sort" defaultValue={filters.sort}><option value="recommended">پیشنهادی</option><option value="departure">نزدیک‌ترین حرکت</option><option value="shortest">کوتاه‌ترین سفر</option><option value="monthly">کمترین قسط در ارز منتخب</option><option value="total">کمترین قیمت در ارز منتخب</option></select></label><button type="submit">اعمال</button></form>
        </div>
        {selected.issues.length > 0 && <div role="alert" className={styles.validation}>{selected.issues.map((issue) => <p key={issue}>{issue}</p>)}</div>}
        {data.unavailable ? <div className={styles.empty}><span aria-hidden="true">↻</span><h3>تورهای سفر موقتاً در دسترس نیستند</h3><p>کمی بعد دوباره امتحان کنید یا با کارشناس در ارتباط باشید.</p><a href={tourUrl(filters)} className={styles.primary}>تلاش دوباره</a></div>
          : selected.items.length ? <div className={styles.grid}>{selected.items.map((item) => <TourCard key={item.id} item={item} travelers={filters.travelers} />)}</div>
            : <div className={styles.empty}><span aria-hidden="true">⌕</span><h3>{hero?.emptyTitle || "هنوز تور مطابق انتخابت پیدا نشد"}</h3><p>{hero?.emptyBody || "مقصد یا زمان سفر را تغییر بده؛ برای یک پیشنهاد متناسب با برنامه‌ات هم می‌توانی با ما در ارتباط باشی."}</p><Link href={reset} className={styles.primary}>دیدن همه تورهای این محدوده</Link><Link href="/contact">گفت‌وگو با کارشناس ←</Link></div>}
        {selected.pages > 1 && <nav className={styles.pagination} aria-label="صفحه‌بندی تورها">{selected.page > 1 && <Link href={`${resultsUrl({ page: selected.page - 1 })}#tour-results`}>قبلی</Link>}{Array.from({ length: selected.pages }, (_, i) => i + 1).filter((page) => page === 1 || page === selected.pages || Math.abs(page - selected.page) <= 2).map((page) => <Link key={page} aria-current={page === selected.page ? "page" : undefined} href={`${resultsUrl({ page })}#tour-results`}>{page.toLocaleString("fa-IR")}</Link>)}{selected.page < selected.pages && <Link href={`${resultsUrl({ page: selected.page + 1 })}#tour-results`}>بعدی</Link>}</nav>}
      </section>}
      <DestinationGuide service="tours" region={activeRegion} />
      {content.filter((section) => section.section !== "hero").map((section) => <Editorial key={section.id} section={section} />)}
      {data.contentUnavailable && <p className={styles.previewNote}>راهنمای تکمیلی سفر موقتاً در دسترس نیست. <Link href="/contact">ارتباط با کارشناس</Link></p>}
    </div>
  </div></SearchSettingsPage>;
}
