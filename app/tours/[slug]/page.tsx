import { PhoneTourIntro, PhoneTourStory } from "../phone-tour-story";
import story from "../tour-story.module.css";
import Link from "next/link";
import type { Metadata } from "next";
import { detailMetadata, hasTransientQuery } from "@/lib/seo";
import { recordId, recordPath } from "@/lib/readable-record-path";
import { tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { notFound } from "next/navigation";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import { loadTours } from "../tour-data";
import { loadTourConfiguration } from "../tour-configuration-data";
import { TourPhoto } from "../tour-interactions";
import { TourHotelEntry, TourSectionsNav } from "../tour-hotel-entry";
import { TourBuilder } from "../tour-builder";
import { DatedTourBuilder } from "../dated-tour-builder";
import { AvinaTourSelector } from "../avina-tour-selector";
import { money, persianDate, todayInTehran, text, type Query } from "../tour-model";
import { TourRating } from "../tour-rating";
import { TourStory } from "../tour-story";
import styles from "../tour-detail.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Query>;
}): Promise<Metadata> {
  const [{ slug: segment }, query] = await Promise.all([params, searchParams]);
  const slug = recordId(segment);
  if (!slug) notFound();
  const catalog = await loadTours({ recordId: slug, includeContent: false });
  const tour = catalog.items.find(item => item.id === slug);
  return detailMetadata(recordPath("tours", slug, tour?.title || "", tour?.englishName), tour?.title || "اطلاعات تور",
    tour?.summary || "برنامه سفر، خدمات، مدارک، قیمت و شرایط پرداخت تور را پیش از انتخاب بررسی کنید.",
    Boolean(tour) && !catalog.preview && !tour?.sample && !tour?.avina?.preview && !hasTransientQuery(query));
}

