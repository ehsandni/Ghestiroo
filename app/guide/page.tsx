import Link from "next/link";

export default function GuidePage() {
  return <section className="page-section"><div className="container page-heading"><span className="eyebrow">راهنمای سفر</span><h1>با اطمینان سفر بعدی‌ات را برنامه‌ریزی کن</h1><p>انتخاب مقصد، مرور هزینه‌ها و آمادگی حرکت را با چند قدم روشن پیش ببر.</p></div><div className="container info-grid"><article><b>۱</b><h2>مقصد و فصل را انتخاب کن</h2><p>آب‌وهوا، مدت سفر و نوع تجربه‌ای که می‌خواهی را با بودجه‌ات مقایسه کن.</p><Link href="/tours">دیدن تور ها ←</Link></article><article><b>۲</b><h2>برنامه پرداخت را انتخاب کن</h2><p>یک پیش‌پرداخت و دورهٔ ۳، ۴، ۶ یا ۹ ماهه را پیش از ثبت درخواست بررسی کن.</p><Link href="/installments">دیدن شرایط اقساط ←</Link></article><article><b>۳</b><h2>برای حرکت آماده شو</h2><p>مدارک سفر، یک فقره چک تضمین و زمان‌بندی پرواز را از قبل آماده کن.</p><Link href="/faq">سوالات متداول ←</Link></article></div></section>;
}
