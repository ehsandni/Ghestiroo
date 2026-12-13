import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { FooterContent } from "./site-footer";
import { hotelSamples, travelArticles, travelServices } from "@/lib/travel-content";
import { ConceptSearch, ConceptViewTracker, TrackedLink } from "./concept-interactions";
import type { HomeServiceSearchData } from "@/lib/home-service-search";
import styles from "./concept-home.module.css";

export type HomeVisualVariant = "premium-vibrant" | "luxury-minimal";

const variantMeta = {
  "premium-vibrant": {
    label: "پرمیوم و زنده",
    eyebrow: "هیجان سفر، با پرداختی قابل مدیریت",
    hero: "/concepts/hero-premium-vibrant.png"
  },
  "luxury-minimal": {
    label: "لوکس و مینیمال",
    eyebrow: "سفری دقیق، آرام و متناسب با شما",
    hero: "/concepts/hero-luxury-minimal.png"
  }
} as const;

const destinations = [
  { name: "استانبول", country: "ترکیه", note: "شهر، خرید و تجربهٔ بسفر", image: "/concepts/destination-istanbul.png" },
  { name: "پوکت", country: "تایلند", note: "ساحل، طبیعت و آرامش استوایی", image: "/concepts/destination-phuket.png" },
  { name: "دبی", country: "امارات", note: "شهر مدرن، تفریح و خرید", image: "/concepts/destination-dubai.png" }
] as const;

const tours = [
  { title: "استانبول؛ شهر و خرید", destination: "ترکیه · استانبول", image: "/concepts/destination-istanbul.png", duration: "۵ شب و ۶ روز", hotel: "هتل ۴ ستاره · صبحانه", total: "۵۸٬۸۰۰٬۰۰۰", monthly: "۹٬۸۰۰٬۰۰۰" },
  { title: "پوکت؛ آرامش استوایی", destination: "تایلند · پوکت", image: "/concepts/destination-phuket.png", duration: "۷ شب و ۸ روز", hotel: "هتل ۵ ستاره · صبحانه", total: "۱۱۲٬۰۰۰٬۰۰۰", monthly: "۱۲٬۴۰۰٬۰۰۰" },
  { title: "دبی؛ شهر و آفتاب", destination: "امارات · دبی", image: "/concepts/destination-dubai.png", duration: "۴ شب و ۵ روز", hotel: "هتل ۵ ستاره · صبحانه", total: "۷۴٬۴۰۰٬۰۰۰", monthly: "۱۰٬۶۰۰٬۰۰۰" }
] as const;

const faqs = [
  ["قیمت کل و مبلغ ماهانه چه تفاوتی دارند؟", "قیمت کل، هزینهٔ کامل پکیج است. مبلغ ماهانه فقط نمونهٔ تقسیم پرداخت بر اساس پیش‌پرداخت و تعداد اقساط انتخابی شماست."],
  ["چه زمانی مبلغ نهایی مشخص می‌شود؟", "پس از انتخاب تاریخ، تعداد مسافر، هتل و طرح پرداخت، خلاصهٔ کامل هزینه پیش از تأیید نهایی نمایش داده می‌شود."],
  ["آیا شرایط اقساط برای همهٔ تورها یکسان است؟", "خیر. پیش‌پرداخت، تعداد اقساط و مبلغ نهایی برای هر پکیج به‌صورت مستقل و شفاف نمایش داده می‌شود."],
  ["برای انتخاب تور می‌توانم مشاوره بگیرم؟", "بله. کارشناس سفر می‌تواند در انتخاب مقصد، هتل و ساختار پرداخت مناسب به شما کمک کند."]
] as const;

function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title?: string; description?: string }) {
  return <div className={styles.sectionTitle}><span>{eyebrow}</span>{title ? <h2>{title}</h2> : null}{description ? <p>{description}</p> : null}</div>;
}

function TrustSymbol({ step }: { step: 1 | 2 | 3 }) {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {step === 1 ? <><circle cx="16" cy="16" r="11" /><path d="m20.5 11.5-3 6-6 3 3-6 6-3Z" /><path d="M16 3v2m0 22v2M3 16h2m22 0h2" /></>
      : step === 2 ? <><rect x="6" y="5" width="20" height="23" rx="4" /><path d="M11 11h10M11 16h5m-4 6 3 3 6-7M12 3v4m8-4v4" /></>
      : <><path d="M6 18v-3a10 10 0 0 1 20 0v3M6 16H4v8h5v-8H6Zm20 0h2v8h-5v-8h3Zm0 8c0 4-4 5-8 5" /><path d="M15 29h3" /></>}
  </svg>;
}

