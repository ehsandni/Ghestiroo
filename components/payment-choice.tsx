"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import { defaultPaymentChoice, depositBounds, parsePaymentChoice, quotedPaymentEstimate, paymentStorageKey, PAYMENT_PERIODS, storedPaymentChoice, type PaymentChoice } from "@/lib/payment-choice";
import s from "./payment-choice.module.css";
import { DepositAmount } from "./deposit-amount";
import { useTomanRate } from "./toman-equivalent";

export function usePaymentChoice() {
  const [choice, setChoice] = useState(defaultPaymentChoice);
  useEffect(() => {
    const refresh = () => setChoice(storedPaymentChoice() || defaultPaymentChoice);
    refresh(); window.addEventListener("ghestiroo-payment-choice", refresh);
    return () => window.removeEventListener("ghestiroo-payment-choice", refresh);
  }, []);
  function change(patch: Partial<PaymentChoice>) {
    const next = parsePaymentChoice({ ...(storedPaymentChoice() || choice), ...patch });
    setChoice(next);
    try { sessionStorage.setItem(paymentStorageKey, JSON.stringify(next)); } catch { /* Choices still work for this page. */ }
    window.dispatchEvent(new Event("ghestiroo-payment-choice"));
  }
  return [choice, change] as const;
}

/** Use a saved preference only when this specific tour offers the same term.
 * A price or selection already present in a shared URL always takes priority. */
export function useTourPaymentPeriod<T extends number>(periods: readonly T[], preset: unknown, select: (months: T) => void) {
  useEffect(() => {
    if (preset || !window.matchMedia("(max-width: 639px)").matches) return;
    const saved = storedPaymentChoice();
    const term = periods.find(months => months === saved?.months);
    if (saved?.mode === "installments" && term !== undefined) select(term);
  }, []);
}

export function PaymentChoiceBox({ months, onMonthsChange, disabled = false, value, onChange, periods = PAYMENT_PERIODS, depositAdjustable = true, cash, amount, onValidityChange, upfront=0 }: { months: number; onMonthsChange: (months: number) => void; disabled?: boolean; value?: PaymentChoice; onChange?: (choice: PaymentChoice) => void; periods?: readonly number[]; depositAdjustable?: boolean; cash?: number; upfront?:number; amount?: number; onValidityChange?:(valid:boolean)=>void }) {
  const id = useId(), [stored, update] = usePaymentChoice();
  useEffect(() => {
    if (value) return;
    const remembered = storedPaymentChoice();
    if (!remembered) return;
    if (!new URLSearchParams(window.location.search).has("months") && remembered.months !== months) onMonthsChange(remembered.months);
    else if (remembered.months !== months) update({months});
  }, []);
  const choice = value || stored;
  const change = (patch: Partial<PaymentChoice>) => { const next = parsePaymentChoice({ ...choice, ...patch }); update(next); onChange?.(next); };
  return <fieldset className={s.panel} disabled={disabled}><legend>روش پرداخت</legend>
    <div className={s.toggle} role="group" aria-label="نوع خرید">{([["installments", "خرید اقساطی"], ["cash", "خرید نقدی"]] as const).map(([mode, label]) => <button type="button" key={mode} aria-pressed={choice.mode === mode} onClick={() => change({ mode, months })}>{label}</button>)}</div>
    {choice.mode === "installments" ? <><span id={`${id}-months`}>تعداد اقساط</span><div className={s.months} role="group" aria-labelledby={`${id}-months`}>{periods.map(n => <button type="button" key={n} aria-pressed={months === n} onClick={() => { change({ months: n }); onMonthsChange(n); }}><b>{n.toLocaleString("fa-IR")}</b><small>ماه</small></button>)}</div>
      {depositAdjustable ? <>
      {cash ? <DepositAmount cash={cash} upfront={upfront} value={amount ?? (choice.cash===cash ? choice.amount : undefined) ?? depositBounds(cash,upfront)?.min ?? 0} disabled={disabled} onValidityChange={onValidityChange} onChange={amount=>change({amount,cash,months})}/> : <p>مبلغ پیش‌پرداخت را در کارت پیشنهاد انتخاب کنید.</p>}
      </> : <p>این پیشنهاد پیش‌پرداخت ثابت دارد؛ مبلغ معتبر در خلاصهٔ خرید نمایش داده می‌شود.</p>}
    </> : <p>پرداخت کامل مبلغ نقدی؛ بدون سود اقساط و چک ضمانت.</p>}
  </fieldset>;
}

