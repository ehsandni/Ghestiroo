import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("installments");

import Link from "next/link";
import { InstallmentPlanner } from "@/components/installment-planner";
import { installmentDurationLabel } from "@/lib/installment-options";

export default function InstallmentsPage() {
  return (
    <section className="page-section installment-page">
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
