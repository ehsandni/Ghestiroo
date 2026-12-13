import { publicPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { travelServices } from "@/lib/travel-content";
import { HomeSearchIcon } from "@/components/home-search-icon";
import styles from "@/components/travel-directory.module.css";

export const metadata = publicPageMetadata("services");

const mobileServices = [
  ["tour", "تورهای داخلی و خارجی", "تاریخ حرکت، هتل و برنامهٔ سفر", "/tours"],
  ["flight", "بلیط هواپیما", "مسیر، زمان پرواز و بار مجاز", "/flights"],
  ["hotel", "رزرو هتل", "مقایسهٔ اتاق‌ها و امکانات اقامتگاه", "/hotels"],
  ["bus", "بلیط اتوبوس", "تاریخ سفر، پایانه و انتخاب صندلی", "/buses"],
  ["train", "بلیط قطار", "برنامهٔ حرکت و نوع کوپه", "/trains"],
  ["visa", "ویزای گردشگری", "مدارک، هزینه و زمان بررسی", "/visas"],
  ["international", "ترانسفر و بیمه", "مشاوره و هماهنگی با کارشناس سفر", "/contact"]
] as const;

export default function ServicesPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}><div className={styles.container}><span className={styles.eyebrow}>همهٔ نیازهای سفر در یک مسیر</span><h1>خدمات سفر، از انتخاب تا بازگشت</h1><p>به‌جای پراکندگی بین چند سرویس، وضعیت پرواز، اقامت، مدارک و خدمات تکمیلی را در یک تجربهٔ منسجم دنبال کن.</p></div></section>
      <section className={`desktop-only ${styles.section} ${styles.container}`}><div className={styles.sectionHead}><div><span className={styles.sectionTag}>دسته‌بندی خدمات</span><h2>چه کمکی لازم داری؟</h2><p>هر خدمت یک مسیر روشن، مدارک مشخص و نقطهٔ تماس قابل‌دسترسی دارد.</p></div></div><div className={`${styles.grid} ${styles.gridFour}`}>{travelServices.map((service) => <Link className={styles.serviceCard} href={service.href} key={service.title}><span className={styles.serviceIcon} aria-hidden="true">{service.icon}</span><div><h2>{service.title}</h2><p>{service.description}</p><span className={styles.link}>شروع این مسیر ←</span></div></Link>)}</div></section>
      <nav className={`phone-only ${styles.mobileServices} ${styles.container}`} aria-label="خدمات سفر">
        {mobileServices.map(([icon, title, description, href]) =>
          <Link key={href} href={href} prefetch={false}>
            <HomeSearchIcon name={icon} />
            <span><strong>{title}</strong><small>{description}</small></span>
          </Link>
        )}
      </nav>
      <section className={`${styles.section} ${styles.subtle}`}><div className={styles.container}><div className={styles.callout}><div><h2>نمی‌دانی از کدام خدمت شروع کنی؟</h2><p>نیازت را بگو تا مسیر مناسب سفر و مدارک موردنیاز را مشخص کنیم.</p></div><Link className={styles.primary} href="/contact">گفت‌وگو با کارشناس</Link></div></div></section>
    </div>
  );
}
