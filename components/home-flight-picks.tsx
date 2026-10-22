"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { flightDate, flightMoney, type FlightScope } from "@/lib/flights";
import type { HomeFlightPicks as Picks } from "@/lib/home-flight-picks";
import { HomeSearchIcon } from "./home-search-icon";
import s from "./home-flight-picks.module.css";

function OriginPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return <Image fill alt="" src={!failed && src || "/images/home-hero/hero-flight.webp"} onError={() => setFailed(true)} loading="lazy" unoptimized sizes="(max-width: 760px) 100vw, 350px" />;
}

export function HomeFlightPicks({ scope }: { scope: FlightScope }) {
  const heading = useId(), cards = useId();
  const [data, setData] = useState<Picks | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(""); setExpanded(false);
    fetch(`/api/home/flight-picks?scope=${scope}`, { cache: "no-store", signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "دریافت پروازها انجام نشد.");
      if (!controller.signal.aborted) setData(result);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof TypeError ? "اتصال برقرار نشد؛ دوباره تلاش کنید." : reason.message); });
    return () => controller.abort();
  }, [scope, retry]);
  return <section id="home-service-results" className={s.section} data-home-results="flight" aria-labelledby={heading} aria-busy={!data && !error}>
    <header className={s.heading}><div><span><HomeSearchIcon name="flight" />پروازهای منتخب · {scope === "domestic" ? "داخلی" : "خارجی"}</span><h2 id={heading}>از شهر تو، به مقصد بعدی</h2><p>مسیرت را انتخاب کن؛ ارزان‌ترین بلیط نقدیِ دارای ظرفیت را ببین.</p></div><Link href={`/flights?scope=${scope}&results=1`} prefetch={false}>همهٔ پروازها ←</Link></header>
    {error ? <div className={s.empty} role="alert"><h3>پروازها موقتاً در دسترس نیستند</h3><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>
      : !data ? <div className={s.grid} role="status"><span className={s.srOnly}>در حال دریافت پروازهای منتخب</span>{[1, 2, 3].map(n => <div className={s.skeleton} key={n} />)}</div>
      : !data.groups.length ? <div className={s.empty} role="status"><HomeSearchIcon name="flight" /><h3>هنوز مسیر منتخبی در این بخش تعریف نشده است</h3><p>بعد از انتخاب مبدأها و مقصدهای منتخب در پنل، پروازها اینجا نمایش داده می‌شوند.</p></div>
      : <><div className={s.grid} id={cards}>{(expanded ? data.groups : data.groups.slice(0, 3)).map(group => <article key={group.id} className={s.card} aria-label={`پرواز از ${group.origin}`}>
        <div className={s.photo}><OriginPhoto key={group.image} src={group.image} /><div className={s.shade} />{group.code && <span className={s.code} dir="ltr">{group.code}</span>}<div className={s.origin}><h3>{group.origin}</h3>{group.subtitle && <p>{group.subtitle}</p>}</div></div>
        <ul className={s.routes}>{group.routes.map(route => <li key={route.destination}>{route.href && route.amount ? <Link className={s.route} href={route.href} prefetch={false} aria-label={`${group.origin} به ${route.destination}، از ${flightMoney(route.amount, route.currency)}، ${flightDate(route.date || "")}`}>
          <span className={s.routeName}><HomeSearchIcon name="flight" /><span><strong>{route.destination}</strong><small>{flightDate(route.date || "")}</small></span></span><span className={s.price}>از <b>{flightMoney(route.amount, route.currency)}</b></span><span className={s.arrow} aria-hidden="true">←</span>
        </Link> : <div className={`${s.route} ${s.unavailable}`} aria-disabled="true"><span className={s.routeName}><HomeSearchIcon name="flight" /><strong>{route.destination}</strong></span><small>فعلاً بلیط دارای ظرفیت ندارد</small></div>}</li>)}</ul>
        {group.footer && <p className={s.footer}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="6" width="18" height="15" rx="3" /><path d="m5 6 12-3v3m-1 6h5v5h-5a2.5 2.5 0 0 1 0-5Z" /></svg>{group.footer}</p>}
      </article>)}</div>{data.groups.length > 3 && <button className={s.more} type="button" aria-expanded={expanded} aria-controls={cards} onClick={() => setExpanded(value => !value)}>{expanded ? "نمایش موارد کمتر" : `نمایش موارد بیشتر (${(data.groups.length - 3).toLocaleString("fa-IR")})`}<span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span></button>}</>}
  </section>;
}
