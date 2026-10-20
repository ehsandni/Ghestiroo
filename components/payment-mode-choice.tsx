"use client";
import { useId } from "react";
import styles from "./payment-mode-choice.module.css";
export type PaymentMode = "installments" | "cash";
/** A preference only; checkout reprices and obtains explicit consent on the server. */
export function PaymentModeChoice({ value, onChange, disabled = false }: { value: PaymentMode; onChange: (value: PaymentMode) => void; disabled?: boolean }) {
  const name=useId();
  return <fieldset className={styles.choice} disabled={disabled}><legend>روش پرداخت</legend><div>{(["installments","cash"] as const).map(mode=><label key={mode} data-selected={value===mode}><input type="radio" name={name} checked={value===mode} onChange={()=>onChange(mode)}/><strong>{mode==="cash"?"خرید نقدی":"خرید اقساطی"}</strong><small>{mode==="cash"?"پرداخت کامل · بدون سود و چک":"پیش‌پرداخت و اقساط"}</small></label>)}</div><p>مبلغ نهایی و شرایط پیش از تأیید خرید دوباره بررسی می‌شود.</p></fieldset>;
}
