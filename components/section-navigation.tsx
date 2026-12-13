"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePhoneLayout } from "./use-phone-layout";

type Section = { id: string; label: ReactNode };

// Observe document sections without moving the page as the horizontal bar follows them.
export function SectionNavigation({ sections, label, className, ordered = false }: {
  sections: readonly Section[]; label: string; className: string; ordered?: boolean;
}) {
  const phone = usePhoneLayout();
  const nav = useRef<HTMLElement>(null);
  const [active, setActive] = useState(sections[0]?.id);
  const anchors = sections.map(section => section.id).join(" ");
  useEffect(() => {
    if (!phone) return;
    const targets = anchors.split(" ").map(id => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    if (!targets.length) return;
    let frame = 0;
    function update() {
      frame = 0;
      const limit = Math.max(150, window.innerHeight * .31);
      const current = targets.filter(el => el.getBoundingClientRect().top <= limit).at(-1);
      setActive(current?.id || targets[0].id);
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, {passive: true});
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [phone, anchors]);
  useEffect(() => {
    if (!phone || !nav.current) return;
    const rail = nav.current.querySelector("ol") || nav.current;
    const link = rail.querySelector("[aria-current]");
    if (!link) return;
    const tab = link.getBoundingClientRect();
    const bar = rail.getBoundingClientRect();
    if (tab.left < bar.left || tab.right > bar.right) {
      rail.scrollBy({ left: tab.left - bar.left + (tab.width - bar.width) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }, [phone, active]);
  const links = sections.map(section => {
    const link = <a key={section.id} href={"#" + section.id} aria-current={phone && active === section.id ? "location" : undefined} onClick={() => setActive(section.id)}>{section.label}</a>;
    return ordered ? <li key={section.id}>{link}</li> : link;
  });
  return <nav ref={nav} className={className} aria-label={label}>{ordered ? <ol>{links}</ol> : links}</nav>;
}
