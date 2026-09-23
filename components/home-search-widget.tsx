"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./home-search-widget.module.css";

const productTypes = [
  { id: "tour", label: "تورهای خارجی" },
  { id: "flightHotel", label: "پرواز + هتل" },
  { id: "flight", label: "پرواز" }
] as const;

type ProductType = (typeof productTypes)[number]["id"];

export function HomeSearchWidget() {
  const router = useRouter();
  const [productType, setProductType] = useState<ProductType>("tour");
  const [destination, setDestination] = useState("ترکیه");
  const [date, setDate] = useState("مهر ۱۴۰۵");
  const [travellers, setTravellers] = useState("۲ بزرگسال");
  const [monthlyBudget, setMonthlyBudget] = useState("تا ۱۰ میلیون تومان");

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams({
      product: productType,
      destination,
      date,
      travellers,
      monthlyBudget
    });
    router.push(`/tours?${query.toString()}`);
  }

  return (
    <section className={styles.widget} aria-label="جست‌وجوی سفر">
      <div className={styles.topRow}>
        <div>
          <span className={styles.kicker}>سفر من</span>
          <strong>از همین‌جا انتخابت را شروع کن</strong>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="نوع محصول سفر">
          {productTypes.map((product) => (
            <button
              aria-selected={productType === product.id}
              className={productType === product.id ? styles.activeTab : undefined}
              id={`${product.id}-tab`}
              key={product.id}
              onClick={() => setProductType(product.id)}
              role="tab"
              type="button"
            >
              {product.label}
            </button>
          ))}
        </div>
      </div>

      <form className={styles.form} onSubmit={submitSearch}>
        <label className={styles.field}>
          <span>مقصد</span>
          <input
            aria-label="مقصد سفر"
            onChange={(event) => setDestination(event.target.value)}
            placeholder="مثلاً استانبول یا تایلند"
            value={destination}
          />
        </label>
        <label className={styles.field}>
          <span>تاریخ سفر</span>
          <select aria-label="تاریخ سفر" onChange={(event) => setDate(event.target.value)} value={date}>
            <option>مهر ۱۴۰۵</option>
            <option>آبان ۱۴۰۵</option>
            <option>آذر ۱۴۰۵</option>
            <option>بازهٔ زمانی منعطف</option>
          </select>
        </label>
        <label className={styles.field}>
          <span>مسافران</span>
          <select aria-label="تعداد مسافران" onChange={(event) => setTravellers(event.target.value)} value={travellers}>
            <option>۱ بزرگسال</option>
            <option>۲ بزرگسال</option>
            <option>۲ بزرگسال، ۱ کودک</option>
            <option>خانوادگی</option>
          </select>
        </label>
        <label className={styles.field}>
          <span>بودجهٔ ماهانه</span>
          <select aria-label="بودجهٔ ماهانه" onChange={(event) => setMonthlyBudget(event.target.value)} value={monthlyBudget}>
            <option>تا ۵ میلیون تومان</option>
            <option>تا ۱۰ میلیون تومان</option>
            <option>تا ۱۵ میلیون تومان</option>
            <option>بیش از ۲۰ میلیون تومان</option>
          </select>
        </label>
        <button className={styles.submit} type="submit">
          جست‌وجوی سفر
          <span aria-hidden="true">←</span>
        </button>
      </form>
      <p className={styles.note}>قیمت کل و مبلغ ماهانه را پیش از انتخاب نهایی، کنار هم می‌بینی.</p>
    </section>
  );
}
