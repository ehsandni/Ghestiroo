"use client";

import Link from "next/link";
import { useState } from "react";
import { normalizePlace } from "@/lib/travel-discovery";
import s from "./page.module.css";

type Location = { name: string; englishName?: string; href: string };
type Country = Location & { flag: string; cities: Location[] };

function CountryIcon({ src }: { src: string }) {
  const [failed,setFailed] = useState(false);
  return src && !failed
    ? <img alt="" width="68" height="68" loading="lazy" src={src} onError={() => setFailed(true)} />
    : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 0 0 20 15 15 0 0 0 0-20Z"/></svg>;
}

export function MobileDirectory({ countries }: { countries: Country[] }) {
  const [value,setValue] = useState("");
  const q = normalizePlace(value);
  const matches = (entry: Location) => normalizePlace(entry.name + " " + (entry.englishName || "")).includes(q);
  const filtered = countries.filter(matches);
  const cities = q ? countries.flatMap(country => country.cities.filter(matches).map(city => ({...city, country: country.name}))) : [];
  return <section className={s.directory} aria-labelledby="destinations-title">
    <h1 id="destinations-title">مقصدها بر اساس کشور</h1>
    <label className={s.lookup}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
      <input type="search" aria-label="جست‌وجوی کشور یا شهر" placeholder="جست‌وجوی کشور یا شهر" autoComplete="off" value={value} onChange={event => setValue(event.target.value)} />
    </label>
    {q && <div role="status" className={s.matchCount}>{filtered.length || cities.length ? `${(filtered.length + cities.length).toLocaleString("fa-IR")} مقصد پیدا شد` : "مقصدی با این نام پیدا نشد."}</div>}
    {filtered.length > 0 && <div className={s.countryTiles}>
      {filtered.map(country => <Link key={country.href} href={country.href} prefetch={false}>
        <CountryIcon src={country.flag} />
        <span>{country.name}</span>
      </Link>)}
    </div>}
    {cities.length > 0 && <div className={s.cityList}>{cities.map(city => <Link key={city.href} href={city.href} prefetch={false}>{city.name}<small>{city.country}</small><span aria-hidden="true">←</span></Link>)}</div>}
    {!q && <Link className={s.browseTours} href="/tours">مشاهدهٔ همهٔ تورها <span aria-hidden="true">←</span></Link>}
  </section>;
}
