"use client";
import { useEffect, useId, useRef, useState } from "react";
import { depositBounds, parseMoneyInput } from "@/lib/payment-choice";
import s from "./payment-choice.module.css";

const money = (n:number) => `${n.toLocaleString("fa-IR")} تومان`;
export function DepositAmount({cash, upfront=0, value, onChange, disabled=false, onValidityChange}: {
  cash:number; upfront?:number; value:number; onChange:(amount:number)=>void; disabled?:boolean; onValidityChange?:(valid:boolean)=>void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId(), limits = depositBounds(cash, upfront);
  const [draft,setDraft] = useState(value.toLocaleString("fa-IR"));
  useEffect(()=>{setDraft(previous=>parseMoneyInput(previous)===value ? previous : value.toLocaleString("fa-IR")); input.current?.setCustomValidity(""); onValidityChange?.(true);},[value,cash]);
  const parsed = parseMoneyInput(draft);
  const valid = !!limits && parsed !== null && parsed >= limits.min && parsed <= limits.max;
  if (!limits) return <p className={s.note}>شرایط این پیشنهاد نیازمند تأیید کارشناس است.</p>;
  const error = valid ? "" : `مبلغی از ${money(limits.min)} تا ${money(limits.max)} وارد کنید.`;
  function select(amount:number) { input.current?.setCustomValidity(""); setDraft(amount.toLocaleString("fa-IR")); onValidityChange?.(true); onChange(amount); }
  return <div className={s.depositCard}>
    <div className={s.depositHeading}><label htmlFor={id}>مبلغ پیش‌پرداخت</label><span>به انتخاب شما</span></div>
    <div className={s.amountInput}><input ref={input} id={id} type="text" inputMode="numeric" autoComplete="off" spellCheck={false} disabled={disabled} value={draft}
      aria-invalid={!valid} aria-describedby={`${id}-bounds${error ? ` ${id}-error` : ""}`} required
      onChange={e=>{const text=e.target.value;setDraft(text);const n=parseMoneyInput(text);const ok=n!==null&&n>=limits!.min&&n<=limits!.max;onValidityChange?.(ok);e.target.setCustomValidity(ok?"":"مبلغ پیش‌پرداخت خارج از بازه مجاز است.");if(ok)onChange(n!);}}
      onBlur={e=>{if(valid&&parsed!==null)setDraft(parsed.toLocaleString("fa-IR"));e.target.setCustomValidity(error);}} /><span>تومان</span></div>
    <div id={`${id}-bounds`} className={s.boundCards}>
      <button type="button" disabled={disabled} onClick={()=>select(limits.min)}><span>حداقل مجاز</span><strong>{money(limits.min)}</strong></button>
      <button type="button" disabled={disabled} onClick={()=>select(limits.max)}><span>حداکثر مجاز</span><strong>{money(limits.max)}</strong></button>
    </div>
    {error ? <p id={`${id}-error`} role="alert" className={s.amountError}>{error}</p> : <p className={s.note}>پیش‌پرداخت بیشتر، اقساط سبک‌تر</p>}
  </div>;
}
