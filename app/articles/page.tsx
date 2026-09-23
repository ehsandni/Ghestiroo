import type { Metadata } from "next";
import Link from "next/link";
import { travelArticles } from "@/lib/travel-content";
import styles from "@/components/travel-directory.module.css";

export const metadata: Metadata = { title: "مجله و راهنمای سفر" };

export default function ArticlesPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}><div className={styles.container}><span className={styles.eyebrow}>راهنما، تصمیم و الهام</span><h1>مجلهٔ سفر قسطی روو</h1><p>محتوای کاربردی برای انتخاب بهتر پکیج، آماده‌سازی مدارک و مدیریت هزینهٔ سفر.</p></div></section>
      <section className={`${styles.section} ${styles.container}`}><div className={styles.sectionHead}><div><span className={styles.sectionTag}>تازه‌ترین راهنماها</span><h2>قبل از انتخاب، آگاهانه بخوان</h2></div></div><div className={styles.grid}>{travelArticles.map((article) => <article className={styles.card} key={article.title}><div className={styles.visual}><span>{article.category}</span></div><div className={styles.content}><h2>{article.title}</h2><p>{article.readTime} مطالعه · راهنمای کوتاه و کاربردی</p><div className={styles.price}><span>راهنمای سفر</span><Link className={styles.link} href={article.href}>مطالعه مقاله ←</Link></div></div></article>)}</div></section>
    </div>
  );
}
