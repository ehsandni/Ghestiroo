"use client";

import { LoadingPlaceholder } from "./loading-placeholder";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { homeMoney, homeServiceNames, homeServicePaths, type HomeDiscovery, type HomeService } from "@/lib/home-discovery";
import type { HomeFlightPicks } from "@/lib/home-flight-picks";
import type { FlightScope } from "@/lib/flights";
import { visaTypeNames } from "@/lib/visa-search";
import { normalizePlace } from "@/lib/travel-discovery";
import { DestinationPhoto } from "./destination-photo";
import { HomeSearchIcon } from "./home-search-icon";
import s from "./phone-home-results.module.css";

type Status = { error: string; retry: () => void };
type Selection = Status & { scope: FlightScope };

function Arrow() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 12H4m7-7-7 7 7 7" />
  </svg>;
}

function Results({ service, title, all, loading, error, retry, children }: Status & {
  service: HomeService; title: string; all?: { href: string; label: string }; loading: boolean; children: ReactNode;
}) {
  const id = useId();
  return <section id="home-service-results" className={s.section} data-home-results={service} aria-labelledby={id} aria-busy={loading}>
    <header className={s.heading}>
      <h2 id={id}>{title}</h2>
      {all && <Link href={all.href} prefetch={false}>{all.label} <Arrow /></Link>}
    </header>
    {error ? <div role="alert" className={s.message}>
      <p>{error}</p><button type="button" onClick={retry}>تلاش دوباره</button>
    </div> : loading ? <LoadingPlaceholder layout={service === "bus" || service === "train" ? "routes" : "cards"} label={`در حال دریافت اطلاعات ${homeServiceNames[service]}…`} />
      : children}
  </section>;
}

function Cover({ src, name }: { src?: string; name: string }) {
  return <div className={s.cover} aria-hidden="true">
    <DestinationPhoto key={src} src={src} alt={name} />
  </div>;
}

// Touch and trackpad scrolling stay native. A mouse can also drag the row.
function CardRow({ label, children, tickets = false }: { label: string; children: ReactNode; tickets?: boolean }) {
  const start = useRef<{ x: number; left: number } | null>(null);
  const touchX = useRef(0);
  const dragged = useRef(false);
  return <div className={tickets ? s.routes : s.rail} role="group" aria-label={label}
    onFocus={event => {
      if (event.target.matches("a:focus-visible")) {
        const row = event.currentTarget;
        const offset = event.target.getBoundingClientRect().right - row.getBoundingClientRect().right;
        row.scrollBy({ left: offset, behavior: "instant" });
      }
    }}
    onTouchStart={event => { touchX.current = event.touches[0].clientX; dragged.current = false; }}
    onTouchEnd={event => { if (Math.abs(event.changedTouches[0].clientX - touchX.current) > 10) dragged.current = true; }}
    onDragStart={event => event.preventDefault()}
    onPointerDown={event => {
      dragged.current = false;
      const row = event.currentTarget;
      if (event.pointerType === "mouse" && event.button === 0 && row.scrollWidth > row.clientWidth) {
        start.current = { x: event.clientX, left: row.scrollLeft };
      }
    }}
    onPointerMove={event => {
      if (!start.current || event.pointerType !== "mouse" || !(event.buttons & 1)) return;
      const row = event.currentTarget;
      const delta = event.clientX - start.current.x;
      if (!dragged.current && Math.abs(delta) < 6) return;
      if (!dragged.current) {
        row.setPointerCapture(event.pointerId);
        row.setAttribute("data-dragging", "");
        dragged.current = true;
      }
      row.scrollLeft = start.current.left - delta;
    }}
    onPointerUp={() => { start.current = null; }}
    onLostPointerCapture={event => {
      start.current = null;
      event.currentTarget.removeAttribute("data-dragging");
    }}
    onClickCapture={event => {
      if (dragged.current && event.detail) event.preventDefault();
    }}>
    {children}
  </div>;
}

function VisaCards({ result, country }: { result: HomeDiscovery; country?: string }) {
  const [choice, setSelected] = useState<string>();
  const typeNames: Record<string, string> = visaTypeNames;
  const available = new Set(result.cards.map(card => card.visaType || "other"));
  const types = [...new Set(["tourist", "business", ...available])].filter(type => available.has(type));
  const selected = choice && available.has(choice) ? choice : types[0];
  const cards = result.cards.filter(card => country
    ? normalizePlace(card.country || card.title) === normalizePlace(country)
    : (card.visaType || "other") === selected);
  const pictures = new Map(result.destinations.map(dest => [dest.name, dest.image]));
  return <>
    {!country && types.length > 0 && <div role="group" aria-label="نوع ویزا" className={s.visaTabs}>
      {types.map(type => <button key={type} type="button" aria-pressed={selected === type} onClick={() => setSelected(type)}>
        <HomeSearchIcon name={type === "tourist" ? "tour" : "visa"} />
        {type === "other" ? "سایر ویزاها" : `ویزای ${typeNames[type] || type}`}
      </button>)}
    </div>}
    {!cards.length ? <p className={s.message} role="status">{country ? `فعلاً ویزایی برای ${country} موجود نیست.` : "فعلاً ویزایی از این نوع موجود نیست."}</p>
      : <CardRow key={country || selected} label={country ? `ویزاهای ${country}` : "ویزاهای کشورها"}>
        {cards.map(card => {
          const country = card.country || card.title;
          return <Link key={card.id} href={card.href} prefetch={false} className={s.card}>
            <Cover src={card.image || pictures.get(country)} name={country} />
            <div className={s.body}>
              <h3>{country}</h3>
              <div className={s.processing}>
                <span><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" /></svg>زمان تقریبی بررسی</span>
                <strong>{card.description || "پس از بررسی مدارک اعلام می‌شود"}</strong>
              </div>
              <div className={s.cost}><span>هزینهٔ هر نفر</span><strong>{card.amounts.map(homeMoney).join(" + ") || "استعلام قیمت"}</strong></div>
              <span className={s.action}>شرایط و مدارک ویزا <Arrow /></span>
            </div>
          </Link>;
        })}
      </CardRow>}
  </>;
}

