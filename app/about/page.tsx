import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HomeSearchIcon } from "@/components/home-search-icon";
import { installmentDurationLabel } from "@/lib/installment-options";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "درباره ما",
  description: "قسطی روو؛ از کشف مقصد و پیشنهاد سفر متناسب با سلیقه و بودجه، تا مقایسهٔ تور، پرواز، هتل و بررسی شفاف شرایط اقساط."
};

export default function AboutPage() {
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/home">خانه</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">دربارهٔ ما</span>
        </nav>

        <section className={styles.hero} aria-labelledby="about-title">
          <div className={styles.intro}>
            <span className={styles.eyebrow}>دربارهٔ قسطی روو</span>
            <h1 id="about-title">سفرهای دنیا،<br />قسطی مال شما.</h1>
            <p className={styles.lead}>از آرامش ساحل کیش تا قدم‌زدن در استانبول؛<br />هر سفر، با خواسته‌های تو شروع می‌شود.</p>
            <p>قسطی روو جایی برای کنار هم دیدن مقصد، تور، پرواز، هتل و هزینهٔ سفر است؛ تا انتخابت با سلیقه، زمان و بودجه‌ات هماهنگ باشد.</p>
            <Link className={styles.primary} href="/tours">سفر بعدی‌ات را پیدا کن <span aria-hidden="true">←</span></Link>
          </div>
          <div className={styles.collage}>
            <div className={styles.cityImage}>
              <Image src="/concepts/destination-istanbul.webp" alt="چشم‌انداز بسفر و شهر استانبول در غروب" fill sizes="(max-width: 760px) 75vw, 390px" preload />
            </div>
            <div className={styles.seaImage}>
              <Image src="/concepts/destination-phuket.webp" alt="آب‌های فیروزه‌ای و ساحل پوکت" fill sizes="(max-width: 760px) 45vw, 230px" />
            </div>
            <div className={styles.imageNote}><HomeSearchIcon name="international" /><span>مقصدهای متفاوت،<br /><strong>یک انتخاب به سلیقهٔ تو</strong></span></div>
          </div>
        </section>

        <nav className={styles.services} aria-label="کشف خدمات قسطی روو">
          <span>سفر، با همهٔ جزئیاتش</span>
          <div>
            <Link href="/tours"><HomeSearchIcon name="tour" />تور داخلی و خارجی</Link>
            <Link href="/flights"><HomeSearchIcon name="flight" />پرواز</Link>
            <Link href="/hotels"><HomeSearchIcon name="hotel" />هتل</Link>
            <Link href="/services"><HomeSearchIcon name="visa" />خدمات سفر</Link>
            <Link href="/destinations"><HomeSearchIcon name="domestic" />مقصدها</Link>
          </div>
        </nav>

        <section className={styles.approach} aria-labelledby="approach-title">
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>نگاه ما به سفر</span>
            <h2 id="approach-title">انتخابی که به تو می‌آید.</h2>
            <p>برای ما، یک سفر خوب از تصمیمی روشن شروع می‌شود.</p>
          </div>
          <div className={styles.principles}>
            <article>
              <span className={styles.number}>۰۱ / سلیقهٔ تو</span>
              <h3>اول بگو چه سفری می‌خواهی</h3>
              <p>در «پیشنهاد هوشمند»، حال‌وهوای سفر و بودجه‌ات را توصیف کن تا گزینه‌های نزدیک‌تر از میان تورهای موجود در سایت را ببینی.</p>
              <Link href="/home">کشف پیشنهادهای سفر <span aria-hidden="true">←</span></Link>
            </article>
            <article>
              <span className={styles.number}>۰۲ / جزئیات روشن</span>
              <h3>با شناخت بیشتر انتخاب کن</h3>
              <p>مدت سفر، اقامت، خدمات و هزینه‌ها را کنار هم بررسی کن؛ راهنمای سفر و پرسش‌های متداول هم برای همین تصمیم همراهت هستند.</p>
              <Link href="/guide">راهنمای انتخاب سفر <span aria-hidden="true">←</span></Link>
            </article>
            <article>
              <span className={styles.number}>۰۳ / ارتباط مستقیم</span>
              <h3>قبل از تصمیم، گفت‌وگو کنیم</h3>
              <p>برای جزئیات مقصد، مدارک یا شرایط پرداخت با ما تماس بگیر؛ راه‌های ارتباط و نشانی دفتر میرداماد در صفحهٔ تماس در دسترس توست.</p>
              <Link href="/contact">راه‌های ارتباط با ما <span aria-hidden="true">←</span></Link>
            </article>
          </div>
        </section>

        <section className={styles.payment} aria-labelledby="payment-title">
          <div className={styles.paymentIntro}>
            <span className={styles.eyebrow}>قسطی، با حساب‌وکتاب روشن</span>
            <h2 id="payment-title">لذت سفر،<br />با برنامه‌ریزی هزینه‌ها.</h2>
            <p>قیمت کل سفر نقطهٔ شروع است؛ بعد، پیش‌پرداخت، تعداد اقساط و مجموع پرداخت را بررسی می‌کنی.</p>
            <Link href="/installments#installment-calculator">شرایط و محاسبه‌گر اقساط <span aria-hidden="true">←</span></Link>
          </div>
          <div className={styles.paymentDetails}>
            <ol>
              <li><span>۰۱</span><div><strong>قیمت کل سفر</strong><small>تصویر کامل هزینه، پیش از انتخاب</small></div></li>
              <li><span>۰۲</span><div><strong>پیش‌پرداخت و اقساط ماهانه</strong><small>بررسی دوره‌های {installmentDurationLabel} ماهه</small></div></li>
              <li><span>۰۳</span><div><strong>تأیید شرایط هر سفر</strong><small>مبلغ نهایی، مدارک و ضمانت موردنیاز</small></div></li>
            </ol>
            <p>مبلغ‌های فعلی سایت نمونه‌اند؛ قیمت، ظرفیت و شرایط اقساط هر سفر پیش از رزرو باید تأیید شوند.</p>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title">
          <div><span className={styles.eyebrow}>قدم بعدی، با تو</span><h2 id="closing-title">از فکر سفر، به برنامهٔ سفر.</h2><p>مقصد را انتخاب کن یا از یک گفت‌وگو شروع کن؛ قسطی روو برای روشن‌تر شدن مسیر انتخاب کنارت است.</p></div>
          <Link className={styles.primary} href="/contact">دربارهٔ سفرت با ما بگو <span aria-hidden="true">←</span></Link>
        </section>
      </div>
    </div>
  );
}
