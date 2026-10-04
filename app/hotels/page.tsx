import type { Metadata } from "next";
import Link from "next/link";
import { PurchaseButton } from "@/app/account/purchase-button";
import { hotelSamples } from "@/lib/travel-content";
import styles from "@/components/travel-directory.module.css";

export const metadata: Metadata = { title: "هتل‌ها" };

export default function HotelsPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.container}>
          <span className={styles.eyebrow}>اقامت در مقصد</span>
          <h1>هتل مناسب را با معیارهای واقعی مقایسه کن</h1>
          <p>مقصد، ستاره، امتیاز مهمان و نوع اقامت را کنار هم ببین؛ سپس هتل را داخل پکیج سفر یا به‌صورت مستقل انتخاب کن.</p>
          <form className={styles.searchBar} action="/hotels">
            <label><span>نام یا مقصد</span><input name="query" placeholder="مثلاً استانبول" /></label>
            <label><span>تاریخ ورود</span><input name="checkin" placeholder="انتخاب تاریخ" /></label>
            <label><span>مسافران</span><select name="guests" defaultValue="2"><option value="2">۲ بزرگسال</option><option value="3">۲ بزرگسال، ۱ کودک</option></select></label>
            <button className={styles.primary} type="submit">جست‌وجوی هتل</button>
          </form>
        </div>
      </section>
      <section className={`${styles.section} ${styles.container}`}>
        <div className={styles.sectionHead}><div><span className={styles.sectionTag}>فهرست اقامت‌ها</span><h2>هتل‌های پیشنهادی</h2><p>داده‌ها در این نسخه نمایشی‌اند و برای نمایش ساختار تجربهٔ کاربری آماده شده‌اند.</p></div></div>
        <div className={styles.filters}><button className={styles.active} type="button">همه مقصدها</button><button type="button">ترکیه</button><button type="button">تایلند</button><button type="button">امارات</button><button type="button">۵ ستاره</button></div>
        <div className={styles.grid}>
          {hotelSamples.map((hotel) => <article className={styles.card} key={hotel.name}><div className={styles.visual}><span>{hotel.city}، {hotel.country}</span></div><div className={styles.content}><h2 dir="ltr">{hotel.name}</h2><p>{hotel.feature}</p><ul className={styles.meta}><li>{hotel.stars} ستاره</li><li>امتیاز {hotel.rating}</li></ul><div className={styles.price}><div><span>قیمت نمونه اقامت</span><strong>{hotel.price}</strong></div><Link className={styles.link} href="/contact">بررسی ظرفیت ←</Link></div><PurchaseButton /></div></article>)}
        </div>
      </section>
    </div>
  );
}
