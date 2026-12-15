import { publicPageMetadata } from "@/lib/seo";
import { connection } from "next/server";
import { readEditorial } from "@/lib/editorial";
import Image from "next/image";
import Link from "next/link";
import { installmentDurationLabel } from "@/lib/installment-options";
import guideImage from "@/public/concepts/destination-istanbul.png";
import { GuideChecklist } from "./guide-checklist";
import { SectionNavigation } from "@/components/section-navigation";
import { GuideIcon, type GuideIconName } from "./guide-icon";
import styles from "./guide.module.css";

export const metadata = publicPageMetadata("guide");

const sections = [
  { id: "journey", label: "مسیر انتخاب سفر" },
  { id: "compare", label: "مقایسهٔ خدمات" },
  { id: "costs", label: "هزینه و روش پرداخت" },
  { id: "checklist", label: "چک‌لیست آمادگی" },
  { id: "questions", label: "پرسش‌های متداول" },
];

const steps = [
  {
    title: "تصویر سفرتان را روشن کنید",
    description:
      "مقصد، تاریخ رفت‌وبرگشت، تعداد مسافران و مدت سفر را مشخص کنید. سن کودکان، سبک سفر و ترجیح هم‌سفرها را هم در نظر بگیرید. اگر تاریخ منعطفی دارید، گزینه‌های بیشتری را مقایسه کنید.",
    outcome: "مقصد، زمان، مسافران و بودجهٔ مشخص",
    href: "/destinations",
    link: "آشنایی با مقصدها",
  },
  {
    title: "جزئیات پکیج‌ها را کنار هم بگذارید",
    description:
      "دو سفر با مقصد یکسان الزاماً تجربهٔ یکسانی ندارند. پرواز، تعداد شب، نام و موقعیت هتل، نوع اتاق و خدمات همراه را بررسی کنید؛ سپس قیمت پیشنهادهایی با خدمات مشابه را مقایسه کنید.",
    outcome: "چند پیشنهاد قابل‌مقایسه، با خدمات روشن",
    href: "#compare",
    link: "چه چیزهایی را مقایسه کنیم؟",
  },
  {
    title: "هزینهٔ کامل و پرداخت را بررسی کنید",
    description:
      "ابتدا قیمت کل سفر را ببینید، سپس پیش‌پرداخت و اقساط را بررسی کنید. هزینه‌های خارج از پکیج و بودجهٔ روزانهٔ سفر را هم در نظر بگیرید تا برنامهٔ پرداخت با توان مالی شما هماهنگ باشد.",
    outcome: "تصویر روشن از هزینه و تعهد پرداخت",
    href: "#costs",
    link: "شناخت ساختار هزینه",
  },
  {
    title: "پیش از رزرو، تأییدیه و شرایط را دریافت کنید",
    description:
      "برای تاریخ و مسافران انتخابی، قیمت معتبر، ظرفیت و جزئیات خدمات را تأیید کنید. شرایط تغییر و لغو، هزینه‌های احتمالی و برنامهٔ پرداخت باید پیش از هر توافق یا پرداخت روشن باشند.",
    outcome: "جزئیات تأییدشده و شرایط قابل‌بررسی",
    href: "#questions",
    link: "پاسخ به پرسش‌های مهم",
  },
  {
    title: "با یک چک‌لیست برای حرکت آماده شوید",
    description:
      "مدارک، الزامات ورود به مقصد، بلیت و تأییدیهٔ اقامت را مرور کنید. بار مجاز، زمان حضور در فرودگاه، ترانسفر و اطلاعات تماس خدمات سفر را نیز از قبل بررسی کنید.",
    outcome: "مدارک مرتب و برنامهٔ حرکت مشخص",
    href: "#checklist",
    link: "مرور چک‌لیست سفر",
  },
];

