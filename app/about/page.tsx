import { publicPageMetadata } from "@/lib/seo";
import { connection } from "next/server";
import { readEditorial } from "@/lib/editorial";
import { Fragment } from "react";
import Link from "next/link";
import styles from "./about.module.css";

export const metadata = publicPageMetadata("about");

export default async function AboutPage() {
  await connection();
  const items = await readEditorial("about");
  return (
    <div className={styles.page}>
      <article className={styles.content} aria-labelledby="about-title">
        <h1 id="about-title">دربارهٔ قسطی رو</h1>

        {items.length ? items.map(item => <Fragment key={item.id}>
          <h2>{item.title}</h2>
          {item.summary && <p>{item.summary}</p>}
          {item.body.split(/\r?\n/).filter(Boolean).map((text, index) => <p key={index}>{text}</p>)}
        </Fragment>) : <>
        <p>
          قسطی رو با هدف ساده‌تر کردن انتخاب سفر و برنامه‌ریزی هزینه‌های آن شکل گرفته است.
          در این سایت می‌توانید اطلاعات سفرهای داخلی و خارجی را بررسی کنید و گزینه‌ای متناسب با زمان، سلیقه و بودجهٔ خود پیدا کنید.
        </p>

        <p>
          اطلاعات تورها، پروازها، هتل‌ها و خدمات تکمیلی سفر در بخش‌های مختلف سایت در دسترس است.
          هدف ما این است که پیش از تصمیم‌گیری، شناخت روشنی از مقصد، مدت سفر، اقامت و خدمات هر پکیج داشته باشید.
        </p>

        <p>
          پرداخت اقساطی نیز بخشی از برنامه‌ریزی سفر در قسطی رو است.
          قیمت کل، پیش‌پرداخت، تعداد اقساط و مجموع مبلغ قابل پرداخت باید پیش از انتخاب مشخص باشند.
          قیمت‌ها و پیشنهادهای فعلی سایت نمونه‌اند و شرایط نهایی هر سفر نیاز به استعلام و تأیید دارد.
        </p>

        </>}
        <h2>برای انتخاب سفر از کجا شروع کنید؟</h2>
        <ul>
          <li>از بخش پیشنهاد هوشمند برای یافتن تورهای نزدیک به سلیقه و بودجهٔ خود استفاده کنید.</li>
          <li>راهنمای سفر و پرسش‌های متداول را برای آشنایی با مدارک و مراحل انتخاب بخوانید.</li>
          <li>شرایط خرید اقساطی و محاسبه‌گر را برای بررسی ساختار پرداخت ببینید.</li>
        </ul>

        <p>
          برای پرسش دربارهٔ جزئیات سفر و شرایط پرداخت، از طریق صفحهٔ <Link href="/contact">تماس با ما</Link> با قسطی رو در ارتباط باشید.
          شمارهٔ تماس، ساعات کاری و نشانی دفتر در همان صفحه درج شده است.
        </p>
        <nav className={`phone-only ${styles.mobileLinks}`} aria-label="راهنمای شروع سفر">
          <Link href="/guide">راهنمای سفر</Link>
          <Link href="/installments">خرید اقساطی</Link>
          <Link href="/faq">پرسش‌ها</Link>
        </nav>
      </article>
    </div>
  );
}
