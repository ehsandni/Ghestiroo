import { ListingRow } from "@/app/tours/country-tours";
import type { Metadata } from "next";
import Link from "next/link";
import { loadTours } from "@/app/tours/tour-data";
import { TourCard } from "@/app/tours/tour-sections";
import { normalizePlace } from "@/lib/travel-discovery";
import { notFound } from "next/navigation";
import { DestinationPhoto } from "@/components/destination-photo";
import { recordId, recordPath } from "@/lib/readable-record-path";
import { detailMetadata } from "@/lib/seo";
import { loadTravelDirectory } from "@/lib/travel-directory";
import styles from "../../page.module.css";

type Props = { params: Promise<{ kind: string; id: string }> };

async function loadDestination(params: Props["params"]) {
  const { kind, id: segment } = await params;
  const id = recordId(segment);
  if (!id || (kind !== "countries" && kind !== "cities")) notFound();
  const directory = await loadTravelDirectory();
  const city = kind === "cities" ? directory.cities.find(item => item.id === id) : undefined;
  const country = directory.countries.find(item => item.id === (kind === "countries" ? id : city?.country));
  const destination = kind === "cities" ? city : country;
  if (!destination) notFound();
  return { kind, destination, country, cities: kind === "countries" ? directory.cities.filter(item => item.country === id) : [] } as const;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, destination } = await loadDestination(params);
  return detailMetadata(recordPath(`destinations/${kind}`, destination.id, destination.name, destination.englishName),
    destination.name, destination.summary || `مقصدهای سفر و پیشنهادهای مرتبط با ${destination.name} در قسطی‌رو`);
}

export default async function DestinationPage({ params }: Props) {
  const [{ kind, destination, country, cities }, catalog] = await Promise.all([loadDestination(params), loadTours({ includeContent: false })]);
  const related = catalog.preview ? [] : catalog.items.filter(tour => {
    const sameCountry = country && [country.name, country.id].some(value => normalizePlace(value) === normalizePlace(tour.country || ""));
    return sameCountry && (kind === "countries" || normalizePlace(tour.destination) === normalizePlace(destination.name));
  });

  return <section className="page-section"><div className={["container",styles.profile,kind==="cities"?styles.city:""].join(" ")} data-kind={kind}>
    <header className={styles.heading}>
      <nav aria-label="مسیر صفحه"><Link href="/destinations">مقصدهای سفر</Link>
        {kind === "cities" && country && <> / <Link href={recordPath("destinations/countries", country.id, country.name, country.englishName)}>{country.name}</Link></>}
      </nav>
      <h1 className={styles.destinationTitle}>{country?.flagImage && <img src={country.flagImage} alt={`پرچم ${country.name}`} />}{kind==="countries" && <span className={styles.prefix}>مقصدهای </span>}{destination.name}</h1>
      {destination.englishName && <p><bdi>{destination.englishName}</bdi></p>}
      {destination.summary && <p>{destination.summary}</p>}
    </header>
    {destination.image && <div className={`${styles.photo} ${styles.destinationPhoto}`}><DestinationPhoto src={destination.image} alt={destination.imageAlt || destination.name} wide /></div>}
    {kind==="cities" && destination.body && <CityGuide body={destination.body}/> }
    {destination.body && <p className={styles.destinationBody}>{destination.body}</p>}
    {!!destination.gallery?.length && <section className={styles.country} aria-labelledby="destination-gallery">
      <h2 id="destination-gallery">گالری تصاویر</h2>
      <div className={styles.grid}>{destination.gallery.map((src, index) => <a className={styles.card} key={src} href={src}>
        <div className={styles.photo}><DestinationPhoto src={src} alt={`تصویر ${new Intl.NumberFormat("fa").format(index + 1)} از ${destination.name}`} /></div>
      </a>)}</div>
    </section>}
    {cities.length > 0 && <section className={styles.country+" "+styles.cities}>
      <h2>شهرهای {destination.name}</h2>
      <div className={styles.grid}>{cities.map(city => <article className={styles.card} key={city.id}>
        {city.image && <div className={styles.photo}><DestinationPhoto src={city.image} alt={city.imageAlt || city.name} /></div>}
        <div className={styles.body}><h3><Link href={recordPath("destinations/cities", city.id, city.name, city.englishName)}>{city.name}<span className={styles.more}>جزئیات مقصد　←</span></Link></h3>
          {city.summary && <p>{city.summary}</p>}</div>
      </article>)}</div>
    </section>}
    {related.length > 0 && <section className={styles.country} aria-label={`تورهای ${destination.name}`}>
      <h2>تورهای {destination.name}</h2>
      <div className={styles.mobileTours}>{related.map(item=><ListingRow first={false} key={item.id} item={item} travelers={1} ageQuery=""/>)}</div>
      <div className={styles.grid+" "+styles.desktopTours}>{related.map(item => <TourCard key={item.id} item={item} />)}</div>
    </section>}
  </div></section>;
}

function CityGuide({body}:{body:string}) {
  const parts=body.replaceAll("\r","").split(/^(جاذبه‌ها|بهترین زمان سفر|نکات سفر)[:：]?[ \t]*$/gm);
  const blocks=parts.slice(1).flatMap((title,i)=>i%2?[]:[{title,id:"guide-"+i,lines:parts[i+2].split("\n").map(line=>line.trim()).filter(Boolean)}]);
  return <div className={styles.guide}>
    {!!blocks.length && <nav aria-label="راهنمای شهر">{blocks.map(b=><a key={b.id} href={"#"+b.id}>{b.title}</a>)}</nav>}
    {parts[0].split(/\n+/).filter(Boolean).map((text,i)=><p key={i}>{text}</p>)}
    {blocks.map(b=><section key={b.id} id={b.id}><h2>{b.title}</h2>
      {b.title==="جاذبه‌ها"?<ol>{b.lines.map((line,i)=><li key={i}><b>{(i+1).toLocaleString("fa-IR",{minimumIntegerDigits:2})}</b>{line}</li>)}</ol>:
      b.title==="نکات سفر"?<ul>{b.lines.map((line,i)=><li key={i}>{line}</li>)}</ul>:b.lines.map((line,i)=><p key={i}>{line}</p>)}
    </section>)}
  </div>;
}
