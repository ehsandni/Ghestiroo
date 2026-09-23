"use client";

import Link from "next/link";
import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { HomeVisualVariant } from "@/components/concept-home";
import styles from "./concept-home.module.css";

type ConceptEvent =
  | "theme_variant_viewed"
  | "search_started"
  | "search_submitted"
  | "tour_card_opened"
  | "installment_cta_clicked"
  | "support_cta_clicked";

function track(event: ConceptEvent, detail: Record<string, string>) {
  window.dispatchEvent(new CustomEvent("ghestiroo:analytics", { detail: { event, ...detail } }));
}

export function ConceptViewTracker({ variant }: { variant: HomeVisualVariant }) {
  useEffect(() => track("theme_variant_viewed", { variant }), [variant]);
  return null;
}

const productTypes = [
  { id: "tour", label: "تور" },
  { id: "flight", label: "پرواز" },
  { id: "hotel", label: "هتل" },
  { id: "visa", label: "ویزا" }
] as const;

type ProductType = (typeof productTypes)[number]["id"];

export function ConceptSearch({ variant }: { variant: HomeVisualVariant }) {
  const router = useRouter();
  const started = useRef(false);
  const [product, setProduct] = useState<ProductType>("tour");
  const [destination, setDestination] = useState("ترکیه");
  const [date, setDate] = useState("مهر ۱۴۰۵");
  const [travellers, setTravellers] = useState("۲ بزرگسال");
  const [budget, setBudget] = useState("تا ۱۰ میلیون تومان");

  function registerStart() {
    if (started.current) return;
    started.current = true;
    track("search_started", { variant, product });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const route = product === "flight" ? "/flights" : product === "hotel" ? "/hotels" : product === "visa" ? "/services" : "/tours";
    const query = new URLSearchParams({ product, destination, date, travellers, monthlyBudget: budget });
    track("search_submitted", { variant, product, destination });
    router.push(`${route}?${query.toString()}`);
  }

  return (
    <section className={styles.searchShell} aria-label="جست‌وجوی سفر">
      <div className={styles.searchTopline}>
        <div><span>جست‌وجوی سریع</span><strong>سفر مناسب را از همین‌جا پیدا کن</strong></div>
        <div className={styles.searchTabs} role="tablist" aria-label="نوع خدمت سفر">
          {productTypes.map((item) => (
            <button
              aria-selected={product === item.id}
              className={product === item.id ? styles.activeTab : undefined}
              key={item.id}
              onClick={() => {
                registerStart();
                setProduct(item.id);
                setBudget(item.id === "visa" ? "ویزای توریستی" : "تا ۱۰ میلیون تومان");
              }}
              role="tab"
              type="button"
            >{item.label}</button>
          ))}
        </div>
      </div>
      <form className={styles.searchForm} onFocus={registerStart} onSubmit={submit}>
        <label><span>مقصد</span><input aria-label="مقصد" onChange={(e) => setDestination(e.target.value)} value={destination} /></label>
        <label><span>تاریخ سفر</span><select aria-label="تاریخ سفر" onChange={(e) => setDate(e.target.value)} value={date}><option>مهر ۱۴۰۵</option><option>آبان ۱۴۰۵</option><option>آذر ۱۴۰۵</option><option>تاریخ منعطف</option></select></label>
        <label><span>مسافران</span><select aria-label="تعداد مسافران" onChange={(e) => setTravellers(e.target.value)} value={travellers}><option>۱ بزرگسال</option><option>۲ بزرگسال</option><option>۲ بزرگسال، ۱ کودک</option><option>خانوادگی</option></select></label>
        <label><span>{product === "visa" ? "نوع درخواست" : "بودجهٔ ماهانه"}</span><select aria-label="بودجه یا نوع درخواست" onChange={(e) => setBudget(e.target.value)} value={budget}>{product === "visa" ? <><option>ویزای توریستی</option><option>بررسی مدارک</option><option>مشاوره ویزا</option></> : <><option>تا ۵ میلیون تومان</option><option>تا ۱۰ میلیون تومان</option><option>تا ۱۵ میلیون تومان</option><option>بیش از ۲۰ میلیون تومان</option></>}</select></label>
        <button type="submit">جست‌وجوی سفر <span aria-hidden="true">←</span></button>
      </form>
      <p className={styles.searchNote}><span aria-hidden="true">✓</span> قیمت کل و نمونهٔ پرداخت ماهانه پیش از ادامهٔ رزرو نمایش داده می‌شود.</p>
    </section>
  );
}

export function TrackedLink({
  children,
  className,
  event,
  href,
  variant
}: {
  children: ReactNode;
  className?: string;
  event: Extract<ConceptEvent, "tour_card_opened" | "installment_cta_clicked" | "support_cta_clicked">;
  href: string;
  variant: HomeVisualVariant;
}) {
  return <Link className={className} href={href} onClick={() => track(event, { variant, href })}>{children}</Link>;
}