export function PhoneDestinations({ service, scope, result, visaSelection, ...status }: Selection & {
  service: "tour" | "hotel" | "visa"; result: HomeDiscovery | null; visaSelection?: { country: string };
}) {
  useEffect(() => {
    if (service !== "visa" || !visaSelection || (!result && !status.error)) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("home-service-results")?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [service, visaSelection, result, status.error]);
  const tour = service === "tour";
  const title = service === "visa" ? "هزینه و زمان بررسی ویزا" : !tour ? scope === "domestic" ? "هتل‌های ایران" : "هتل‌های کشورها"
    : scope === "domestic" ? "مقصد سفرتان را انتخاب کنید" : "کشور مقصد سفرتان را انتخاب کنید";
  const base = homeServicePaths[service];
  const query = { [tour ? "type" : "scope"]: scope };
  return <Results service={service} title={title} loading={!result && !status.error} {...status}
    all={tour ? { label: "همه تورها", href: "/tours?view=all" } : service === "hotel" ? { label: "همه هتل‌ها", href: "/hotels?view=all&results=1" } : undefined}>
    {result && (service === "visa" ? <VisaCards result={result} country={visaSelection?.country} />
      : !result.destinations.length ? <p className={s.message} role="status">هنوز گزینه‌ای در این بخش ثبت نشده است</p>
      : <CardRow label={title}>
        {result.destinations.map(dest => <Link key={dest.id} className={s.card} prefetch={false}
          href={`${base}?${new URLSearchParams({ ...query, region: dest.id, results: "1" })}`}>
          <Cover src={dest.image} name={dest.imageAlt || dest.name} />
          <div className={s.body}>
            <h3>{dest.name}</h3>
            <span className={s.count}>{dest.count.toLocaleString("fa-IR")} {homeServiceNames[service]}</span>
            <span className={s.action}>{tour ? "مشاهده تورها" : "مشاهده هتل‌ها"} <Arrow /></span>
          </div>
        </Link>)}
      </CardRow>)}
  </Results>;
}

const filters = [["all", "همه"], ["domestic", "داخلی"], ["international", "خارجی"]] as const;

export function PhoneRoutes({ service, scope, data, ...status }: Selection & {
  service: "flight" | "train" | "bus"; data: HomeFlightPicks | null;
}) {
  const [filter, setFilter] = useState<FlightScope | "all">("all");
  const flight = service === "flight";
  const title = flight ? "قیمت بلیط هواپیما بر اساس مسیر" : service === "bus" ? "سرویس‌های اتوبوس" : "قطارهای موجود";
  const all = {
    label: flight ? "همه پروازها" : service === "bus" ? "همه اتوبوس‌ها" : "همه قطارها",
    href: flight ? "/flights?view=all&results=1" : `${homeServicePaths[service]}?scope=${scope}&results=1`,
  };
  const routes = data?.groups.filter(group => filter === "all" || group.scope === filter)
    .flatMap(group => group.routes.flatMap(route => route.amount && route.href
      ? [{ group, route, amount: route.amount, href: route.href }] : [])) || [];
  return <Results service={service} title={title} all={all} loading={!data && !status.error} {...status}>
    {flight && <div role="group" aria-label="نوع مسیر پرواز" className={s.filters}>
      {filters.map(([value, name]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{name}</button>)}
    </div>}
    {!routes.length ? <p className={s.message} role="status">فعلاً بلیتی برای نمایش موجود نیست.</p>
      : <CardRow tickets key={filter} label={`مسیرهای ${homeServiceNames[service]}`}>
        {routes.map(({ group, route, href, amount }) =>
          <Link className={s.ticket} key={`${group.scope}-${group.id}-${route.destination}-${route.currency}`} href={href} prefetch={false}>
            <div className={s.journey}>
              <div><small>مبدأ</small><strong>{group.origin}</strong>{group.code && <bdi>{group.code}</bdi>}</div>
              <span><HomeSearchIcon name={service} /></span>
              <div><small>مقصد</small><strong>{route.destination}</strong>{route.destinationCode && <bdi>{route.destinationCode}</bdi>}</div>
            </div>
            {route.detail && <small>{route.detail}</small>}
            <div className={s.fare}><small>شروع قیمت از</small><strong>{homeMoney({ amount, currency: route.currency })}</strong></div>
            <span className={s.cta}>جست‌وجوی {homeServiceNames[service]} <Arrow /></span>
          </Link>)}
      </CardRow>}
  </Results>;
}
