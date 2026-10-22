"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { recommendTours } from "@/lib/home-smart-recommendations";
import { tourPaymentSamples } from "@/lib/home-payment-samples";
import type { Tour } from "@/lib/tour-catalog";
import { HomeSearchIcon } from "./home-search-icon";
import styles from "./home-smart-search.module.css";
import { SearchItem, useManagedSearch } from "./managed-search";

const tourImages: Record<string, string> = {
  "antalya-beach-stay": "/home-tours/hotel-antalya.webp",
  "istanbul-city-shopping": "/home-tours/hotel-istanbul.webp",
  "kish-seaside-rest": "/home-tours/hotel-kish.webp"
};
const amount = (value: number) => value.toLocaleString("fa-IR");

export function HomeSmartSearch({ scope }: { scope: Tour["scope"] }) {
  const id = useId();
  const management = useManagedSearch("smart");
  const input = useRef<HTMLTextAreaElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [request, setRequest] = useState("");
  const [error, setError] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof recommendTours> | null>(null);
  const examples = [
    { label: "ساحل و آرامش", text: scope === "domestic" ? "یک سفر داخلی آرام کنار دریا برای ۴ شب می‌خواهم، ماهی تا ۲ میلیون تومان." : "۷ شب سفر آرام کنار ساحل، هتل خوب و اقساط ماهی تا ۵ میلیون تومان می‌خواهم." },
    { label: "شهرگردی و خرید", text: scope === "domestic" ? "یک سفر داخلی برای شهرگردی و خرید می‌خواهم." : "برای خرید و شهرگردی در استانبول، ۵ شب و ماهی تا ۴ میلیون تومان بودجه دارم." },
    { label: "سفر کوتاه و اقتصادی", text: "یک سفر کوتاه ۴ شبه می‌خواهم، با بودجهٔ کل تا ۳۰ میلیون تومان." }
  ];

  useEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);

  function updateRequest(value: string) {
    setRequest(value);
    setError(false);
    setResult(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (management.isShown("query") && !request.trim()) {
      setError(true);
      input.current?.focus();
      return;
    }
    setError(false);
    setResult(recommendTours(management.isShown("query") ? request.trim() : "", scope));
  }

  return <div className={styles.smartSearch}>
    <form className={styles.composer} onSubmit={submit}>
      <div className={styles.intro}>
        <div className={styles.sparkle}><HomeSearchIcon name="smart" /></div>
        <div><h3>سفر دلخواهت را توصیف کن</h3><p id={`${id}-help`}>مقصد، حال‌وهوای سفر، تعداد شب‌ها یا بودجه‌ات را بنویس؛ نزدیک‌ترین تورها را پیشنهاد می‌دهیم.</p></div>
      </div>
      <SearchItem service="smart" field="query"><label className={styles.inputLabel} htmlFor={`${id}-request`}>سفر دلخواهت را توصیف کن</label>
      <textarea
        id={`${id}-request`}
        ref={input}
        required
        maxLength={800}
        rows={3}
        value={request}
        onChange={(event) => updateRequest(event.target.value)}
        aria-invalid={error || undefined}
        aria-describedby={`${id}-help ${id}-note${error ? ` ${id}-error` : ""}`}
        placeholder={scope === "domestic" ? "مثلاً: چند روز آرامش کنار دریا در کیش، با اقساط ماهی تا ۲ میلیون تومان…" : "مثلاً: ۵ شب استانبول برای خرید و شهرگردی، با اقساط ماهی تا ۴ میلیون تومان…"}
      />
      </SearchItem>
      {error ? <p className={styles.error} id={`${id}-error`} role="alert">کمی از سفر دلخواهت بنویس؛ مثلاً مقصد، حال‌وهوا یا بودجه‌ات.</p> : null}
      <SearchItem service="smart" field="suggestions"><div className={styles.examples} aria-label="ایده برای توصیف سفر">
        <span>از این‌ها شروع کن</span>
        {examples.map((example) => <button key={example.label} type="button" onClick={() => { updateRequest(example.text); input.current?.focus(); }}>{example.label}<span aria-hidden="true">＋</span></button>)}
      </div>
      </SearchItem><div className={styles.actions}>
        <p id={`${id}-note`}>پیشنهاد از تورهای نمونهٔ {scope === "domestic" ? "داخلی" : "خارجی"}؛ قیمت و ظرفیت نیاز به استعلام دارد.</p>
        <SearchItem service="smart" field="submit"><button className={styles.submit} type="submit"><HomeSearchIcon name="smart" />پیشنهاد سفر من<span aria-hidden="true">←</span></button></SearchItem>
      </div>
    </form>
    <p className={styles.srOnly} role="status">{result ? `${result.matches.length.toLocaleString("fa-IR")} پیشنهاد سفر آماده شد.` : ""}</p>
    {result ? <section className={styles.results} aria-label="پیشنهادهای سفر شما">
      <div className={styles.resultHeading}>
        <span className={styles.resultMark}><HomeSearchIcon name="smart" /></span>
        <div><h3 ref={resultHeading} tabIndex={-1}>نزدیک‌ترین انتخاب‌ها به سفر تو</h3><p>{result.summary}</p></div>
      </div>
      {result.preferences.length ? <ul className={styles.preferences} aria-label="خواسته‌های شناسایی‌شده">{result.preferences.map((preference) => <li key={preference}>{preference}</li>)}</ul> : null}
      <div className={styles.cards}>
        {result.matches.map(({ tour, reasons, caveats }, index) => {
          const payment = tourPaymentSamples[tour.slug];
          return <article className={styles.card} key={tour.slug}>
            <div className={styles.cardTop}>
              {tourImages[tour.slug] ? <div className={styles.photo}><Image quality={95} loading="lazy" alt={`تصویر نمونهٔ هتل در ${tour.destination}`} src={tourImages[tour.slug]} fill sizes="96px" /><span>تصویر نمونه</span></div> : null}
              <div><span className={styles.rank}>{index === 0 ? "انتخاب نزدیک‌تر" : "گزینهٔ دیگر"}</span><h3>{tour.name}</h3><p>{tour.duration}</p></div>
            </div>
            <ul className={styles.reasons}>{reasons.map((reason) => <li key={reason}><span aria-hidden="true">✓</span>{reason}</li>)}</ul>
            {caveats.length ? <div className={styles.caveats}><strong>پیش از انتخاب</strong><ul>{caveats.map((caveat) => <li key={caveat}>{caveat}</li>)}</ul></div> : null}
            {payment ? <div className={styles.payment}>
              <div><span>قیمت کل نمونه</span><strong>{amount(payment.downPayment + payment.monthly * payment.months)} <small>تومان</small></strong></div>
              <div><span>پیش‌پرداخت نمونه</span><strong>{amount(payment.downPayment)} <small>تومان</small></strong></div>
              <div><span>هر قسط از ۱۲ ماه</span><strong>{amount(payment.monthly)} <small>تومان</small></strong></div>
            </div> : <p className={styles.priceNote}>قیمت پس از استعلام</p>}
            <Link className={styles.details} href={`/tours/${tour.slug}`}>جزئیات تور <span aria-hidden="true">←</span></Link>
          </article>;
        })}
      </div>
      <div className={styles.followup}><span>برای هماهنگی جزئیات یا مقصدی دیگر</span><Link href="/contact">گفت‌وگو با کارشناس سفر <span aria-hidden="true">←</span></Link></div>
    </section> : null}
  </div>;
}
