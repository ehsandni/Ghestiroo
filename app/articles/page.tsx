import m from "./magazine.module.css";
import { detailMetadata } from "@/lib/seo";
import { ArticleDirectory } from "./article-directory";
import { publishedArticles } from "@/lib/magazine";
import styles from "@/components/travel-directory.module.css";

export const metadata = detailMetadata("/articles", "مجله سفر قسطی‌رو", "مقاله‌ها و راهنمای سفر قسطی‌رو");

export const dynamic = "force-dynamic";

export default async function ArticlesPage() {
  const articles = await publishedArticles();
  return (
    <div className={styles.page}>
      <section className={`${styles.hero} ${m.intro}`}><div className={styles.container}><span className={styles.eyebrow}>راهنما، تصمیم و الهام</span><h1><span className="desktop-only">مجلهٔ سفر قسطی رو</span><span className="phone-only">مجلهٔ سفر <b>قسطی‌رو</b></span></h1><p>محتوای کاربردی برای انتخاب بهتر پکیج، آماده‌سازی مدارک و مدیریت هزینهٔ سفر.</p></div></section>
      <ArticleDirectory articles={articles} />
    </div>
  );
}
