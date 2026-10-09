import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { loadTours } from "./tour-data";
import { boards, currencies, filtersFrom, selectTours, tourUrl, transports, type Filters, type Query, type TourItem } from "./tour-model";
import { SearchButton, TourPhoto } from "./tour-interactions";
import { TourCard, Editorial } from "./tour-sections";
import styles from "./tours.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تورهای داخلی و خارجی با اقساط ۱۲ماهه", description: "مقایسه تورهای داخلی و خارجی؛ مقصد، زمان سفر، خدمات، پیش‌پرداخت و ۱۲ قسط ماهانه را یک‌جا ببینید." };

function HiddenFilters({ filters, except = [] }: { filters: Filters; except?: string[] }) {
  return Object.entries(filters).filter(([key, value]) => !except.includes(key) && value && key !== "page").map(([key, value]) => <input key={key} type="hidden" name={key} value={value === true ? "1" : String(value)} />);
}
function unique(items: TourItem[], key: "origin" | "carrier" | "destination") { return [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa")); }

export default async function ToursPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [query, data] = await Promise.all([searchParams, loadTours()]);
  const filters = filtersFrom(query), selected = selectTours(data.items, filters);
  const content = data.content.filter((section) => section.scope === "all" || section.scope === filters.type);
  const hero = content.find((section) => section.section === "hero" && section.scope === filters.type) || content.find((section) => section.section === "hero");
  const heading = hero?.title || (filters.type === "domestic" ? "ایران را جور دیگری ببین" : filters.type === "international" ? "دنیا به سفرت نزدیک‌تر است" : "تورهای داخلی و خارجی");
  const reset = tourUrl(filtersFrom({ type: filters.type }));
  const chips = [
    { label: "همه تورها", active: !filters.featured && !filters.direct && !filters.stars, changes: { featured: false, direct: false, stars: "" } },
    { label: "پیشنهادهای منتخب", active: filters.featured, changes: { featured: !filters.featured } },
    { label: "هتل ۵ ستاره", active: filters.stars === "5", changes: { stars: filters.stars === "5" ? "" : "5" } },
    { label: "پرواز مستقیم", active: filters.direct, changes: { direct: !filters.direct } },
  ];
  return <div className={styles.page}>
    <section className={styles.hero}>
      <div className={styles.heroVisual}><TourPhoto key={hero?.image || filters.type} src={hero?.image || `/images/home-hero/hero-tour-${filters.type === "domestic" ? "domestic" : "international"}.webp`} alt={hero?.alt || ""} hero /></div>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/home">خانه</Link><span aria-hidden="true">/</span><span>تورها</span></nav>
        <div className={styles.heroCopy}><span className={styles.eyebrow}>{hero?.eyebrow || "سفرهای دنیا، قسطی مال شما"}</span><h1>{heading}</h1><p>{hero?.summary || "از چند روز آرامش در ایران تا کشف گوشه‌ای تازه از دنیا؛ سفر را انتخاب کن و هزینه‌اش را در ۱۲ ماه بپرداز."}</p>{hero?.body && <p>{hero.body}</p>}<div className={styles.paymentPill}><span aria-hidden="true">۱۲</span>یک پیش‌پرداخت + ۱۲ قسط ماهانه</div></div>
      </div>
    </section>
    <div className={styles.container}>
      <section className={styles.search} aria-labelledby="tour-search-heading">
        <div className={styles.searchHeading}><h2 id="tour-search-heading">{hero?.searchTitle || "سفر بعدی‌ات را پیدا کن"}</h2><nav className={styles.scopeTabs} aria-label="نوع تور">{[["all", "همه تورها"], ["international", "تور خارجی"], ["domestic", "تور داخلی"]].map(([type, label]) => <Link key={type} href={tourUrl(filtersFrom({ type }))} aria-current={filters.type === type ? "page" : undefined}>{label}</Link>)}</nav></div>
        <div key={tourUrl(filters)}>
          <Form action="/tours" scroll={false}>
            <input type="hidden" name="type" value={filters.type} />
            {filters.featured && <input type="hidden" name="featured" value="1" />}{filters.direct && <input type="hidden" name="direct" value="1" />}
            <div className={styles.searchGrid}>
              <label>مقصد<input name="destination" list="tour-destinations" defaultValue={filters.destination} placeholder="کجا دوست داری بری؟" maxLength={160} /><datalist id="tour-destinations">{unique(selected.scopeItems, "destination").map((value) => <option key={value} value={value} />)}</datalist></label>
              <label>تاریخ حرکت از<input name="date" type="date" defaultValue={filters.date} /></label>
              <label>مبدأ<select name="origin" defaultValue={filters.origin}><option value="">همه مبدأها</option>{[...new Set([...unique(selected.scopeItems, "origin"), filters.origin].filter(Boolean))].map((value) => <option key={value}>{value}</option>)}</select></label>
              <div className={styles.budget}><label htmlFor="tour-budget">سقف قسط ماهانه</label><div><input id="tour-budget" name="budget" inputMode="numeric" defaultValue={filters.budget || ""} placeholder="بدون محدودیت" maxLength={20} /><select name="currency" aria-label="واحد پول بودجه و مرتب‌سازی" defaultValue={filters.currency}><option value="">انتخاب ارز</option>{Object.entries(currencies).filter(([key]) => filters.type === "domestic" ? key === "IRT" : filters.type === "international" ? key !== "IRT" : true).map(([key, value]) => <option value={key} key={key}>{value}</option>)}</select></div></div>
              <SearchButton />
            </div>
            <details className={styles.moreFilters} open={!!(filters.until || filters.stars || filters.board || filters.carrier || filters.transport || filters.duration)}><summary>فیلترهای بیشتر <span aria-hidden="true">+</span></summary><div className={styles.advancedGrid}>
              <label>تاریخ حرکت تا<input name="until" type="date" defaultValue={filters.until} /></label>
              <label>درجه هتل<select name="stars" defaultValue={filters.stars}><option value="">همه هتل‌ها</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n.toLocaleString("fa-IR")} ستاره</option>)}</select></label>
              <label>خدمات هتل<select name="board" defaultValue={filters.board}><option value="">همه خدمات</option>{Object.entries(boards).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
              <label>شرکت حمل‌ونقل<select name="carrier" defaultValue={filters.carrier}><option value="">همه شرکت‌ها</option>{unique(selected.scopeItems, "carrier").map((value) => <option key={value}>{value}</option>)}</select></label>
              <label>شیوه سفر<select name="transport" defaultValue={filters.transport}><option value="">همه روش‌ها</option>{Object.entries(transports).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
              <label>مدت سفر<select name="duration" defaultValue={filters.duration}><option value="">همه مدت‌ها</option><option value="short">تا ۴ روز</option><option value="week">۵ تا ۸ روز</option><option value="long">۹ روز و بیشتر</option></select></label>
            </div></details>
          </Form>
        </div>
      </section>
      <div className={styles.quickFilters}><nav aria-label="انتخاب سریع تور">{chips.map((chip) => <Link href={tourUrl(filters, { ...chip.changes, page: 1 })} key={chip.label} aria-current={chip.active ? "true" : undefined}>{chip.label}</Link>)}</nav><Link className={styles.reset} href={reset}>پاک‌کردن فیلترها</Link></div>
      {data.preview && <p className={styles.previewNote}>پیش‌نمایش طراحی · تصاویر و مبلغ‌های این پیشنهادها نمونه‌اند.</p>}
      <section className={styles.results} id="tour-results" aria-labelledby="tour-results-title">
        <div className={styles.resultsHeading}><div><span className={styles.eyebrow}>انتخاب‌های قسطی روو</span><h2 id="tour-results-title">{hero?.resultsTitle || "یک مقصد تازه، یک حال خوب"}</h2><p role="status">{data.unavailable ? "دریافت تورها انجام نشد" : `${selected.total.toLocaleString("fa-IR")} تور مطابق انتخاب شما`}</p></div>
          <form action="/tours" className={styles.sort}><HiddenFilters filters={filters} except={["sort"]} /><label>مرتب‌سازی<select name="sort" defaultValue={filters.sort}><option value="recommended">پیشنهادی</option><option value="departure">نزدیک‌ترین حرکت</option><option value="shortest">کوتاه‌ترین سفر</option><option value="monthly">کمترین قسط در ارز منتخب</option><option value="total">کمترین قیمت در ارز منتخب</option></select></label><button type="submit">اعمال</button></form>
        </div>
        {selected.issues.length > 0 && <div role="alert" className={styles.validation}>{selected.issues.map((issue) => <p key={issue}>{issue}</p>)}</div>}
        {data.unavailable ? <div className={styles.empty}><span aria-hidden="true">↻</span><h3>تورهای سفر موقتاً در دسترس نیستند</h3><p>کمی بعد دوباره امتحان کنید یا با کارشناس در ارتباط باشید.</p><a href={tourUrl(filters)} className={styles.primary}>تلاش دوباره</a></div>
          : selected.items.length ? <div className={styles.grid}>{selected.items.map((item) => <TourCard key={item.id} item={item} />)}</div>
            : <div className={styles.empty}><span aria-hidden="true">⌕</span><h3>{hero?.emptyTitle || "هنوز تور مطابق انتخابت پیدا نشد"}</h3><p>{hero?.emptyBody || "مقصد یا زمان سفر را تغییر بده؛ برای یک پیشنهاد متناسب با برنامه‌ات هم می‌توانی با ما در ارتباط باشی."}</p><Link href={reset} className={styles.primary}>دیدن همه تورهای این محدوده</Link><Link href="/contact">گفت‌وگو با کارشناس ←</Link></div>}
        {selected.pages > 1 && <nav className={styles.pagination} aria-label="صفحه‌بندی تورها">{selected.page > 1 && <Link href={`${tourUrl(filters, { page: selected.page - 1 })}#tour-results`}>قبلی</Link>}{Array.from({ length: selected.pages }, (_, i) => i + 1).filter((page) => page === 1 || page === selected.pages || Math.abs(page - selected.page) <= 2).map((page) => <Link key={page} aria-current={page === selected.page ? "page" : undefined} href={`${tourUrl(filters, { page })}#tour-results`}>{page.toLocaleString("fa-IR")}</Link>)}{selected.page < selected.pages && <Link href={`${tourUrl(filters, { page: selected.page + 1 })}#tour-results`}>بعدی</Link>}</nav>}
      </section>
      {content.filter((section) => section.section !== "hero").map((section) => <Editorial key={section.id} section={section} />)}
      {data.contentUnavailable && <p className={styles.previewNote}>راهنمای تکمیلی سفر موقتاً در دسترس نیست. <Link href="/contact">ارتباط با کارشناس</Link></p>}
    </div>
  </div>;
}
