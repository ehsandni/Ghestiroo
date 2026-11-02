import { publicPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { travelServices } from "@/lib/travel-content";
import styles from "@/components/travel-directory.module.css";

export const metadata = publicPageMetadata("services");

export default function ServicesPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}><div className={styles.container}><span className={styles.eyebrow}>همهٔ نیازهای سفر در یک مسیر</span><h1>خدمات سفر، از انتخاب تا بازگشت</h1><p>به‌جای پراکندگی بین چند سرویس، وضعیت پرواز، اقامت، مدارک و خدمات تکمیلی را در یک تجربهٔ منسجم دنبال کن.</p></div></section>
      <section className={`${styles.section} ${styles.container}`}><div className={styles.sectionHead}><div><span className={styles.sectionTag}>دسته‌بندی خدمات</span><h2>چه کمکی لازم داری؟</h2><p>هر خدمت یک مسیر روشن، مدارک مشخص و نقطهٔ تماس قابل‌دسترسی دارد.</p></div></div><div className={`${styles.grid} ${styles.gridFour}`}>{travelServices.map((service) => <Link className={styles.serviceCard} href={service.href} key={service.title}><span className={styles.serviceIcon} aria-hidden="true">{service.icon}</span><div><h2>{service.title}</h2><p>{service.description}</p><span className={styles.link}>شروع این مسیر ←</span></div></Link>)}</div></section>
      <section className={`${styles.section} ${styles.subtle}`}><div className={styles.container}><div className={styles.callout}><div><h2>نمی‌دانی از کدام خدمت شروع کنی؟</h2><p>نیازت را بگو تا مسیر مناسب سفر و مدارک موردنیاز را مشخص کنیم.</p></div><Link className={styles.primary} href="/contact">گفت‌وگو با کارشناس</Link></div></div></section>
    </div>
  );
}
