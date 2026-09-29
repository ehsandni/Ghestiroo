"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./home-search-widget.module.css";

const productTypes = [
  { id: "tour", label: "تور" },
  { id: "flight", label: "پرواز" },
  { id: "hotel", label: "هتل" },
  { id: "visa", label: "ویزا" }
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
    const route = productType === "hotel"
      ? "/hotels"
      : productType === "flight"
        ? "/flights"
        : productType === "visa"
          ? "/services"
          : "/tours";
    router.push(`${route}?${query.toString()}`);
  }

  return (
    <section className={styles.widget} id="travel-search" aria-label="جست‌وجوی سفر">
      <div className={styles.topRow}>
        <div>
          <span className={styles.kicker}>جست‌وجوی یکپارچه سفر</span>
          <strong>خدمت موردنظرت را انتخاب کن</strong>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="نوع محصول سفر">
          {productTypes.map((product) => (
            <button
              aria-selected={productType === product.id}
              className={productType === product.id ? styles.activeTab : undefined}
              id={`${product.id}-tab`}
              key={product.id}
              onClick={() => {
                setProductType(product.id);
                setMonthlyBudget(product.id === "visa" ? "ویزای توریستی" : "تا ۱۰ میلیون تومان");
              }}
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
          <span>{productType === "flight" ? "مقصد پرواز" : "مقصد"}</span>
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
          <span>{productType === "visa" ? "نوع درخواست" : "بودجهٔ ماهانه"}</span>
          <select aria-label="بودجهٔ ماهانه" onChange={(event) => setMonthlyBudget(event.target.value)} value={monthlyBudget}>
            {productType === "visa" ? (
              <>
                <option value="ویزای توریستی">ویزای توریستی</option>
                <option value="بررسی مدارک">بررسی مدارک</option>
                <option value="مشاوره ویزا">مشاوره ویزا</option>
              </>
            ) : (
              <>
                <option>تا ۵ میلیون تومان</option>
                <option>تا ۱۰ میلیون تومان</option>
                <option>تا ۱۵ میلیون تومان</option>
                <option>بیش از ۲۰ میلیون تومان</option>
              </>
            )}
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