export default async function TourDetailsPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Query>;
}) {
  const { slug: segment } = await params;
  const slug = recordId(segment);
  if (!slug) notFound();
  const [catalog, result, initial] = await Promise.all([loadTours({ recordId: slug, includeContent: false }),
    slug.startsWith("avina-") ? Promise.resolve({ configuration: null, unavailable: false }) : loadTourConfiguration(slug), searchParams]);
  const tour = catalog.items.find(item => item.id === slug);
  const avina = catalog.avinaGroups.find(group => group.item.id === slug);
  if (!tour) {
    if (catalog.unavailable) return <section className={styles.page}><div className={styles.container}><h1>اطلاعات تور موقتاً در دسترس نیست</h1><p>لطفاً کمی بعد دوباره تلاش کن.</p><Link href="/tours">بازگشت به تورها</Link></div></section>;
    notFound();
  }
  return <div className={styles.page}><TourHotelEntry key={tour.id} />
    {!catalog.preview && !tour.sample && <TravelViewTracker kind="tour" itemId={tour.id} />}
    <div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/tours">تورهای داخلی و خارجی</Link><span aria-hidden="true">/</span><span>{tour.title}</span></nav>
      <header className={styles.hero}>
        <div className={styles.heroCopy}><span className={styles.eyebrow}>{tour.scope === "domestic" ? "سفر در ایران" : "کشف یک مقصد تازه"}</span><h1>{tour.title}</h1><TourRating value={tour.tourRating} /><p>{tour.summary}</p>
          <div className={styles.facts}>{tour.destination && <span>{tour.destination}{tour.country && `، ${tour.country}`}</span>}{tour.origin && <span>حرکت از {tour.origin}</span>}{tour.nights > 0 && <span>{tour.nights.toLocaleString("fa-IR")} شب اقامت</span>}{tour.days > 0 && <span>{tour.days.toLocaleString("fa-IR")} روز سفر</span>}</div>
          <a href="#choose-tour" className={styles.heroLink}>سفرت را انتخاب کن <span aria-hidden="true">↓</span></a>
        </div>
        <div className={styles.heroImage}><TourPhoto src={tour.image} alt={tour.alt || tour.title} hero /></div>
      </header>
      {tour.sample && <p className={styles.notice}>این صفحه و مبلغ‌های آن نمونهٔ طراحی هستند؛ برای پیشنهاد واقعی با کارشناس در ارتباط باش.</p>}
      <PhoneTourStory tour={tour}>
      <TourSectionsNav itinerary={tour.itinerary.length > 0} mode={avina ? "avina" : result.configuration?.mode} />
      <PhoneTourIntro tour={tour}/>
      <section id="choose-tour" className={styles.selectionSection} aria-label="انتخاب پکیج تور">
        {avina ? <AvinaTourSelector periods={avina.periods} initialDate={text(initial.date)} initialDeparture={text(initial.departure)} today={todayInTehran()} applicationsEnabled={tourApplicationsEnabled()} /> : result.configuration?.mode === "dated" ? <DatedTourBuilder key={`${tour.id}-${result.configuration.version}`} configuration={result.configuration} initial={initial}/> : result.configuration?.mode === "configurable" ? <TourBuilder key={`${tour.id}-${result.configuration.version}`} configuration={result.configuration} tour={tour} initial={initial} /> : <div className={styles.legacy}>
          <div><span className={styles.eyebrow}>برنامه سفر شما</span><h2>{result.unavailable ? "دریافت گزینه‌های سفر کامل نشد" : "هماهنگی تاریخ و اقامت"}</h2><p>{result.unavailable ? "برای دریافت آخرین گزینه‌ها صفحه را دوباره بارگذاری کن یا با کارشناس در ارتباط باش." : "تاریخ حرکت، هتل و رفت‌وبرگشت این پیشنهاد با کارشناس هماهنگ می‌شود."}</p></div>
          {tour.payment && !result.unavailable && <dl><div><dt>پیش‌پرداخت هر نفر</dt><dd>{money(tour.payment.down, tour.payment.currency)}</dd></div><div><dt>۱۲ قسط ماهانه</dt><dd>{money(tour.payment.monthly, tour.payment.currency)}</dd></div><div><dt>جمع کل هر نفر</dt><dd>{money(tour.payment.total, tour.payment.currency)}</dd></div></dl>}
          <Link href="/contact" className={styles.primary}>مشاوره درباره این تور</Link>
        </div>}
      </section>
      </PhoneTourStory>
      <div className={styles.desktopStory}>
      <TourStory body={tour.body || tour.summary} services={tour.services} />
      {tour.itinerary.length > 0 && <section id="tour-itinerary" className={story.itinerary}><h2>برنامه سفر</h2><ol>{tour.itinerary.map((step, i) => <li key={i}><span className={story.step}>{(i + 1).toLocaleString("fa-IR")}</span><div><h3>{step.title}</h3>{step.city && <small>{step.city}{step.days > 0 && ` · ${step.days.toLocaleString("fa-IR")} روز`}{!!step.nights && ` · ${step.nights.toLocaleString("fa-IR")} شب اقامت`}</small>}<p>{step.body}</p></div></li>)}</ol></section>}
      <section id="tour-conditions" className={styles.conditions}><h2>پیش از انتخاب بدانید</h2>{[["مدارک و شرایط ورود", tour.documents], ["شرایط پرداخت اقساطی", tour.terms], ["قوانین لغو و استرداد", tour.refund]].map(([title, body]) => body && <details key={title}><summary>{title}</summary><p>{body}</p></details>)}
        {tour.custom.map(field => <div key={field.label}><h3>{field.label}</h3><p>{field.value}</p></div>)}
        {!avina && <p>ثبت درخواست به معنی رزرو قطعی نیست؛ ظرفیت و جزئیات سفر پیش از ادامهٔ فرایند بررسی می‌شوند.</p>}
        {tour.payment?.validUntil && <small>اعتبار پیشنهاد پایه تا {persianDate(tour.payment.validUntil)}</small>}
      </section>
      </div>
      {tour.gallery.length > 0 && <section className={styles.gallery} aria-label="تصاویر تور">{tour.gallery.map(src => <TourPhoto key={src} src={src} alt={tour.title} />)}</section>}
    </div>
  </div>;
}
