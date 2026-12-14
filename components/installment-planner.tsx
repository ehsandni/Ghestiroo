"use client";

import { useState } from "react";
import Link from "next/link";
import { installmentDurations } from "@/lib/installment-options";
import { usePaymentChoice } from "./payment-choice";

export function InstallmentPlanner() {
  const [months, setMonths] = useState<(typeof installmentDurations)[number]>(6);
  const [, saveChoice] = usePaymentChoice();

  return (
    <section className="installment-planner" id="installment-calculator" aria-labelledby="planner-title">
      <div className="planner-heading">
        <span>ساختار پرداخت</span>
        <h2 id="planner-title">یک پیش‌پرداخت، سپس اقساط ماهانه</h2>
        <p>مدت بازپرداخت را انتخاب کن تا ساختار پرونده و چک تضمین را ببینی.</p>
      </div>

      <div className="duration-field">
        <span id="duration-label">مدت اقساط</span>
        <div className="duration-options" role="group" aria-labelledby="duration-label">
          {installmentDurations.map((duration) => (
            <button
              type="button"
              key={duration}
              aria-pressed={months === duration}
              onClick={() => setMonths(duration)}
            >
              <strong>{duration.toLocaleString("fa-IR")}</strong>
              <small>ماهه</small>
            </button>
          ))}
        </div>
      </div>

      <div className="phone-only plan-preview" aria-hidden="true">
        <div><span>پیش‌پرداخت</span><span>{months.toLocaleString("fa-IR")} پرداخت ماهانه</span></div>
        <div className="plan-ticks">
          <i />
          {Array.from({ length: months }, (_, index) => <i key={index} />)}
        </div>
      </div>
      <div className="payment-structure" aria-live="polite">
        <article>
          <span className="structure-index">۱</span>
          <div><small>مرحله اول</small><strong>یک پیش‌پرداخت</strong><p>مبلغ آن بر اساس تور و شرایط نهایی پرونده مشخص می‌شود.</p></div>
        </article>
        <span className="structure-connector" aria-hidden="true">←</span>
        <article>
          <span className="structure-index">۲</span>
          <div><small>مرحله دوم</small><strong>{months.toLocaleString("fa-IR")} قسط ماهانه</strong><p>اقساط پس از پرداخت اولیه و تأیید پرونده آغاز می‌شوند.</p></div>
        </article>
      </div>

      <aside className="guarantee-card" aria-live="polite">
        <div className="guarantee-icon" aria-hidden="true"><div className="desktop-only">✓</div>
          <svg className="phone-only" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 12l3 3 5-6"/>
          </svg>
        </div>
        <div>
          <span>تضمین موردنیاز</span>
          <strong>۱ فقره چک تضمین</strong>
          <p>مبلغ چک بر اساس دورهٔ {months.toLocaleString("fa-IR")} ماهه محاسبه خواهد شد.</p>
        </div>
        <div className="formula-status">
          <small>مبلغ چک</small>
          <b>در انتظار فرمول نهایی</b>
        </div>
      </aside>

      <p className="planner-note desktop-only">پس از اعلام فرمول، محاسبهٔ مبلغ چک به همین انتخاب‌گر متصل می‌شود؛ در این نسخه هیچ مبلغ تخمینی نمایش داده نمی‌شود.</p>
      <div className="phone-only plan-actions">
        <p>مبلغ هر قسط به قیمت سفر و پیش‌پرداخت شما بستگی دارد. شرایط هر پیشنهاد را پیش از خرید بررسی کنید.</p>
        <Link href="/tours" prefetch={false} onClick={() => saveChoice({ mode: "installments", months })}>
          ذخیرهٔ دوره و انتخاب تور <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </Link>
        <Link href="/contact" prefetch={false}>مشاورهٔ خرید اقساطی</Link>
      </div>
    </section>
  );
}
