"use client";

import Link from "next/link";
import { FormEvent, KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { HomeVisualVariant } from "@/components/concept-home";
import { PassengerCounter } from "./passenger-counter";
import styles from "./concept-home.module.css";
import { HomeSearchIcon } from "./home-search-icon";
import { HomeSmartSearch } from "./home-smart-search";
import { HomeServiceHero } from "./home-service-hero";
import { busSearchHref } from "@/app/buses/model";
import { HomeFlightSearch } from "./home-flight-search";
import { defaultPassengers } from "@/lib/flight-passengers";
import { emptyHomeFlightDraft, type HomeFlightDraft } from "@/lib/home-flight-search";
import type { HomeServiceSearchData } from "@/lib/home-service-search";
import { HomeTourSearch } from "./home-tour-search";
import { HomeHotelSearch } from "./home-hotel-search";
import { HomeTrainSearch } from "./home-train-search";
import { HomeBusSearch } from "./home-bus-search";
import { HomeServiceResults } from "./home-service-results";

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
  productTypes[1],
  productTypes[0],
  { id: "train", label: "قطار" },
  { id: "bus", label: "اتوبوس" },
  productTypes[2],
  productTypes[3],
  { id: "smart", label: "پیشنهاد هوشمند" }
] as const;

type ProductType = (typeof homeProductTypes)[number]["id"];
type TravelScope = "international" | "domestic";
const defaultBudget = "تا ۱۰ میلیون تومان";
const productRoutes: Record<Exclude<ProductType, "smart">, string> = {
  tour: "/tours", flight: "/flights", hotel: "/hotels", visa: "/services", train: "/contact", bus: "/buses"
};

