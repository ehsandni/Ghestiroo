"use client";

import { GroundHeading, GroundCatalog } from "@/components/ground-catalog";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileFilters } from "@/components/mobile-filters";
import { SearchOverview } from "@/components/search-overview";
import { CheckboxFilter } from "@/components/checkbox-filter";
import { PaymentChoiceBox } from "@/components/payment-choice";
import { useHomeOfferHighlight } from "@/components/use-home-offer-highlight";
import Image from "next/image";
import { HeroArtwork } from "@/components/hero-artwork";
import { GroundTicketCard } from "@/components/ground-ticket-card";
import { companyLogoUrl } from "@/components/company-logo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import { PurchaseButton } from "@/app/account/purchase-button";
import { RailDialog, RailIcon } from "./train-controls";
import { TrainSearchForm } from "./train-search";
import { cleanTrainValues } from "@/lib/search-box-filters";
import { ManagedSearchBox, useManagedSearch } from "@/components/managed-search";
import { PriceSummary, RouteLine, TrainDetails } from "./train-details";
import {
  countTotal,
  displayDate,
  fa,
  filterOffers,
  filtersFrom,
  installmentMonths,
  money,
  queryFor,
  quotaLabels,
  searchError,
  stateLabels,
  type Catalog,
  type Filters,
  type Journey,
  type Offer,
  durationLabel, wagonLabel,
} from "./train-model";
import { homeMoney } from "@/lib/home-discovery";
import s from "./trains.module.css";
import { TravelDiscovery, DestinationResultsHeading, DestinationGuide } from "@/components/travel-discovery";
import { discoveryImage, buildTravelRegions, emptyTravelDirectory, hasTravelSearch, type TravelDirectory } from "@/lib/travel-discovery";

