import Link from "next/link";
import { HomeSearchWidget } from "@/components/home-search-widget";
import { hotelSamples, travelArticles, travelServices } from "@/lib/travel-content";
import styles from "./ghestiroo-home.module.css";

const destinations = [
  { name: "ترکیه", cities: "استانبول، آنتالیا و کاپادوکیا", className: styles.turkey },
  { name: "تایلند", cities: "پوکت، پاتایا و بانکوک", className: styles.thailand },
  { name: "مالزی", cities: "کوالالامپور و لنکاوی", className: styles.malaysia },
  { name: "اروپا", cities: "اسپانیا، فرانسه و ایتالیا", className: styles.europe },
  { name: "دبی", cities: "خرید، تفریح و ساحل", className: styles.dubai }
];

const packages = [
  {
    title: "آنتالیا؛ ساحل و اقامت",
    place: "ترکیه · آنتالیا",
    hotel: "هتل ۵ ستاره · UALL",
    duration: "۷ شب و ۸ روز",
    total: "۸۹٬۰۰۰٬۰۰۰",
    monthly: "۷٬۹۰۰٬۰۰۰",
    variant: styles.antalya
  },
  {
    title: "استانبول؛ شهر و خرید",
    place: "ترکیه · استانبول",
    hotel: "هتل ۴ ستاره · صبحانه",
    duration: "۵ شب و ۶ روز",
    total: "۵۸٬۸۰۰٬۰۰۰",
    monthly: "۹٬۸۰۰٬۰۰۰",
    variant: styles.istanbul
  },
  {
    title: "پوکت؛ آرامش استوایی",
    place: "تایلند · پوکت",
    hotel: "هتل ۵ ستاره · صبحانه",
    duration: "۷ شب و ۸ روز",
    total: "۱۱۲٬۰۰۰٬۰۰۰",
    monthly: "۱۲٬۴۰۰٬۰۰۰",
    variant: styles.phuket
  }
];

const budgetOptions = ["۵ میلیون", "۱۰ میلیون", "۱۵ میلیون", "۲۰ میلیون+"];

const countryTours = [
  { country: "ترکیه", city: "استانبول", duration: "۵ شب", monthly: "از ماهی ۸٫۹ میلیون", tone: styles.countryBlue },
  { country: "تایلند", city: "پوکت و بانکوک", duration: "۷ شب", monthly: "از ماهی ۱۲٫۴ میلیون", tone: styles.countryGreen },
  { country: "امارات", city: "دبی", duration: "۴ شب", monthly: "از ماهی ۷٫۲ میلیون", tone: styles.countrySand },
  { country: "مالزی", city: "کوالالامپور", duration: "۶ شب", monthly: "از ماهی ۱۰٫۶ میلیون", tone: styles.countryRose }
];

const faqs = [
  ["آیا مبلغ ماهانه جایگزین قیمت کل است؟", "خیر. در هر پیشنهاد، قیمت کل سفر و نمونهٔ پرداخت ماهانه کنار هم نمایش داده می‌شود تا مقایسه شفاف بماند."],
  ["چه زمانی مبلغ نهایی قطعی می‌شود؟", "پس از انتخاب تاریخ، تعداد مسافر و طرح پرداخت، یک برآورد معتبر برای ادامهٔ رزرو ساخته می‌شود."],
  ["آیا همهٔ تورها امکان پرداخت اقساطی دارند؟", "امکان و شرایط پرداخت برای هر پیشنهاد در همان کارت و پیش از ادامهٔ رزرو نمایش داده می‌شود."],
  ["برای سفر به پشتیبانی چگونه دسترسی دارم؟", "از لحظهٔ انتخاب تا پیش از سفر، اطلاعات تماس و وضعیت سفارش در حساب کاربری در دسترس خواهد بود."]
];

