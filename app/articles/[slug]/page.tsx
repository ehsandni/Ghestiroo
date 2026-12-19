import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MagazineBody } from "@/components/magazine-body";
import { publishedArticle } from "@/lib/magazine";
import { detailMetadata } from "@/lib/seo";
import styles from "@/components/travel-directory.module.css";
import articleStyles from "./article.module.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await publishedArticle((await params).slug);
  if (!item) notFound();
  const metadata = detailMetadata(`/articles/${encodeURIComponent(item.slug)}`, item.metaTitle || item.title, item.metaDescription || item.summary);
  return { ...metadata, openGraph: { ...metadata.openGraph, type: "article", authors: item.author ? [item.author] : undefined, modifiedTime: item.updatedAt || undefined } };
}

export default async function ArticlePage({ params }: Props) {
  const item = await publishedArticle((await params).slug);
  if (!item) notFound();
  return (
    <article className={styles.page} dir="rtl">
      <header className={styles.hero}><div className={styles.container}>
        <Link className={styles.eyebrow} href="/articles">مجلهٔ سفر قسطی‌رو</Link>
        <h1>{item.title}</h1>
        {item.summary && <p>{item.summary}</p>}
        {item.author && <span>{item.author}</span>}
      </div></header>
      <div className={articleStyles.body}>
        <MagazineBody body={item.body} />
        {item.links.length > 0 && <nav aria-label="مطالب مرتبط"><h2>مطالب مرتبط</h2><ul>
          {item.links.map((link, index) => <li key={index}><Link href={link.href}>{link.label}</Link></li>)}
        </ul></nav>}
      </div>
    </article>
  );
}