const comparisons: {
  icon: GuideIconName;
  title: string;
  description: string;
  items: string[];
}[] = [
  {
    icon: "plane",
    title: "پرواز و مسیر",
    description: "زمان واقعی سفر را در نظر بگیرید.",
    items: [
      "فرودگاه‌ها، ساعت رفت‌وبرگشت و توقف‌ها",
      "بار مجاز، نوع بلیت و شرایط تغییر یا لغو",
    ],
  },
  {
    icon: "bed",
    title: "هتل و اقامت",
    description: "جزئیات اقامت، تجربهٔ شما را می‌سازد.",
    items: [
      "نام و موقعیت هتل، نوع اتاق و تعداد شب",
      "وعده‌های غذایی و زمان ورود و خروج",
    ],
  },
  {
    icon: "shield",
    title: "خدمات همراه",
    description: "شامل‌بودن هر خدمت را جداگانه بررسی کنید.",
    items: [
      "بیمه، پوشش آن و مسیرهای ترانسفر",
      "ویزا، گشت‌ها و خدمات ذکرشده در پکیج",
    ],
  },
  {
    icon: "document",
    title: "شرایط و هزینه‌های جداگانه",
    description: "پیش از تصمیم، ابهام‌ها را برطرف کنید.",
    items: [
      "مهلت تغییر، جریمهٔ لغو و شرایط بازپرداخت",
      "ویزا، عوارض، اضافه‌بار و گشت‌های اختیاری",
    ],
  },
];

const costs = [
  {
    label: "قیمت کل سفر",
    description: "مبلغ پکیج با خدمات مشخص؛ نقطهٔ شروع مقایسه.",
  },
  {
    label: "پیش‌پرداخت",
    description: "مبلغ اولیه و زمان پرداخت آن، پیش از شروع اقساط.",
  },
  {
    label: "مبلغ باقی‌مانده",
    description: "بخشی از هزینه که طبق طرح انتخابی تسویه می‌شود.",
  },
  {
    label: "تعداد پرداخت‌ها",
    description: "تعداد اقساط، تاریخ شروع و سررسید هر پرداخت.",
  },
  {
    label: "مبلغ ماهانه",
    description: "تعهد هر ماه؛ بررسی کنید با بودجهٔ شما متناسب باشد.",
  },
  {
    label: "کل مبلغ قابل پرداخت",
    description: "مجموع پیش‌پرداخت، تمام اقساط و هزینه‌های اعلام‌شده.",
  },
];

const questions = [
  {
    question: "آیا انتخاب یک تور به معنی رزرو قطعی است؟",
    answer:
      "خیر. تاریخ، مسافران، خدمات، قیمت و ظرفیت باید تأیید شوند و تأییدیهٔ رزرو دریافت کنید. پیشنهادهای نسخهٔ فعلی سایت نمونه‌اند و امکان رزرو و پرداخت واقعی هنوز فعال نشده است.",
  },
  {
    question: "چرا قیمت نهایی ممکن است با پیشنهاد اولیه متفاوت باشد؟",
    answer:
      "تاریخ سفر، تعداد و سن مسافران، نوع اتاق، پرواز، خدمات اضافه و طرح پرداخت بر مبلغ نهایی اثر می‌گذارند. قیمت را برای انتخاب مشخص خودتان، همراه با زمان اعتبار آن دریافت کنید.",
  },
  {
    question: "آیا مبلغ ماهانه، تمام هزینهٔ سفر است؟",
    answer:
      "خیر. پیش‌پرداخت، مجموع اقساط و هر هزینهٔ جداگانهٔ اعلام‌شده را با هم بررسی کنید. مبلغ کمترِ هر قسط لزوماً به معنی سفر ارزان‌تر نیست؛ مبنای تصمیم، کل مبلغ قابل پرداخت است.",
  },
  {
    question: "آیا همهٔ خدمات در قیمت پکیج قرار دارند؟",
    answer:
      "فقط خدماتی که صریحاً در همان پیشنهاد ذکر شده‌اند. ویزا، اضافه‌بار، وعده‌های غذایی خارج از برنامه، رفت‌وآمد شهری و گشت‌های اختیاری ممکن است جداگانه محاسبه شوند. شامل‌بودن هر مورد را پیش از تأیید بررسی کنید.",
  },
  {
    question: "مدارک سفر و ضمانت اقساط چه تفاوتی دارند؟",
    answer:
      "مدارک سفر برای ورود به مقصد و استفاده از خدمات‌اند؛ مانند گذرنامه، ویزا در صورت نیاز، بلیت و تأییدیهٔ اقامت. ضمانت اقساط مربوط به توافق پرداخت است. در ساختار فعلی یک فقره چک تضمین پیش‌بینی شده، اما مبلغ و شرایط ارائه و بازگرداندن آن باید پیش از توافق نهایی روشن شوند.",
  },
  {
    question: "چه مدارکی برای مقصد من لازم است؟",
    answer:
      "مدارک به مقصد، تابعیت، مسیر سفر و شرایط مسافران بستگی دارد. اعتبار گذرنامه، الزامات ویزا یا مجوز ورود و مدارک موردنیاز را از مرجع رسمی مرتبط بررسی کنید. برای سفر کودکان یا نیازهای ویژه، هماهنگی‌های لازم را پیش از تأیید سفر انجام دهید.",
  },
  {
    question: "اگر بخواهم سفر را تغییر دهم یا لغو کنم چه می‌شود؟",
    answer:
      "شرایط پرواز، هتل و سایر خدمات می‌تواند متفاوت باشد. پیش از تأیید، مهلت درخواست، هزینهٔ تغییر یا لغو، خدمات غیرقابل‌استرداد و نحوه و زمان بازپرداخت همان پیشنهاد را دریافت کنید. یک شرایط ثابت را به همهٔ سفرها تعمیم ندهید.",
  },
];

