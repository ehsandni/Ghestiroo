"use client";

import { fetchHomeResults } from "@/lib/home-request";

import Image from "next/image";
import { homeMoney } from "@/lib/home-discovery";
import { catalogImage } from "@/lib/catalog-image";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { flightDate, type FlightScope } from "@/lib/flights";
import type { HomeFlightPicks as Picks } from "@/lib/home-flight-picks";
import { HomeSearchIcon } from "./home-search-icon";
import s from "./home-transport-picks.module.css";
import { usePhoneLayout } from "./use-phone-layout";
import { PhoneRoutes } from "./phone-home-results";

type PickService = "flight" | "train" | "bus";
const labels = { flight: "پرواز", train: "قطار", bus: "اتوبوس" };
const paths = { flight: "/flights", train: "/trains", bus: "/buses" };

function RoutePhoto({ src, service }: { src: string; service: PickService }) {
  const [failed, setFailed] = useState(false);
  return <Image fill alt="" src={catalogImage(!failed && src || `/images/home-hero/hero-${service}.webp`, 640)} onError={() => setFailed(true)} loading="lazy" unoptimized sizes="(max-width: 760px) 100vw, 350px" />;
}

export function HomeTransportPicks({ scope, service }: { scope: FlightScope; service: PickService }) {
  const label = labels[service];
  const phone = usePhoneLayout();
  const pickScope = phone || service !== "flight" ? "all" : scope;
  const heading = useId(), cards = useId();
  const [data, setData] = useState<Picks | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(""); setExpanded(false);
    fetchHomeResults(`/api/home/${service}-picks?scope=${pickScope}`, controller.signal).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `دریافت مسیرهای ${label} انجام نشد.`);
      if (!controller.signal.aborted) setData(result);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason?.name === "TimeoutError" ? "دریافت اطلاعات بیش از حد طول کشید. دوباره تلاش کنید." : reason instanceof TypeError ? "اتصال برقرار نشد؛ دوباره تلاش کنید." : reason.message); });
    return () => controller.abort();
  }, [pickScope, service, label, retry]);
  if (phone) return <PhoneRoutes service={service} scope={scope} data={data} error={error} retry={() => setRetry(value => value + 1)} />;
  const groups = data?.groups.flatMap(group => service === "flight"
    ? group.routes.map(route => ({ ...group, id: JSON.stringify([group.id, route.destination, route.currency]), title: route.destination, image: route.image || "", code: route.destinationCode, subtitle: "", routes: [route] }))
    : [{ ...group, title: group.origin }]) ?? [];
  return <section id="home-service-results" className={s.section} data-home-results={service} aria-labelledby={heading} aria-busy={!data && !error}>
    <header className={s.heading}><div><span><HomeSearchIcon name={service} />{label}های منتخب · {scope === "domestic" ? "داخلی" : "خارجی"}</span><h2 id={heading}>از شهر تو، به مقصد بعدی</h2><p>مسیرت را انتخاب کن؛ ارزان‌ترین بلیط نقدیِ دارای ظرفیت را ببین.</p></div><Link href={`${paths[service]}?scope=${scope}&results=1`} prefetch={false}>همهٔ {label}ها ←</Link></header>
    {error ? <div className={s.empty} role="alert"><h3>{service === "flight" ? "پروازها موقتاً در دسترس نیستند" : `مسیرهای ${label} موقتاً در دسترس نیستند`}</h3><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>
      : !data ? <div className={s.grid} role="status"><span className={s.srOnly}>در حال دریافت مسیرهای منتخب {label}</span>{[1, 2, 3].map(n => <div className={s.skeleton} key={n} />)}</div>
      : !groups.length ? <div className={s.empty} role="status"><HomeSearchIcon name={service} /><h3>هنوز مسیر منتخبی در این بخش تعریف نشده است</h3><p>هنوز مسیری برای نمایش ثبت نشده است.</p></div>
      : <><div className={s.grid} id={cards}>{(expanded ? groups : groups.slice(0, 3)).map(group => <article key={group.id} className={s.card} aria-label={service === "flight" ? `${label} از ${group.origin} به ${group.title}` : `${label} از ${group.origin}`}>
        <div className={s.photo}><RoutePhoto key={group.image} src={group.image} service={service} /><div className={s.shade} />{group.code && <span className={s.code} dir="ltr">{group.code}</span>}<div className={s.origin}><h3>{group.title}</h3>{group.subtitle && <p>{group.subtitle}</p>}</div></div>
        <ul className={s.routes}>{group.routes.map(route => <li key={`${route.destination}-${route.currency}`}>{route.href && route.amount ? <Link className={s.route} href={route.href} prefetch={false} aria-label={`${group.origin} به ${route.destination}، ${route.detail ? route.detail + "، " : ""}از ${homeMoney({ amount: route.amount, currency: route.currency })}، ${flightDate(route.date || "")}`}>
          <span className={s.routeName}><HomeSearchIcon name={service} /><span><strong>{service === "flight" ? `از ${group.origin}` : route.destination}</strong><small>{flightDate(route.date || "")}</small></span></span>{route.detail && <span className={s.routeDetail} data-kind={service}><HomeSearchIcon name={service} />{route.detail}</span>}<span className={s.price}>از <b>{homeMoney({ amount: route.amount, currency: route.currency })}</b></span><span className={s.arrow} aria-hidden="true">←</span>
        </Link> : <div className={`${s.route} ${s.unavailable}`} aria-disabled="true"><span className={s.routeName}><HomeSearchIcon name={service} /><strong>{service === "flight" ? `از ${group.origin}` : route.destination}</strong></span><small>فعلاً بلیط دارای ظرفیت ندارد</small></div>}</li>)}</ul>
        {group.footer && <p className={s.footer}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="6" width="18" height="15" rx="3" /><path d="m5 6 12-3v3m-1 6h5v5h-5a2.5 2.5 0 0 1 0-5Z" /></svg>{group.footer}</p>}
      </article>)}</div>{groups.length > 3 && <button className={s.more} type="button" aria-expanded={expanded} aria-controls={cards} onClick={() => setExpanded(value => !value)}>{expanded ? "نمایش موارد کمتر" : `نمایش موارد بیشتر (${(groups.length - 3).toLocaleString("fa-IR")})`}<span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span></button>}</>}
  </section>;
}