export function TrainBrowser({
  catalog,
  initial,
  unavailable,
  directory = emptyTravelDirectory,
}: {
  catalog: Catalog;
  initial: Record<string, string>;
  unavailable: boolean;
  directory?: TravelDirectory;
}) {
  const router = useRouter(),
    { offers, content, today } = catalog;
  const { run } = usePurchaseGuard();
  const management = useManagedSearch("train");
  const [draftFilters, setFilters] = useState(() => filtersFrom(initial)),
    [selectedMonths, setSelectedMonths] = useState(() => filtersFrom(initial).months),
    [error, setError] = useState(""),
    [detail, setDetail] = useState<Offer | null>(null),
    [journey, setJourney] = useState<Journey | null>(null),
    [filtersOpen, setFiltersOpen] = useState(true),
    [busy, setBusy] = useState(false);
  const filters = cleanTrainValues(management, draftFilters);
  useEffect(() => {
    const mobile = window.matchMedia("(min-width: 640px) and (max-width: 768px)");
    const update = () => setFiltersOpen(!mobile.matches);
    update();
    mobile.addEventListener("change", update);
    return () => mobile.removeEventListener("change", update);
  }, []);
  const initialKey = JSON.stringify(initial);
  useEffect(() => {
    setFilters(filtersFrom(JSON.parse(initialKey) as Record<string, string>));
    setSelectedMonths(filtersFrom(JSON.parse(initialKey) as Record<string, string>).months);
    setJourney(null);
    setError("");
  }, [initialKey]);
  const applied = useMemo(
    () => cleanTrainValues(management, { ...filtersFrom(JSON.parse(initialKey) as Record<string, string>), months: selectedMonths }),
    [initialKey, selectedMonths, management.settings],
  );
  const browse = initial.results === "1" && !applied.origin && !applied.destination && !applied.date && !applied.return_date;
  const resultError = browse ? "" : searchError(applied, today, { return_date: !management.isShown("return_date") });
  const discoveryOffers = offers.filter(offer => !["closed", "sold_out"].includes(offer.availability)).map(offer => ({ id: offer.id, cardImage: discoveryImage(offer.discovery_image), title: `${offer.origin.city} به ${offer.destination.city}`, city: offer.destination.city, province: offer.destination.province, scope: offer.scope ?? "domestic" as const, country: offer.country, featured: offer.featured, image: offer.image ? `/api/catalog/media/${offer.image}` : "", href: `/trains?${queryFor({ ...filtersFrom({}), origin: offer.origin.id, destination: offer.destination.id, date: offer.departure, months: selectedMonths })}#train-results`, description: `${offer.carrier.title} · ${offer.vehicle.title}` }));
  const regions = buildTravelRegions(discoveryOffers, directory);
  const regionId = initial.region || "";
  const activeRegion = regions.find(region => region.id === regionId);
  const scope = activeRegion?.scope ?? offers.find(o => o.origin.id === applied.origin && o.destination.id === applied.destination)?.scope ?? "domestic";
  const discoveryScope = regions.some(region => region.scope === "international") ? "all" : "domestic";
  const showResults = hasTravelSearch(initial);
  const [editing, setEditing] = useState(Boolean(resultError));
  const shown = resultError ? [] : filterOffers(regionId ? offers.filter(offer => activeRegion?.offerIds.includes(offer.id)) : offers, applied);
  const highlightedOffer = showResults && shown.some(offer => offer.id === initial.home_offer) ? initial.home_offer : "";
  useHomeOfferHighlight("train", highlightedOffer);
  const outbound = offers.find((o) => !o.inquiry && o.id === applied.outbound),
    returning = applied.trip === "round" && Boolean(outbound);
  const intro = content.find((c) => c.placement === "intro");
  const stations = [...new Map(offers.flatMap((offer) => [offer.origin, offer.destination]).map((station) => [station.id, station])).values()];
  const viewedOrigin = stations.find((station) => station.id === applied.origin);
  const viewedDestination = stations.find((station) => station.id === applied.destination);
  function change(patch: Partial<Filters>) {
    setFilters((f) => ({ ...f, ...patch, outbound: "" }));
  }
  function navigate(next: Filters) {
    setError("");
    setEditing(false);
    const query = new URLSearchParams(management.cleanQuery(Object.fromEntries(queryFor(next))));
    query.set("results", "1");
    if (regionId && next.origin === applied.origin && next.destination === applied.destination && next.date === applied.date) query.set("region", regionId);
    router.push(`/trains?${query}#train-results`, { scroll: false });
  }
  async function choose(o: Offer) {
    if (o.inquiry) { setDetail(o); return; }
    const query = queryFor(applied);
    query.set("legs", returning ? `${outbound!.id},${o.id}` : o.id);
    const returnTo = applied.trip === "round" && !returning
      ? `/trains?${queryFor({ ...applied, origin: o.origin.id, destination: o.destination.id, date: o.departure, outbound: o.id })}`
      : `/trains/passengers?${query}`;
    await run(() => chooseEligible(o), { returnTo });
  }
  async function chooseEligible(o: Offer) {
    if (applied.trip === "round" && !returning) {
      navigate({
        ...applied,
        origin: o.origin.id,
        destination: o.destination.id,
        date: o.departure,
        outbound: o.id,
      });
      setDetail(null);
      return;
    }
    setBusy(true);
    setError("");
    setDetail(null);
    try {
      const response = await fetch("/api/trains/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legs: returning ? [outbound!.id, o.id] : [o.id],
          counts: applied.counts,
          private: applied.private,
          months: applied.months,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "محاسبه شرایط کامل نشد.");
      setJourney(data as Journey);
    } catch (e) {
      setError(e instanceof Error ? e.message : "محاسبه شرایط کامل نشد.");
    } finally {
      setBusy(false);
    }
  }
  const distinct = (
    key: "carrier" | "wagon" | "beds" | "grade" | "amenity",
  ) => {
    const values = offers.flatMap((o) =>
      key === "carrier"
        ? [[o.carrier.id, o.carrier.title]]
        : key === "amenity"
          ? (o.vehicle.amenities || "")
              .split("\n")
              .filter(Boolean)
              .map((a) => [a, a])
          : key === "wagon"
            ? [
                [
                  o.vehicle.wagon,
                  o.vehicle.wagon === "saloon" ? "سالنی" : "کوپه‌ای",
                ],
              ]
            : key === "beds"
              ? o.vehicle.beds
                ? [[String(o.vehicle.beds), `${fa(o.vehicle.beds)} تخته`]]
                : []
              : o.vehicle.grade
                ? [[o.vehicle.grade, o.vehicle.grade]]
                : [],
    );
    return [...new Map(values.filter(v => v[0]).map((v) => [v[0], v[1]])).entries()];
  };
  const phone = usePhoneLayout();
  const allRoutes = phone && showResults && !regionId && browse && !returning;
  const renderCard = (o: Offer) => (
    <GroundTicketCard
                  key={o.id} id={`train-offer-${o.id}`} label={`قطار ${o.vehicle.title} به ${o.destination.city}`}
                  highlighted={o.id === highlightedOffer}
                  carrier={{ title: o.carrier.title, logo: companyLogoUrl(o.carrier.image), details: [o.vehicle.title !== o.carrier.title && o.vehicle.title, o.vehicle.number && `قطار ${o.vehicle.number}`].filter(Boolean).join(" · ") }}
                  icon={<RailIcon />} status={stateLabels[o.availability]}
                  departure={{ date: o.departure, label: displayDate(o.departure) }}
                  origin={{ time: o.time, city: o.origin.city, station: o.origin.title }}
                  destination={{ time: o.arrival, city: o.destination.city, station: o.destination.title, note: o.days > 0 ? `${fa(o.days)} روز بعد` : undefined }}
                  duration={durationLabel(o.duration_minutes)}
                  facts={[
                    wagonLabel(o.vehicle),
                    ...[o.vehicle.grade, ...(o.vehicle.amenities || "").split("\n").filter(Boolean).slice(0, 2)].filter(Boolean),
                    !o.inquiry ? quotaLabels[o.quota] : "", ...(applied.private ? ["درخواست دربست"] : []),
                  ].filter(Boolean)}
                  payment={{ cash: o.adult_quote?.principal, interestBps: o.interest_bps, currency: o.adult_quote?.currency,
                    months: selectedMonths, upfront: o.adult_quote?.upfront_extras || 0,
                    cashLabel: o.inquiry?.amount ? `قیمت پایه بلیط: ${homeMoney({ amount: o.inquiry.amount, currency: o.inquiry.currency })}` : o.adult_quote ? `قیمت نقدی بلیط: ${money(o.adult_quote.principal)} · یک بزرگسال، یک مسیر` : undefined }}
                  action={{ inquiryOnly: !!o.inquiry, label: busy ? "در حال بررسی…" : o.availability === "on_request" ? "درخواست استعلام" : "انتخاب قطار",
                    disabled: busy || ["sold_out", "closed"].includes(o.availability), select: () => void choose(o) }}
                  details={{ label: "جزئیات و شرایط سفر", open: () => setDetail(o) }}
                />
  );
  return (
    <div className={s.page}>
      {!resultError && viewedDestination && <TravelViewTracker kind="ticket" transport="train" origin={viewedOrigin?.city || viewedOrigin?.title} destination={viewedDestination.city || viewedDestination.title} scope={scope} />}
      <section className={s.hero} data-page-hero="trains" data-results={showResults || undefined}>
        <div className={s.heroImage}>
          <HeroArtwork loading="lazy"
            src={
              intro?.image
                ? `/api/catalog/media/${intro.image}`
                : "/images/home-hero/hero-train.webp"
            }
            className={intro?.image ? undefined : s.defaultHeroImage}
            alt={intro?.alt || "سفر با قطار"}
            fill
            sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1168px) calc(100vw - 48px), 1120px"
          />
        </div>
        <div className={s.container}>
          <nav className={s.breadcrumb} aria-label="مسیر صفحه">
            <Link href="/home">خانه</Link>
            <span aria-hidden="true">/</span>
            <span>بلیط قطار</span>
          </nav>
          <h1 className={s.srOnly}>بلیط قطار</h1>
        </div>
      </section>
      <div className={s.container}>
        {allRoutes && <GroundHeading service="train" offers={shown} unavailable={!!unavailable} />}
      {showResults && !allRoutes && <SearchOverview title={activeRegion?.name || "جست‌وجوی قطار"} origin={viewedOrigin?.city || viewedOrigin?.title}
          destination={viewedDestination?.city || viewedDestination?.title} start={applied.date} end={applied.trip === "round" ? applied.return_date : ""}
          people={applied.counts.adults + applied.counts.children + applied.counts.infants} open={editing} onToggle={() => setEditing(current => !current)} />}
        <ManagedSearchBox service="train"><section
          className={s.searchPanel} data-catalog={allRoutes || undefined}
          aria-label="جست‌وجوی بلیط قطار"
        >
          <TrainSearchForm catalog={catalog} filters={filters} onChange={change} onError={setError} onSubmit={navigate} />
        </section></ManagedSearchBox>
        {(error || showResults && resultError) && (
          <p role="alert" className={s.error}>
            {error || resultError}
          </p>
        )}
        {!showResults && <TravelDiscovery service="trains" scope={discoveryScope} regions={regions} offers={discoveryOffers} unavailable={unavailable} />}
        {allRoutes && <GroundCatalog service="train" offers={shown} unavailable={!!unavailable} renderCard={renderCard} />}
    {showResults && !allRoutes && <DestinationResultsHeading service="trains" scope={scope} region={activeRegion} />}
        {showResults && !allRoutes && <>
        {returning && outbound && (
          <section className={s.selectedOutbound} aria-label="رفت انتخاب‌شده">
            <div>
              <span className={s.eyebrow}>۱ · رفت انتخاب شد</span>
              <strong>
                {outbound.origin.city} ← {outbound.destination.city} ·{" "}
                {outbound.time}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => navigate({ ...applied, outbound: "" })}
            >
              تغییر رفت
            </button>
            <p>
              اکنون قطار برگشت را انتخاب کن. مبلغ نهایی هر دو مسیر با هم محاسبه
              می‌شود.
            </p>
          </section>
        )}
        <div className={s.sectionHeading}>
          <div>
            <span className={s.eyebrow}>
              {returning ? "۲ · انتخاب برگشت" : "سفر با خیال روشن"}
            </span>
            <h2 id="train-results" tabIndex={-1}>
              {returning
                ? "قطارهای برگشت"
                : content.find((c) => c.placement === "results")?.title ||
                  "قطار مناسب سفرت"}
            </h2>
          </div>
          <span aria-live="polite">{fa(shown.length)} برنامه</span>
        </div>
        <div className={s.resultsLayout}>
          <MobileFilters title="فیلتر و شرایط پرداخت قطار"><aside className={s.sidebar}>
            <PaymentChoiceBox months={selectedMonths} onMonthsChange={months => { setSelectedMonths(months); setFilters(f => ({ ...f, months })); setJourney(null); setDetail(null); navigate({ ...applied, months }); }} />
            <div className={s.filters}>
            <details
              open={filtersOpen}
              onToggle={(event) => setFiltersOpen(event.currentTarget.open)}
            >
              <summary>فیلتر سفر</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigate({ ...filters, outbound: applied.outbound });
                }}
              >
                {(
                  [
                    ["carrier", "شرکت ریلی"],
                    ["wagon", "نوع واگن"],
                    ["beds", "ظرفیت کوپه"],
                    ["grade", "درجه و کلاس"],
                    ["amenity", "امکانات"],
                  ] as const
                ).map(([key, label]) => (
                  <CheckboxFilter key={key} label={label} value={filters[key]} options={distinct(key)} onChange={value=>{const next={...filters,[key]:value};setFilters(next);navigate({...next,outbound:applied.outbound});}}/>
                ))}
                <label>
                  حرکت از ساعت
                  <input
                    type="time"
                    value={filters.departure_after}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        departure_after: e.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  رسیدن تا ساعت
                  <input
                    type="time"
                    value={filters.arrival_before}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        arrival_before: e.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  حداکثر مدت، دقیقه
                  <input
                    type="number"
                    min="1"
                    value={filters.max_duration}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        max_duration: e.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  سقف قسط یک بزرگسال
                  <input
                    type="number"
                    min="0"
                    placeholder="تومان"
                    value={filters.budget}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, budget: e.target.value }))
                    }
                  />
                </label>
                <button type="submit" className={s.secondary}>
                  اعمال فیلترها
                </button>
                <button
                  type="button"
                  className={s.textButton}
                  onClick={() =>
                    navigate({
                      ...applied,
                      carrier: "",
                      wagon: "",
                      beds: "",
                      grade: "",
                      amenity: "",
                      departure_after: "",
                      arrival_before: "",
                      max_duration: "",
                      budget: "",
                    })
                  }
                >
                  پاک‌کردن فیلترها
                </button>
              </form>
            </details>
            </div>
          </aside></MobileFilters>
          <section className={s.results} aria-label="نتایج جست‌وجوی قطار">
            <div className={s.resultToolbar}>
              <span>
                {fa(countTotal(applied.counts))} مسافر ·{" "}
                {quotaLabels[applied.quota]}
              </span>
              <label>
                مرتب‌سازی
                <select
                  value={applied.sort}
                  onChange={(e) =>
                    navigate({ ...applied, sort: e.target.value })
                  }
                >
                  <option value="departure">زمان حرکت</option>
                  <option value="monthly">مبلغ قسط یک بزرگسال</option>
                  <option value="total">جمع کل یک بزرگسال</option>
                  <option value="duration">مدت سفر</option>
                </select>
              </label>
            </div>
            {unavailable ? (
              <div className={s.empty}>
                <RailIcon />
                <h3>دریافت برنامه‌های قطار ممکن نشد</h3>
                <p>ارتباط با خدمات قطار برقرار نیست. کمی بعد دوباره تلاش کن.</p>
                <button
                  type="button"
                  className={s.secondary}
                  onClick={() => router.refresh()}
                >
                  تلاش دوباره
                </button>
              </div>
            ) : !shown.length ? (
              <div className={s.empty}>
                <RailIcon />
                <h3>
                  {offers.length
                    ? "برنامه‌ای با این انتخاب‌ها پیدا نشد"
                    : "هنوز برنامهٔ قطاری منتشر نشده است"}
                </h3>
                <p>
                  نبود برنامه برای یک تاریخ، به معنی تکمیل ظرفیت نیست. مسیر یا
                  تاریخ دیگری را بررسی کن.
                </p>
              </div>
            ) : (
              shown.map(renderCard)
            )}
          </section>
        </div>
        </>}
        <DestinationGuide service="trains" region={activeRegion} />
        {content.filter((c) => ["guide", "faq"].includes(c.placement)).length >
          0 && (
          <section className={s.editorial}>
            {content
              .filter((c) => ["guide", "faq"].includes(c.placement))
              .map((c) =>
                c.placement === "faq" ? (
                  <details key={c.id}>
                    <summary>{c.title}</summary>
                    <p>{c.body || c.summary}</p>
                  </details>
                ) : (
                  <article key={c.id}>
                    <h2>{c.title}</h2>
                    <p>{c.body || c.summary}</p>
                  </article>
                ),
              )}
          </section>
        )}
      </div>
      {detail && (
        <TrainDetails
          offer={detail}
          onClose={() => setDetail(null)}
          onSelect={() => void choose(detail)}
        />
      )}{" "}
      {journey && (
        <RailDialog
          title="خلاصه انتخاب سفر"
          onClose={() => setJourney(null)}
          wide
        >
          {journey.legs.map((leg, i) => (
            <div key={leg.offer.id} className={s.summaryLeg}>
              <h3>
                {i ? "برگشت" : "رفت"} · {leg.offer.vehicle.title}
              </h3>
              <RouteLine offer={leg.offer} />
              <p>
                {fa(leg.seats)} جایگاه مسافر
                {journey.private
                  ? ` · ${fa(leg.compartments)} کوپه دربست · ${fa(leg.empty_places)} جایگاه خالی`
                  : ""}
              </p>
            </div>
          ))}
          {journey.quote ? (
            <PriceSummary
              quote={journey.quote} interestBps={journey.legs[0]?.offer.interest_bps}
              label={`جمع ${fa(countTotal(journey.counts))} مسافر و ${fa(journey.legs.length)} مسیر${journey.private ? " با کوپه دربست" : ""}`}
            />
          ) : (
            <p className={s.notice}>
              این ترکیب نیازمند استعلام است؛ قیمت قطعی نمایش داده نمی‌شود.
            </p>
          )}
          <p className={s.note}>
            پس از ثبت تاریخ تولد، گروه سنی هر مسیر و مبلغ دوباره بررسی می‌شوند.
          </p>
          <PurchaseButton
            className={s.primary}
            href={`/trains/passengers?${queryFor(applied)}&legs=${journey.legs.map(l => l.offer.id).join(",")}`}
          >
            ادامه و اطلاعات مسافران
          </PurchaseButton>
        </RailDialog>
      )}
    </div>
  );
}
