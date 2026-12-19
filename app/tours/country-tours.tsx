import { TourPhoto } from "./tour-interactions";
import { MobileFilters } from "@/components/mobile-filters";
import { countryFlag } from "@/lib/country-flag";
import Link from "next/link";
import { mixedMoney } from "@/lib/dated-tour";
import { formattedTourPrice } from "./tour-price";
import { recordPath } from "@/lib/readable-record-path";
import { CountryTourDates, ShareCountryTours } from "./country-tour-dates";
import { money, persianDate, selectTours, tourUrl, transports, type Filters, type TourItem } from "./tour-model";
import styles from "./country-tours.module.css";

const fa = (value: number) => value.toLocaleString("fa-IR");
const nights = (value: number) => value > 0 ? `${fa(value)} شب` : "مدت با هماهنگی";
const route = (item: TourItem) => item.carrier || transports[item.transport] || "مسیر با هماهنگی";
const switches = [["featured", "تورهای منتخب"], ["installments", "تورهای اقساطی"], ["available", "تورهای دارای ظرفیت"]] as const;
const sorts = [["departure", "نزدیک‌ترین تاریخ"], ["price-low", "ارزان‌ترین"], ["price-high", "گران‌ترین"]] as const;

export function ListingRow({ item, travelers, ageQuery, first }: { first: boolean; item: TourItem; travelers: number; ageQuery:string }) {
  const path = recordPath("tours", item.id, item.title, item.englishName);
  const href = `${path}?travelers=${travelers}&${ageQuery}`;
  const price = item.nativePrice?.length ? <>از {formattedTourPrice(item.nativePrice, mixedMoney)}</> : item.payment ? `از ${money(item.payment.cashPrice ?? item.payment.total, item.payment.currency)}` : "استعلام قیمت";
  const dates = [...new Map(item.departures.map(departure => [departure.date, departure])).values()]
    .sort((a, b) => a.date.localeCompare(b.date)).map(departure => {
      const period = item.avina?.periods.find(period => period.departure?.date === departure.date);
      const duration = departure.returnDate
        ? Math.round((Date.parse(departure.returnDate) - Date.parse(departure.date)) / 86400000)
        : item.nights;
      return {
        label: persianDate(departure.date) + (departure.returnDate ? ` تا ${persianDate(departure.returnDate)}` : ""),
        duration: nights(duration),
        carrier: period?.carriers.filter(Boolean).join("، ") || route(item),
        price: period?.startingPrice?.length ? <>از {formattedTourPrice(period.startingPrice, mixedMoney)}</> : price,
        href: `${href}&date=${encodeURIComponent(departure.date)}`,
      };
    });
  for (const period of item.avina?.periods ?? []) {
    if (!period.monthly || period.departure) continue;
    const {calendar, months} = period.monthly;
    const names = calendar === "PERSIAN"
      ? ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"]
      : ["ژانویه","فوریه","مارس","آوریل","مه","ژوئن","ژوئیه","اوت","سپتامبر","اکتبر","نوامبر","دسامبر"];
    dates.push({label:months.map(month=>names[month-1]).join("، "), duration:nights(period.days-1),
      carrier:period.carriers.filter(Boolean).join("، ") || route(item), price,
      href:period.id ? href+"&departure="+encodeURIComponent(period.id) : href});
  }
  const image = item.discoveryImage || item.image || item.gallery[0] || `/images/home-hero/hero-tour-${item.scope}.webp`;
  // Respect the catalog's card-summary setting. Scheduled dates belong to the selected offer.
  const stops = item.itinerary.map(step => step.city && (step.city + (step.nights ? " (" + nights(step.nights) + ")" : ""))).filter(Boolean);
  const caption = item.showCardSummary !== false && item.summary
    ? item.summary
    : [item.days && fa(item.days) + " روز سفر", item.origin && "حرکت از " + item.origin, stops.length ? stops.join(" ← ") : item.destination, route(item)].filter(Boolean).join("، ");
  return <article className={styles.card}>
    <div className={styles.thumbnail}><TourPhoto src={image} alt="" thumbnail="result" eager={first} /></div>
    <div><header><h2>{item.title}</h2>
      <div className={styles.badges}>{item.featured && <span>منتخب</span>}{item.payment && <span>اقساطی</span>}</div>
    </header>
    <p className={styles.phoneSummary}>{caption}</p>
    <div className={styles.facts}>
      <div className={styles.dates}>{dates[0] && <span>{dates[0].label}</span>}
        <CountryTourDates logo={item.periodLogo || item.carrierLogo} title={item.title} dates={dates} href={href} summary={item.summary} />
      </div>
      <span>{dates[0]?.duration ?? nights(item.nights)}</span><span>{dates[0]?.carrier ?? route(item)}</span>
      <span className={styles.price}><bdi>{price}</bdi></span>
    </div></div>
  </article>;
}

