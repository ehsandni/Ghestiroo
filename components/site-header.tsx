"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import logo from "../brand-logo.png";
import styles from "./site-header.module.css";

const navigation = [
  { href: "/", label: "خانه" },
  { href: "/tours", label: "تورهای خارجی" },
  { href: "/flights", label: "پرواز" },
  { href: "/hotels", label: "هتل" },
  { href: "/destinations", label: "مقاصد" },
  { href: "/services", label: "خدمات سفر" },
  { href: "/installments", label: "خرید اقساطی" }
];

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  if (pathname === "/" || pathname.startsWith("/concept")) return null;

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  }

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/" aria-label="قسطی روو، صفحه خانه">
          <Image src={logo} alt="قسطی روو؛ سفرهای دنیا، قسطی مال شما" priority />
        </Link>
        <nav className={styles.nav} aria-label="ناوبری اصلی">
          {navigation.map((item) => <Link className={isActive(item.href) ? styles.active : undefined} href={item.href} key={item.href}>{item.label}</Link>)}
        </nav>
        <div className={styles.actions}>
          <Link className={styles.support} href="/contact">پشتیبانی</Link>
          <Link className={styles.account} href="/account">حساب کاربری</Link>
        </div>
        <button aria-controls="mobile-navigation" aria-expanded={menuOpen} aria-label="باز کردن منو" className={styles.menuButton} onClick={() => setMenuOpen((open) => !open)} type="button">☰</button>
      </div>
      <nav aria-label="ناوبری موبایل" className={`${styles.mobilePanel} ${menuOpen ? styles.open : ""}`} id="mobile-navigation">
        {navigation.map((item) => <Link className={isActive(item.href) ? styles.active : undefined} href={item.href} key={item.href} onClick={() => setMenuOpen(false)}>{item.label}</Link>)}
        <Link href="/contact" onClick={() => setMenuOpen(false)}>تماس با ما</Link>
      </nav>
    </header>
  );
}
