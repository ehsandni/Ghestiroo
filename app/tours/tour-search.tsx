"use client";

import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { boards, currencies, filtersFrom, persianDate, tourUrl, transports, type Filters } from "./tour-model";
import { SearchButton } from "./tour-interactions";
import styles from "./tour-search.module.css";

type Options = { destinations: string[]; origins: string[]; carriers: string[] };

function SearchIcon({ kind }: { kind: "pin" | "calendar" | "people" | "wallet" | "filter" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "pin" ? <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></>
      : kind === "calendar" ? <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18m-14 5h3m4 0h3" /></>
      : kind === "people" ? <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6m2 11v-3a6 6 0 0 0-2-4" /></>
      : kind === "wallet" ? <><rect x="3" y="5" width="18" height="15" rx="3" /><path d="M3 9h18m0 4h-5v4h5" /></>
      : <><path d="M3 7h18M3 17h18" /><circle cx="9" cy="7" r="2" fill="white" /><circle cx="15" cy="17" r="2" fill="white" /></>}
  </svg>;
}

export function TourSearch({ filters, title, options, today }: { filters: Filters; title: string; options: Options; today: string }) {
  const [date, setDate] = useState(filters.date);
  const [until, setUntil] = useState(filters.until);
  const [currency, setCurrency] = useState(filters.currency);
  const dates = useRef<HTMLDetailsElement>(null);
  const dateTrigger = useRef<HTMLElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (dates.current?.open && event.target instanceof Node && !dates.current.contains(event.target)) dates.current.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  const advancedCount = [filters.origin, filters.stars, filters.board, filters.carrier, filters.transport, filters.duration,
    filters.downBudget, filters.available, filters.priced, filters.direct, filters.featured].filter(Boolean).length;
  const choices = (values: string[], selected: string) => [...new Set([...values, selected].filter(Boolean))];
  const dateLabel = date && until ? `${persianDate(date)} — ${persianDate(until)}` : date ? `از ${persianDate(date)}` : until ? `تا ${persianDate(until)}` : "هر زمان که دوست داری";
  function closeDates() { if (dates.current) dates.current.open = false; dateTrigger.current?.focus(); }

  return <section className={styles.panel} aria-labelledby="tour-search-heading">
    <div className={styles.top}><div><span className={styles.kicker}>جست‌وجوی تور</span><h2 id="tour-search-heading">{title}</h2></div>
      <nav className={styles.scopes} aria-label="نوع تور">{[["all", "همه تورها"], ["international", "تور خارجی"], ["domestic", "تور داخلی"]].map(([type, label]) =>
        <Link key={type} href={tourUrl(filtersFrom({ type }))} aria-current={filters.type === type ? "page" : undefined}>{label}</Link>)}</nav>
    </div>
    <Form action="/tours" scroll={false} onSubmit={() => { if (dates.current) dates.current.open = false; }}>
      <input type="hidden" name="type" value={filters.type} />
      <div className={styles.mainFields}>
        <label className={styles.field}><span className={styles.caption}><SearchIcon kind="pin" />مقصد</span>
          <input name="destination" list="tour-destinations" defaultValue={filters.destination} placeholder="شهر، کشور یا نام تور" maxLength={160} autoComplete="off" />
          <datalist id="tour-destinations">{options.destinations.map(value => <option key={value} value={value} />)}</datalist>
        </label>
        <details className={styles.dateField} ref={dates}
          onBlur={event => { if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
          onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); closeDates(); } }}>
          <summary ref={dateTrigger}><span className={styles.caption}><SearchIcon kind="calendar" />زمان حرکت</span><span className={styles.dateValue}>{dateLabel}<span aria-hidden="true">⌄</span></span></summary>
          <div className={styles.datePanel}>
            <div className={styles.dateInputs}>
              <label>تاریخ حرکت از<input aria-label="تاریخ حرکت از" name="date" type="date" min={today} value={date} onChange={event => { setDate(event.target.value); if (until && until < event.target.value) setUntil(""); }} />{date && <small>{persianDate(date)}</small>}</label>
              <label>تاریخ حرکت تا<input aria-label="تاریخ حرکت تا" name="until" type="date" min={date || today} value={until} onChange={event => setUntil(event.target.value)} />{until && <small>{persianDate(until)}</small>}</label>
            </div>
            <p>این بازه برای تاریخ شروع تور است، نه تاریخ برگشت.</p>
            <div className={styles.dateActions}><button type="button" onClick={() => { setDate(""); setUntil(""); }}>همه زمان‌ها</button><button type="button" onClick={closeDates}>تأیید بازه</button></div>
          </div>
        </details>
        <label className={styles.field}><span className={styles.caption}><SearchIcon kind="people" />تعداد مسافر</span>
          <select aria-label="تعداد مسافر" name="travelers" defaultValue={filters.travelers}>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{(i + 1).toLocaleString("fa-IR")} نفر</option>)}</select>
        </label>
        <div className={styles.field}><label className={styles.caption} htmlFor="tour-budget"><SearchIcon kind="wallet" />سقف قسط ماهانه</label>
          <div className={styles.money}><input id="tour-budget" name="budget" inputMode="numeric" defaultValue={filters.budget || ""} placeholder="بدون محدودیت" maxLength={20} />
            <select name="currency" aria-label="واحد پول بودجه و مرتب‌سازی" value={currency} onChange={event => setCurrency(event.target.value)}><option value="">انتخاب ارز</option>{Object.entries(currencies).filter(([key]) => filters.type === "domestic" ? key === "IRT" : filters.type === "international" ? key !== "IRT" : true).map(([key, value]) => <option value={key} key={key}>{value}</option>)}</select>
          </div>
        </div>
        <SearchButton />
      </div>
      <div className={styles.hints}><span>یک پیش‌پرداخت + ۱۲ قسط ماهانه</span><span>سقف بودجه برای هر نفر در ارز انتخاب‌شده</span></div>
      <details className={styles.advanced} open={advancedCount > 0}><summary><span><SearchIcon kind="filter" />فیلترهای بیشتر{advancedCount > 0 && <b>{advancedCount.toLocaleString("fa-IR")}</b>}</span><span aria-hidden="true">⌄</span></summary>
        <div className={styles.advancedFields}>
          <label>مبدأ<select name="origin" defaultValue={filters.origin}><option value="">همه مبدأها</option>{choices(options.origins, filters.origin).map(value => <option key={value}>{value}</option>)}</select></label>
          <label>درجه هتل<select name="stars" defaultValue={filters.stars}><option value="">همه هتل‌ها</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n.toLocaleString("fa-IR")} ستاره</option>)}</select></label>
          <label>خدمات هتل<select name="board" defaultValue={filters.board}><option value="">همه خدمات</option>{Object.entries(boards).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
          <label>مدت سفر<select name="duration" defaultValue={filters.duration}><option value="">همه مدت‌ها</option><option value="short">تا ۴ روز</option><option value="week">۵ تا ۸ روز</option><option value="long">۹ روز و بیشتر</option></select></label>
          <label>شیوه سفر<select name="transport" defaultValue={filters.transport}><option value="">همه روش‌ها</option>{Object.entries(transports).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
          <label>شرکت حمل‌ونقل<select name="carrier" defaultValue={filters.carrier}><option value="">همه شرکت‌ها</option>{choices(options.carriers, filters.carrier).map(value => <option key={value}>{value}</option>)}</select></label>
          <label>سقف پیش‌پرداخت{currency && ` (${currencies[currency as keyof typeof currencies]})`}<input name="downBudget" inputMode="numeric" defaultValue={filters.downBudget || ""} placeholder="بدون محدودیت" maxLength={20} /></label>
        </div>
        <div className={styles.checks}>
          {[["available", "فقط دارای نوبت قابل درخواست"], ["priced", "فقط تورهای با قیمت مشخص"], ["featured", "پیشنهادهای منتخب"], ["direct", "پرواز مستقیم"]].map(([name, label]) => <label key={name}><input type="checkbox" name={name} value="1" defaultChecked={Boolean(filters[name as "available" | "priced" | "featured" | "direct"])} />{label}</label>)}
        </div>
        <p className={styles.capacityNote}>ظرفیت اعلام‌شده با تعداد مسافران بررسی می‌شود؛ ظرفیت نامشخص و نوبت‌های استعلامی نیازمند تأیید کارشناس‌اند.</p>
      </details>
    </Form>
  </section>;
}
