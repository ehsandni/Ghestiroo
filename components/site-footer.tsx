import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <strong>قسطی روو</strong>
          <p>سفرهای دنیا، قسطی مال شما.</p>
        </div>
        <nav aria-label="پیوندهای پایین صفحه">
          <Link href="/destinations">مقصدها</Link>
          <Link href="/installments">خرید اقساطی</Link>
          <Link href="/guide">راهنمای سفر</Link>
          <Link href="/faq">سوالات متداول</Link>
          <Link href="/contact">تماس با ما</Link>
          <Link href="/terms">شرایط استفاده</Link>
          <Link href="/privacy">حریم خصوصی</Link>
        </nav>
      </div>
    </footer>
  );
}
