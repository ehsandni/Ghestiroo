"use client";

import Image from "next/image";
import { tours } from "@/lib/tour-catalog";
import { TrackedLink } from "./concept-interactions";
import type { HomeVisualVariant } from "./concept-home";
import { tourPaymentSamples } from "@/lib/home-payment-samples";
import { HomePaymentSample } from "./home-payment-sample";
import { HomeCatalogBrowser } from "./home-catalog-browser";
import styles from "./home-catalog-browser.module.css";

const sampleImages: Record<string, string> = {
  استانبول: "/home-tours/hotel-istanbul.webp",
  آنتالیا: "/home-tours/hotel-antalya.webp",
  کیش: "/home-tours/hotel-kish.webp"
};

const tourCards = tours.map((tour) => ({ ...tour, id: tour.slug }));

export function HomeTourBrowser({ variant }: { variant: HomeVisualVariant }) {
  return <HomeCatalogBrowser kind="tour" items={tourCards} renderCard={(tour) => <>
            <div className={styles.image}>
              <Image quality={95} loading="lazy" alt={`تصویر نمونهٔ هتل برای تور ${tour.destination}`} fill sizes="(max-width: 760px) 280px, (max-width: 1040px) 46vw, 380px" src={sampleImages[tour.destination] ?? sampleImages.استانبول} />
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
  </>} />;
}
