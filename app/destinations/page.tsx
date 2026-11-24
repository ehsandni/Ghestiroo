import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("destinations");
export const dynamic = "force-dynamic";

import Link from "next/link";
import { recordPath } from "@/lib/readable-record-path";
import { loadTravelDirectory } from "@/lib/travel-directory";
import { DestinationPhoto } from "@/components/destination-photo";
import s from "./page.module.css";

export default async function DestinationsPage() {
  const directory = await loadTravelDirectory();
  return <section className="page-section"><div className="container">
    <header className={s.heading}><span className="eyebrow">مقصدهای سفر</span><h1>مقصد بعدی‌ات را پیدا کن</h1><p>با شهرها آشنا شو و سفر دلخواهت را انتخاب کن.</p></header>
    {directory.countries.map(country => {
      const cities = directory.cities.filter(city => city.country === country.id);
      const countryPath = recordPath("destinations/countries", country.id, country.name, country.englishName);
      return <section className={s.country} key={country.id} aria-labelledby={`country-${country.id}`}>
        <h2 id={`country-${country.id}`}>{country.flagImage && <img src={country.flagImage} alt={`پرچم ${country.name}`} />}<Link href={countryPath}>{country.name}</Link></h2>
        {country.image && <Link className={`${s.photo} ${s.countryPhoto}`} href={countryPath} aria-label={country.name}>
          <DestinationPhoto src={country.image} alt={country.imageAlt || country.name} wide />
        </Link>}
        {!!cities.length && <div className={s.grid}>{cities.map(city => <article className={s.card} id={`city-${city.id}`} key={city.id}>
          <div className={s.photo}><DestinationPhoto key={city.image} src={city.image} alt={city.imageAlt || city.name} />{city.featured && <span>شهر محبوب</span>}</div>
          <div className={s.body}><h3><Link href={recordPath("destinations/cities", city.id, city.name, city.englishName)}>{city.name}</Link></h3>{city.summary && <p>{city.summary}</p>}
            {city.body && <details><summary>دربارهٔ {city.name}</summary><p className={s.prose}>{city.body}</p></details>}
            <Link href={`/tours?destination=${encodeURIComponent(city.name)}#tour-results`}>دیدن سفرهای {city.name} <span aria-hidden="true">←</span></Link>
          </div>
        </article>)}</div>}
      </section>;
    })}
    {!directory.countries.length && <p className={s.empty}>مقصدهای سفر پس از انتشار در اینجا نمایش داده می‌شوند.</p>}
  </div></section>;
}