export function ConceptHome({ variant, preview = true, serviceSearch, lazySearch = false, homeBanners }: { variant: HomeVisualVariant; preview?: boolean; serviceSearch?: HomeServiceSearchData; lazySearch?: boolean; homeBanners?: ReactNode }) {
  const meta = variantMeta[variant];
  const alternate = variant === "premium-vibrant" ? "luxury-minimal" : "premium-vibrant";

  const trustRail = (<section className={`${styles.container} ${styles.trustRail}`} aria-label="اصول اعتماد قسطی روو">
          <article><span aria-hidden="true">{preview ? "۰۱" : <TrustSymbol step={1} />}</span>{!preview && <small className={styles.trustStep} aria-hidden="true">۰۱</small>}<div><strong>اول، انتخاب آگاهانه</strong><p>جزئیات سفر را پیش از تصمیم مقایسه می‌کنی.</p></div></article>
          <article><span aria-hidden="true">{preview ? "۰۲" : <TrustSymbol step={2} />}</span>{!preview && <small className={styles.trustStep} aria-hidden="true">۰۲</small>}<div><strong>بعد، پرداخت شفاف</strong><p>پیش‌پرداخت و اقساط پنهان نمی‌مانند.</p></div></article>
          <article><span aria-hidden="true">{preview ? "۰۳" : <TrustSymbol step={3} />}</span>{!preview && <small className={styles.trustStep} aria-hidden="true">۰۳</small>}<div><strong>تا سفر، همراه تو</strong><p>مسیر رزرو و مدارک قابل پیگیری می‌ماند.</p></div></article>
        </section>);
  const destinationSection = (<section data-home-destination-mosaic className={`${styles.section} ${styles.ambientSection}`}>
          <div className={styles.container}>
            <div className={styles.sectionHeader}><SectionTitle eyebrow="کجا می‌خواهی بروی؟" /><Link href="/destinations">همهٔ مقصدها ←</Link></div>
            <div className={styles.destinationGrid}>{destinations.map((destination, index) => <Link className={`${styles.destinationCard} ${index === 0 ? styles.destinationLead : ""}`} href={`/tours?destination=${encodeURIComponent(destination.name)}`} key={destination.name}><Image quality={95} loading="lazy" alt={`نمایی از ${destination.name}`} fill sizes={index === 0 ? "(max-width: 760px) 100vw, 50vw" : "(max-width: 760px) 100vw, 25vw"} src={preview ? destination.image : destination.image.replace(".png", ".webp")} /><span className={styles.imageShade} /><div><small>{destination.country}</small><strong>{destination.name}</strong><p>{destination.note}</p><b>مشاهدهٔ سفرها ←</b></div></Link>)}</div>
          </div>
        </section>);

  return (
    <div className={styles.page} data-concept-home data-public-home={!preview || undefined} data-visual-theme={variant}>
      <ConceptViewTracker variant={variant} />
      {preview ? (
        <aside className={styles.conceptSwitch} aria-label="تغییر نسخه طراحی">
          <span>نسخهٔ در حال نمایش</span><strong>{meta.label}</strong>
          <Link href={`/concept/${alternate}`}>دیدن {variantMeta[alternate].label}</Link>
          <Link href="/concept">مقایسهٔ هر دو</Link>
        </aside>
      ) : null}

      <div>
        {!preview ? <h1 className={styles.pageTitle}>قسطی روو؛ انتخاب سفر و پرداخت اقساطی</h1> : null}
        {preview ? <><section className={styles.hero}>
          <Image quality={95} loading="lazy" alt="چشم‌انداز یک سفر بین‌المللی" className={styles.heroImage} fill sizes="100vw" src={preview ? meta.hero : meta.hero.replace(".png", ".webp")} />
          <div className={styles.heroScrim} />
          <div className={styles.heroGlow} />
          {preview ? <div className={`${styles.container} ${styles.heroContent}`}>
            <span className={styles.eyebrow}>{meta.eyebrow}</span>
            <h1>سفر خوب را انتخاب کن؛<br /><em>پرداختش را مدیریت کن.</em></h1>
            <p>پکیج‌های کامل سفر را مقایسه کن، قیمت کل را شفاف ببین و روش پرداخت مناسب خودت را پیش از رزرو انتخاب کن.</p>
            <div className={styles.heroActions}>
              <TrackedLink className={styles.primaryAction} event="tour_card_opened" href="#featured-tours" variant={variant}>دیدن تورهای منتخب <span aria-hidden="true">←</span></TrackedLink>
              <Link className={styles.textAction} href="/installments">پرداخت اقساطی چطور کار می‌کند؟</Link>
            </div>
            <ul className={styles.heroTrust}><li>قیمت کل و ماهانه کنار هم</li><li>خدمات پکیج در یک نگاه</li><li>پشتیبانی تا زمان سفر</li></ul>
          </div> : null}
        </section>

        <div className={`${styles.container} ${styles.searchWrap}`}><ConceptSearch variant={variant} /></div>
        </> : <ConceptSearch variant={variant} showScopeSelector withHero serviceSearch={serviceSearch} lazySearch={lazySearch} beforeResults={<>{destinationSection}{trustRail}</>} />}

        {preview && <>{trustRail}{destinationSection}</>}

        {preview && <section className={`${styles.section} ${styles.tourSection}`} id="featured-tours">
          <div className={styles.container}>
            <div className={styles.sectionHeader}><SectionTitle eyebrow="پکیج‌های منتخب" /><Link href="/tours">مشاهدهٔ همهٔ تورها ←</Link></div>
            {preview ? (
            <div className={styles.tourGrid}>{tours.map((tour, index) => <article className={`${styles.tourCard} ${index === 0 ? styles.featuredTour : ""}`} key={tour.title}><div className={styles.tourImage}><Image quality={95} loading="lazy" alt={tour.title} fill sizes="(max-width: 760px) 100vw, 33vw" src={tour.image} /><span>{index === 0 ? "پیشنهاد طراحی" : "پکیج کامل"}</span></div><div className={styles.tourBody}><small>{tour.destination}</small><h3>{tour.title}</h3><p>{tour.duration} · {tour.hotel}</p><ul><li>پرواز</li><li>هتل</li><li>ترانسفر</li><li>بیمه</li></ul><div className={styles.priceGrid}><div><span>قیمت کل</span><strong>{tour.total} <small>تومان</small></strong></div><div><span>نمونهٔ پرداخت ماهانه</span><strong>{tour.monthly} <small>تومان</small></strong></div></div><TrackedLink className={styles.cardAction} event="tour_card_opened" href="/tours" variant={variant}>مشاهدهٔ جزئیات <span aria-hidden="true">←</span></TrackedLink></div></article>)}</div>
            ) : null}
          </div>
        </section>}

        {preview ? <section className={`${styles.section} ${styles.budgetSection}`}>
          <div className={`${styles.container} ${styles.budgetLayout}`}>
            <SectionTitle eyebrow="شروع از توان پرداخت" title="با ماهی چقدر می‌خواهی سفر کنی؟" description="به‌جای مرور ده‌ها گزینه، از عددی شروع کن که برایت قابل مدیریت است." />
            <div className={styles.budgetChoices}>{["۵ میلیون", "۱۰ میلیون", "۱۵ میلیون", "۲۰ میلیون +"].map((amount, index) => <Link className={index === 1 ? styles.recommendedBudget : ""} href={`/tours?monthlyBudget=${encodeURIComponent(amount)}`} key={amount}>{index === 1 ? <span>انتخاب پیشنهادی</span> : null}<strong>{amount}</strong><small>در ماه</small></Link>)}</div>
          </div>
        </section> : null}

        {preview && <section className={`${styles.section} ${styles.hotelSection}`} id="featured-hotels">
          <div className={styles.container}>
            <div className={styles.sectionHeader}><SectionTitle eyebrow="اقامت در مقصد" title={preview ? "هتل را مستقل یا داخل پکیج ببین" : undefined} description={preview ? "موقعیت، سطح هتل و نوع اقامت پیش از استعلام ظرفیت روشن است." : undefined} /><Link href="/hotels">همهٔ هتل‌ها ←</Link></div>
            {preview ? <div className={styles.hotelGrid}>{hotelSamples.slice(0, 3).map((hotel, index) => <article className={styles.hotelCard} key={hotel.name}><div className={styles.hotelImage}><Image quality={95} loading="lazy" alt={`هتل نمونه در ${hotel.city}`} fill sizes="(max-width: 760px) 100vw, 33vw" src={destinations[index].image} /></div><div><small>{hotel.city}، {hotel.country}</small><h3 dir="ltr">{hotel.name}</h3><p>{hotel.feature}</p><footer><span>{hotel.stars} ستاره</span><strong>{hotel.price}</strong></footer><Link href="/hotels">بررسی هتل ←</Link></div></article>)}</div> : null}
          </div>
        </section>}

        {!preview && homeBanners}

        <section className={`${styles.section} ${styles.installmentSection}`}>
          <div className={`${styles.container} ${styles.installmentLayout}`}>
            <div><SectionTitle eyebrow="شفافیت پیش از تعهد" title="پرداخت را طوری بچین که غافلگیر نشوی" description="قیمت سفر، پیش‌پرداخت، مبلغ باقی‌مانده و کل تعهد در یک خلاصهٔ قابل‌فهم نمایش داده می‌شوند." /><TrackedLink className={styles.primaryAction} event="installment_cta_clicked" href="/installments" variant={variant}>تنظیم شرایط پرداخت <span aria-hidden="true">←</span></TrackedLink></div>
            <aside className={styles.paymentCard} aria-label="نمونه خلاصه پرداخت"><header><span>نمونهٔ خلاصهٔ پرداخت</span><b>شفاف و قابل بررسی</b></header><div><span>قیمت کل سفر</span><strong>۷۸٬۰۰۰٬۰۰۰ تومان</strong></div><div><span>پیش‌پرداخت</span><strong>۱۴٬۰۰۰٬۰۰۰ تومان</strong></div><div className={styles.monthlyRow}><span>۶ پرداخت ماهانه</span><strong>۱۴٬۵۰۶٬۶۶۶ تومان</strong></div><footer><span>کل تعهد نمونه</span><strong>۱۰۱٬۰۴۰٬۰۰۰ تومان</strong></footer><small>اعداد صرفاً برای نمایش ساختار رابط کاربری هستند.</small></aside>
          </div>
        </section>

        <section className={`${styles.section} ${styles.serviceSection}`}>
          <div className={styles.container}><div className={styles.sectionHeader}><SectionTitle eyebrow="خدمات سفر" title="یک مسیر برای همهٔ نیازهای سفر" /><Link href="/services">همهٔ خدمات ←</Link></div><div className={styles.serviceGrid}>{travelServices.map((service) => <Link href={service.href} key={service.title}><span aria-hidden="true">{service.icon}</span><h3>{service.title}</h3><p>{service.description}</p><b>شروع مسیر ←</b></Link>)}</div></div>
        </section>

        {preview ? <>
        <section className={`${styles.section} ${styles.reviewSection}`}>
          <div className={`${styles.container} ${styles.reviewLayout}`}><SectionTitle eyebrow="اعتماد بدون اغراق" title="نظر ساختگی نشان نمی‌دهیم" description="این بخش پس از اتصال دیدگاه‌های تأییدشدهٔ مسافران فعال می‌شود. تا آن زمان، به‌جای نقل‌قول و امتیاز ساختگی، فرآیند شفاف رزرو را نمایش می‌دهیم." /><div className={styles.reviewPlaceholder}><span aria-hidden="true">“</span><strong>دیدگاه‌های تأییدشدهٔ مسافران</strong><p>نام، سفر و تاریخ تجربه پس از اتصال دادهٔ واقعی در این قسمت قرار می‌گیرد.</p><small>وضعیت: در انتظار دادهٔ معتبر</small></div></div>
        </section>

        <section className={`${styles.section} ${styles.journalSection}`}>
          <div className={styles.container}><div className={styles.sectionHeader}><SectionTitle eyebrow="مجله و راهنمای سفر" title="قبل از تصمیم، آگاهانه بخوان" /><Link href="/articles">همهٔ مقاله‌ها ←</Link></div><div className={styles.articleGrid}>{travelArticles.map((article, index) => <article key={article.title}><span>{article.category}</span><strong>{String(index + 1).padStart(2, "0")}</strong><h3>{article.title}</h3><small>{article.readTime} مطالعه</small><Link href={article.href}>مطالعهٔ راهنما ←</Link></article>)}</div></div>
        </section>
        </> : null}

        <section className={`${styles.section} ${styles.faqSection}`}>
          <div className={`${styles.container} ${styles.faqLayout}`}><SectionTitle eyebrow="سؤال‌های رایج" title="جواب‌ها، قبل از شروع روشن‌اند" description="هر اطلاعاتی که روی مبلغ یا تصمیم شما اثر دارد، باید پیش از رزرو قابل مشاهده باشد." /><div className={styles.faqList}>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></div>
        </section>

        <section className={`${styles.section} ${styles.consultSection}`}>
          <div className={`${styles.container} ${styles.consultCard}`}><div><span>هنوز بین چند گزینه مرددی؟</span><h2>با یک گفت‌وگوی کوتاه، مسیر مناسب را پیدا کن.</h2><p>مقصد، بودجه و زمان سفرت را بگو تا انتخاب‌ها محدود و قابل‌مقایسه شوند.</p></div><TrackedLink className={styles.primaryAction} event="support_cta_clicked" href="/contact" variant={variant}>گفت‌وگو با کارشناس سفر <span aria-hidden="true">←</span></TrackedLink></div>
        </section>
      </div>

      {preview ? <FooterContent /> : null}
    </div>
  );
}