const number = (value: number) =>
  value.toLocaleString("fa-IR", { minimumIntegerDigits: 2 });

export default async function GuidePage() {
  await connection();
  const published = await readEditorial("guide");
  const journey = published.length ? published.map(item => ({
    title: item.title, description: item.body || item.summary, outcome: item.body ? item.summary : "", href: "", link: "",
  })) : steps;
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/">خانه</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">راهنمای سفر</span>
        </nav>

        <section className={styles.hero} aria-labelledby="guide-title">
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>راهنمای سفر با قسطی رو</span>
            <h1 id="guide-title">
              <span className={styles.phoneTitle}>از انتخاب مقصد<br />تا روز حرکت</span>
              <span className={styles.fullTitle}>سفر خوب،{" "}
              <br />
              از <span>انتخاب آگاهانه</span>{" "}
              <br />
              شروع می‌شود.</span>
            </h1>
            <p className={styles.lead}>
              از انتخاب مقصد تا آمادگی حرکت، قدم‌به‌قدم همراه این راهنما پیش
              بروید. خدمات را بشناسید، هزینه‌ها را روشن کنید و با خیال جمع‌تری
              تصمیم بگیرید.
            </p>
            <div className={styles.heroActions}>
              <a className={styles.primaryButton} href="#journey">
                از اینجا شروع کنید <GuideIcon name="arrow" />
              </a>
              <a className={styles.secondaryLink} href="#checklist">
                چک‌لیست سفر <GuideIcon name="list" />
              </a>
            </div>
            <ul className={styles.heroMeta} aria-label="محتوای راهنما">
              <li>
                <GuideIcon name="compass" />{journey.length.toLocaleString("fa-IR")} گام روشن
              </li>
              <li>
                <GuideIcon name="wallet" />
                شفافیت هزینه‌ها
              </li>
              <li>
                <GuideIcon name="check" />
                چک‌لیست تعاملی
              </li>
            </ul>
          </div>
          <figure className={styles.heroVisual}>
            <Image quality={95} loading="lazy"
              className={styles.heroImage}
              src={guideImage}
              alt="چشم‌انداز ساحل و معماری استانبول در نور غروب"
              fill
              sizes="(max-width: 640px) calc(100vw - 32px), (max-width: 900px) 42vw, (max-width: 1248px) 46vw, 551px"
              placeholder="blur"
            />
            <span className={styles.imageTag}>
              <GuideIcon name="compass" />
              هر سفر، یک شروع تازه
            </span>
            <figcaption className={styles.imageCaption}>
              <small>با جزئیات روشن، انتخاب بهتری دارید</small>
              <strong>
                اول با اطمینان انتخاب کنید.
                <br />
                بعد، برای تجربه‌های تازه آماده شوید.
              </strong>
            </figcaption>
          </figure>
        </section>

        <div className={styles.introStrip}>
          <div>
            <GuideIcon name="compass" />
            <div>
              <strong>انتخاب متناسب با شما</strong>
              <span>مقصد، زمان و سبک سفر</span>
            </div>
          </div>
          <div>
            <GuideIcon name="wallet" />
            <div>
              <strong>هزینهٔ قابل‌فهم</strong>
              <span>از قیمت کل تا برنامهٔ پرداخت</span>
            </div>
          </div>
          <div>
            <GuideIcon name="document" />
            <div>
              <strong>آمادگی پیش از حرکت</strong>
              <span>مدارک، خدمات و هماهنگی‌ها</span>
            </div>
          </div>
        </div>

        <div className={styles.layout}>
          <aside className={styles.sidebar} aria-label="دسترسی سریع به راهنما">
            <p className={styles.tocTitle}>در این راهنما</p>
            <SectionNavigation className={styles.toc} label="فهرست راهنمای سفر" ordered
              sections={sections.map((section,index) => ({
                id: section.id,
                label: <><span>{number(index + 1)}</span>{section.label}<GuideIcon name="arrow" /></>
              }))} />
            <div className={styles.sidebarNote}>
              <GuideIcon name="help" />
              <h3>اول جزئیات، بعد تصمیم</h3>
              <p>
                هرجا دربارهٔ خدمات یا هزینه ابهام دارید، پیش از تأیید سفر پاسخ
                روشن و مکتوب دریافت کنید.
              </p>
              <Link className={styles.inlineLink} href="/faq">
                سؤالات بیشتر <GuideIcon name="arrow" />
              </Link>
            </div>
          </aside>

          <div className={styles.content}>
            <section
              className={styles.section}
              id="journey"
              aria-labelledby="journey-title"
            >
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrow}>از کجا شروع کنیم؟</span>
                <h2 id="journey-title">{published.length ? "راهنمای گام‌به‌گام سفر" : "مسیر شما، در پنج گام"}</h2>
                <p>
                  هر مرحله، یک تصمیم روشن‌تر؛ از ایدهٔ سفر تا آماده‌شدن برای
                  حرکت.
                </p>
              </header>
              <ol className={styles.journey}>
                {journey.map((step, index) => (
                  <li className={styles.journeyStep} key={published[index]?.id || step.title}>
                    <span className={styles.stepNumber} aria-hidden="true">
                      {number(index + 1)}
                    </span>
                    <div className={styles.stepContent}>
                      <h3>{step.title}</h3>
                      {step.description.split(/\r?\n/).filter(Boolean).map((text, line) => <p key={line}>{text}</p>)}
                      {step.outcome && <div className={styles.stepOutcome}>
                        <div>
                          <small>{published.length ? "در یک نگاه" : "نتیجهٔ این گام"}</small>
                          <strong>{step.outcome}</strong>
                        </div>
                        {step.href && (step.href.startsWith("#") ? (
                          <a className={styles.stepLink} href={step.href}>
                            {step.link}
                            <GuideIcon name="arrow" />
                          </a>
                        ) : (
                          <Link className={styles.stepLink} href={step.href}>
                            {step.link}
                            <GuideIcon name="arrow" />
                          </Link>
                        ))}
                      </div>}
                    </div>
                  </li>
                ))}
              </ol>
              <div className={styles.note}>
                <GuideIcon name="info" />
                <p>
                  پیشنهادها و قیمت‌های نسخهٔ فعلی سایت نمونه‌اند. مشاهدهٔ یک تور
                  به معنی رزرو قطعی نیست؛ قیمت، ظرفیت و شرایط باید پیش از هر
                  تعهد مالی تأیید شوند.
                </p>
              </div>
            </section>

            <section
              className={styles.section}
              id="compare"
              aria-labelledby="compare-title"
            >
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrow}>مقایسهٔ دقیق‌تر</span>
                <h2 id="compare-title">فراتر از مقصد و قیمت را ببینید</h2>
                <p>
                  این چهار بخش را در هر پیشنهاد بررسی کنید. تفاوت‌های کوچک در
                  خدمات، می‌توانند تجربه و هزینهٔ سفر را تغییر دهند.
                </p>
              </header>
              <div className={styles.comparisonGrid}>
                {comparisons.map((item) => (
                  <article className={styles.comparisonCard} key={item.title}>
                    <GuideIcon name={item.icon} />
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <ul>
                      {item.items.map((text) => (
                        <li key={text}>{text}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
              <div className={styles.note}>
                <GuideIcon name="check" />
                <p>
                  وجود یک خدمت در یک پکیج، به معنی وجود آن در همهٔ سفرها نیست.
                  فهرست خدمات شامل و خارج از قیمت را برای همان پیشنهاد دریافت
                  کنید.
                </p>
              </div>
            </section>

            <section
              className={styles.section}
              id="costs"
              aria-labelledby="costs-title"
            >
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrow}>تصویر کامل هزینه</span>
                <h2 id="costs-title">قسط را در کنار قیمت کل ببینید</h2>
                <p>
                  پرداخت اقساطی یک روش پرداخت برای همان سفر است. پیش از انتخاب،
                  این شش مورد را به‌ترتیب بررسی کنید.
                </p>
              </header>
              <div className={styles.costPanel}>
                <h3>یک برنامهٔ پرداخت روشن چه چیزهایی دارد؟</h3>
                <dl className={styles.costRows}>
                  {costs.map((cost, index) => (
                    <div className={styles.costRow} key={cost.label}>
                      <dt>
                        <small aria-hidden="true">{number(index + 1)}</small>
                        {cost.label}
                      </dt>
                      <dd>{cost.description}</dd>
                    </div>
                  ))}
                </dl>
                <div className={styles.costFooter}>
                  <p>
                    دوره‌های معرفی‌شده در ساختار فعلی: {installmentDurationLabel} ماهه. مبلغ‌ها
                    و شرایط نهایی باید برای پکیج انتخابی تأیید شوند.
                  </p>
                  <Link className={styles.inlineLink} href="/installments">
                    بررسی ساختار اقساط <GuideIcon name="arrow" />
                  </Link>
                </div>
              </div>
              <div className={styles.budgetNote}>
                <GuideIcon name="wallet" />
                <div>
                  <h3>برای هزینه‌های بیرون از پکیج هم جا بگذارید</h3>
                  <p>
                    خوراک، رفت‌وآمد شهری، خرید، گشت اختیاری و هزینه‌های احتمالی
                    ویزا یا عوارض را جداگانه برآورد کنید. مشخص کنید قیمت برای هر
                    نفر است یا کل مسافران، واحد مبلغ چیست و تا چه زمانی اعتبار
                    دارد.
                  </p>
                </div>
              </div>
              <div className={styles.note}>
                <GuideIcon name="shield" />
                <p>
                  ضمانت اقساط با مدارک سفر متفاوت است. در ساختار فعلی یک فقره چک
                  تضمین پیش‌بینی شده؛ مبلغ، شرایط ارائه و نحوهٔ بازگرداندن آن
                  باید پیش از توافق نهایی مشخص شوند.
                </p>
              </div>
            </section>

            <section
              className={styles.section}
              id="checklist"
              aria-labelledby="checklist-title"
            >
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrow}>چیزی از قلم نیفتد</span>
                <h2 id="checklist-title">چک‌لیست شخصی آمادگی سفر</h2>
                <p>
                  هر مورد را پس از بررسی علامت بزنید. این فهرست نقطهٔ شروع است؛
                  مدارک و الزامات دقیق به مقصد، تابعیت و شرایط مسافران بستگی
                  دارد.
                </p>
              </header>
              <GuideChecklist />
              <div className={styles.note}>
                <GuideIcon name="info" />
                <p>
                  الزامات ورود و اعتبار مدارک را از مرجع رسمی مرتبط بررسی کنید.
                  برای سفر کودکان، داروهای همراه یا نیازهای ویژه، هماهنگی‌های
                  لازم را پیش از تأیید سفر انجام دهید.
                </p>
              </div>
            </section>

            <section
              className={styles.section}
              id="questions"
              aria-labelledby="questions-title"
            >
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrow}>پاسخ‌های روشن</span>
                <h2 id="questions-title">پرسش‌های مهم، پیش از تصمیم</h2>
                <p>روی هر پرسش بزنید تا پاسخ آن را بخوانید.</p>
              </header>
              <div className={styles.faqList}>
                {questions.map((item) => (
                  <details key={item.question}>
                    <summary>
                      {item.question}
                      <GuideIcon
                        name="chevron"
                        className={styles.summaryIcon}
                      />
                    </summary>
                    <p className={styles.faqAnswer}>{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </div>

        <section className={`desktop-only ${styles.closing}`} aria-labelledby="closing-title">
          <div>
            <span className={styles.closingLabel}>قدم بعدی، انتخاب شماست</span>
            <h2 id="closing-title">حالا با دید روشن‌تری انتخاب کنید.</h2>
            <p>
              مقصد، خدمات و هزینهٔ کامل را کنار هم ببینید؛ جزئیات هر پیشنهاد،
              نقطهٔ شروع تصمیم شماست.
            </p>
          </div>
          <Link className={styles.primaryButton} href="/tours">
            دیدن پیشنهادهای سفر <GuideIcon name="arrow" />
          </Link>
        </section>
      </div>
    </div>
  );
}
