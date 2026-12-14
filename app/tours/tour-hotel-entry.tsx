"use client";

import { useEffect, useState } from "react";
import { SectionNavigation } from "@/components/section-navigation";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { TourSymbol, type SymbolName } from "./tour-symbol";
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

export function TourSectionsNav({ itinerary, mode }: { itinerary: boolean; mode?: string }) {
  const phone = usePhoneLayout();
  const [hasHotels, setHasHotels] = useState(false);
  const [flight, setFlight] = useState("");
  useEffect(() => {
    const root = document.getElementById("choose-tour");
    if (!phone || !root) return;
    function update() {
      setFlight(root?.querySelector("#tour-flight h2")?.textContent || "");
      setHasHotels(Boolean(root?.querySelector("#tour-hotels")));
    }
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, {childList:true, subtree:true});
    return () => observer.disconnect();
  }, [phone]);
  if (phone) {
    const links: [string,string,SymbolName][] = [["tour-intro","معرفی تور","book"]];
    if (mode==="avina") links.push(["choose-tour","تاریخ سفر","calendar"]);
    if (flight) links.push(["tour-flight",flight,"plane"]);
    if (mode==="configurable") links.push(["choose-tour","رفت‌وبرگشت","plane"]);
    if (hasHotels) links.push(["tour-hotels","هتل‌ها و قیمت‌ها","hotel"]);
    if (!mode) links.push(["choose-tour","تاریخ و قیمت","hotel"]);
    if (itinerary) links.push(["tour-route","مسیر سفر","map"]);
    links.push(["tour-rules","مدارک و قوانین","file"]);
    return <SectionNavigation label="بخش‌های تور" className={styles.anchorNav}
      sections={links.map(([id,label,icon])=>({id,label:<><TourSymbol name={icon}/>{label}</>}))}/>;
  }
  return <SectionNavigation label="بخش‌های تور" className={styles.anchorNav}
    sections={sections.filter(([id]) => itinerary || id !== "tour-itinerary").map(([id,label]) => ({id, label}))} />;
}