export function ConceptSearch({ variant, showScopeSelector = false, withHero = false, serviceSearch }: { variant: HomeVisualVariant; showScopeSelector?: boolean; withHero?: boolean; serviceSearch?: HomeServiceSearchData }) {
  const router = useRouter();
  const searchId = useId();
  const started = useRef(false);
  const [scope, setScope] = useState<TravelScope>("international");
  const [product, setProduct] = useState<ProductType>("tour");
  const [homeSearch, setHomeSearch] = useState<string>();
  const [destinations, setDestinations] = useState<Record<TravelScope, string>>({ international: "ترکیه", domestic: "مشهد" });
  const [busDestinations, setBusDestinations] = useState<Record<TravelScope, string>>({ international: "", domestic: "" });
  const [date, setDate] = useState("مهر ۱۴۰۵");
  const [travellers, setTravellers] = useState(2);
  const [budget, setBudget] = useState(defaultBudget);
  const [flightDrafts, setFlightDrafts] = useState<Record<TravelScope, HomeFlightDraft>>(() => ({ international: emptyHomeFlightDraft(), domestic: emptyHomeFlightDraft() }));
  const [flightPassengers, setFlightPassengers] = useState(defaultPassengers);
  const destination = product === "bus" ? busDestinations[scope] : destinations[scope];
  const visibleProducts = showScopeSelector ? homeProductTypes.filter((item) => scope === "international" || item.id !== "visa") : productTypes;
  const inquiryLabel = product === "train" ? "قطار" : null;

  function registerStart() {
    if (started.current) return;
    started.current = true;
    track("search_started", { variant, product, ...(showScopeSelector ? { scope } : {}) });
  }

  function selectProduct(nextProduct: ProductType) {
    registerStart();
    setProduct(nextProduct);
    setHomeSearch(undefined);
    if (nextProduct === "visa") setBudget("ویزای توریستی");
    else if (product === "visa") setBudget(defaultBudget);
  }

  function selectScope(nextScope: TravelScope) {
    if (scope === nextScope) return;
    registerStart();
    setScope(nextScope);
    setHomeSearch(undefined);
    if (nextScope === "domestic" && product === "visa") {
      setProduct("tour");
      setBudget(defaultBudget);
    }
  }

  function showHomeResults(href?: string) {
    setHomeSearch(href);
    requestAnimationFrame(() => {
      const results = document.getElementById("home-service-results");
      results?.focus({ preventScroll: true });
      results?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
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
    if (withHero && product === "visa") {
      showHomeResults(`/visas?${new URLSearchParams({ destination })}`);
      return;
    }
    if (product === "bus") {
      track("search_submitted", { variant, product, destination, scope });
      router.push(busSearchHref(scope, destination, travellers));
      return;
    }
    const query = new URLSearchParams({ product, destination, date, travelers: String(travellers), travellers: `${travellers.toLocaleString("fa-IR")} نفر`, monthlyBudget: budget });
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
        {!withHero && <div><span>جست‌وجوی سریع</span><strong>سفر مناسب را از همین‌جا پیدا کن</strong></div>}
        {showScopeSelector ? <div className={styles.searchControls}>
          <div className={styles.searchScope} role="group" aria-label="محدودهٔ سفر">
            <button type="button" aria-pressed={scope === "international"} onClick={() => selectScope("international")}><HomeSearchIcon name="international" />خارجی</button>
            <button type="button" aria-pressed={scope === "domestic"} onClick={() => selectScope("domestic")}><HomeSearchIcon name="domestic" />داخلی</button>
          </div>
          {serviceTabs}
        </div> : serviceTabs}
      </div>
      <div role="tabpanel" id={`${searchId}-panel`} aria-labelledby={`${searchId}-${product}`}>
      {showScopeSelector && serviceSearch && <>
      <div hidden={product !== "tour"} data-service-search="tour"><HomeTourSearch scope={scope} data={serviceSearch.tour} onStart={registerStart} onNavigate={withHero ? showHomeResults : undefined} onSearch={() => track("search_submitted", { variant, product: "tour", scope })} /></div>
      <div hidden={product !== "hotel"} data-service-search="hotel"><HomeHotelSearch scope={scope} data={serviceSearch.hotel} onStart={registerStart} onNavigate={withHero ? showHomeResults : undefined} onSearch={() => track("search_submitted", { variant, product: "hotel", scope })} /></div>
      <div hidden={product !== "train"} data-service-search="train"><HomeTrainSearch scope={scope} {...serviceSearch.train} onNavigate={withHero ? showHomeResults : undefined} /></div>
      <div hidden={product !== "bus"} data-service-search="bus"><HomeBusSearch scope={scope} {...serviceSearch.bus} onNavigate={withHero ? showHomeResults : undefined} /></div>
      <div hidden={product !== "flight"} data-service-search="flight"><HomeFlightSearch
        key={scope}
        scope={scope}
        data={serviceSearch.flight}
        draft={flightDrafts[scope]}
        onChange={draft => setFlightDrafts(current => ({ ...current, [scope]: draft }))}
        passengers={flightPassengers}
        onPassengersChange={setFlightPassengers}
        onStart={registerStart}
        onSubmit={href => {
          track("search_submitted", { variant, product, scope, destination: flightDrafts[scope].destination });
          if (withHero) showHomeResults(href); else router.push(href);
        }}
      /></div>
      </>}
      {product === "smart" ? <HomeSmartSearch key={scope} scope={scope} /> : (!showScopeSelector || !serviceSearch || product === "visa") && <>
      <form className={`${styles.searchForm} ${product === "bus" ? styles.busSearchForm : ""}`} onFocus={registerStart} onSubmit={submit}>
        <label><span>{product === "bus" ? "شهر مقصد (اختیاری)" : "مقصد"}</span><input aria-label="مقصد" placeholder={product === "bus" ? "همه مقصدها" : undefined} maxLength={product === "bus" ? 120 : undefined} onChange={(e) => product === "bus" ? setBusDestinations({ ...busDestinations, [scope]: e.target.value }) : setDestinations({ ...destinations, [scope]: e.target.value })} value={destination} /></label>
        {product !== "bus" && <label><span>تاریخ سفر</span><select aria-label="تاریخ سفر" onChange={(e) => setDate(e.target.value)} value={date}><option>مهر ۱۴۰۵</option><option>آبان ۱۴۰۵</option><option>آذر ۱۴۰۵</option><option>تاریخ منعطف</option></select></label>}
        <div className={styles.passengerField}><span>مسافران</span><PassengerCounter value={travellers} onChange={setTravellers} /></div>
        {product !== "bus" && <label><span>{product === "visa" ? "نوع درخواست" : "بودجهٔ ماهانه"}</span><select aria-label="بودجه یا نوع درخواست" onChange={(e) => setBudget(e.target.value)} value={budget}>{product === "visa" ? <><option>ویزای توریستی</option><option>بررسی مدارک</option><option>مشاوره ویزا</option></> : <><option>تا ۵ میلیون تومان</option><option>تا ۱۰ میلیون تومان</option><option>تا ۱۵ میلیون تومان</option><option>بیش از ۲۰ میلیون تومان</option></>}</select></label>}
        <button type="submit">{product === "bus" ? `مشاهده اتوبوس‌های ${scope === "domestic" ? "داخلی" : "خارجی"}` : inquiryLabel ? `استعلام ${inquiryLabel}` : "جست‌وجوی سفر"} <span aria-hidden="true">←</span></button>
      </form>
      <p className={styles.searchNote}><span aria-hidden="true">✓</span> {product === "bus" ? "تاریخ حرکت، مبدأ، پایانه و شرایط اقساط را در مرحله بعد انتخاب کنید." : inquiryLabel ? `برای استعلام قیمت و ظرفیت ${inquiryLabel}، به صفحهٔ تماس با کارشناس می‌روی.` : "قیمت کل و نمونهٔ پرداخت ماهانه پیش از ادامهٔ رزرو نمایش داده می‌شود."}</p>
      </>}
      </div>
    </section>
  );

  // The public Hero reads these exact selections; search and form state stay mounted.
  return withHero ? <>
    <HomeServiceHero product={product} scope={scope} />
    <div className={`${styles.container} ${styles.searchWrap}`}>{search}</div>
    {product !== "smart" && <HomeServiceResults key={`${product}:${scope}:${homeSearch || "destinations"}`} service={product} scope={scope} search={homeSearch} onSearch={showHomeResults} />}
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
