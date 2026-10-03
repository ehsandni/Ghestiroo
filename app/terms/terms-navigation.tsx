"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./terms.module.css";

type NavigationItem = { id: string; title: string };

export function TermsNavigation({ items }: { items: NavigationItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let frame = 0;
    const sections = items.map(({ id }) => document.getElementById(id));
    function updateActiveSection() {
      frame = 0;
      let current = items[0]?.id ?? "";
      for (const section of sections) {
        if (section && section.getBoundingClientRect().top <= 180) current = section.id;
      }
      setActiveId(current);
    }
    function scheduleUpdate() {
      if (!frame) frame = window.requestAnimationFrame(updateActiveSection);
    }
    updateActiveSection();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.cancelAnimationFrame(frame);
    };
  }, [items]);

  function links(mobile = false) {
    return <ol className={styles.tocList}>{items.map(({ id, title }, index) => <li key={id}>
      <a href={`#${id}`} aria-current={activeId === id ? "location" : undefined} onClick={() => {
        if (mobile && mobileMenu.current) mobileMenu.current.open = false;
      }}><span aria-hidden="true">{new Intl.NumberFormat("fa-IR", { minimumIntegerDigits: 2 }).format(index + 1)}</span>{title}</a>
    </li>)}</ol>;
  }

  return <aside className={styles.readingAside} aria-label="ابزارهای مطالعهٔ شرایط">
    <div className={styles.stickyAside}>
      <nav className={styles.desktopToc} aria-label="فهرست شرایط استفاده"><div className={styles.tocHeading}><span>در این صفحه</span><span>۱۲ بخش</span></div>{links()}</nav>
      <details className={styles.mobileToc} ref={mobileMenu}><summary>فهرست شرایط استفاده<span aria-hidden="true">⌄</span></summary><nav aria-label="فهرست شرایط استفاده در موبایل">{links(true)}</nav></details>
      <div className={styles.readingTools}>
        <p>یک نسخه همراه خود داشته باشید.</p>
        <button type="button" onClick={() => window.print()}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM17 11h.01" /></svg>چاپ یا ذخیرهٔ PDF</button>
        <span>از پنجرهٔ چاپ مرورگر</span>
      </div>
    </div>
  </aside>;
}
