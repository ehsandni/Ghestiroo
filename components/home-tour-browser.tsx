"use client";

import Image from "next/image";
import { useState } from "react";
import { tours, type Tour } from "@/lib/tour-catalog";
import { TrackedLink } from "./concept-interactions";
import type { HomeVisualVariant } from "./concept-home";
import { tourPaymentSamples } from "@/lib/home-payment-samples";
import { HomePaymentSample } from "./home-payment-sample";
import styles from "./home-tour-browser.module.css";

const sampleImages: Record<string, string> = {
  استانبول: "/home-tours/hotel-istanbul.webp",
  آنتالیا: "/home-tours/hotel-antalya.webp",
  کیش: "/home-tours/hotel-kish.webp"
};

export function HomeTourBrowser({ variant }: { variant: HomeVisualVariant }) {
  const [scope, setScope] = useState<Tour["scope"]>("international");
  const [destination, setDestination] = useState<string | null>(null);
  const groupTours = tours.filter((tour) => tour.scope === scope);
  const destinations = [...new Set(groupTours.map((tour) => tour.destination))];
  const visibleTours = groupTours.filter((tour) => destination === null || tour.destination === destination);

  function changeScope(nextScope: Tour["scope"]) {
    setScope(nextScope);
    setDestination(null);
  }

  return (
    <div className={styles.browser}>
      <div className={styles.controls} role="group" aria-label="نوع تور">
        <button type="button" aria-pressed={scope === "international"} aria-controls="home-tour-results" onClick={() => changeScope("international")}>خارجی</button>
        <button type="button" aria-pressed={scope === "domestic"} aria-controls="home-tour-results" onClick={() => changeScope("domestic")}>داخلی</button>
      </div>
      <div className={styles.controls} role="group" aria-label="مقصد تور">
        {[null, ...destinations].map((city) => <button key={city ?? "all"} type="button" aria-pressed={destination === city} aria-controls="home-tour-results" onClick={() => setDestination(city)}>{city ?? "همهٔ مقصدها"}</button>)}
      </div>
      <div className={styles.shelf}>
        <div className={styles.shelfHeader}><strong>{destination ? `تورهای ${destination}` : scope === "international" ? "تورهای خارجی" : "تورهای داخلی"}</strong><span>{visibleTours.length.toLocaleString("fa-IR")} پکیج نمونه</span></div>
        <p className={styles.sampleNote}>تورهای کاتالوگ نمونه · تصاویر نمونهٔ هتل</p>
        <div className={styles.cards} id="home-tour-results" role="region" aria-label="تورهای نمایش‌داده‌شده" tabIndex={0}>
          {visibleTours.map((tour) => <article className={styles.card} key={tour.slug}>
            <div className={styles.image}>
              <Image alt={`تصویر نمونهٔ هتل برای تور ${tour.destination}`} fill sizes="(max-width: 760px) 280px, (max-width: 1040px) 46vw, 380px" src={sampleImages[tour.destination] ?? sampleImages.استانبول} />
              <span>تصویر نمونهٔ هتل</span>
            </div>
            <div className={styles.body}>
              <small>{tour.destination}</small>
              <h3>{tour.name}</h3>
              <p>{tour.duration}</p>
              <ul className={styles.included}>{tour.included.slice(0, 3).map((item) => <li key={item}>{item}</li>)}</ul>
              <HomePaymentSample sample={tourPaymentSamples[tour.slug]} />
              <TrackedLink className={styles.details} event="tour_card_opened" href={`/tours/${tour.slug}`} variant={variant}>جزئیات تور <span aria-hidden="true">←</span></TrackedLink>
            </div>
          </article>)}
        </div>
      </div>
      <span className={styles.status} role="status">{visibleTours.length.toLocaleString("fa-IR")} تور نمایش داده می‌شود</span>
    </div>
  );
}
