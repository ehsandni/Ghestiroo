import { publicPageMetadata } from "@/lib/seo";
import { connection } from "next/server";
import { readEditorial } from "@/lib/editorial";
import Link from "next/link";
import { FaqBrowser } from "./faq-browser";
import { FaqIcon } from "./faq-icon";
import styles from "./faq.module.css";

export const metadata = publicPageMetadata("faq");

export default async function FaqPage() {
  await connection();
  const items = await readEditorial("faq");
  return (
    <div className={styles.page} id="faq-top">
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/home">خانه</Link><span aria-hidden="true">/</span><span aria-current="page">پرسش‌های متداول</span>
        </nav>
        <header className={styles.hero}>
          <span className={styles.eyebrow}><FaqIcon name="chat" />پرسش‌های متداول</span>
          <h1><span className={styles.desktopTitle}>سؤال شما، <span>یک قدم تا سفر.</span></span><span className={styles.phoneTitle}>چطور می‌توانیم کمک کنیم؟</span></h1>
          <svg className={styles.flight} viewBox="0 0 110 86" fill="none" aria-hidden="true">
            <path d="M1 71C60 94 82 44 51 46S37 91 89 26" stroke="#bfd3eb" strokeWidth="1.6" strokeDasharray="4 4"/>
            <path d="M88 17 102 5Q111 1 106 11L94 24 96 45 90 49 84 31 73 39 72 46 68 48 65 39 56 36 58 32 66 31 74 23 54 16 59 12Z" fill="white"/>
            <circle cx="7" cy="73" r="5" fill="var(--pink)"/>
          </svg>
          <p>از انتخاب مقصد تا شناخت شرایط پرداخت؛<br className={styles.mobileBreak} /> پاسخ‌ها را ساده و روشن پیدا کنید.</p>
        </header>
        <FaqBrowser items={items} />
        <section className={styles.support} aria-labelledby="faq-support-title">
          <span className={styles.supportIcon}><FaqIcon name="chat" /></span>
          <div className={styles.supportCopy}>
            <span>هنوز سؤالی دارید؟</span>
            <h2 id="faq-support-title">بیایید دربارهٔ سفر شما صحبت کنیم.</h2>
            <p>مقصد، تاریخ و تعداد هم‌سفرها را آماده کنید تا گفت‌وگو دقیق‌تر باشد.</p>
          </div>
          <Link href="/contact" className={styles.primaryLink}>ارتباط با ما<FaqIcon name="arrow" /></Link>
        </section>
        <div className={styles.endNote}>
          <span>برای انتخاب آگاهانهٔ سفر، همراه شما هستیم.</span>
          <a href="#faq-top">بازگشت به بالا<FaqIcon name="up" /></a>
        </div>
      </div>
    </div>
  );
}
