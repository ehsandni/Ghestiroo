"use client";

import { fetchHomeResults } from "@/lib/home-request";

import Image from "next/image";
import { catalogImage } from "@/lib/catalog-image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { homeMoney, homeServiceNames, homeServicePaths, type HomeDiscovery, type HomeService } from "@/lib/home-discovery";
import { HomeSearchIcon } from "./home-search-icon";
import s from "./home-service-results.module.css";
import { DestinationPhoto } from "./destination-photo";
import { usePhoneLayout } from "./use-phone-layout";
import { PhoneDestinations } from "./phone-home-results";

function Photo({ src, service }: { src?: string; service: HomeService }) {
  const [failed, setFailed] = useState(false);
  const fallback = `/images/home-hero/hero-${service === "tour" ? "tour-international" : service}.webp`;
  return <Image src={catalogImage(!failed && src || fallback,640)} onError={() => setFailed(true)} alt="" fill loading="lazy" unoptimized sizes="(max-width: 640px) 100vw, (max-width: 1000px) 48vw, 350px" />;
}

export function HomeServiceResults({ service, scope, search, onSearch, visaSelection, onStaySearch }: {
  onStaySearch?: (data: NonNullable<HomeDiscovery["searchOptions"]>) => void;
  service: HomeService; scope: "domestic" | "international"; search?: string; visaSelection?: { country: string }; onSearch: (href?: string) => void;
}) {
  const heading = useId();
  const phone = usePhoneLayout();
  const [result, setResult] = useState<HomeDiscovery | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const currentRequest = useRef(0);
  const name = homeServiceNames[service];
  const base = homeServicePaths[service];
  const query = new URLSearchParams(search?.split("?")[1]?.split("#")[0] || "");
  query.set(service === "tour" ? "type" : "scope", scope);
  const apiQuery = new URLSearchParams(query);
  if (phone && service === "visa" && !search) apiQuery.set("view", "visas");
  apiQuery.set("service", service); apiQuery.set("scope", scope); apiQuery.set("searched", search ? "1" : "0");
  const requestKey = apiQuery.toString();
  useEffect(() => {
    const request = ++currentRequest.current;
    const controller = new AbortController();
    setResult(null); setError(""); setExpanded(false);
    fetchHomeResults(`/api/home/discovery?${requestKey}`, controller.signal).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "دریافت اطلاعات انجام نشد.");
      if (request !== currentRequest.current || controller.signal.aborted) return;
      setResult(data as HomeDiscovery);
      if (data.searchOptions) onStaySearch?.(data.searchOptions);
    }).catch(reason => {
      if (!controller.signal.aborted && request === currentRequest.current) setError(reason?.name === "TimeoutError" ? "دریافت اطلاعات بیش از حد طول کشید. دوباره تلاش کنید." : reason instanceof Error ? reason.message : "خطا در دریافت اطلاعات");
    });
    return () => controller.abort();
  }, [requestKey, retry, onStaySearch]);
  function choose(region: string) {
    const params = new URLSearchParams({ [service === "tour" ? "type" : "scope"]: scope, region, results: "1" });
    if (service === "visa") {
      params.delete("region");
      const destination = result?.destinations.find(item => item.id === region)?.name;
      if (destination && destination !== "سایر مقصدها") params.set("query", destination);
    }
    onSearch(`${base}?${params}`);
  }
  function page(value: number) { const next = new URLSearchParams(query); next.set("page", String(value)); onSearch(`${base}?${next}`); }
  const tourDestinations = service === "tour" && !search;
  const activeDestination = result?.destinations.find(item => item.id === query.get("region"));
  if (phone && !search && (service === "tour" || service === "hotel" || service === "visa")) {
    return <PhoneDestinations service={service} scope={scope} result={result} visaSelection={visaSelection} error={error} retry={() => setRetry(value => value + 1)} />;
  }
  return <section id="home-service-results" tabIndex={-1} className={s.section} aria-labelledby={heading} data-home-results={service} aria-busy={!result && !error}>
    <header className={s.header}><div>{!tourDestinations && <span className={s.eyebrow}><HomeSearchIcon name={service} />{name} · {scope === "domestic" ? "داخلی" : "خارجی"}</span>}
      <h2 id={heading}>{search ? activeDestination ? `${name}های ${activeDestination.name}` : `نتایج جست‌وجوی ${name}` : `${name}های ${scope === "domestic" ? "مقصدهای ایران" : "کشورهای جهان"}`}</h2>
      {!tourDestinations && search && <p>گزینه‌های منتشرشده، متناسب با انتخاب شما</p>}</div>
      {search ? <button type="button" onClick={() => onSearch()}>بازگشت به مقصدها ←</button> : <Link href={`${base}?${query}`} prefetch={false}>همهٔ {name}ها ←</Link>}
    </header>
    <div className={tourDestinations ? s.tourPanel : s.panel}>
      {error ? <div className={s.empty} role="alert"><HomeSearchIcon name={service} /><h3>اطلاعات موقتاً در دسترس نیست</h3><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>
        : !result ? <div className={s.loading} role="status"><span className={s.srOnly}>در حال دریافت {name}ها</span>{[1, 2, 3].map(n => <div key={n} />)}</div>
        : result.error ? <div className={s.empty} role="alert"><h3>انتخاب‌ها را دوباره بررسی کن</h3><p>{result.error}</p><button type="button" onClick={() => onSearch()}>مشاهدهٔ مقصدها</button></div>
        : search && result.cards.length ? <>
          <p className={s.count} role="status">{result.total.toLocaleString("fa-IR")} {name} مطابق انتخاب شما</p>
          <div className={s.results}>{result.cards.map(card => <article key={card.id} className={s.offer}>
            <Link href={card.href} className={s.offerPhoto} prefetch={false} aria-label={`جزئیات ${card.title}`}><Photo key={card.cardImage || card.image} src={card.cardImage || card.image} service={service} /></Link>
            <div className={s.offerBody}><small>{[card.city, card.country].filter(Boolean).join(" · ")}</small><h3><Link href={card.href} prefetch={false}>{card.title}</Link></h3><p>{card.description}</p>
              <div className={s.price}><span>مبلغ کل از</span><strong>{card.amounts.length ? card.amounts.map(homeMoney).join(" + ") : "پس از استعلام"}</strong></div>
              {card.down && card.monthly && <dl className={s.payment}><div><dt>پیش‌پرداخت</dt><dd>{card.down}</dd></div><div><dt>{card.months?.toLocaleString("fa-IR")} قسط ماهانه</dt><dd>{card.monthly}</dd></div></dl>}
              <Link href={card.href} className={s.details} prefetch={false}>مشاهدهٔ جزئیات <span aria-hidden="true">←</span></Link>
            </div></article>)}</div>
          {result.pages > 1 && <nav className={s.pagination} aria-label={`صفحه‌بندی ${name}ها`}><button type="button" disabled={result.page <= 1} onClick={() => page(result.page - 1)}>قبلی</button><span>{result.page.toLocaleString("fa-IR")} از {result.pages.toLocaleString("fa-IR")}</span><button type="button" disabled={result.page >= result.pages} onClick={() => page(result.page + 1)}>بعدی</button></nav>}
        </> : !search && result.destinations.length ? <>
          <div className={s.destinations}>{(expanded ? result.destinations : result.destinations.slice(0, 6)).map(destination => <button type="button" className={tourDestinations ? s.tourCard : s.destination} key={destination.id} onClick={() => choose(destination.id)}>
            {tourDestinations ? <>
              <div className={s.tourCover}>
                <DestinationPhoto key={destination.image} src={destination.image} alt={destination.imageAlt || destination.name} />
                <h3>{destination.name}</h3>
              </div>
              <div className={s.tourFooter}>
                <div><span>{destination.count.toLocaleString("fa-IR")} تور</span>
                  <strong>{destination.starting.length ? "از " + destination.starting.map(homeMoney).join(" / ") : "مشاهدهٔ تورها"}</strong>
                </div>
                <span className={s.tourArrow} aria-hidden="true">←</span>
              </div>
            </> : <><div className={s.destinationPhoto}><DestinationPhoto key={destination.image} src={destination.image} alt={destination.imageAlt || destination.name} /></div><div className={s.destinationBody}><h3>{destination.name}</h3><p>{destination.count.toLocaleString("fa-IR")} {name} منتشرشده</p><div className={s.destinationPrice}><strong>{destination.starting.length ? destination.starting.map(homeMoney).join(" / ") : "مشاهدهٔ نرخ‌ها"}</strong></div><span className={s.arrow} aria-hidden="true">←</span></div>
            </>}
          </button>)}</div>
          {!expanded && result.destinations.length > 6 && <button type="button" className={s.more} onClick={() => setExpanded(true)}>نمایش همهٔ مقصدها ({result.destinations.length.toLocaleString("fa-IR")})</button>}
        </> : <div className={s.empty} role="status"><HomeSearchIcon name={service} /><h3>{search && result.inventory ? "گزینه‌ای مطابق جست‌وجوی شما پیدا نشد" : "هنوز گزینه‌ای در این بخش ثبت نشده است"}</h3><p>{search && result.inventory ? "مقصد، تاریخ یا فیلترها را تغییر بده و دوباره جست‌وجو کن." : "پس از انتشار اطلاعات این خدمت، مقصدها و گزینه‌ها همین‌جا نمایش داده می‌شوند."}</p>{search && <button type="button" onClick={() => onSearch()}>بازگشت به مقصدها</button>}</div>}
    </div>
  </section>;
}
