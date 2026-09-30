"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import logo from "../brand-logo.png";

export function SiteFooter() {
  const pathname = usePathname();

  if (pathname === "/home" || pathname.startsWith("/concept")) return null;

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand"><Image alt="قسطی روو" src={logo} /><p>سفرهای دنیا، با انتخاب آگاهانه و پرداخت شفاف.</p></div>
        <nav aria-label="کشف سفر"><strong>کشف سفر</strong><Link href="/tours">تورهای خارجی</Link><Link href="/destinations">مقصدها</Link><Link href="/flights">پرواز</Link><Link href="/hotels">هتل‌ها</Link></nav>
        <nav aria-label="راهنمای قسطی روو"><strong>قسطی روو</strong><Link href="/services">خدمات سفر</Link><Link href="/installments">خرید اقساطی</Link><Link href="/articles">مجله سفر</Link><Link href="/faq">سؤالات متداول</Link></nav>
        <nav aria-label="پشتیبانی"><strong>پشتیبانی</strong><Link href="/contact">تماس با ما</Link><Link href="/terms">شرایط استفاده</Link><Link href="/privacy">حریم خصوصی</Link><Link href="/account">حساب کاربری</Link></nav>
      </div>
      <div className="container footer-bottom"><span>© قسطی روو؛ تمامی حقوق محفوظ است.</span><Link href="/contact">پشتیبانی سفر</Link></div>
    </footer>
  );
}
