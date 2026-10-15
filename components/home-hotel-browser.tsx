"use client";

import Image from "next/image";
import Link from "next/link";
import { homeHotelSamples, type HomeHotelSample } from "@/lib/home-hotel-catalog";
import { HomeCatalogBrowser } from "./home-catalog-browser";
import { HomePaymentSample } from "./home-payment-sample";
import styles from "./home-catalog-browser.module.css";

export function HomeHotelBrowser({ items = homeHotelSamples }: { items?: readonly HomeHotelSample[] }) {
  return <HomeCatalogBrowser kind="hotel" items={items} renderCard={(hotel) => <>
    <div className={styles.image}>
      <Image quality={95} loading="lazy" alt={`تصویر نمونه برای هتل در ${hotel.destination}`} fill sizes="(max-width: 760px) 280px, (max-width: 1040px) 46vw, 380px" src={hotel.image} />
      <span>تصویر نمونهٔ هتل</span>
    </div>
    <div className={styles.body}>
      <small>{hotel.destination} · {hotel.country}</small>
      <h3 className={styles.hotelName} dir="ltr">{hotel.name}</h3>
      <p>{hotel.feature}</p>
      <ul className={styles.included}><li>{hotel.stars.toLocaleString("fa-IR")} ستاره</li></ul>
      <HomePaymentSample sample={hotel.payment} />
      <Link className={styles.details} href="/hotels">بررسی هتل <span aria-hidden="true">←</span></Link>
    </div>
  </>} />;
}
