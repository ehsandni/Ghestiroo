"use client";
import { useState } from "react";
import styles from "./coupon-entry.module.css";

export type Coupon = {code:string;gross:string;discount:string;net:string};
function rial(amount:string){return Number(amount).toLocaleString("fa-IR")+" ریال"}
export function CouponEntry({applied,locked,busy,change}:{applied?:Coupon|null;locked?:boolean;busy:boolean;change:(code:string)=>Promise<void>}) {
 const [text,setText]=useState(""), [working,setWorking]=useState(false), [error,setError]=useState("");
 const submit=async(code:string)=>{
  if(working||locked||busy)return;
  if(code && !/^[A-Z0-9_-]{4,32}$/.test(code)){setError("کد را با حروف یا اعداد انگلیسی وارد کنید.");return}
  setWorking(true); setError("");
  try{await change(code);setText("")}catch(e){setError(e instanceof Error?e.message:"بررسی کد انجام نشد.")}finally{setWorking(false)}
 };
 return <div dir="rtl" className={styles.card} data-applied={!!applied}>
  <div className={styles.head}><span className={styles.icon}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 5h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6V6a1 1 0 0 1 1-1Z"/><path d="m9 15 6-6M9 9h1m4 6h1"/></svg></span>
   <strong>{applied?"تخفیف اعمال شد":"کد تخفیف دارید؟"}</strong>
   {applied&&<bdi className={styles.badge}>{applied.code}</bdi>}
   {applied&&!locked&&<button type="button" className={styles.remove} disabled={busy||working} onClick={()=>void submit("")}>حذف</button>}
  </div>
  {applied?<div role="status" className={styles.summary}><div>مبلغ اولیه<span>{rial(applied.gross)}</span></div><div>تخفیف<span>{rial(applied.discount)}</span></div><div>قابل پرداخت<strong>{rial(applied.net)}</strong></div></div>:
  <div className={styles.row}><input autoComplete="off" dir="ltr" spellCheck={false} placeholder="کد تخفیف" aria-label="کد تخفیف" maxLength={32} disabled={busy||working||locked} value={text} onChange={e=>{e.stopPropagation();setError("");setText(e.target.value.trim().toUpperCase())}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(text)void submit(text)}}}/>
  <button type="button" disabled={!text||working||busy||locked} onClick={()=>void submit(text)}>{working?"بررسی…":"اعمال کد"}</button></div>}
  {error&&<div className={styles.error} role="alert">{error}</div>}
 </div>
}
