"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import styles from "./country-tours.module.css";
import { usePhoneLayout } from "@/components/use-phone-layout";

export type CountryTourDate = { label: string; carrier: string; duration: string; price: React.ReactNode; href: string };

export function ShareCountryTours() {
  const [message, setMessage] = useState("");
  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage("پیوند کپی شد");
    } catch {
      setMessage("کپی پیوند انجام نشد");
    }
  }
  return <div className={styles.share}><button type="button" onClick={share}>کپی پیوند</button><span role="status">{message}</span></div>;
}

function PeriodDay({label, value}: {label: string; value: string}) {
  const match = /^(.+) ([۰-۹]{4})$/.exec(value);
  return <span><small>{label}</small>{match?.[1] || value}{match && <small>{match[2]}</small>}</span>;
}

export function CountryTourDates({ title, dates, href, summary, logo }: { logo?: string; title: string; href: string; summary: string; dates: CountryTourDate[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const phone = usePhoneLayout();
  if (phone) return <details className={styles.phoneDates}>
    <summary aria-label={`بازه‌های سفر ${title}`}>
      <span>مشاهدهٔ بازه‌های سفر</span><span>بستن بازه‌های سفر</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    <section aria-label={`بازه‌های برگزاری ${title}`}>
      {!dates.length ? <div className={styles.periodNote}><p>برای تاریخ دقیق این تور با کارشناس سفر هماهنگ کنید.</p>
        <Link href={href} prefetch={false}>مشاهدهٔ جزئیات تور ←</Link></div> : <>
        <h3>بازه‌های برگزاری</h3>
        {dates.map(date => {
          const [outbound,inbound] = date.label.split(" تا ");
          return <Link key={date.href} href={date.href} prefetch={false} className={styles.phonePeriod}>
            <header>
              {logo && date.carrier ? <img src={logo} width="46" height="46" alt={date.carrier} title={date.carrier} loading="lazy"/> : <span>{date.carrier}</span>}
              <small><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></svg>{date.duration}</small>
            </header>
            <div><PeriodDay label="رفت" value={outbound}/>{inbound && <><i aria-hidden="true">←</i><PeriodDay label="برگشت" value={inbound}/></>}</div>
            <strong><bdi>{date.price}</bdi></strong>
            <footer>مشاهدهٔ تور و هتل‌ها <span aria-hidden="true">←</span></footer>
          </Link>;
        })}
      </>}
    </section>
  </details>;
  return <>
    <button type="button" aria-haspopup="dialog" aria-label={`بازه‌های سفر ${title}`} className={styles.dateButton} onClick={() => dialog.current?.showModal()}>
      {dates.length ? `${dates.length.toLocaleString("fa-IR")} بازهٔ سفر` : "بازهٔ پیشنهادی سفر"} <span aria-hidden="true">⌄</span>
    </button>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={id} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current?.close();
    }}>
      <header><h2 id={id}>تاریخ‌های حرکت {title}</h2>
        <button type="button" aria-label="بستن تاریخ‌های حرکت" onClick={() => dialog.current?.close()}>×</button>
      </header>
      {!dates.length && <div className={styles.periodNote}>{summary && <p>{summary}</p>}<p>تاریخ دقیق رفت‌وبرگشت این تور با استعلام مشخص می‌شود.</p><Link href={href}>مشاهدهٔ جزئیات تور ←</Link></div>}
      <ul>{dates.map(date => <li key={date.href}>
        <Link href={date.href} className={styles.dateRow} onClick={() => dialog.current?.close()}>
          <strong>{date.label}</strong><span>{date.duration}</span><span>{date.carrier}</span><span className={styles.price}>{date.price}</span>
        </Link>
      </li>)}</ul>
    </dialog>
  </>;
}
