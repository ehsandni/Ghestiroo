"use client";

import { useEffect } from "react";
import { SectionNavigation } from "@/components/section-navigation";
import styles from "./tour-detail.module.css";

export function TourHotelEntry() {
  useEffect(() => {
    if (window.matchMedia("(max-width: 639px)").matches || location.hash || new URLSearchParams(location.search).get("hotel")) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector("[data-tour-hotel-list] article")?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}

const sections = [
  ["choose-tour", "انتخاب و قیمت"], ["tour-information", "درباره سفر"],
  ["tour-itinerary", "برنامه سفر"], ["tour-conditions", "مدارک و شرایط"],
] as const;

export function TourSectionsNav({ itinerary }: { itinerary: boolean }) {
  return <SectionNavigation label="بخش‌های تور" className={styles.anchorNav}
    sections={sections.filter(([id]) => itinerary || id !== "tour-itinerary").map(([id,label]) => ({id, label}))} />;
}
