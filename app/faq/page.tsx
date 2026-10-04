import type { Metadata } from "next";
import Link from "next/link";
import { FaqBrowser } from "./faq-browser";
import { FaqIcon } from "./faq-icon";
import styles from "./faq.module.css";

export const metadata: Metadata = {
  title: "پرسش‌های متداول",
  description: "پاسخ پرسش‌های شما دربارهٔ انتخاب سفر، رزرو، هزینه و اقساط، مدارک، تغییر برنامه و حساب کاربری قسطی روو."
};

export default function FaqPage() {
  return (
    <div className={styles.page} id="faq-top">
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/home">خانه</Link><span aria-hidden="true">/</span><span aria-current="page">پرسش‌های متداول</span>
        </nav>
        <header className={styles.hero}>
          <span className={styles.eyebrow}><FaqIcon name="chat" />پرسش‌های متداول</span>
          <h1>سؤال شما، <span>یک قدم تا سفر.</span></h1>
          <p>از انتخاب مقصد تا شناخت شرایط پرداخت؛<br className={styles.mobileBreak} /> پاسخ‌ها را ساده و روشن پیدا کنید.</p>
        </header>
        <FaqBrowser />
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