export function GhestirooHome() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>سفرهای دنیا، قسطی مال شما</span>
            <h1>سفر رو انتخاب کن، <em>پرداختش</em> رو مدیریت کن.</h1>
            <p>تورهای بین‌المللی را با جزئیات کامل مقایسه کن؛ قیمت کل و مبلغ ماهانه را پیش از انتخاب، روشن و ساده ببین.</p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryAction} href="#offers">دیدن تورهای منتخب <span aria-hidden="true">←</span></Link>
              <Link className={styles.secondaryAction} href="/installments">نحوهٔ خرید اقساطی</Link>
            </div>
            <ul className={styles.heroTrust}>
              <li>پکیج کامل سفر</li>
              <li>قیمت شفاف</li>
              <li>پشتیبانی تا سفر</li>
            </ul>
          </div>

          <div className={styles.heroVisual} aria-label="نمای تصویری سفر و پرداخت منعطف">
            <div className={styles.sun} aria-hidden="true" />
            <div className={styles.planeTrail} aria-hidden="true"><span>✦</span></div>
            <div className={styles.horizon} aria-hidden="true" />
            <div className={styles.infinityMark} aria-hidden="true">∞</div>
            <div className={styles.visualCard}>
              <span>برای سفر مقصد انتخاب کن</span>
              <strong>پرداخت را با ریتم خودت بچین</strong>
              <b>قیمت کل + مبلغ ماهانه</b>
            </div>
          </div>
        </div>
      </section>

      <HomeSearchWidget />

      <section className={`${styles.container} ${styles.trustRail}`} aria-label="مزیت‌های قسطی روو">
        <article><b aria-hidden="true">✓</b><div><strong>پکیج کامل سفر</strong><span>پرواز، هتل و خدمات در یک انتخاب</span></div></article>
        <article><b aria-hidden="true">✓</b><div><strong>هزینهٔ قابل‌فهم</strong><span>قیمت کل و امکان پرداخت ماهانه کنار هم</span></div></article>
        <article><b aria-hidden="true">✓</b><div><strong>همراهی انسانی</strong><span>از انتخاب تا زمان سفر در کنار تو</span></div></article>
      </section>

      <section className={`${styles.container} ${styles.section}`} id="destinations">
        <div className={styles.sectionHead}>
          <div><span className={styles.eyebrow}>کجا می‌خواهی بروی؟</span><h2>مقصدهای محبوب برای شروع یک سفر تازه</h2></div>
          <Link href="/destinations" className={styles.inlineLink}>همهٔ مقصدها ←</Link>
        </div>
        <div className={styles.destinationGrid}>
          {destinations.map((destination) => (
            <Link className={`${styles.destinationCard} ${destination.className}`} href={`/tours?destination=${encodeURIComponent(destination.name)}`} key={destination.name}>
              <span>مشاهدهٔ تورها</span>
              <strong>{destination.name}</strong>
              <small>{destination.cities}</small>
            </Link>
          ))}
        </div>
      </section>

      <section className={`${styles.section} ${styles.offerSection}`} id="offers">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <div><span className={styles.eyebrow}>پکیج‌های منتخب</span><h2>همهٔ چیزهایی که برای انتخاب باید بدانی</h2><p>هر کارت، یک تصویر کامل از سفر، خدمات و شیوهٔ پرداخت را نشان می‌دهد.</p></div>
            <Link href="/tours" className={styles.inlineLink}>مشاهدهٔ همهٔ تورها ←</Link>
          </div>
          <div className={styles.packageGrid}>
            {packages.map((tour) => (
              <article className={styles.packageCard} key={tour.title}>
                <div className={`${styles.packageImage} ${tour.variant}`}><span>پکیج کامل سفر</span></div>
                <div className={styles.packageContent}>
                  <p className={styles.packagePlace}>{tour.place}</p>
                  <h3>{tour.title}</h3>
                  <p className={styles.packageMeta}>{tour.duration} <i>•</i> {tour.hotel}</p>
                  <ul className={styles.inclusions} aria-label="خدمات پکیج">
                    <li>پرواز</li><li>هتل</li><li>ترانسفر</li><li>بیمه</li>
                  </ul>
                  <div className={styles.priceBlock}>
                    <div><span>قیمت کل</span><strong>{tour.total} <small>تومان</small></strong></div>
                    <div className={styles.monthly}><span>از پرداخت ماهانه</span><strong>{tour.monthly} <small>تومان</small></strong></div>
                  </div>
                  <Link className={styles.cardAction} href="/tours">مشاهدهٔ جزئیات <span aria-hidden="true">←</span></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.container} ${styles.section}`}>
        <div className={styles.sectionHead}>
          <div><span className={styles.eyebrow}>تور بر اساس کشور</span><h2>از کشور شروع کن، شهر و زمان را بعداً دقیق‌تر کن</h2><p>این ساختار برای مرور سریع مقصدها و مقایسهٔ گزینه‌های مشابه طراحی شده است.</p></div>
          <Link href="/tours" className={styles.inlineLink}>فهرست کامل تورها ←</Link>
        </div>
        <div className={styles.countryTabs} aria-label="کشورهای پرطرفدار"><Link className={styles.activeCountry} href="/tours">همه</Link><Link href="/tours?destination=ترکیه">ترکیه</Link><Link href="/tours?destination=تایلند">تایلند</Link><Link href="/tours?destination=امارات">امارات</Link><Link href="/tours?destination=مالزی">مالزی</Link></div>
        <div className={styles.countryTourGrid}>
          {countryTours.map((tour) => <Link className={`${styles.countryTourCard} ${tour.tone}`} href={`/tours?destination=${encodeURIComponent(tour.country)}`} key={tour.city}><span>{tour.country}</span><strong>{tour.city}</strong><small>{tour.duration} · {tour.monthly}</small><b>مشاهدهٔ گزینه‌ها ←</b></Link>)}
        </div>
      </section>

      <section className={`${styles.section} ${styles.hotelSection}`}>
        <div className={styles.container}>
          <div className={styles.sectionHead}><div><span className={styles.eyebrow}>اقامت در مقصد</span><h2>هتل‌ها را مستقل یا داخل پکیج ببین</h2><p>ستاره، امتیاز، موقعیت و قیمت نمونه در یک کارت قابل‌اسکن قرار می‌گیرد.</p></div><Link href="/hotels" className={styles.inlineLink}>همهٔ هتل‌ها ←</Link></div>
          <div className={styles.hotelGrid}>{hotelSamples.slice(0, 3).map((hotel) => <article className={styles.hotelCard} key={hotel.name}><div className={styles.hotelVisual}><span>{hotel.city}</span><b>{hotel.stars}★</b></div><div><small>{hotel.country} · امتیاز {hotel.rating}</small><h3 dir="ltr">{hotel.name}</h3><p>{hotel.feature}</p><footer><strong>{hotel.price}</strong><Link href="/hotels">مشاهده هتل ←</Link></footer></div></article>)}</div>
        </div>
      </section>

      <section className={`${styles.container} ${styles.section}`}>
        <div className={styles.sectionHead}><div><span className={styles.eyebrow}>خدمات سفر</span><h2>همهٔ نیازهای سفر در یک مسیر آشنا</h2></div><Link href="/services" className={styles.inlineLink}>همهٔ خدمات ←</Link></div>
        <div className={styles.serviceGrid}>{travelServices.map((service) => <Link href={service.href} key={service.title}><span aria-hidden="true">{service.icon}</span><h3>{service.title}</h3><p>{service.description}</p><b>شروع مسیر ←</b></Link>)}</div>
      </section>

      <section className={`${styles.container} ${styles.budgetSection}`}>
        <div><span className={styles.eyebrow}>انتخاب بر اساس توان پرداخت</span><h2>با ماهی چقدر می‌خواهی سفر کنی؟</h2><p>از بودجهٔ ماهانه شروع کن؛ گزینه‌های هم‌راستا را به تو نشان می‌دهیم.</p></div>
        <div className={styles.budgetOptions}>
          {budgetOptions.map((budget) => <Link href={`/tours?monthlyBudget=${encodeURIComponent(budget)}`} key={budget}>{budget}<small>در ماه</small></Link>)}
        </div>
      </section>

      <section className={`${styles.section} ${styles.calculatorSection}`}>
        <div className={`${styles.container} ${styles.calculatorGrid}`}>
          <div><span className={styles.eyebrow}>نمایش شفاف، قبل از تعهد</span><h2>شرایط پرداخت را با خیال راحت تنظیم کن</h2><p>در مرحلهٔ انتخاب طرح، پیش‌پرداخت، تعداد ماه، مبلغ هر قسط و کل تعهد را هم‌زمان نشان می‌دهیم؛ بدون اصطلاحات پیچیده.</p><Link href="/installments" className={styles.primaryAction}>دیدن محاسبه‌گر اقساط <span aria-hidden="true">←</span></Link></div>
          <aside className={styles.calculatorCard} aria-label="نمونهٔ خلاصه پرداخت">
            <span>نمونهٔ خلاصهٔ پرداخت</span>
            <div><em>قیمت سفر</em><strong>۷۸٬۰۰۰٬۰۰۰ تومان</strong></div>
            <div><em>پیش‌پرداخت</em><strong>۱۴٬۰۰۰٬۰۰۰ تومان</strong></div>
            <div><em>۶ قسط ماهانه</em><strong className={styles.pinkText}>۱۴٬۵۰۶٬۶۶۶ تومان</strong></div>
            <footer><em>کل تعهد قابل‌مشاهده</em><strong>۱۰۱٬۰۴۰٬۰۰۰ تومان</strong></footer>
          </aside>
        </div>
      </section>

      <section className={`${styles.container} ${styles.section}`}>
        <div className={styles.sectionHead}><div><span className={styles.eyebrow}>چرا قسطی روو؟</span><h2>سفر باید هیجان‌انگیز باشد، نه پیچیده</h2></div></div>
        <div className={styles.reasonGrid}>
          <article><b>۱</b><h3>پرداخت شفاف</h3><p>هر عدد در جای درست خود نمایش داده می‌شود؛ قیمت کل، پیش‌پرداخت و ماهانه.</p></article>
          <article><b>۲</b><h3>رزرو مطمئن</h3><p>وضعیت مدارک، پرداخت و رزرو را در مسیر مشخص پیگیری می‌کنی.</p></article>
          <article><b>۳</b><h3>تجربهٔ سفر کامل</h3><p>پرواز، هتل، ترانسفر و خدمات را به‌عنوان یک پکیج می‌بینی.</p></article>
        </div>
      </section>

      <section className={`${styles.section} ${styles.journalSection}`}>
        <div className={styles.container}>
          <div className={styles.sectionHead}><div><span className={styles.eyebrow}>مجله و راهنمای سفر</span><h2>برای انتخاب بهتر، قبل از سفر بخوان</h2></div><Link href="/articles" className={styles.inlineLink}>همهٔ مقاله‌ها ←</Link></div>
          <div className={styles.articleGrid}>{travelArticles.map((article) => <article key={article.title}><span>{article.category}</span><h3>{article.title}</h3><small>{article.readTime} مطالعه</small><Link href={article.href}>مطالعه راهنما ←</Link></article>)}</div>
          <div className={styles.consultation}><div><span>هنوز بین چند گزینه مرددی؟</span><strong>با یک گفت‌وگوی کوتاه، مسیر مناسب را پیدا کن.</strong></div><Link href="/contact">گفت‌وگو با کارشناس سفر</Link></div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.faqSection}`}>
        <div className={`${styles.container} ${styles.faqGrid}`}>
          <div><span className={styles.eyebrow}>سؤال‌های رایج</span><h2>پیش از شروع، جواب‌ها روشن است</h2><p>جزئیات حقوقی و پرداخت در مسیر نهایی رزرو بر اساس پیشنهاد انتخابی نمایش داده می‌شود.</p><Link href="/faq" className={styles.inlineLink}>همهٔ سؤال‌ها ←</Link></div>
          <div className={styles.faqList}>
            {faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
          </div>
        </div>
      </section>
    </div>
  );
}
