import type { Metadata } from "next";
import { PublishedCatalog } from "@/components/published-catalog";
import { PurchaseButton } from "@/app/account/purchase-button";
import styles from "@/components/travel-directory.module.css";

export const metadata: Metadata = { title: "هتل‌ها" };

export const dynamic = "force-dynamic";

export default async function HotelsPage({ searchParams }: { searchParams: Promise<{ query?: string }> }) {
  const { query } = await searchParams;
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
        <div className={styles.sectionHead}><div><span className={styles.sectionTag}>فهرست اقامت‌ها</span><h2>هتل‌های پیشنهادی</h2><p>مشخصات و اطلاعات منتشرشده توسط مدیریت را مقایسه کنید.</p></div></div>
        <PublishedCatalog kind="hotels" query={query} />
        <PurchaseButton />
      </section>
    </div>
  );
}
