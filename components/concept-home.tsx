import Image from "next/image";
import Link from "next/link";
import logo from "../brand-logo.png";
import { hotelSamples, travelArticles, travelServices } from "@/lib/travel-content";
import { ConceptSearch, ConceptViewTracker, TrackedLink } from "./concept-interactions";
import { HomeTourBrowser } from "./home-tour-browser";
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

function SectionTitle({ eyebrow, title, description, compactTitle }: { eyebrow: string; title: string; description?: string; compactTitle?: string }) {
  if (compactTitle) return <div className={styles.sectionTitle}><h2>{compactTitle}</h2></div>;
  return <div className={styles.sectionTitle}><span>{eyebrow}</span><h2>{title}</h2>{description ? <p>{description}</p> : null}</div>;
}

export function ConceptHome({ variant, preview = true }: { variant: HomeVisualVariant; preview?: boolean }) {
  const meta = variantMeta[variant];
  const alternate = variant === "premium-vibrant" ? "luxury-minimal" : "premium-vibrant";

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
        <section className={styles.hero}>
          <Image alt="چشم‌انداز یک سفر بین‌المللی" className={styles.heroImage} fill priority sizes="100vw" src={meta.hero} />
          <div className={styles.heroScrim} />
          <div className={styles.heroGlow} />
          <div className={`${styles.container} ${styles.heroContent}`}>
            <span className={styles.eyebrow}>{meta.eyebrow}</span>
            <h1>سفر خوب را انتخاب کن؛<br /><em>پرداختش را مدیریت کن.</em></h1>
            {preview ? <p>پکیج‌های کامل سفر را مقایسه کن، قیمت کل را شفاف ببین و روش پرداخت مناسب خودت را پیش از رزرو انتخاب کن.</p> : null}
            <div className={styles.heroActions}>
              <TrackedLink className={styles.primaryAction} event="tour_card_opened" href="#featured-tours" variant={variant}>دیدن تورهای منتخب <span aria-hidden="true">←</span></TrackedLink>
              <Link className={styles.textAction} href="/installments">پرداخت اقساطی چطور کار می‌کند؟</Link>
            </div>
            {preview ? <ul className={styles.heroTrust}><li>قیمت کل و ماهانه کنار هم</li><li>خدمات پکیج در یک نگاه</li><li>پشتیبانی تا زمان سفر</li></ul> : null}
          </div>
        </section>

        <div className={`${styles.container} ${styles.searchWrap}`}><ConceptSearch variant={variant} /></div>

        {preview ? (
        <section className={`${styles.container} ${styles.trustRail}`} aria-label="اصول اعتماد قسطی روو">
          <article><span>۰۱</span><div><strong>اول، انتخاب آگاهانه</strong><p>جزئیات سفر را پیش از تصمیم مقایسه می‌کنی.</p></div></article>
          <article><span>۰۲</span><div><strong>بعد، پرداخت شفاف</strong><p>پیش‌پرداخت و اقساط پنهان نمی‌مانند.</p></div></article>
          <article><span>۰۳</span><div><strong>تا سفر، همراه تو</strong><p>مسیر رزرو و مدارک قابل پیگیری می‌ماند.</p></div></article>
        </section>
        ) : null}

        <section className={`${styles.section} ${styles.ambientSection}`}>
          <div className={styles.container}>
            <div className={styles.sectionHeader}><SectionTitle compactTitle={preview ? undefined : "مقصدها"} eyebrow="کجا می‌خواهی بروی؟" title="سه مقصد برای شروع یک سفر تازه" description="انتخاب‌ها محدود و روشن‌اند تا سریع‌تر به گزینهٔ مناسب برسی." /><Link href="/destinations">همهٔ مقصدها ←</Link></div>
            <div className={styles.destinationGrid}>{destinations.map((destination, index) => <Link className={`${styles.destinationCard} ${index === 0 ? styles.destinationLead : ""}`} href={`/tours?destination=${encodeURIComponent(destination.name)}`} key={destination.name}><Image alt={`نمایی از ${destination.name}`} fill sizes={index === 0 ? "(max-width: 760px) 100vw, 50vw" : "(max-width: 760px) 100vw, 25vw"} src={destination.image} /><span className={styles.imageShade} /><div><small>{destination.country}</small><strong>{destination.name}</strong>{preview ? <p>{destination.note}</p> : null}<b>مشاهدهٔ سفرها ←</b></div></Link>)}</div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.tourSection}`} id="featured-tours">
          <div className={styles.container}>
            <div className={styles.sectionHeader}><SectionTitle compactTitle={preview ? undefined : "تورهای منتخب"} eyebrow="پکیج‌های منتخب" title="همهٔ چیزهایی که برای تصمیم لازم داری" description="قیمت‌ها در این نسخه نمایشی‌اند و برای نشان‌دادن ساختار تجربه استفاده می‌شوند." /><Link href="/tours">مشاهدهٔ همهٔ تورها ←</Link></div>
            {preview ? (
            <div className={styles.tourGrid}>{tours.map((tour, index) => <article className={`${styles.tourCard} ${index === 0 ? styles.featuredTour : ""}`} key={tour.title}><div className={styles.tourImage}><Image alt={tour.title} fill sizes="(max-width: 760px) 100vw, 33vw" src={tour.image} /><span>{index === 0 ? "پیشنهاد طراحی" : "پکیج کامل"}</span></div><div className={styles.tourBody}><small>{tour.destination}</small><h3>{tour.title}</h3><p>{tour.duration} · {tour.hotel}</p><ul><li>پرواز</li><li>هتل</li><li>ترانسفر</li><li>بیمه</li></ul><div className={styles.priceGrid}><div><span>قیمت کل</span><strong>{tour.total} <small>تومان</small></strong></div><div><span>نمونهٔ پرداخت ماهانه</span><strong>{tour.monthly} <small>تومان</small></strong></div></div><TrackedLink className={styles.cardAction} event="tour_card_opened" href="/tours" variant={variant}>مشاهدهٔ جزئیات <span aria-hidden="true">←</span></TrackedLink></div></article>)}</div>
            ) : <HomeTourBrowser variant={variant} />}
          </div>
        </section>

        <section className={`${styles.section} ${styles.budgetSection}`}>
          <div className={`${styles.container} ${styles.budgetLayout}`}>
            <SectionTitle compactTitle={preview ? undefined : "بودجهٔ سفر"} eyebrow="شروع از توان پرداخت" title="با ماهی چقدر می‌خواهی سفر کنی؟" description="به‌جای مرور ده‌ها گزینه، از عددی شروع کن که برایت قابل مدیریت است." />
            <div className={styles.budgetChoices}>{["۵ میلیون", "۱۰ میلیون", "۱۵ میلیون", "۲۰ میلیون +"].map((amount, index) => <Link className={index === 1 ? styles.recommendedBudget : ""} href={`/tours?monthlyBudget=${encodeURIComponent(amount)}`} key={amount}>{index === 1 ? <span>انتخاب پیشنهادی</span> : null}<strong>{amount}</strong><small>در ماه</small></Link>)}</div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.hotelSection}`}>
          <div className={styles.container}>
            <div className={styles.sectionHeader}><SectionTitle compactTitle={preview ? undefined : "هتل‌ها"} eyebrow="اقامت در مقصد" title="هتل را مستقل یا داخل پکیج ببین" description="موقعیت، سطح هتل و نوع اقامت پیش از استعلام ظرفیت روشن است." /><Link href="/hotels">همهٔ هتل‌ها ←</Link></div>
            {!preview ? <p className={styles.sampleNotice}>هتل‌ها و نرخ‌ها نمونه‌اند.</p> : null}
            <div className={styles.hotelGrid}>{hotelSamples.slice(0, 3).map((hotel, index) => <article className={styles.hotelCard} key={hotel.name}><div className={styles.hotelImage}><Image alt={`هتل نمونه در ${hotel.city}`} fill sizes="(max-width: 760px) 100vw, 33vw" src={destinations[index].image} /></div><div><small>{hotel.city}، {hotel.country}</small><h3 dir="ltr">{hotel.name}</h3><p>{hotel.feature}</p><footer><span>{hotel.stars} ستاره</span><strong>{hotel.price}</strong></footer><Link href="/hotels">بررسی هتل ←</Link></div></article>)}</div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.installmentSection}`}>
          <div className={`${styles.container} ${styles.installmentLayout}`}>
            <div><SectionTitle compactTitle={preview ? undefined : "شرایط پرداخت"} eyebrow="شفافیت پیش از تعهد" title="پرداخت را طوری بچین که غافلگیر نشوی" description="قیمت سفر، پیش‌پرداخت، مبلغ باقی‌مانده و کل تعهد در یک خلاصهٔ قابل‌فهم نمایش داده می‌شوند." /><TrackedLink className={styles.primaryAction} event="installment_cta_clicked" href="/installments" variant={variant}>تنظیم شرایط پرداخت <span aria-hidden="true">←</span></TrackedLink></div>
            <aside className={styles.paymentCard} aria-label="نمونه خلاصه پرداخت"><header><span>نمونهٔ خلاصهٔ پرداخت</span><b>شفاف و قابل بررسی</b></header><div><span>قیمت کل سفر</span><strong>۷۸٬۰۰۰٬۰۰۰ تومان</strong></div><div><span>پیش‌پرداخت</span><strong>۱۴٬۰۰۰٬۰۰۰ تومان</strong></div><div className={styles.monthlyRow}><span>۶ پرداخت ماهانه</span><strong>۱۴٬۵۰۶٬۶۶۶ تومان</strong></div><footer><span>کل تعهد نمونه</span><strong>۱۰۱٬۰۴۰٬۰۰۰ تومان</strong></footer><small>اعداد صرفاً برای نمایش ساختار رابط کاربری هستند.</small></aside>
          </div>
        </section>

        <section className={`${styles.section} ${styles.serviceSection}`}>
          <div className={styles.container}><div className={styles.sectionHeader}><SectionTitle compactTitle={preview ? undefined : "خدمات سفر"} eyebrow="خدمات سفر" title="یک مسیر برای همهٔ نیازهای سفر" /><Link href="/services">همهٔ خدمات ←</Link></div><div className={styles.serviceGrid}>{travelServices.map((service) => <Link href={service.href} key={service.title}><span aria-hidden="true">{service.icon}</span><h3>{service.title}</h3>{preview ? <p>{service.description}</p> : null}<b>شروع مسیر ←</b></Link>)}</div></div>
        </section>

        <section className={`${styles.section} ${styles.reviewSection}`}>
          <div className={`${styles.container} ${styles.reviewLayout}`}><SectionTitle compactTitle={preview ? undefined : "دیدگاه مسافران"} eyebrow="اعتماد بدون اغراق" title="نظر ساختگی نشان نمی‌دهیم" description="این بخش پس از اتصال دیدگاه‌های تأییدشدهٔ مسافران فعال می‌شود. تا آن زمان، به‌جای نقل‌قول و امتیاز ساختگی، فرآیند شفاف رزرو را نمایش می‌دهیم." />{preview ? <div className={styles.reviewPlaceholder}><span aria-hidden="true">“</span><strong>دیدگاه‌های تأییدشدهٔ مسافران</strong><p>نام، سفر و تاریخ تجربه پس از اتصال دادهٔ واقعی در این قسمت قرار می‌گیرد.</p><small>وضعیت: در انتظار دادهٔ معتبر</small></div> : <div className={styles.reviewPlaceholder}><p>هنوز دیدگاه تأییدشده‌ای ثبت نشده است.</p></div>}</div>
        </section>

        <section className={`${styles.section} ${styles.journalSection}`}>
          <div className={styles.container}><div className={styles.sectionHeader}><SectionTitle compactTitle={preview ? undefined : "راهنمای سفر"} eyebrow="مجله و راهنمای سفر" title="قبل از تصمیم، آگاهانه بخوان" /><Link href="/articles">همهٔ مقاله‌ها ←</Link></div><div className={styles.articleGrid}>{travelArticles.map((article, index) => <article key={article.title}><span>{article.category}</span><strong>{String(index + 1).padStart(2, "0")}</strong><h3>{article.title}</h3><small>{article.readTime} مطالعه</small><Link href={article.href}>مطالعهٔ راهنما ←</Link></article>)}</div></div>
        </section>

        <section className={`${styles.section} ${styles.faqSection}`}>
          <div className={`${styles.container} ${styles.faqLayout}`}><SectionTitle compactTitle={preview ? undefined : "پرسش‌های متداول"} eyebrow="سؤال‌های رایج" title="جواب‌ها، قبل از شروع روشن‌اند" description="هر اطلاعاتی که روی مبلغ یا تصمیم شما اثر دارد، باید پیش از رزرو قابل مشاهده باشد." /><div className={styles.faqList}>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></div>
        </section>

        <section className={`${styles.section} ${styles.consultSection}`}>
          <div className={`${styles.container} ${styles.consultCard}`}>{preview ? <div><span>هنوز بین چند گزینه مرددی؟</span><h2>با یک گفت‌وگوی کوتاه، مسیر مناسب را پیدا کن.</h2><p>مقصد، بودجه و زمان سفرت را بگو تا انتخاب‌ها محدود و قابل‌مقایسه شوند.</p></div> : <div><h2>مشاورهٔ سفر</h2></div>}<TrackedLink className={styles.primaryAction} event="support_cta_clicked" href="/contact" variant={variant}>گفت‌وگو با کارشناس سفر <span aria-hidden="true">←</span></TrackedLink></div>
        </section>
      </div>

      <footer className={styles.footer}><div className={`${styles.container} ${styles.footerGrid}`}><div className={styles.footerBrand}><Image alt="قسطی روو" src={logo} />{preview ? <p>سفرهای دنیا، با انتخاب آگاهانه و پرداخت شفاف.</p> : null}</div><div><strong>کشف سفر</strong><Link href="/tours">تورهای خارجی</Link><Link href="/destinations">مقصدها</Link><Link href="/hotels">هتل‌ها</Link></div><div><strong>قسطی روو</strong><Link href="/installments">خرید اقساطی</Link><Link href="/guide">راهنمای سفر</Link><Link href="/faq">سؤال‌های متداول</Link></div><div><strong>پشتیبانی</strong><Link href="/contact">تماس با ما</Link><Link href="/terms">شرایط استفاده</Link><Link href="/privacy">حریم خصوصی</Link></div></div><div className={`${styles.container} ${styles.footerBottom}`}><span>{preview ? "نسخهٔ مفهومی برای ارزیابی طراحی" : "© قسطی روو؛ انتخاب آگاهانه و پرداخت شفاف"}</span>{preview ? <Link href="/concept">مقایسهٔ دو نسخه</Link> : <Link href="/contact">پشتیبانی سفر</Link>}</div></footer>
    </div>
  );
}
