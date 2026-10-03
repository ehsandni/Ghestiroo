"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { appConfig } from "@/lib/config";
import logo from "../brand-logo-wordmark.webp";
import styles from "./site-footer.module.css";

const linkGroups = [
  {
    title: "خدمات سفر",
    links: [
      { href: "/tours?type=international", label: "تورهای خارجی" },
      { href: "/tours?type=domestic", label: "تورهای داخلی" },
      { href: "/flights", label: "نوع بلیط" },
      { href: "/hotels", label: "هتل" },
      { href: "/destinations", label: "مقصد ها" },
      { href: "/home#featured-tours", label: "پیشنهادهای ویژه" }
    ]
  },
  {
    title: "راهنمای سفر و خرید اقساطی",
    links: [
      { href: "/guide", label: "راهنمای انتخاب تور" },
      { href: "/installments", label: "شرایط خرید اقساطی" },
      { href: "/installments#installment-calculator", label: "محاسبه‌گر اقساط" },
      { href: "/faq", label: "پرسش‌های متداول" },
      { href: "/articles", label: "مجله گردشگری" },
      { href: "/terms#reservation-payment", label: "قوانین رزرو و پرداخت" }
    ]
  },
  {
    title: "قسطی روو و پشتیبانی",
    links: [
      { href: "/about", label: "درباره قسطی روو" },
      { href: "/services", label: "آشنایی با خدمات" },
      { href: "/contact", label: "تماس با ما" },
      { href: "/dashboard", label: "داشبورد من" }
    ]
  }
] as const;

export function FooterContent() {
  const router = useRouter();

  async function handlePhoneClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(appConfig.supportPhoneE164);
    } catch {
      // Contact details remain accessible when clipboard access is unavailable.
    }
    router.push("/contact");
  }

  return (
    <footer className={styles.footer} aria-label="اطلاعات و پیوندهای قسطی روو">
      <div className={styles.container}>
        <div className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>از انتخاب مقصد تا برنامه‌ریزی پرداخت</p>
            <h2>قدم بعدی سفرتان را آگاهانه بردارید.</h2>
            <p className={styles.introText}>تور، پرواز و هتل را بررسی کنید و پیش از رزرو، شرایط سفر و پرداخت را بشناسید.</p>
          </div>
          <Link className={styles.contactAction} href="/contact">
            مشاوره و پشتیبانی سفر <span aria-hidden="true">←</span>
          </Link>
        </div>

        <div className={styles.grid}>
          <div className={styles.brandColumn}>
            <Link className={styles.brand} href="/home" aria-label="قسطی روو؛ صفحهٔ خانه">
              <Image alt="قسطی روو" sizes="208px" src={logo} />
            </Link>
            <p className={styles.description}>سفرهای دنیا، با انتخاب آگاهانه و پرداخت شفاف. همراه شما برای پیدا کردن سفری متناسب با سلیقه و بودجه‌تان.</p>
            <Link className={styles.phone} href="/contact" onClick={handlePhoneClick} aria-label={`کپی شمارهٔ ${appConfig.supportPhoneDisplay} و رفتن به تماس با ما`}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m7 3 3 5-2 2c1.4 3 3 4.6 6 6l2-2 5 3c-1 4-4 5-8 3C7 17 3 12 3 7c0-2 2-4 4-4Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></svg>
              <span><span className={styles.phoneLabel}>پشتیبانی و مشاوره</span><b dir="ltr">{appConfig.supportPhoneDisplay}</b></span>
            </Link>
          </div>

          {linkGroups.map((group) => (
            <nav className={styles.linkGroup} aria-label={group.title} key={group.title}>
              <h3>{group.title}</h3>
              <ul>{group.links.map((link) => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>

        <div className={styles.bottom}>
          <p>© قسطی روو؛ تمامی حقوق محفوظ است.</p>
          <nav aria-label="پیوندهای حقوقی" className={styles.legal}>
            <Link href="/terms">شرایط استفاده</Link>
            <Link href="/privacy">حریم خصوصی</Link>
          </nav>
          <a className={styles.backToTop} href="#main-content">بازگشت به بالا <span aria-hidden="true">↑</span></a>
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
