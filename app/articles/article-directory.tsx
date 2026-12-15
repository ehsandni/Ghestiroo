"use client";

import m from "./magazine.module.css";
import { useState } from "react";
import Link from "next/link";
import type { MagazineEntry } from "@/lib/magazine";
import { catalogImage } from "@/lib/catalog-image";
import { usePhoneLayout } from "@/components/use-phone-layout";
import styles from "@/components/travel-directory.module.css";

const clean = (input: string) => input.toLowerCase().replace(/ك/g, "ک").replace(/[يى]/g, "ی").replace(/[\s\u200c]/g, "");
const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "Asia/Tehran" });

export function ArticleDirectory({ articles }: { articles: MagazineEntry[] }) {
  const [query, setQuery] = useState("");
  const phone = usePhoneLayout();
  const term = phone ? clean(query) : "";
  const matches = term ? articles.filter(article => clean(article.title + " " + article.summary).includes(term)) : articles;
  if (phone) return <section className={m.magazine}>
    <label className={m.search}>
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="جست‌وجو در مجله" placeholder="جست‌وجوی مقصد یا موضوع در مجله" />
    </label>
    <div role="status">{term && <h2>{matches.length.toLocaleString("fa-IR")} مقاله برای «{query}»</h2>}</div>
    {!matches.length && <div className={m.empty}>{term ? <>مقاله‌ای پیدا نشد.<button type="button" onClick={()=>setQuery("")}>نمایش همهٔ مقاله‌ها</button></> : "هنوز مقاله‌ای منتشر نشده است."}</div>}
    {matches.map((article,index) => <article key={article.slug} className={m.story}>
      {!term && index===0 && <div className={m.cover} style={article.image ? { backgroundImage: "url(" + catalogImage(article.image, 960) + ")" } : undefined}><span>تازه‌ترین مقاله</span></div>}
      <div className={m.copy}>
        {Number.isFinite(Date.parse(article.updatedAt)) && <time dateTime={article.updatedAt}>{date.format(new Date(article.updatedAt))}</time>}
        <h2><Link href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h2>
        <p>{article.summary}</p>
        <strong aria-hidden="true">خواندن مقاله <span>←</span></strong>
      </div>
    </article>)}
    {!term && <nav aria-label="راهنماهای سفر" className={m.guides}>
      <h2>راهنماهای سفر</h2>
      <Link href="/destinations">آشنایی با مقصدها</Link>
      <Link href="/guide">راهنمای انتخاب تور</Link>
      <Link href="/installments">راهنمای خرید اقساطی</Link>
    </nav>}
  </section>;
  if (!articles.length) return <section className={`phone-only ${styles.section} ${styles.container}`}>
    <p>هنوز مقاله‌ای منتشر نشده است.</p>
    <Link href="/guide" className={styles.primary}>راهنمای انتخاب و رزرو سفر</Link>
  </section>;
  return <section className={`${styles.section} ${styles.container}`}>
    <div className={styles.sectionHead}><h2>مقالات تازه</h2></div>
    <div className={styles.grid}>{matches.map(article =>
      <article className={styles.card} key={article.slug}><div className={styles.content}>
        <h3><Link href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h3>
        <p>{article.summary}</p>
      </div></article>)}</div>
  </section>;
}
