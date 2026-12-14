"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { useContactDetails } from "./contact-details-provider";
import logo from "../brand-logo-footer-transparent.webp";
import styles from "./site-footer.module.css";

const linkGroups = [
  {
    title: "خدمات سفر",
    links: [
      { href: "/tours", label: "تور ها" },
      { href: "/flights", label: "نوع بلیط" },
      { href: "/hotels", label: "هتل" },
      { href: "/destinations", label: "مقصد ها" }
    ]
  },
  {
    title: "راهنمای سفر و خرید اقساطی",
    links: [
      { href: "/guide", label: "راهنمای انتخاب تور" },
      { href: "/installments", label: "شرایط خرید اقساطی" },
      { href: "/installments#installment-calculator", label: "محاسبه‌گر اقساط" },
      { href: "/faq", label: "پرسش‌های متداول" },
      { href: "/articles", label: "مجله گردشگری" }
    ]
  }
] as const;

export function FooterContent() {
  const router = useRouter();
  const contactDetails = useContactDetails();

  async function handlePhoneClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(contactDetails.phone);
    } catch {
      // Contact details remain accessible when clipboard access is unavailable.
    }
    router.push("/contact");
  }

  return (
    <footer className={styles.footer} aria-label="اطلاعات و پیوندهای قسطی رو">
      <div className={styles.container}>
        <div className={styles.grid}>
          <div className={styles.brandColumn}>
            <Link className={styles.brand} href="/home" aria-label="قسطی رو؛ صفحهٔ خانه">
              <Image loading="lazy" alt="قسطی رو" sizes="208px" src={logo} />
            </Link>
            <p className={styles.description}>سفرهای دنیا، با انتخاب آگاهانه و پرداخت شفاف.</p>
            <Link className={styles.phone} href="/contact" onClick={handlePhoneClick} aria-label={`کپی شمارهٔ ${contactDetails.phoneDisplay} و رفتن به تماس با ما`}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m7 3 3 5-2 2c1.4 3 3 4.6 6 6l2-2 5 3c-1 4-4 5-8 3C7 17 3 12 3 7c0-2 2-4 4-4Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></svg>
              <b dir="ltr">{contactDetails.phoneDisplay}</b>
            </Link>
          </div>

          {linkGroups.map((group) => (
            <nav className={styles.linkGroup} aria-label={group.title} key={group.title}>
              <h2>{group.title}</h2>
              <ul>{group.links.map((link) => <li key={link.href} className={link.href === "/articles" ? "phone-only" : link.href === "/installments#installment-calculator" ? "desktop-only" : undefined}><Link href={link.href}>{link.label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>

        <div className={styles.bottom}>
          <p>© قسطی رو؛ تمامی حقوق محفوظ است.</p>
          <nav aria-label="درباره، تماس و قوانین" className={styles.legal}>
            <Link href="/about">درباره ما</Link>
            <Link href="/contact">تماس با ما</Link>
            <Link href="/terms">شرایط استفاده</Link>
            <Link href="/privacy">حریم خصوصی</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/concept")) return null;
  return <FooterContent />;
}