export function PaymentEstimate({ cash, interestBps, currency = "IRT", months, upfront = 0, fixed, variant = "default", action }: { cash?: number; interestBps?: number; currency?: string; months: number; upfront?: number; fixed?: {total:number;down:number;monthly:number}; variant?:"default"|"ticket"|"compact"; action?:ReactNode }) {
  const [choice, change] = usePaymentChoice();
  const rate = useTomanRate(currency);
  const plan = cash && rate && typeof interestBps === "number" ? quotedPaymentEstimate(cash * rate, interestBps, { ...choice, months }, upfront * rate, fixed && {total:fixed.total*rate,down:fixed.down*rate,monthly:fixed.monthly*rate}) : null;
  const money = (n: number) => `${(n / (rate || 1)).toLocaleString("fa-IR", { maximumFractionDigits: 2 })} ${{ IRT: "تومان", USD: "دلار", EUR: "یورو", TRY: "لیر" }[currency] || currency}`;
  const equivalent = (n: number) => currency !== "IRT" ? <small>{n.toLocaleString("fa-IR")} تومان</small> : null;
  if (!cash && fixed && choice.mode === "installments") {
    const nativeMoney = (n: number) => `${n.toLocaleString("fa-IR")} ${{IRT:"تومان",USD:"دلار",EUR:"یورو",TRY:"لیر"}[currency] || currency}`;
    return <div data-ticket-payment={variant!=="default" || undefined} className={`${s.estimate} ${variant==="compact"?s.compactEstimate:variant==="ticket"?s.ticketEstimate:""}`}><div className={s.estimateSummary}><strong>طرح ثابت: {nativeMoney(fixed.total)}</strong><span>پیش‌پرداخت: {nativeMoney(fixed.down)}</span><span>{months.toLocaleString("fa-IR")} قسطِ {nativeMoney(fixed.monthly)}</span><small>تغییر پیش‌پرداخت این طرح نیازمند پیشنهاد کارشناس است.</small></div>{action&&<div className={s.ticketAction}>{action}</div>}</div>;
  }
  const amountControl = plan && choice.mode === "installments" ? <DepositAmount cash={cash! * rate! + upfront * rate!} upfront={upfront*rate!} value={plan.down} onChange={amount=>change({amount,cash:cash! * rate! + upfront * rate!})}/> : null;
  return <div data-ticket-payment={variant!=="default" || undefined} data-mode={choice.mode} className={`${s.estimate} ${variant==="compact"?s.compactEstimate:variant==="ticket"?s.ticketEstimate:""}`} aria-live="polite">
    {variant==="ticket" && amountControl}
    <div className={s.estimateSummary}>{plan ? <><strong>{choice.mode === "cash" ? "مبلغ نقدی" : "جمع کل اقساطی"}: {money(plan.total)}{equivalent(plan.total)}</strong>{choice.mode === "installments" && <>{variant==="default"&&amountControl}<span>پیش‌پرداخت: {money(plan.down)}{equivalent(plan.down)}</span><span>{months.toLocaleString("fa-IR")} قسطِ {money(plan.monthly)}{equivalent(plan.monthly)}</span></>}<small>تأیید قیمت و ظرفیت در ادامهٔ خرید</small></> : <small>{cash && !rate ? "اعلام نرخ تومانی برای محاسبه و پرداخت لازم است." : "شرایط این پیشنهاد نیازمند تأیید کارشناس است."}</small>}</div>
    {action&&<div className={s.ticketAction}>{action}</div>}
    {variant==="compact" && amountControl && <details className={s.adjustDeposit}><summary>تغییر پیش‌پرداخت</summary>{amountControl}</details>}
  </div>;
}
