"use client";
import { useEffect, useRef, useState } from "react";
import { DepositAmount } from "@/components/deposit-amount";
import { usePaymentChoice } from "@/components/payment-choice";
import { usePathname, useRouter } from "next/navigation";
import { PurchaseButton } from "@/app/account/purchase-button";
import { createSubmissionKey } from "@/lib/submission-key";
import { checkoutPath } from "@/lib/checkout-path";
import { datedQuoteSchema, mixedMoney, partySchema, type DatedConfiguration, type DatedQuote, type Party, type FareGroup } from "@/lib/dated-tour";
import { money, type Query } from "./tour-model";
import { DatedTourOptions, canChooseDate } from "./dated-tour-options";
import styles from "./tour-detail.module.css";
import datedStyles from "./dated-tour.module.css";

const initialParty:Party={double:1,single:0,extra:0,child_bed:0,child_no_bed:0,infant:0};
export function DesktopDatedTourBuilder({configuration:c,initial}:{configuration:DatedConfiguration;initial:Query}) {
  const router=useRouter();
  const pathname=usePathname();
  const firstDeparture=c.departures.find(d=>d.id===initial.departure&&canChooseDate(c,d.id))?.id||c.departures.find(d=>canChooseDate(c,d.id))?.id||"";
  const [departure,setDeparture]=useState(firstDeparture);
  const [hotel,setHotel]=useState(c.hotels.find(h=>h.id===initial.hotel && h.departure_id===firstDeparture)?.id||"");
  const [party,setParty]=useState<Party>(()=>{try{const p=partySchema.safeParse(JSON.parse(String(initial.party||"")));return p.success?p.data:{...initialParty,double:/^[1-9]$/.test(String(initial.travelers||""))?Number(initial.travelers):1};}catch{return {...initialParty,double:/^[1-9]$/.test(String(initial.travelers||""))?Number(initial.travelers):1};}});
  const [paymentMode,setPaymentMode]=useState<"cash"|"installments">("installments");
  const cash=paymentMode==="cash";
  const [,remember]=usePaymentChoice();
  const [amountValid,setAmountValid]=useState(true);
  const [amount,setAmount]=useState<number|undefined>(typeof initial.deposit_amount==="string"&&/^[1-9]\d{0,12}$/.test(initial.deposit_amount)?Number(initial.deposit_amount):undefined);
  const [months,setMonths]=useState(c.months.find(m=>String(m)===initial.months)||c.default_months);
  const [percent]=useState(/^(?:[3-8]\d|90)$/.test(String(initial.deposit_percent||""))?Number(initial.deposit_percent):30),[accepted,setAccepted]=useState(""),[error,setError]=useState(""),[sending,setSending]=useState(false);
  const [quote,setQuote]=useState<{key:string;value:DatedQuote}|null>(null),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0);
  const submission=useRef("");
  const travelers=Object.values(party).reduce((a,b)=>a+b,0);
  const query=new URLSearchParams({departure,transport:"priced-flight",hotel,months:String(months),travelers:String(travelers),deposit_percent:String(percent),...(amount!==undefined?{deposit_amount:String(amount)}:{}),party:JSON.stringify(party)}).toString();
  const current=quote?.key===query?quote.value:null;
  useEffect(()=>{
    setAccepted("");submission.current="";setError("");setLoading(false);
    if(!departure)return;
    window.history.replaceState(null,"",`${pathname}?${query}#choose-tour`);
    if(!hotel)return;
    const controller=new AbortController();setLoading(true);
    const timer=window.setTimeout(()=>{fetch(`/api/tours/${c.id}/quote?${query}`,{signal:controller.signal,cache:"no-store"}).then(async r=>{
      const data=await r.json();if(!r.ok)throw new Error(typeof data.detail==="string"?data.detail:"دریافت قیمت انجام نشد.");
      const parsed=datedQuoteSchema.safeParse(data);
      if(!parsed.success||parsed.data.version!==c.version||parsed.data.tour_id!==c.id||parsed.data.hotel.id!==hotel||parsed.data.departure.id!==departure||parsed.data.installment_months!==months||parsed.data.deposit_percent!==percent||parsed.data.deposit_amount!==amount||JSON.stringify(parsed.data.party)!==JSON.stringify(party))throw new Error("انتخاب یا قیمت تغییر کرده است؛ صفحه را تازه کنید.");
      if(!controller.signal.aborted)setQuote({key:query,value:parsed.data});
    }).catch(e=>{if(!controller.signal.aborted){setQuote(null);setError(e.message);}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});},150);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[query,c.id,c.version,hotel,departure,months,percent,party,retry,pathname]);
  async function submit(){
    if(!current||accepted!==current.fingerprint||sending)return;
    setSending(true);setError("");
    try{
      submission.current ||= createSubmissionKey();
      const r=await fetch("/api/tours/requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tour_id:c.id,departure_id:departure,transport_id:"priced-flight",hotel_option_id:hotel,installment_months:months,travelers,party,deposit_percent:percent,deposit_amount:amount,accepted_fingerprint:current.fingerprint,submission_key:submission.current})});
      const data=await r.json();if(!r.ok){if(r.status===409){setAccepted("");setRetry(v=>v+1);}throw new Error(data.detail||"ثبت درخواست انجام نشد.");}
      if(!data.ok||typeof data.id!=="string")throw new Error("تأیید درخواست دریافت نشد.");
      remember({months,amount:current.settlement?.down_payment,cash:current.settlement?.cash});
      router.push(checkoutPath(data.id,paymentMode));
    }catch(e){setError(e instanceof Error?e.message:"ثبت درخواست انجام نشد.");}finally{setSending(false);}
  }
  return <div className={`${styles.builder} ${datedStyles.builder}`}>
    <div className={styles.choices}>
      <DatedTourOptions configuration={c} departure={departure} hotel={hotel} party={party} onParty={value=>{setAmount(undefined);setParty(value);setQuote(null);setAmountValid(true);}} disabled={sending}
        onDate={id=>{setAmount(undefined);setAmountValid(true);setDeparture(id);setHotel("");setQuote(null);}}
        onHotel={(h,selectedParty)=>{setAmount(undefined);setAmountValid(true);setHotel(h.id);setParty(previous=>{const next={...(selectedParty||previous)};for(const group of Object.keys(next) as FareGroup[])if(!h.categories.some(g=>g.group===group))next[group]=0;if(!next.double&&!next.single&&!next.extra)next.double=1;return next;});setQuote(null);}}/>
    </div>
    <aside aria-label="خلاصه قیمت و پرداخت تور" aria-busy={loading} className={`${styles.summary} ${datedStyles.summary}`}><div className={styles.installments}><h2>روش پرداخت</h2><div className={datedStyles.paymentModes}>{(["installments","cash"] as const).map(mode=><button type="button" key={mode} disabled={sending} aria-pressed={paymentMode===mode} onClick={()=>{setPaymentMode(mode);setAccepted("");}}>{mode==="cash"?"خرید نقدی":"خرید اقساطی"}</button>)}</div>{!cash&&<div className={styles.datedPeriods}>{c.months.map(m=><button key={m} type="button" aria-pressed={m===months} onClick={()=>setMonths(m)} disabled={sending}>{m.toLocaleString("fa-IR")} ماه</button>)}</div>}</div><div className={styles.summaryBody}>
      {!cash&&(quote?.value.settlement ? <DepositAmount cash={quote.value.settlement.cash} value={amount??quote.value.settlement.down_payment} disabled={sending} onValidityChange={setAmountValid} onChange={value=>{setAccepted("");remember({amount:value,cash:quote.value.settlement!.cash,months});setAmount(value);}}/> : <p>برای تعیین پیش‌پرداخت، ابتدا سفر را انتخاب کنید.</p>)}
      {loading&&<p role="status">محاسبه قیمت…</p>}{error&&<div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={()=>{setAmount(undefined);setRetry(v=>v+1);setAmountValid(true);}}>دریافت شرایط به‌روز</button></div>}
      {current&&<><div className={datedStyles.finalPrice} data-tour-final-price aria-live="polite"><span>{current.settlement?(cash?"مبلغ نهایی خرید نقدی":"مبلغ نهایی خرید اقساطی"):"جمع قیمت سفر"}</span><strong><bdi>{current.settlement?money(cash?current.settlement.cash:current.settlement.total,"IRT"):mixedMoney(current.components)}</bdi></strong><small>برای {travelers.toLocaleString("fa-IR")} مسافر{current.settlement&&!cash?` · ${months.toLocaleString("fa-IR")} قسط`:""}</small></div>{current.settlement&&<p className={datedStyles.sourceTotal}>قیمت پایه سفر: <bdi>{mixedMoney(current.components)}</bdi></p>}{current.lines.map(l=><p key={l.group}>{l.count.toLocaleString("fa-IR")} × {l.label}<br/><bdi>{mixedMoney(l.total)}</bdi></p>)}
        {current.settlement?<dl><div><dt>معادل پایه قابل پرداخت</dt><dd>{money(current.settlement.cash,"IRT")}</dd></div>{cash?<><div><dt>سود خرید نقدی</dt><dd>صفر</dd></div><div><dt>پرداخت کامل</dt><dd>{money(current.settlement.cash,"IRT")}</dd></div></>:<><div><dt>پیش‌پرداخت</dt><dd>{money(current.settlement.down_payment,"IRT")}</dd></div><div><dt>هر یک از {months.toLocaleString("fa-IR")} قسط</dt><dd>{money(current.settlement.monthly_installment,"IRT")}</dd></div><div><dt>جمع کل اقساطی</dt><dd>{money(current.settlement.total,"IRT")}</dd></div></>}</dl>:<p className={datedStyles.pendingPrice}>شرایط پرداخت نیازمند بررسی کارشناس است.</p>}
        <label className={styles.accept}><input type="checkbox" checked={accepted===current.fingerprint} onChange={e=>setAccepted(e.target.checked?current.fingerprint:"")}/>قیمت و ترکیب مسافران را بررسی کردم.</label></>}
      <PurchaseButton className={styles.primary} disabled={!current||accepted!==current.fingerprint||(!cash&&!amountValid)||sending||loading} returnTo={`${pathname}?${query}#choose-tour`} onEligible={submit}>{sending?"ثبت درخواست…":"بررسی ظرفیت و ادامه خرید"}</PurchaseButton>
    </div></aside>
  </div>;
}
