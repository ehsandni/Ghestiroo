import { publicPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { travelArticles } from "@/lib/travel-content";
import { publishedArticles } from "@/lib/magazine";
import styles from "@/components/travel-directory.module.css";

export const metadata = publicPageMetadata("articles");

export const dynamic = "force-dynamic";

export default async function ArticlesPage() {
  const articles = await publishedArticles();
  return (
    <div className={styles.page}>
      <section className={styles.hero}><div className={styles.container}><span className={styles.eyebrow}>راهنما، تصمیم و الهام</span><h1>مجلهٔ سفر قسطی روو</h1><p>محتوای کاربردی برای انتخاب بهتر پکیج، آماده‌سازی مدارک و مدیریت هزینهٔ سفر.</p></div></section>
      {articles.length > 0 && <section className={`${styles.section} ${styles.container}`}>
        <div className={styles.sectionHead}><h2>مقالات تازه</h2></div>
        <div className={styles.grid}>{articles.map(article =>
          <article className={styles.card} key={article.slug}><div className={styles.content}>
            <h3><Link href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h3>
            <p>{article.summary}</p>
          </div></article>)}</div>
      </section>}
      <section className={`${styles.section} ${styles.container}`}><div className={styles.sectionHead}><div><span className={styles.sectionTag}>تازه‌ترین راهنماها</span><h2>قبل از انتخاب، آگاهانه بخوان</h2></div></div><div className={styles.grid}>{travelArticles.map((article) => <article className={styles.card} key={article.title}><div className={styles.visual}><span>{article.category}</span></div><div className={styles.content}><h2>{article.title}</h2><p>{article.readTime} مطالعه · راهنمای کوتاه و کاربردی</p><div className={styles.price}><span>راهنمای سفر</span><Link className={styles.link} href={article.href}>مطالعه مقاله ←</Link></div></div></article>)}</div></section>
    </div>
  );
}