export function CountryTours({ allTours = false, searchForm, name, regionId, flag, items, filters, unavailable, preview, editor }: {
  searchForm?: React.ReactNode; allTours?: boolean; editor?: React.ReactNode;
  name: string; regionId: string; flag?: string; items: TourItem[]; filters: Filters; unavailable: boolean; preview: boolean;
}) {
  const flagSrc = countryFlag(name, flag);
  const units = new Set(items.flatMap(item => {
    const parts = item.nativePrice?.filter(part => Number(part.amount) > 0);
    return parts?.length ? parts.map(part => part.currency) : item.payment ? [item.payment.currency] : [];
  }));
  const priceUnit = filters.currency || (units.size === 1 ? [...units][0] : "");
  const availableSorts = sorts.filter(([key]) => key === "departure" || priceUnit);
  const sort = availableSorts.some(([key]) => key === filters.sort) ? filters.sort : "departure";
  const selection = selectTours(items, { ...filters, sort }, allTours ? Math.max(1,items.length) : 9, priceUnit);
  const resultUrl = (page: number) => {
    const url = tourUrl(filters, { page });
    return `${url}${url.includes("?") ? "&" : "?"}${regionId ? `region=${encodeURIComponent(regionId)}` : "results=1"}`;
  };
  const resetBase = tourUrl(filters, { featured: false, installments: false, available: false, sort: "departure", page: 1 });
  const allDates = tourUrl(filters, { date: "", until: "", page: 1 });
  const reset = `${resetBase}${resetBase.includes("?") ? "&" : "?"}${regionId ? `region=${encodeURIComponent(regionId)}` : "results=1"}`;
  return <div className={styles.page} id="tour-results" data-country={regionId || allTours || editor ? "true" : undefined} data-search={editor ? "true" : undefined}>
    <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">‹</span><Link href={`/tours?type=${filters.type}`}>مقصدهای تور</Link><span aria-hidden="true">‹</span><span aria-current="page">{name}</span></nav>
    <div className={styles.layout}>
      <MobileFilters title="فیلتر تورها">
      <aside className={styles.filters} aria-label="فیلتر تورها">
        <form action="/tours" id="country-tour-filters">
          <input name="results" type="hidden" value="1" />
          {regionId && <input name="region" type="hidden" value={regionId} />}
          {Object.entries(filters).filter(([key, value]) => value && !["featured", "installments", "available", "sort", "page"].includes(key)).map(([key, value]) =>
            <input key={key} name={key} type="hidden" value={value === true ? "1" : String(value)} />)}
          <h2>پالایش تورها</h2>
          {switches.map(([key, label]) => <label className={styles.toggle} key={key}><span>{label}</span><input type="checkbox" name={key} value="1" defaultChecked={filters[key]} /></label>)}
          <div className={styles.actions}><button type="submit" name="sort" value={sort}>اعمال فیلتر</button><Link href={reset}>پاک‌کردن فیلترها</Link></div>
        </form>
      </aside>
      </MobileFilters>
      <section className={styles.results} aria-labelledby="country-tours-title">
        <header className={styles.heading}><h1 id="country-tours-title">{flagSrc && <img className="phone-only" width="46" height="32" src={flagSrc} alt="" />}{allTours ? "همه تورهای قسطی‌رو" : "تورهای "+name}</h1>
          {allTours ? <p role="status" className={styles.allCount}>
            {unavailable ? "فهرست موقتاً در دسترس نیست" : `${fa(selection.total)} تور در ${fa(new Set(selection.items.map(item => item.scope === "domestic" ? "ایران" : item.country.trim()).filter(Boolean)).size)} کشور`}
          </p> : <span>{unavailable ? "فهرست موقتاً در دسترس نیست" : `${fa(selection.total)} تور`}</span>}
          {editor && !unavailable && <p className={styles.searchCount} role="status">{fa(selection.total)} تور منتشرشده</p>}
          <ShareCountryTours />
        </header>
        {editor}
        {searchForm}
        {preview && <p className={styles.heading}>تورهای این صفحه نمونه‌اند.</p>}
        <div className={styles.sorts} role="group" aria-label="مرتب‌سازی تورها">
          {availableSorts.map(([value, label]) => <button key={value} form="country-tour-filters" type="submit" name="sort" value={value} aria-pressed={sort === value}>{label}</button>)}
        </div>
        {selection.issues.length > 0 && <div className={styles.empty} role="alert">{selection.issues.map(issue => <p key={issue}>{issue}</p>)}</div>}
        {!unavailable && selection.items.map((item,index) => <ListingRow first={index === 0} key={item.id} item={item} travelers={filters.travelers} ageQuery={new URLSearchParams({
          child_ages:filters.child_ages, children_under_six:String(filters.children_under_six),
          children_six_to_eleven:String(filters.children_six_to_eleven), infants:String(filters.infants),
          ...(filters.tour_rooms ? {tour_rooms:filters.tour_rooms} : {})
        }).toString()} />)}
        {(unavailable || (!selection.items.length && !selection.issues.length)) && <div className={styles.empty}>
          <p>{unavailable ? "دریافت فهرست تورها انجام نشد." : "توری برای این انتخاب پیدا نشد."}</p>
          {!unavailable && (filters.date || filters.until) && <Link className="phone-only" href={`${allDates}${allDates.includes("?") ? "&" : "?"}${regionId ? `region=${encodeURIComponent(regionId)}` : "results=1"}`}>مشاهدهٔ همهٔ تاریخ‌های این مقصد</Link>}
          <Link className={unavailable ? undefined : styles.clearFilters} href={unavailable ? resultUrl(selection.page) : reset}>{unavailable ? "تلاش دوباره" : "پاک‌کردن پالایش‌ها"}</Link>
        </div>}
        {selection.pages > 1 && <nav className={styles.pagination} aria-label="صفحه‌بندی تورها">
          {selection.page > 1 && <Link href={resultUrl(selection.page - 1)}>قبلی</Link>}
          <span>{fa(selection.page)} از {fa(selection.pages)}</span>
          {selection.page < selection.pages && <Link href={resultUrl(selection.page + 1)}>بعدی</Link>}
        </nav>}
        <Link className={styles.back} href={`/tours?type=${filters.type}`}>بازگشت به مقصدهای تور ←</Link>
      </section>
    </div>
  </div>;
}
