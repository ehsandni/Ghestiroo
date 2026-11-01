"use client";

import Image from "next/image";
import { catalogImage } from "@/lib/catalog-image";
import Link from "next/link";
import { useState } from "react";
import { discoveryHref, serviceNames, type DiscoveryOffer, type TravelRegion, type TravelScope, type TravelService } from "@/lib/travel-discovery";
import s from "./travel-discovery.module.css";
import { DestinationPhoto as PlacePhoto } from "./destination-photo";

function DestinationPhoto({ src, service }: { src?: string; service: TravelService }) {
  const [failed, setFailed] = useState(false);
  const fallback = `/images/home-hero/hero-${({ flights: "flight", tours: "tour-domestic", hotels: "hotel", trains: "train", buses: "bus" })[service]}.webp`;
  return <Image src={catalogImage(!failed && src || fallback, 640)} alt="" fill sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) 45vw, 360px" loading="lazy" unoptimized onError={() => setFailed(true)} />;
}

export function TravelDiscovery({ service, scope, regions, offers, unavailable = false }: { service: TravelService; scope: TravelScope | "all"; regions: TravelRegion[]; offers: DiscoveryOffer[]; unavailable?: boolean }) {
  const name = serviceNames[service];
  const scoped = offers.filter(offer => scope === "all" || offer.scope === scope);
  const featured = scoped.filter(offer => offer.featured);
  const picks = (featured.length ? featured : scoped).slice(0, 3);
  return <div className={s.discovery}>
    <section className={s.featured} aria-labelledby={`${service}-picks-title`}>
      <div className={s.heading}><div><span className={s.eyebrow}>یک شروع خوب برای سفر بعدی</span><h2 id={`${service}-picks-title`}>{featured.length ? `${name}های منتخب` : `چند پیشنهاد برای انتخاب ${name}`}</h2><p>اول چند انتخاب را ببین؛ بعد، مقصد دلخواهت را کشف کن.</p></div><a href={`#${service}-explore`} className={s.textLink}>کشف مقصدها <span aria-hidden="true">↙</span></a></div>
      {unavailable ? <p className={s.notice} role="alert">دریافت پیشنهادها موقتاً ممکن نیست. کمی بعد دوباره تلاش کن.</p> : picks.length ? <div className={s.picks}>{picks.map(offer => <Link key={offer.id} href={offer.href} prefetch={false} className={s.pick}>
        <div className={s.pickImage}><DestinationPhoto key={offer.cardImage || offer.image} src={offer.cardImage || offer.image || regions.find(region => region.offerIds.includes(offer.id))?.image} service={service} /><span>{offer.scope === "domestic" ? "سفر در ایران" : "سفر به جهان"}</span></div>
        <div className={s.pickBody}><small>{offer.city}</small><h3>{offer.title}</h3>{offer.description && <p>{offer.description}</p>}<span className={s.pickAction}>مشاهده و بررسی <i aria-hidden="true">←</i></span></div>
      </Link>)}</div> : <div className={s.notice}><h3>سفر بعدی، به انتخاب تو</h3><p>هنوز پیشنهادی در این بخش منتشر نشده. می‌توانی از جست‌وجوی بالا یا مشاورهٔ سفر شروع کنی.</p><Link href="/contact">گفت‌وگو با کارشناس سفر ←</Link></div>}
    </section>
    <section id={`${service}-explore`} className={s.explore} aria-labelledby={`${service}-explore-title`}>
      <div className={s.heading}><div><span className={s.eyebrow}>از روی نقشهٔ دلت انتخاب کن</span><h2 id={`${service}-explore-title`}>{scope === "international" ? "کدام کشور مقصد توست؟" : scope === "domestic" ? "ایران، استان به استان" : "یک مقصد، هزار خاطره"}</h2><p>مقصد را انتخاب کن تا فقط {name}های مربوط به همان‌جا را ببینی.</p></div><span className={s.stamp} aria-hidden="true">کشف کن<br />سفر کن ↗</span></div>
      {(["domestic", "international"] as const).filter(value => scope === "all" || scope === value).map(value => {
        const items = regions.filter(region => region.scope === value);
        return <div className={s.regionGroup} key={value}>{scope === "all" && <h3>{value === "domestic" ? "استان‌های ایران" : "کشورهای جهان"}</h3>}
          {items.length ? <div className={s.regions}>{items.map(region => <a href={discoveryHref(service, value, region.id)} key={region.id} className={s.region}>
            <PlacePhoto key={region.image} src={region.image} alt={region.imageAlt || region.name} /><div className={s.shade} />
            <span className={s.regionKind}>{region.flagImage && <img className={s.flag} src={region.flagImage} alt={`پرچم ${region.name}`} />}{({ province: "استان", country: "کشور", city: "شهر" })[region.kind]}</span><span className={s.regionArrow} aria-hidden="true">↗</span>
            <div className={s.regionBody}><span>{region.offerIds.length.toLocaleString("fa-IR")} {name}</span><h3>{region.name}</h3><p>{region.summary || region.cities.slice(0, 3).join(" · ")}</p><strong>کشف {name}ها <span aria-hidden="true">←</span></strong></div>
          </a>)}</div> : <p className={s.empty}>مقصدهای دارای {name} پس از انتشار خدمات، اینجا نمایش داده می‌شوند.</p>}
        </div>;
      })}
    </section>
  </div>;
}

export function DestinationResultsHeading({ service, region, scope }: { service: TravelService; region?: TravelRegion; scope: TravelScope | "all" }) {
  return <div className={s.resultHeading}><div><span className={s.eyebrow}>مقصد انتخابی تو</span><h2>{region ? `${serviceNames[service]}های ${region.name}` : "نتایج جست‌وجوی سفر"}</h2>{region?.summary && <p>{region.summary}</p>}</div><a href={`/${service}?${service === "tours" ? "type" : "scope"}=${scope}`} className={s.textLink}>بازگشت به مقصدها ←</a></div>;
}

export function DestinationGuide({ service, region }: { service: TravelService; region?: TravelRegion }) {
  const name = serviceNames[service];
  return <section className={s.guide} aria-labelledby={`${service}-discovery-guide`}><div><span className={s.eyebrow}>پیش از انتخاب، با خیال روشن بخوان</span><h2 id={`${service}-discovery-guide`}>{region ? `راهنمای ${name} در ${region.name}` : `راهنمای انتخاب ${name} در قسطی‌رو`}</h2><p className={s.prose}>{region?.body || `برای شروع، مقصد دلخواهت را از میان استان‌ها یا کشورها انتخاب کن، یا از جست‌وجوی بالای صفحه کمک بگیر. در صفحهٔ نتایج، گزینه‌های مرتبط و جزئیات هر ${name} را بررسی کن.`}</p></div><div className={s.guideSteps}><article><span>۰۱</span><h3>مقصد و زمان را مشخص کن</h3><p>خدمات هر مقصد را جداگانه ببین و زمان مناسب سفرت را انتخاب کن.</p></article><article><span>۰۲</span><h3>شرایط را کنار هم ببین</h3><p>مبلغ کل، پیش‌پرداخت، دورهٔ اقساط و قوانین همان خدمت را پیش از تأیید بررسی کن.</p></article><article><span>۰۳</span><h3>انتخابت را پیگیری کن</h3><p>برای ادامه، وارد حساب شو و اطلاعات لازم را تکمیل کن. وضعیت درخواست در پنل تو قابل پیگیری است.</p></article></div></section>;
}
