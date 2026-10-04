import type { Metadata } from "next";
import Link from "next/link";
import { PurchaseButton } from "@/app/account/purchase-button";
import { flightSamples } from "@/lib/travel-content";
import styles from "@/components/travel-directory.module.css";

export const metadata: Metadata = { title: "پروازهای بین‌المللی" };

export default function FlightsPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}><div className={styles.container}><span className={styles.eyebrow}>انتخاب مسیر پرواز</span><h1>زمان، بار مجاز و قیمت را قبل از رزرو ببین</h1><p>پرواز را مستقل جست‌وجو کن یا آن را در کنار هتل و خدمات، به یک پکیج کامل سفر تبدیل کن.</p><form className={styles.searchBar} action="/flights"><label><span>مبدأ</span><input name="from" defaultValue="تهران" /></label><label><span>مقصد</span><input name="to" placeholder="شهر مقصد" /></label><label><span>تاریخ رفت</span><input name="date" placeholder="انتخاب تاریخ" /></label><button className={styles.primary} type="submit">جست‌وجوی پرواز</button></form></div></section>
      <section className={`${styles.section} ${styles.container}`}><div className={styles.sectionHead}><div><span className={styles.sectionTag}>مسیرهای منتخب</span><h2>نمونهٔ ساختار نتیجهٔ پرواز</h2><p>در نسخهٔ متصل به تأمین‌کننده، ساعت دقیق، ایرلاین، قوانین بار و ظرفیت زنده در همین ساختار نمایش داده می‌شود.</p></div></div><div className={styles.grid}>{flightSamples.map((flight) => <article className={styles.card} key={flight.code}><div className={styles.visual}><span dir="ltr">{flight.code}</span></div><div className={styles.content}><h2>{flight.from} به {flight.to}</h2><p>{flight.duration}</p><ul className={styles.meta}><li>{flight.baggage} بار مجاز</li><li>رفت‌وبرگشت</li></ul><div className={styles.price}><div><span>قیمت نمونه</span><strong>{flight.price}</strong></div><Link className={styles.link} href="/contact">استعلام مسیر ←</Link></div><PurchaseButton /></div></article>)}</div></section>
    </div>
  );
}
