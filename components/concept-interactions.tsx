"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { FormEvent, KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { HomeVisualVariant } from "@/components/concept-home";
import { PassengerCounter } from "./passenger-counter";
import styles from "./concept-home.module.css";
import { HomeSearchIcon } from "./home-search-icon";
import { HomeServiceHero } from "./home-service-hero";
import { busSearchHref } from "@/app/buses/model";
import { defaultPassengers } from "@/lib/flight-passengers";
import { emptyHomeFlightDraft, type HomeFlightDraft } from "@/lib/home-flight-search";
import type { HomeServiceSearchData } from "@/lib/home-service-search";
import { flightToday } from "@/lib/flights";
import { homeHotelSearchData, homeTourSearchData } from "@/lib/home-stay-search";
import { emptyVisaSearch } from "@/lib/visa-search";
import { HomeServiceResults } from "./home-service-results";
import { HomeTransportPicks } from "./home-transport-picks";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "./managed-search";
import { useHomeSearchData } from "./use-home-search-data";

function SearchControlsLoading() { return <p role="status">در حال آماده‌سازی فرم جست‌وجو…</p>; }
const HomeTourSearch = dynamic(() => import("./home-tour-search").then(module => module.HomeTourSearch), { loading: SearchControlsLoading });
const HomeHotelSearch = dynamic(() => import("./home-hotel-search").then(module => module.HomeHotelSearch), { loading: SearchControlsLoading });
const HomeFlightSearch = dynamic(() => import("./home-flight-search").then(module => module.HomeFlightSearch), { loading: SearchControlsLoading });
const HomeTrainSearch = dynamic(() => import("./home-train-search").then(module => module.HomeTrainSearch), { loading: SearchControlsLoading });
const HomeBusSearch = dynamic(() => import("./home-bus-search").then(module => module.HomeBusSearch), { loading: SearchControlsLoading });
const VisaSearch = dynamic(() => import("./visa-search").then(module => module.VisaSearch), { loading: SearchControlsLoading });
const HomeSmartSearch = dynamic(() => import("./home-smart-search").then(module => module.HomeSmartSearch), { loading: SearchControlsLoading });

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

