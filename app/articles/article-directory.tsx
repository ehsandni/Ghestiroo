"use client";

import { useState } from "react";
import Link from "next/link";
import type { MagazineEntry } from "@/lib/magazine";
import { usePhoneLayout } from "@/components/use-phone-layout";
import styles from "@/components/travel-directory.module.css";

const clean = (input: string) => input.toLowerCase().replace(/ك/g, "ک").replace(/[يى]/g, "ی").replace(/[\s\u200c]/g, "");
const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "Asia/Tehran" });

export function ArticleDirectory({ articles }: { articles: MagazineEntry[] }) {
  const [query, setQuery] = useState("");
  const phone = usePhoneLayout();
  const term = phone ? clean(query) : "";
  const matches = term ? articles.filter(article => clean(article.title + " " + article.summary).includes(term)) : articles;
  if (!articles.length) return <section className={`phone-only ${styles.section} ${styles.container}`}>
    <p>هنوز مقاله‌ای منتشر نشده است.</p>
    <Link href="/guide" className={styles.primary}>راهنمای انتخاب و رزرو سفر</Link>
  </section>;
  return <section className={`${styles.section} ${styles.container}`}>
    {phone && <div className={styles.articleSearch}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" width="21" height="21" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" />
      </svg>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="جست‌وجو در مجله" placeholder="نام مقصد یا موضوع مقاله" />
    </div>}
    <div className={styles.sectionHead}><h2>{term ? "نتیجهٔ جست‌وجو" : "مقالات تازه"}</h2>
      {phone && <span role="status">{matches.length.toLocaleString("fa-IR")} مقاله</span>}
    </div>
    {!matches.length && <div className={styles.articleEmpty}><p>برای این عبارت مقاله‌ای پیدا نشد.</p><button type="button" onClick={() => setQuery("")}>همهٔ مقاله‌ها</button></div>}
    <div className={styles.grid}>{matches.map(article =>
      <article className={styles.card} key={article.slug}><div className={styles.content}>
        {phone && Number.isFinite(Date.parse(article.updatedAt)) && <time dateTime={article.updatedAt}>{date.format(new Date(article.updatedAt))}</time>}
        <h3><Link href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h3>
        <p>{article.summary}</p>
      </div></article>)}</div>
  </section>;
}
