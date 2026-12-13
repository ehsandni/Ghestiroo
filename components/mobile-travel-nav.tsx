"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { usePhoneLayout } from "./use-phone-layout";

const destinations = [
  { href: "/home", label: "خانه", icon: "m3 10 9-7 9 7v10h-6v-7H9v7H3z" },
  { href: "/destinations", label: "مقصدها", icon: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM16 8l-2.6 5.4L8 16l2.6-5.4z" },
  { href: "/installments", label: "اقساط", icon: "M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM2 9h20M6 15h4" },
  { href: "/contact", label: "تماس با ما", icon: "M4 13v-2a8 8 0 0 1 16 0v5c0 4-2 5-6 5M4 11h3v7H4zM17 11h3v7h-3z" },
  { href: "/account", label: "حساب", icon: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 8 0 0 1 16 0" }
];

export function MobileTravelNav() {
  const pathname = usePathname();
  const phone = usePhoneLayout();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!phone || !viewport) return;
    const root = document.documentElement;
    const measure = () => {
      root.style.setProperty("--phone-visible-height", viewport.height + "px");
      root.style.setProperty("--phone-keyboard", Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + "px");
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
      root.style.removeProperty("--phone-visible-height");
      root.style.removeProperty("--phone-keyboard");
    };
  }, [phone]);
  // A sticky purchase action or a dedicated full-screen flow owns the safe area on these routes.
  if (/^\/(checkout|search-box-preview|concept|login|register|forgot-password|reset-password)(\/|$)|\/passengers(\/|$)|^\/tours\/application\//.test(pathname)) return null;
  return <nav className="mobile-travel-nav" aria-label="دسترسی سریع موبایل">
    {destinations.map(({ href, label, icon }) => {
      const current = pathname === href || (pathname === "/" && href === "/home") ? "page" : pathname.startsWith(href + "/") || (href === "/account" && pathname.startsWith("/dashboard")) ? "location" : undefined;
      return <Link key={href} href={href} prefetch={false} aria-current={current} onClick={event => {
        if (current === "page" && !location.search && !location.hash) {
          event.preventDefault();
          window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
        <span>{label}</span>
      </Link>;
    })}
  </nav>;
}
