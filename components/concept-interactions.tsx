"use client";

import Link from "next/link";
import { FormEvent, KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { HomeVisualVariant } from "@/components/concept-home";
import styles from "./concept-home.module.css";
import { HomeSearchIcon } from "./home-search-icon";
import { HomeSmartSearch } from "./home-smart-search";
import { HomeServiceHero } from "./home-service-hero";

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

const homeProductTypes = [
  { id: "smart", label: "پیشنهاد هوشمند" },
  productTypes[0],
  productTypes[1],
  { id: "train", label: "قطار" },
  { id: "bus", label: "اتوبوس" },
  productTypes[2],
  productTypes[3]
] as const;

type ProductType = (typeof homeProductTypes)[number]["id"];
type TravelScope = "international" | "domestic";
const defaultBudget = "تا ۱۰ میلیون تومان";
const productRoutes: Record<Exclude<ProductType, "smart">, string> = {
  tour: "/tours", flight: "/flights", hotel: "/hotels", visa: "/services", train: "/contact", bus: "/contact"
};

export function ConceptSearch({ variant, showScopeSelector = false, withHero = false }: { variant: HomeVisualVariant; showScopeSelector?: boolean; withHero?: boolean }) {
  const router = useRouter();
  const searchId = useId();
  const started = useRef(false);
  const [scope, setScope] = useState<TravelScope>("international");
  const [product, setProduct] = useState<ProductType>("tour");
  const [destinations, setDestinations] = useState<Record<TravelScope, string>>({ international: "ترکیه", domestic: "مشهد" });
  const [date, setDate] = useState("مهر ۱۴۰۵");
  const [travellers, setTravellers] = useState("۲ بزرگسال");
  const [budget, setBudget] = useState(defaultBudget);
  const destination = destinations[scope];
  const visibleProducts = showScopeSelector ? homeProductTypes.filter((item) => scope === "international" || item.id !== "visa") : productTypes;
  const inquiryLabel = product === "train" ? "قطار" : product === "bus" ? "اتوبوس" : null;

  function registerStart() {
    if (started.current) return;
    started.current = true;
    track("search_started", { variant, product, ...(showScopeSelector ? { scope } : {}) });
  }

  function selectProduct(nextProduct: ProductType) {
    registerStart();
    setProduct(nextProduct);
    if (nextProduct === "visa") setBudget("ویزای توریستی");
    else if (product === "visa") setBudget(defaultBudget);
  }

  function selectScope(nextScope: TravelScope) {
    if (scope === nextScope) return;
    registerStart();
    setScope(nextScope);
    if (nextScope === "domestic" && product === "visa") {
      setProduct("tour");
      setBudget(defaultBudget);
    }
  }

  function navigateProducts(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    if (event.key === "ArrowLeft") nextIndex = (index + 1) % visibleProducts.length;
    else if (event.key === "ArrowRight") nextIndex = (index - 1 + visibleProducts.length) % visibleProducts.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = visibleProducts.length - 1;
    else return;
    event.preventDefault();
    selectProduct(visibleProducts[nextIndex].id);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (product === "smart") return;
    const query = new URLSearchParams({ product, destination, date, travellers, monthlyBudget: budget });
    if (showScopeSelector) query.set("scope", scope);
    track("search_submitted", { variant, product, destination, ...(showScopeSelector ? { scope } : {}) });
    router.push(`${productRoutes[product]}?${query.toString()}`);
  }

  const serviceTabs = (
    <div className={styles.searchTabs} role="tablist" aria-label="نوع خدمت سفر">
      {visibleProducts.map((item, index) => (
        <button
          aria-selected={product === item.id}
          aria-controls={`${searchId}-panel`}
          className={product === item.id ? styles.activeTab : undefined}
          data-service={item.id}
          id={`${searchId}-${item.id}`}
          key={item.id}
          onClick={() => selectProduct(item.id)}
          onKeyDown={(event) => navigateProducts(event, index)}
          role="tab"
          tabIndex={product === item.id ? 0 : -1}
          type="button"
        >{showScopeSelector ? <HomeSearchIcon name={item.id} /> : null}{item.label}</button>
      ))}
    </div>
  );

  const search = (
    <section className={styles.searchShell} aria-label="جست‌وجوی سفر">
      <div className={styles.searchTopline}>
        <div><span>جست‌وجوی سریع</span><strong>سفر مناسب را از همین‌جا پیدا کن</strong></div>
        {showScopeSelector ? <div className={styles.searchControls}>
          <div className={styles.searchScope} role="group" aria-label="محدودهٔ سفر">
            <button type="button" aria-pressed={scope === "international"} onClick={() => selectScope("international")}><HomeSearchIcon name="international" />خارجی</button>
            <button type="button" aria-pressed={scope === "domestic"} onClick={() => selectScope("domestic")}><HomeSearchIcon name="domestic" />داخلی</button>
          </div>
          {serviceTabs}
        </div> : serviceTabs}
      </div>
      <div role="tabpanel" id={`${searchId}-panel`} aria-labelledby={`${searchId}-${product}`}>
      {product === "smart" ? <HomeSmartSearch key={scope} scope={scope} /> : <>
      <form className={styles.searchForm} onFocus={registerStart} onSubmit={submit}>
        <label><span>مقصد</span><input aria-label="مقصد" onChange={(e) => setDestinations({ ...destinations, [scope]: e.target.value })} value={destination} /></label>
        <label><span>تاریخ سفر</span><select aria-label="تاریخ سفر" onChange={(e) => setDate(e.target.value)} value={date}><option>مهر ۱۴۰۵</option><option>آبان ۱۴۰۵</option><option>آذر ۱۴۰۵</option><option>تاریخ منعطف</option></select></label>
        <label><span>مسافران</span><select aria-label="تعداد مسافران" onChange={(e) => setTravellers(e.target.value)} value={travellers}><option>۱ بزرگسال</option><option>۲ بزرگسال</option><option>۲ بزرگسال، ۱ کودک</option><option>خانوادگی</option></select></label>
        <label><span>{product === "visa" ? "نوع درخواست" : "بودجهٔ ماهانه"}</span><select aria-label="بودجه یا نوع درخواست" onChange={(e) => setBudget(e.target.value)} value={budget}>{product === "visa" ? <><option>ویزای توریستی</option><option>بررسی مدارک</option><option>مشاوره ویزا</option></> : <><option>تا ۵ میلیون تومان</option><option>تا ۱۰ میلیون تومان</option><option>تا ۱۵ میلیون تومان</option><option>بیش از ۲۰ میلیون تومان</option></>}</select></label>
        <button type="submit">{inquiryLabel ? `استعلام ${inquiryLabel}` : "جست‌وجوی سفر"} <span aria-hidden="true">←</span></button>
      </form>
      <p className={styles.searchNote}><span aria-hidden="true">✓</span> {inquiryLabel ? `برای استعلام قیمت و ظرفیت ${inquiryLabel}، به صفحهٔ تماس با کارشناس می‌روی.` : "قیمت کل و نمونهٔ پرداخت ماهانه پیش از ادامهٔ رزرو نمایش داده می‌شود."}</p>
      </>}
      </div>
    </section>
  );

  // The public Hero reads these exact selections; search and form state stay mounted.
  return withHero ? <>
    <HomeServiceHero product={product} scope={scope} />
    <div className={`${styles.container} ${styles.searchWrap}`}>{search}</div>
  </> : search;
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
