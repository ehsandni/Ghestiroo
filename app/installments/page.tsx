import "./phone.css";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("installments");

import Link from "next/link";
import { InstallmentPlanner } from "@/components/installment-planner";
import { installmentDurationLabel } from "@/lib/installment-options";

export default function InstallmentsPage() {
  return (
    <section className="page-section installment-page">
      <header className="phone-only plan-cover">
        <div>
          <span>خرید اقساطی سفر</span>
          <h1>برنامهٔ پرداخت شما</h1>
          <p>با یک پیش‌پرداخت و یک چک تضمین</p>
        </div>
        <svg aria-hidden="true" viewBox="0 0 140 126" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="66" cy="68" r="52" fill="#ffffff0a" stroke="#ffffff22"/>
          <path d="M7 80C-2 16 93 9 62 37S40 10 101 19" strokeDasharray="3 5"/>
          <path d="m99 15 11 2 11-7q9-4 5 3l-10 9-1 16-4 2-3-13-8 4-2 6-3 1-1-8-6-6 3-2 6 3 6-5-8-4Z" fill="white" stroke="none"/>
          <g transform="rotate(-12 60 80)">
            <rect x="22" y="46" width="79" height="62" rx="10" fill="#f2f6fc"/>
            <path d="M23 64h77V56q0-9-10-9H33q-10 0-10 9Z" fill="var(--pink)" stroke="none"/>
            <path d="M41 41v12m40-12v12" strokeWidth="4"/>
            <path d="M35 76h5m10 0h5m10 0h5m10 0h5M35 87h5m10 0h5m10 0h5M35 98h5m10 0h5" stroke="var(--navy)" strokeWidth="4"/>
          </g>
          <circle cx="95" cy="94" r="21" fill="var(--pink)" strokeWidth="3"/>
          <path d="m86 94 6 6 12-13" strokeWidth="4"/>
        </svg>
      </header>
      <div className="container installment-intro">
        <div className="page-heading">
          <span className="eyebrow">خرید اقساطی</span>
          <h1>ساده، روشن و فقط با یک پیش‌پرداخت</h1>
          <p>روش پرداخت قسطی روو یک ساختار مشخص دارد: ابتدا یک پیش‌پرداخت، سپس اقساط ماهانه و تنها یک فقره چک تضمین.</p>
          <div className="intro-actions">
            <Link className="primary-button" href="/tours">انتخاب تور</Link>
            <span>دوره‌های قابل انتخاب: {installmentDurationLabel} ماهه</span>
          </div>
        </div>
        <div className="installment-principles" aria-label="اصول خرید اقساطی">
          <article><b>۰۱</b><span><strong>یک پیش‌پرداخت</strong><small>پیش از شروع اقساط</small></span></article>
          <article><b>۰۲</b><span><strong>چند قسط ماهانه</strong><small>{installmentDurationLabel} ماهه</small></span></article>
          <article><b>۰۳</b><span><strong>یک چک تضمین</strong><small>مبلغ وابسته به مدت انتخابی</small></span></article>
        </div>
      </div>
      <div className="container"><InstallmentPlanner /></div>
    </section>
  );
}
