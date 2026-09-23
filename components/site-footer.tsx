"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteFooter() {
  const pathname = usePathname();

  if (pathname.startsWith("/concept")) return null;

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <strong>قسطی روو</strong>
          <p>سفرهای دنیا، قسطی مال شما.</p>
        </div>
        <nav aria-label="پیوندهای پایین صفحه">
          <Link href="/tours">تورهای خارجی</Link>
          <Link href="/destinations">مقصدها</Link>
          <Link href="/flights">پرواز</Link>
          <Link href="/hotels">هتل</Link>
          <Link href="/services">خدمات سفر</Link>
          <Link href="/installments">خرید اقساطی</Link>
          <Link href="/articles">مجله سفر</Link>
          <Link href="/faq">سوالات متداول</Link>
          <Link href="/contact">تماس با ما</Link>
          <Link href="/terms">شرایط استفاده</Link>
          <Link href="/privacy">حریم خصوصی</Link>
        </nav>
      </div>
    </footer>
  );
}
