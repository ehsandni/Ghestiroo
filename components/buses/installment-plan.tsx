"use client";
import { useId } from "react";
import { DEFAULT_MONTHS, INSTALLMENT_MONTHS, type InstallmentMonths } from "@/app/buses/model";
import s from "./buses.module.css";

export function InstallmentPlan({ months, onChange }: { months: InstallmentMonths; onChange: (months: InstallmentMonths) => void }) {
  const id = useId();
  return <fieldset className={s.installmentPlan} aria-describedby={`${id}-help`}>
    <legend>مدت اقساط را انتخاب کن</legend>
    <p className={s.planIntro}>پرداخت متناسب با برنامهٔ تو</p>
    <div className={s.planOptions}>
      {INSTALLMENT_MONTHS.map(term => <label key={term} className={s.planOption} data-selected={months === term}>
        <input type="radio" name={`${id}-months`} value={term} checked={months === term} onChange={() => onChange(term)} aria-label={`${term.toLocaleString("fa-IR")} ماهه${term === DEFAULT_MONTHS ? "، پیش‌فرض" : ""}`} />
        <span className={s.planCheck} aria-hidden="true">{months === term ? "✓" : ""}</span>
        <strong>{term.toLocaleString("fa-IR")}</strong><span>ماهه</span>
        {term === DEFAULT_MONTHS && <small>پیش‌فرض</small>}
      </label>)}
    </div>
    <p className={s.planStatus} role="status">مبالغ با {months.toLocaleString("fa-IR")} قسط ماهانه</p>
    <p id={`${id}-help`} className={s.planHelp}>مبلغ هر قسط و جمع کل بلیط‌ها با انتخاب دوره تغییر می‌کند.</p>
  </fieldset>;
}
