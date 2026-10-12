"use client";
import Image from "next/image";
import { CompanyLogo, companyLogoUrl } from "@/components/company-logo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import { PurchaseButton } from "@/app/account/purchase-button";
import {
  PassengerPicker,
  RailDialog,
  RailIcon,
  StationPicker,
  TravelDatePicker,
} from "./train-controls";
import { PriceSummary, RouteLine, TrainDetails } from "./train-details";
import {
  countTotal,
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
} from "./train-model";
import s from "./trains.module.css";

export function TrainBrowser({
  catalog,
  initial,
  unavailable,
}: {
  catalog: Catalog;
  initial: Record<string, string>;
  unavailable: boolean;
}) {
  const router = useRouter(),
    { offers, content, today } = catalog;
  const { run } = usePurchaseGuard();
  const [filters, setFilters] = useState(() => filtersFrom(initial)),
    [selectedMonths, setSelectedMonths] = useState(() => filtersFrom(initial).months),
    [error, setError] = useState(""),
    [detail, setDetail] = useState<Offer | null>(null),
    [journey, setJourney] = useState<Journey | null>(null),
    [filtersOpen, setFiltersOpen] = useState(true),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 768px)");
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
    () => ({ ...filtersFrom(JSON.parse(initialKey) as Record<string, string>), months: selectedMonths }),
    [initialKey, selectedMonths],
  );
  const resultError = searchError(applied, today);
  const shown = resultError ? [] : filterOffers(offers, applied);
  const outbound = offers.find((o) => o.id === applied.outbound),
    returning = applied.trip === "round" && Boolean(outbound);
  const intro = content.find((c) => c.placement === "intro");
  const stations = [
    ...new Map(
      offers
        .flatMap((o) => [o.origin, o.destination])
        .map((station) => [station.id, station]),
    ).values(),
  ];
  const origins = stations.filter(
    (station) =>
      offers.some((o) => o.origin.id === station.id) ||
      station.id === filters.origin,
  );
  const viewedOrigin = stations.find(station => station.id === applied.origin);
  const viewedDestination = stations.find(station => station.id === applied.destination);
  const destinations = stations.filter(
    (station) =>
      !filters.origin ||
      offers.some(
        (o) =>
          o.origin.id === filters.origin && o.destination.id === station.id,
      ) ||
      station.id === filters.destination,
  );
  const matching = offers.filter(
    (o) =>
      (!filters.origin || o.origin.id === filters.origin) &&
      (!filters.destination || o.destination.id === filters.destination),
  );
  const policies = matching.map((o) => o.policy).filter((p) => p !== null);
  const policy =
    policies.length &&
    policies.every(
      (p) =>
        p.infant_months === policies[0].infant_months &&
        p.child_months === policies[0].child_months &&
        p.max_people === policies[0].max_people &&
        p.companion_years === policies[0].companion_years &&
        p.infants_per_companion === policies[0].infants_per_companion,
    )
      ? policies[0]
      : null;
  const routes = [
    ...new Map(
      offers.map((o) => [`${o.origin.id}:${o.destination.id}`, o]),
    ).values(),
  ];
  function change(patch: Partial<Filters>) {
    setFilters((f) => ({ ...f, ...patch, outbound: "" }));
  }
  function navigate(next: Filters) {
    setError("");
    router.push(`/trains?${queryFor(next)}`, { scroll: false });
  }
  async function choose(o: Offer) {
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
    return [...new Map(values.map((v) => [v[0], v[1]])).entries()];
  };
  return (
    <div className={s.page}>
      {!resultError && viewedDestination && <TravelViewTracker kind="ticket" transport="train" origin={viewedOrigin?.city || viewedOrigin?.title} destination={viewedDestination.city || viewedDestination.title} scope="domestic" />}
      <section className={s.hero}>
        <div className={s.heroImage}>
          <Image
            src={
              intro?.image
                ? `/api/catalog/media/${intro.image}`
                : "/images/home-hero/hero-train.webp"
            }
            className={intro?.image ? undefined : s.defaultHeroImage}
            alt={intro?.alt || "سفر با قطار"}
            fill
            sizes="(max-width: 760px) 100vw, (max-width: 1080px) 75vw, 65vw"
            preload
          />
        </div>
        <div className={s.container}>
          <nav className={s.breadcrumb} aria-label="مسیر صفحه">
            <Link href="/home">خانه</Link>
            <span aria-hidden="true">/</span>
            <span>بلیط قطار</span>
          </nav>
          <div className={s.heroCopy}>
            <span className={s.eyebrow}>
              <RailIcon /> سفر با قطار
            </span>
            <h1>{intro?.title || "از مسیر سفر لذت ببر."}</h1>
            <p>
              {intro?.summary ||
                "قطارت را انتخاب کن؛ هزینهٔ سفر را با یک پیش‌پرداخت و اقساط ۳ تا ۱۲ماهه برنامه‌ریزی کن."}
            </p>
            <span className={s.heroNote}>
              انتخاب روشن، پرداخت قابل برنامه‌ریزی
            </span>
          </div>
        </div>
      </section>
      <div className={s.container}>
        <section
          className={s.searchPanel}
          aria-labelledby="rail-search-heading"
        >
          <div className={s.searchTop}>
            <h2 id="rail-search-heading">جست‌وجوی بلیط قطار</h2>
            <div className={s.quotaSwitch} role="group" aria-label="سهمیه مسافران">
              {[
                "general",
                ...new Set(offers.map((o) => o.quota).filter((q) => q !== "general")),
              ].map((q) => (
                <button
                  type="button"
                  key={q}
                  aria-pressed={filters.quota === q}
                  onClick={() => change({ quota: q })}
                >
                  {quotaLabels[q]}
                </button>
              ))}
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const message = searchError(filters, today);
              if (message) {
                setError(message);
                return;
              }
              navigate({ ...filters, outbound: "" });
            }}
          >
            <div className={s.settings}>
              <div className={s.segments} role="group" aria-label="نوع سفر">
                {[
                  ["one", "یک‌طرفه"],
                  ["round", "رفت‌وبرگشت"],
                ].map(([value, label]) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={filters.trip === value}
                    onClick={() => change({ trip: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {offers.some((o) => o.private_compartment) && (
                <label className={s.checkbox}>
                  <input
                    type="checkbox"
                    checked={filters.private}
                    onChange={(e) => change({ private: e.target.checked })}
                  />
                  کوپه دربست می‌خواهم
                </label>
              )}
              <span className={s.settingsNote}>
                پیش‌پرداخت + {fa(filters.months)} قسط
              </span>
            </div>
            <div
              className={`${s.searchFields} ${filters.trip === "round" ? s.roundSearch : ""}`}
            >
              <StationPicker
                label="مبدأ"
                value={filters.origin}
                options={origins}
                onChange={(id) => change({ origin: id, destination: "" })}
              />
              <button
                type="button"
                className={s.swap}
                aria-label="جابه‌جایی مبدأ و مقصد"
                onClick={() =>
                  change({
                    origin: filters.destination,
                    destination: filters.origin,
                  })
                }
              >
                <RailIcon kind="swap" />
              </button>
              <StationPicker
                label="مقصد"
                value={filters.destination}
                options={destinations}
                onChange={(id) => change({ destination: id })}
              />
              <TravelDatePicker
                label="تاریخ رفت"
                value={filters.date}
                min={today}
                onChange={(date) =>
                  change({
                    date,
                    return_date:
                      filters.return_date < date ? "" : filters.return_date,
                  })
                }
              />
              {filters.trip === "round" && (
                <TravelDatePicker
                  label="تاریخ برگشت"
                  value={filters.return_date}
                  min={filters.date || today}
                  onChange={(return_date) => change({ return_date })}
                />
              )}
              <PassengerPicker
                value={filters.counts}
                onChange={(counts) => change({ counts })}
                policy={policy}
                seatSupported={policies.some((p) => p.infant_seat)}
              />
              <button className={s.primary} type="submit">
                <RailIcon kind="search" />
                جست‌وجو
              </button>
            </div>
          </form>
        </section>
        {(error || resultError) && (
          <p role="alert" className={s.error}>
            {error || resultError}
          </p>
        )}
        {routes.length > 0 && (
          <section className={s.destinations}>
            <div className={s.sectionHeading}>
              <h2>
                {content.find((c) => c.placement === "destinations")?.title ||
                  "مسیر بعدی تو کجاست؟"}
              </h2>
              <span>از برنامه‌های منتشرشده</span>
            </div>
            <div
              className={s.destinationStrip}
              role="region"
              aria-label="مسیرهای پیشنهادی قطار"
              tabIndex={0}
            >
              {routes.map((o) => (
                <button
                  type="button"
                  key={`${o.origin.id}:${o.destination.id}`}
                  onClick={() =>
                    navigate({
                      ...applied,
                      origin: o.origin.id,
                      destination: o.destination.id,
                      date: o.departure,
                      outbound: "",
                    })
                  }
                >
                  <span className={s.routeGlyph}>
                    <RailIcon />
                  </span>
                  <span>
                    <b>{o.destination.city}</b>
                    <small>از {o.origin.city}</small>
                  </span>
                  <span aria-hidden="true">←</span>
                </button>
              ))}
            </div>
          </section>
        )}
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
            <h2>
              {returning
                ? "قطارهای برگشت"
                : content.find((c) => c.placement === "results")?.title ||
                  "قطار مناسب سفرت"}
            </h2>
          </div>
          <span aria-live="polite">{fa(shown.length)} برنامه</span>
        </div>
        <div className={s.resultsLayout}>
          <aside className={s.sidebar}>
            <section className={s.installmentPanel} aria-labelledby="rail-installment-heading">
              <div className={s.installmentHeading}>
                <span className={s.installmentIcon} aria-hidden="true">◷</span>
                <div><span className={s.installmentKicker}>پرداخت به سبک تو</span><h3 id="rail-installment-heading">چند ماهه بپردازی؟</h3></div>
              </div>
              <p>مدت دلخواهت را انتخاب کن و مبلغ قسط بلیط‌ها را ببین.</p>
              <div className={s.installmentOptions} role="group" aria-label="مدت اقساط">
                {installmentMonths.map((months) => (
                  <button type="button" key={months} aria-pressed={selectedMonths === months}
                    aria-label={`اقساط ${fa(months)} ماهه`}
                    onClick={() => {
                      setSelectedMonths(months);
                      setFilters((f) => ({ ...f, months }));
                      setJourney(null);
                      setDetail(null);
                      navigate({ ...applied, months });
                    }}>
                    <strong>{fa(months)}</strong><span>ماهه</span>
                    {months === catalog.default_months && <small>مبنا</small>}
                  </button>
                ))}
              </div>
              <div className={s.installmentSelected} role="status" aria-live="polite">
                <span aria-hidden="true">✓</span> قیمت‌ها با {fa(selectedMonths)} قسط ماهانه
              </div>
              <small className={s.installmentFootnote}>پیش‌پرداخت و جمع کل را روی هر بلیط ببین.</small>
            </section>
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
                  <label key={key}>
                    {label}
                    <select
                      value={filters[key]}
                      onChange={(e) =>
                        setFilters((f) => ({ ...f, [key]: e.target.value }))
                      }
                    >
                      <option value="">همه</option>
                      {distinct(key).map(([value, title]) => (
                        <option key={value} value={value}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </label>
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
          </aside>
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
              shown.map((o) => (
                <article
                  key={o.id}
                  className={s.card}
                  aria-label={`قطار ${o.vehicle.title} به ${o.destination.city}`}
                >
                  <div className={s.cardHeader}>
                    <div className={s.carrier}>
                      <CompanyLogo src={companyLogoUrl(o.carrier.image)} name={o.carrier.title} className={s.carrierIcon} fallback={<RailIcon />} />
                      <div>
                        <h3>{o.vehicle.title}</h3>
                        <span>
                          {o.carrier.title} · قطار {o.vehicle.number}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`${s.status} ${o.availability !== "available" ? s.mutedStatus : ""}`}
                    >
                      {stateLabels[o.availability]}
                    </span>
                  </div>
                  <div className={s.cardBody}>
                    <div className={s.cardJourney}>
                      <RouteLine offer={o} />
                      <div className={s.tags}>
                        <span>
                          {o.vehicle.wagon === "saloon"
                            ? "واگن سالنی"
                            : `کوپه ${fa(o.vehicle.beds || 0)} تخته`}
                        </span>
                        {o.vehicle.grade && <span>{o.vehicle.grade}</span>}
                        {(o.vehicle.amenities || "")
                          .split("\n")
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((a) => (
                            <span key={a}>{a}</span>
                          ))}
                      </div>
                    </div>
                    <div className={s.cardPrice}>
                      {o.adult_quote ? (
                        <>
                          <small>برای یک بزرگسال · یک مسیر</small>
                          <b>جمع کل {money(o.adult_quote.total)}</b>
                          <span>
                            پیش‌پرداخت {money(o.adult_quote.down_payment)}
                          </span>
                          <strong>
                            {money(o.adult_quote.monthly_installment)}
                            <small>هر یک از {fa(o.adult_quote.months)} قسط</small>
                          </strong>
                        </>
                      ) : (
                        <p>
                          {["sold_out", "closed"].includes(o.availability)
                            ? "در حال حاضر قابل درخواست نیست"
                            : "قیمت پس از استعلام شرایط"}
                        </p>
                      )}
                      <button
                        type="button"
                        className={s.primary}
                        disabled={
                          busy ||
                          ["sold_out", "closed"].includes(o.availability)
                        }
                        onClick={() => void choose(o)}
                      >
                        {busy
                          ? "در حال بررسی…"
                          : o.availability === "on_request"
                            ? "درخواست استعلام"
                            : "انتخاب قطار"}
                      </button>
                    </div>
                  </div>
                  <div className={s.cardFooter}>
                    <span>
                      {quotaLabels[o.quota]}
                      {applied.private ? " · درخواست دربست" : ""}
                    </span>
                    <button
                      type="button"
                      className={s.textButton}
                      onClick={() => setDetail(o)}
                    >
                      جزئیات و شرایط سفر <span aria-hidden="true">←</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        </div>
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
              quote={journey.quote}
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
