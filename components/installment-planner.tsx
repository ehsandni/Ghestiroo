"use client";

import { useState } from "react";
import { installmentDurations } from "@/lib/installment-options";

export function InstallmentPlanner() {
  const [months, setMonths] = useState<(typeof installmentDurations)[number]>(6);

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

      <aside className="guarantee-card">
        <div className="guarantee-icon" aria-hidden="true">✓</div>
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

      <p className="planner-note">پس از اعلام فرمول، محاسبهٔ مبلغ چک به همین انتخاب‌گر متصل می‌شود؛ در این نسخه هیچ مبلغ تخمینی نمایش داده نمی‌شود.</p>
    </section>
  );
}
