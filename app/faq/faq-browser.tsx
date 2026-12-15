"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { matchesFaq, publishedFaq } from "./faq-content";
import type { EditorialItem } from "@/lib/editorial";
import { FaqIcon } from "./faq-icon";
import styles from "./faq.module.css";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
const number = new Intl.NumberFormat("fa-IR");

export function FaqBrowser({ items = [] }: { items?: EditorialItem[] }) {
  const faqCategories = publishedFaq(items);
  const total = faqCategories.reduce((count, category) => count + category.questions.length, 0);
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("all");
  const searchInput = useRef<HTMLInputElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const matches = faqCategories.map((category) => ({
    ...category,
    questions: category.questions.filter((question) => matchesFaq(question, query))
  }));
  const groups = matches.filter((category) => (selected === "all" || selected === category.id) && category.questions.length > 0);
  const count = groups.reduce((sum, group) => sum + group.questions.length, 0);
  const matchCount = matches.reduce((sum, group) => sum + group.questions.length, 0);
  const activeTitle = faqCategories.find((category) => category.id === selected)?.title ?? "همهٔ پرسش‌ها";
  const filtered = Boolean(query.trim()) || selected !== "all";

  function search(value: string) {
    setQuery(value);
    setSelected("all");
  }

  function reset() {
    search("");
    searchInput.current?.focus();
  }

  function selectTopic(id: string) {
    setSelected(id);
    requestAnimationFrame(() => resultsHeading.current?.scrollIntoView({ block: "start" }));
  }

  return (
    <>
      <div className={styles.searchArea}>
        <form role="search" aria-label="جست‌وجوی پرسش‌های متداول" onSubmit={(event) => {
          event.preventDefault();
          resultsHeading.current?.focus();
          resultsHeading.current?.scrollIntoView({ block: "start" });
        }}>
          <label className={styles.visuallyHidden} htmlFor="faq-search">جست‌وجو در پرسش‌ها و پاسخ‌ها</label>
          <div className={styles.searchField}>
            <FaqIcon name="search" />
            <input
              id="faq-search" ref={searchInput} type="search" value={query} disabled={!ready}
              placeholder="دنبال چه پاسخی می‌گردید؟" maxLength={160} autoComplete="off"
              aria-describedby="faq-search-hint" aria-controls="faq-results"
              onChange={(event) => search(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); reset(); } }}
            />
            {query && <button type="button" className={styles.clearButton} onClick={reset} aria-label="پاک کردن جست‌وجو"><FaqIcon name="close" /></button>}
            <button className={styles.searchButton} type="submit" disabled={!ready}>جست‌وجو</button>
          </div>
          <p className={styles.visuallyHidden} id="faq-search-hint">جست‌وجو در متن تمام پرسش‌ها و پاسخ‌ها انجام می‌شود. نتیجه‌ها با نوشتن شما به‌روز می‌شوند.</p>
        </form>
        <div className={styles.suggestions}>
          <span>برای شروع:</span>
          {["پیش‌پرداخت", "مدارک سفر", "لغو سفر"].map((label) => (
            <button key={label} type="button" disabled={!ready} onClick={() => { search(label); searchInput.current?.focus(); }}>{label}<FaqIcon name="arrow" /></button>
          ))}
        </div>
        <noscript><p className={styles.noScript}>همهٔ پاسخ‌ها در ادامه قابل مطالعه‌اند. برای جست‌وجو و فیلتر موضوع‌ها، جاوااسکریپت مرورگر را فعال کنید.</p></noscript>
      </div>

      <div className={styles.readingLayout}>
        <aside className={styles.sidebar} aria-label="موضوع‌ها و راهنمای بیشتر">
          <div className={styles.sidebarInner}>
            <h2 className={styles.topicTitle}>پاسخ شما در کدام موضوع است؟</h2>
            <div className={styles.categories} role="group" aria-label="فیلتر موضوع پرسش‌ها">
              <button type="button" disabled={!ready} aria-pressed={selected === "all"} aria-controls="faq-results" onClick={() => selectTopic("all")}>
                <FaqIcon name="grid" /><span>همهٔ پرسش‌ها</span><small>{number.format(query.trim() ? matchCount : total)}</small>
              </button>
              {matches.map((category) => (
                <button key={category.id} type="button" disabled={!ready} aria-pressed={selected === category.id} aria-controls="faq-results" onClick={() => selectTopic(category.id)}>
                  <FaqIcon name={category.icon} /><span>{category.title}</span><small>{number.format(category.questions.length)}</small>
                </button>
              ))}
            </div>
            <div className={styles.guideCard}>
              <FaqIcon name="book" />
              <h3>اولین قدم‌های یک سفر خوب</h3>
              <p>از مقایسهٔ پیشنهادها تا چک‌لیست پیش از حرکت، در یک راهنمای ساده.</p>
              <Link href="/guide">راهنمای انتخاب سفر<FaqIcon name="arrow" /></Link>
            </div>
            <Link className={styles.sidebarContact} href="/contact">پاسخ را پیدا نکردید؟<span>با ما در ارتباط باشید<FaqIcon name="arrow" /></span></Link>
          </div>
        </aside>

        <section className={styles.results} id="faq-results" aria-labelledby="faq-results-title">
          <div className={styles.resultsHeading}>
            <div>
              <h2 ref={resultsHeading} tabIndex={-1} id="faq-results-title">{query.trim() ? "نتیجهٔ جست‌وجو" : activeTitle}</h2>
              <p role="status" aria-atomic="true">{number.format(count)} پاسخ{query.trim() ? ` برای «${query.trim()}» در ${activeTitle}` : " برای انتخاب آگاهانه‌تر"}</p>
            </div>
            {filtered && <button type="button" onClick={reset} className={styles.resetButton}>نمایش همه<FaqIcon name="refresh" /></button>}
          </div>

          <aside className={styles.notice} aria-label="وضعیت فعلی خدمات">
            <FaqIcon name="info" />
            <p>پیشنهادها و قیمت‌های فعلی سایت نمونه‌اند؛ <strong>رزرو و پرداخت آنلاین هنوز فعال نیست.</strong></p>
          </aside>

          <div key={`${selected}:${query}`}>
            {groups.map((group) => (
              <section className={styles.questionGroup} key={group.id} aria-labelledby={`faq-group-${group.id}`}>
                <div className={styles.groupHeading}>
                  <span className={styles.groupIcon}><FaqIcon name={group.icon} /></span>
                  <div><h3 id={`faq-group-${group.id}`}>{group.title}</h3><p>{group.description}</p></div>
                  <span className={styles.groupCount}>{number.format(group.questions.length)} پرسش</span>
                </div>
                <div className={styles.accordion}>
                  {group.questions.map((item) => (
                    <details id={`faq-${item.id}`} key={item.id} open={Boolean(query.trim()) || item.id === "where-to-start"}>
                      <summary>{item.question}<span className={styles.plus} aria-hidden="true" /></summary>
                      <div className={styles.answer}>
                        {item.answer.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                        {item.link && (item.link.href.startsWith("https://")
                          ? <a className={styles.answerLink} href={item.link.href}>{item.link.label}<FaqIcon name="arrow" /></a>
                          : <Link className={styles.answerLink} href={item.link.href}>{item.link.label}<FaqIcon name="arrow" /></Link>)}
                      </div>
                    </details>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {count === 0 && <div className={styles.empty}>
            <span className={styles.emptyIcon}><FaqIcon name="search" /></span>
            <h3>هنوز پاسخی با این عبارت پیدا نکردیم.</h3>
            <p>عبارت کوتاه‌تری مثل «چک» یا «ویزا» بنویسید، یا همهٔ موضوع‌ها را ببینید.</p>
            <button type="button" onClick={reset}>دیدن همهٔ پرسش‌ها<FaqIcon name="arrow" /></button>
            <Link href="/contact">می‌توانید سؤال خود را با ما مطرح کنید.</Link>
          </div>}

          <p className={styles.contentNote}>شرایط دقیق هر سفر در پیشنهاد همان خدمت مشخص می‌شود. <Link href="/terms">شرایط استفاده از سایت<FaqIcon name="arrow" /></Link></p>
        </section>
      </div>
    </>
  );
}