export function ConceptSearch({ variant, showScopeSelector = false, withHero = false, serviceSearch, lazySearch = false, previewOnly = false, beforeResults }: { variant: HomeVisualVariant; showScopeSelector?: boolean; withHero?: boolean; serviceSearch?: HomeServiceSearchData; lazySearch?: boolean; previewOnly?: boolean; beforeResults?: ReactNode }) {
  const router = useRouter();
  const searchId = useId();
  const started = useRef(false);
  const [selectedScope, setScope] = useState<TravelScope>("international");
  const management = useManagedSearch("home");
  const scope: TravelScope = management.isShown(`scope.${selectedScope}`) ? selectedScope : management.isShown("scope.international") ? "international" : "domestic";
  const [selectedProduct, setProduct] = useState<ProductType>("tour");
  const availableProducts = (showScopeSelector ? homeProductTypes.filter(item => scope === "international" || item.id !== "visa") : productTypes).filter(item => management.isShown(`tab.${item.id}`));
  const product: ProductType = management.activeService && (management.editing || management.isShown(`tab.${management.activeService}`)) ? management.activeService : availableProducts.some(item => item.id === selectedProduct) ? selectedProduct : availableProducts[0]?.id || "tour";
  const searchData = useHomeSearchData(product, lazySearch && showScopeSelector && management.enabled, serviceSearch);
  const [fallback] = useState(() => {
    const today = flightToday();
    return {
      tour: homeTourSearchData([], today, true),
      hotel: homeHotelSearchData({ items: [], today, unavailable: true, stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } }),
    };
  });
  const data = showScopeSelector && lazySearch ? { ...fallback, ...searchData.data } : searchData.data;
  const [destinations, setDestinations] = useState<Record<TravelScope, string>>({ international: "ترکیه", domestic: "مشهد" });
  const [busDestinations, setBusDestinations] = useState<Record<TravelScope, string>>({ international: "", domestic: "" });
  const [date, setDate] = useState("مهر ۱۴۰۵");
  const [travellers, setTravellers] = useState(2);
  const [budget, setBudget] = useState(defaultBudget);
  const [flightDrafts, setFlightDrafts] = useState<Record<TravelScope, HomeFlightDraft>>(() => ({ international: emptyHomeFlightDraft(), domestic: emptyHomeFlightDraft() }));
  const [flightPassengers, setFlightPassengers] = useState(defaultPassengers);
  const destination = product === "bus" ? busDestinations[scope] : destinations[scope];
  const visibleProducts = (showScopeSelector ? homeProductTypes.filter(item => scope === "international" || item.id !== "visa") : productTypes).filter(item => management.visible(`tab.${item.id}`));
  const inquiryLabel = product === "train" ? "قطار" : null;

  function registerStart() {
    if (started.current) return;
    started.current = true;
    track("search_started", { variant, product, ...(showScopeSelector ? { scope } : {}) });
  }

  function selectProduct(nextProduct: ProductType) {
    registerStart();
    setProduct(nextProduct);
    management.selectService?.(nextProduct);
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
    event.currentTarget.closest('[role="tablist"]')?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (product === "smart") return;
    if (withHero && product === "visa") {
      router.push(`/visas?${new URLSearchParams({ query: destination, scope })}`);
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
    <div className={styles.searchTabs} data-managed-tabs role="tablist" aria-label="نوع خدمت سفر">
      {visibleProducts.map((item, index) => (
        <SearchItem service="home" field={`tab.${item.id}`} key={item.id}><button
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
        >{showScopeSelector ? <HomeSearchIcon name={item.id} /> : null}{item.label}</button></SearchItem>
      ))}
    </div>
  );

  const search = (
    <ManagedSearchBox service="home"><section className={styles.searchShell} aria-label="جست‌وجوی سفر">
      <div className={styles.searchTopline}>
        {!withHero && <div><span>جست‌وجوی سریع</span><strong>سفر مناسب را از همین‌جا پیدا کن</strong></div>}
        {showScopeSelector ? <div className={styles.searchControls}>
          <div className={styles.searchScope} data-managed-tabs role="group" aria-label="محدودهٔ سفر">
            <SearchItem service="home" field="scope.international"><button type="button" aria-pressed={scope === "international"} onClick={() => selectScope("international")}><HomeSearchIcon name="international" />خارجی</button></SearchItem>
            <SearchItem service="home" field="scope.domestic"><button type="button" aria-pressed={scope === "domestic"} onClick={() => selectScope("domestic")}><HomeSearchIcon name="domestic" />داخلی</button></SearchItem>
          </div>
          {serviceTabs}
        </div> : serviceTabs}
      </div>
      <div role="tabpanel" id={`${searchId}-panel`} aria-labelledby={`${searchId}-${product}`}>
      {showScopeSelector && <>
      {data.tour && <div hidden={product !== "tour"} data-service-search="tour"><HomeTourSearch scope={scope} data={data.tour} onStart={registerStart} onSearch={() => track("search_submitted", { variant, product: "tour", scope })} /></div>}
      {data.hotel && <div hidden={product !== "hotel"} data-service-search="hotel"><HomeHotelSearch scope={scope} data={data.hotel} onStart={registerStart} onSearch={() => track("search_submitted", { variant, product: "hotel", scope })} /></div>}
      {data.train && <div hidden={product !== "train"} data-service-search="train"><HomeTrainSearch scope={scope} {...data.train} /></div>}
      {data.bus && <div hidden={product !== "bus"} data-service-search="bus"><HomeBusSearch scope={scope} {...data.bus} /></div>}
      {data.flight && <div hidden={product !== "flight"} data-service-search="flight"><HomeFlightSearch
        key={scope}
        scope={scope}
        data={data.flight}
        draft={flightDrafts[scope]}
        onChange={draft => setFlightDrafts(current => ({ ...current, [scope]: draft }))}
        passengers={flightPassengers}
        onPassengersChange={setFlightPassengers}
        onStart={registerStart}
        onSubmit={href => {
          track("search_submitted", { variant, product, scope, destination: flightDrafts[scope].destination });
          router.push(href);
        }}
      /></div>}
      </>}
      {searchData.pending && <p role="status">در حال دریافت گزینه‌های جست‌وجو…</p>}
      {lazySearch && searchData.error && <div role="alert"><p>{searchData.error}</p><button type="button" onClick={searchData.retry}>تلاش دوباره</button></div>}
      {product === "visa" && showScopeSelector ? (!lazySearch || data.visa) && <VisaSearch embedded data={data.visa || emptyVisaSearch} /> : product === "smart" ? <HomeSmartSearch key={scope} scope={scope} /> : (!showScopeSelector || (!serviceSearch && !lazySearch)) && <>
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
    </section></ManagedSearchBox>
  );

  if (previewOnly) return <div className={styles.page} data-public-home data-visual-theme={variant} data-search-preview-home>{search}</div>;
  // The public Hero reads these exact selections; search and form state stay mounted.
  return withHero ? <>
    <HomeServiceHero product={product} scope={scope} />
    <div className={styles.searchWrap}>{search}</div>
    {beforeResults}
    {(product === "flight" || product === "train" || product === "bus") ? <HomeTransportPicks key={`${product}:${scope}`} scope={scope} service={product} /> : product !== "smart" && <HomeServiceResults key={`${product}:${scope}`} service={product} scope={scope} onSearch={href => { if (href) router.push(href); }} />}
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
