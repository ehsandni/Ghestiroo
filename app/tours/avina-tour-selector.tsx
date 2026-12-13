"use client";

import Link from "next/link";
import { useState } from "react";
import { tourPublicationPattern } from "@/lib/avina-tour-application";
import { addDays, avinaOptions, type AvinaTourGroup } from "./avina-tour-model";
import { DatedTourOptions } from "./dated-tour-options";
import { dateValue, monthlyAllowed, persianDate } from "./tour-model";
import styles from "./dated-tour.module.css";

const emptyParty = { double: 0, single: 0, extra: 0, child_bed: 0, child_no_bed: 0, infant: 0 };
const ignoreSelection = () => {};
const monthNames = {
  PERSIAN: ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"],
  GREGORIAN: ["ژانویه", "فوریه", "مارس", "آوریل", "مه", "ژوئن", "ژوئیه", "اوت", "سپتامبر", "اکتبر", "نوامبر", "دسامبر"],
};

export function AvinaTourSelector({ periods, initialDate, initialDeparture, today, applicationsEnabled }: {
  periods: AvinaTourGroup["periods"]; initialDate: string; initialDeparture: string; today: string; applicationsEnabled: boolean;
}) {
  const initial = periods.find(({ period }) => period.id === initialDeparture)
    ?? periods.find(({ period }) => period.start === initialDate || period.monthly && monthlyAllowed(initialDate, period.monthly))
    ?? periods[0];
  const [selected, setSelected] = useState(initial.period.id);
  const [customDay, setCustomDay] = useState(initialDate >= today ? initialDate : "");
  const { source, period } = periods.find(row => row.period.id === selected) ?? initial;
  const start = period.start || (period.monthly && customDay >= today && monthlyAllowed(customDay, period.monthly) ? customDay : "");
  const end = period.end || (start ? addDays(start, period.nights) : "");
  const canApply = applicationsEnabled && source.kind === "tour" && !period.monthly && !period.preview && !period.stopped
    && (period.capacity ?? 0) > 0 && tourPublicationPattern.test(period.publicationId);
  const description = period.preview ? "این نوبت به‌صورت پیش‌نمایش منتشر شده است. نرخ‌ها نمایشی‌اند و رزرو و پرداخت بسته است."
    : period.capacity === 0 ? "ظرفیت این نوبت تکمیل است."
    : period.stopped ? "فروش این نوبت متوقف است."
    : canApply ? "ظرفیت، اتاق و ترکیب مسافران را در مرحلهٔ درخواست خرید بررسی کنید."
    : "رزرو آنلاین این تور در حال حاضر فعال نیست.";

  return <div className={styles.options}>
    <section className={styles.section} aria-labelledby="avina-tour-date">
      <header className={styles.heading}><div><h2 id="avina-tour-date">تاریخ برگزاری را انتخاب کن</h2>
        <p role="status">{description}</p></div></header>
      <div className={styles.dates}>{periods.map(({ period: option }) => <label key={option.id} className={styles.date} data-selected={option.id === selected}>
        <input type="radio" name="avina-departure" checked={option.id === selected} onChange={() => { setSelected(option.id); setCustomDay(""); }} />
        <span className={styles.dateStatus}>{option.preview ? "پیش‌نمایش" : option.capacity === 0 ? "تکمیل ظرفیت" : option.stopped ? "فروش متوقف" : "مشاهده نرخ"}</span>
        <strong>{option.start ? persianDate(option.start) : "دورهٔ شناور"}</strong>
        <span>{option.end ? "تا " + persianDate(option.end) : option.monthly?.months.map(month => monthNames[option.monthly!.calendar][month - 1]).join("، ")}</span>
      </label>)}</div>
      {period.monthly && <div className={styles.filters}><label>تاریخ شروع اقامت
        <input type="date" min={today} value={customDay} onChange={event => setCustomDay(dateValue(event.target.value))} />
      </label><p>{customDay && !start ? "تاریخ شروع را از ماه‌های همین دوره انتخاب کن." : period.nights.toLocaleString("fa-IR") + " شب اقامت"}</p></div>}
      {canApply && <Link href={`/tours/application/${period.publicationId}`}>بررسی اتاق‌ها و درخواست خرید این نوبت ←</Link>}
    </section>
    {start && end && <DatedTourOptions
      key={period.id + start} configuration={avinaOptions(source, period, start, end)} departure={period.id}
      hotel="" party={emptyParty} onParty={ignoreSelection} onDate={ignoreSelection} onHotel={ignoreSelection} disabled={false} readOnly
    />}
  </div>;
}
