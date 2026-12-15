"use client";

import Link from "next/link";
import { usePhoneLayout } from "./use-phone-layout";
import { FormEvent, KeyboardEvent, ReactNode, useEffect, useLayoutEffect, useId, useRef, useState } from "react";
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
import { emptyVisaSearch } from "@/lib/visa-search";
import { HomeServiceResults } from "./home-service-results";
import { HomeTransportPicks } from "./home-transport-picks";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "./managed-search";
import { LoadingPlaceholder } from "./loading-placeholder";
import { useHomeSearchData } from "./use-home-search-data";

import { HomeTourSearch } from "./home-tour-search";
import { HomeHotelSearch } from "./home-hotel-search";
import { HomeFlightSearch } from "./home-flight-search";
import { HomeTrainSearch } from "./home-train-search";
import { HomeBusSearch } from "./home-bus-search";
import { VisaSearch } from "./visa-search";
import { HomeSmartSearch } from "./home-smart-search";
import { flightToday } from "@/lib/flights";
import { homeTourSearchData, homeHotelSearchData, homeHotelScope } from "@/lib/home-stay-search";

function emptySearchData(): HomeServiceSearchData {
  const today = flightToday();
  return {
    tour: homeTourSearchData([], today),
    hotel: homeHotelSearchData({ items: [], today, stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } }),
    flight: { routes: [], today, defaultMonths: 6, unavailable: false },
    bus: { catalog: { offers: [], content: [] }, today, unavailable: false },
    train: { catalog: { offers: [], content: [], today, car_transport: false, default_months: 6 }, unavailable: false },
    visa: emptyVisaSearch,
  };
}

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
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const started = useRef(false);
  const [scopes, setScopes] = useState<Record<"flight" | "tour", TravelScope>>({ flight: "international", tour: "international" });
  const management = useManagedSearch("home");
  const [visaSelection, setVisaSelection] = useState<{ country: string }>();
  const [selectedProduct, setProduct] = useState<ProductType>("tour");
  const searchSection = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!withHero || window.location.pathname !== "/home") return;
    const restore = () => {
    const params = new URLSearchParams(window.location.search);
    const service = homeProductTypes.find(item => item.id === params.get("service"));
    if (!service) { setProduct("tour"); return; }
    setProduct(service.id);
    const requestedScope = params.get("scope");
    if ((service.id === "tour" || service.id === "flight") && (requestedScope === "domestic" || requestedScope === "international")) {
      setScopes(current => ({ ...current, [service.id]: requestedScope }));
    }
    if (!window.matchMedia("(max-width: 639px)").matches) searchSection.current?.scrollIntoView({ block: "start" });
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [withHero]);
  const availableProducts = (showScopeSelector ? homeProductTypes : productTypes).filter(item => management.isShown(`tab.${item.id}`));
  const product: ProductType = management.activeService && (management.editing || management.isShown(`tab.${management.activeService}`)) ? management.activeService : availableProducts.some(item => item.id === selectedProduct) ? selectedProduct : availableProducts[0]?.id || "tour";
  const scopedService = product === "flight" || product === "tour" ? product : null;
  const [fallback] = useState(emptySearchData);
  const searchData = useHomeSearchData(product, lazySearch && showScopeSelector && management.enabled, serviceSearch);
  const data = showScopeSelector && !lazySearch && serviceSearch ? { ...fallback, ...searchData.data } : searchData.data;
  const hotelScope = homeHotelScope(data.hotel);
  const selectedScope = scopedService ? scopes[scopedService] : product === "hotel" ? hotelScope
    : product === "train" || product === "bus" ? "domestic" : "international";
  const scope: TravelScope = !scopedService || management.isShown(`scope.${selectedScope}`) ? selectedScope : management.isShown("scope.international") ? "international" : "domestic";
  const [destinations, setDestinations] = useState<Record<TravelScope, string>>({ international: "ترکیه", domestic: "مشهد" });
  const [busDestinations, setBusDestinations] = useState<Record<TravelScope, string>>({ international: "", domestic: "" });
  const [date, setDate] = useState("مهر ۱۴۰۵");
  const [travellers, setTravellers] = useState(2);
  const [budget, setBudget] = useState(defaultBudget);
  const [flightDrafts, setFlightDrafts] = useState<Record<TravelScope, HomeFlightDraft>>(() => ({ international: emptyHomeFlightDraft(), domestic: emptyHomeFlightDraft() }));
  const [flightPassengers, setFlightPassengers] = useState(defaultPassengers);
  const destination = product === "bus" ? busDestinations[scope] : destinations[scope];
  const phone = usePhoneLayout();
  // Keep the tablist inside its labelled search region, even over the footer.
  useEffect(() => {
    const section = searchSection.current;
    if (!phone || !withHero || previewOnly || !section || management.editing) return;
    const pinTabs = () => section.toggleAttribute("data-pinned", section.getBoundingClientRect().top <= 0);
    pinTabs();
    window.addEventListener("scroll", pinTabs, { passive: true });
    window.addEventListener("resize", pinTabs);
    return () => {
      window.removeEventListener("scroll", pinTabs);
      window.removeEventListener("resize", pinTabs);
      section.removeAttribute("data-pinned");
    };
  }, [phone, withHero, previewOnly, management.enabled, management.editing]);
  const phoneOrder: ProductType[] = ["tour", "flight", "hotel", "bus", "train", "visa", "smart"];
  const services = phone && withHero ? [...homeProductTypes].sort((a,b) => phoneOrder.indexOf(a.id) - phoneOrder.indexOf(b.id)) : homeProductTypes;
  const visibleProducts = (showScopeSelector ? services : productTypes).filter(item => management.visible(`tab.${item.id}`));
  const inquiryLabel = product === "train" ? "قطار" : null;

  function registerStart() {
    if (started.current) return;
    started.current = true;
    track("search_started", { variant, product, ...(showScopeSelector ? { scope } : {}) });
  }

  function updateService(service: ProductType, value?: TravelScope) {
    if (!phone || !withHero || previewOnly || management.editing) return;
    const url = new URL(location.href);
    url.hash = "";
    url.searchParams.set("service", service);
    if (value) url.searchParams.set("scope", value);
    else url.searchParams.delete("scope");
    history.replaceState(null, "", url);
  }

  function selectProduct(nextProduct: ProductType) {
    registerStart();
    updateService(nextProduct, nextProduct === "tour" || nextProduct === "flight" ? scopes[nextProduct] : undefined);
    if (phone && withHero && !previewOnly) window.scrollTo({top: 0, behavior: "instant"});
    if (nextProduct !== product) setVisaSelection(undefined);
    setProduct(nextProduct);
    management.selectService?.(nextProduct);
    if (nextProduct === "visa") setBudget("ویزای توریستی");
    else if (product === "visa") setBudget(defaultBudget);
  }

  function selectScope(nextScope: TravelScope) {
    if (!scopedService || scope === nextScope) return;
    registerStart();
    updateService(product, nextScope);
    setScopes(current => ({ ...current, [scopedService]: nextScope }));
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

  useLayoutEffect(() => {
    if (!phone || !withHero) return;
    const strip = searchSection.current?.querySelector<HTMLElement>('[role="tablist"]');
    const active = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !active) return;
    const measure = () => {
      const x = active.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
      strip.style.setProperty("--tab-x", x + active.offsetWidth * .06 + "px");
      strip.style.setProperty("--tab-width", active.offsetWidth * .88 + "px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    observer.observe(active);
    return () => observer.disconnect();
  }, [phone, product, withHero]);

  const serviceTabs = (
    <div className={styles.searchTabs} data-managed-tabs role="tablist" aria-label="نوع خدمت سفر">
      {visibleProducts.map((item, index) => (
        <SearchItem service="home" field={`tab.${item.id}`} key={item.id}><button
          aria-selected={product === item.id}
          disabled={!interactive}
          aria-controls={`${searchId}-panel`}
          className={product === item.id ? styles.activeTab : undefined}
          data-service={item.id}
          id={`${searchId}-${item.id}`}
          key={item.id}
          onClick={event => {
            selectProduct(item.id);
            if (phone) {
              const strip = event.currentTarget.closest<HTMLElement>("[role=tablist]");
              const tab = event.currentTarget.getBoundingClientRect();
              const bounds = strip?.getBoundingClientRect();
              if (strip && bounds) {
                const left = Math.min(0, tab.left - bounds.left) || Math.max(0, tab.right - bounds.right);
                if (left) strip.scrollBy({ left });
              }
            }
          }}
          onKeyDown={(event) => navigateProducts(event, index)}
          role="tab"
          tabIndex={product === item.id ? 0 : -1}
          type="button"
        >{showScopeSelector ? <HomeSearchIcon name={phone && withHero && item.id === "hotel" ? "hotel-building" : item.id} /> : null}{phone && withHero && item.id === "smart" ? "هوشمند" : item.label}</button></SearchItem>
      ))}
    </div>
  );

  const scopeControl = <div className={styles.searchScope} data-managed-tabs role="group" aria-label="محدودهٔ سفر">
    <SearchItem service="home" field="scope.domestic"><button disabled={!interactive} type="button" aria-pressed={scope === "domestic"} onClick={() => selectScope("domestic")}>داخلی</button></SearchItem>
    <SearchItem service="home" field="scope.international"><button disabled={!interactive} type="button" aria-pressed={scope === "international"} onClick={() => selectScope("international")}>خارجی</button></SearchItem>
  </div>;

  const search = (
    <ManagedSearchBox service="home"><section ref={searchSection} style={{ scrollMarginTop: "6rem" }} className={styles.searchShell} data-search-service={product} aria-label="جست‌وجوی سفر">
      <div className={styles.searchTopline}>
        {!withHero && <div><span>جست‌وجوی سریع</span><strong>سفر مناسب را از همین‌جا پیدا کن</strong></div>}
        {showScopeSelector ? <div className={styles.searchControls}>
          {serviceTabs}
          {(product === "tour" || (product === "flight" && !data.flight)) && scopeControl}
        </div> : serviceTabs}
      </div>
      <div role="tabpanel" className={styles.phonePanel} aria-busy={searchData.pending} id={`${searchId}-panel`} aria-labelledby={`${searchId}-${product}`}>
      {searchData.pending && <LoadingPlaceholder layout="search" service={product} label={`در حال دریافت گزینه‌های ${homeProductTypes.find(item => item.id === product)?.label}…`} />}
      {showScopeSelector && <>
      {data.tour && <div hidden={product !== "tour"} data-service-search="tour"><HomeTourSearch scope={product === "tour" ? scope : scopes.tour} data={data.tour} onStart={registerStart} onSearch={() => track("search_submitted", { variant, product: "tour", scope })} /></div>}
      {data.hotel && <div hidden={product !== "hotel"} data-service-search="hotel"><HomeHotelSearch scope={hotelScope} data={data.hotel} onStart={registerStart} onSearch={() => track("search_submitted", { variant, product: "hotel", scope })} /></div>}
      {data.train && <div hidden={product !== "train"} data-service-search="train"><HomeTrainSearch scope="domestic" {...data.train} /></div>}
      {data.bus && <div hidden={product !== "bus"} data-service-search="bus"><HomeBusSearch scope="domestic" {...data.bus} /></div>}
      {data.flight && <div hidden={product !== "flight"} data-service-search="flight"><HomeFlightSearch
        scope={scope}
        scopeControl={scopeControl}
        data={data.flight}
        draft={flightDrafts[product === "flight" ? scope : scopes.flight]}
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
      {phone && !searchData.pending && !searchData.error &&
        (product === "bus" && data.bus && !data.bus.catalog.offers.length || product === "train" && data.train && !data.train.catalog.offers.length) &&
        <p className={styles.phoneUnavailable} role="status">فعلاً مسیری برای {product === "bus" ? "اتوبوس" : "قطار"} ثبت نشده است. <Link href="/contact">تماس با کارشناس</Link></p>}
      {lazySearch && searchData.error && <div role="alert"><p>{searchData.error}</p><button type="button" onClick={searchData.retry}>تلاش دوباره</button></div>}
      {product === "visa" && showScopeSelector ? !searchData.pending && !searchData.error && <VisaSearch embedded data={data.visa || emptyVisaSearch} onCountrySearch={country => setVisaSelection({ country })} /> : product === "smart" ? <HomeSmartSearch key={scope} scope={scope} /> : (!showScopeSelector || (!serviceSearch && !lazySearch)) && <>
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
    <HomeServiceHero key={phone ? product + scope : "desktop"} product={product} scope={scope} />
    <div className={styles.searchWrap}>{search}</div>
    {beforeResults && <nav className="phone-shortcuts" aria-label="پیوندهای سریع سفر">
      <Link href="/tours?view=all" prefetch={false}><HomeSearchIcon name="tour"/><span><strong>تورهای قسطی‌رو</strong><small>تورهای داخلی و خارجی</small></span></Link>
      <Link href="/installments#installment-calculator" prefetch={false}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h5"/></svg><span><strong>خرید اقساطی سفر</strong><small>انتخاب دورهٔ بازپرداخت</small></span></Link>
      <Link href="/contact" prefetch={false}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M4 13v-2a8 8 0 0 1 16 0v5c0 4-2 5-6 5M4 11h3v7H4zM17 11h3v7h-3z"/></svg><span><strong>مشاورهٔ سفر</strong><small>گفت‌وگو با کارشناسان</small></span></Link>
    </nav>}
    {beforeResults}
    {(product === "flight" || product === "train" || product === "bus") ? <HomeTransportPicks key={`${product}:${scope}`} scope={scope} service={product} /> : product !== "smart" && <HomeServiceResults onStaySearch={lazySearch && management.enabled ? searchData.refreshStay : undefined} key={`${product}:${scope}`} service={product} scope={scope} visaSelection={product === "visa" ? visaSelection : undefined} onSearch={href => { if (href) router.push(href); }} />}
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
