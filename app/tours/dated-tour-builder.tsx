"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PurchaseButton } from "@/app/account/purchase-button";
import { createSubmissionKey } from "@/lib/submission-key";
import { checkoutPath } from "@/lib/checkout-path";
import { datedQuoteSchema, fareLabels, mixedMoney, partySchema, type DatedConfiguration, type DatedQuote, type Party, type FareGroup } from "@/lib/dated-tour";
import { persianDate, money, media, type Query } from "./tour-model";
import { TourPhoto } from "./tour-interactions";
import styles from "./tour-detail.module.css";

const initialParty:Party={double:1,single:0,extra:0,child_bed:0,child_no_bed:0,infant:0};
export function DatedTourBuilder({configuration:c,initial}:{configuration:DatedConfiguration;initial:Query}) {
  const router=useRouter();
  const [departure,setDeparture]=useState(c.departures.find(d=>d.id===initial.departure)?.id||c.departures[0]?.id||"");
  const [hotel,setHotel]=useState(c.hotels.find(h=>h.id===initial.hotel && h.departure_id===(initial.departure||c.departures[0]?.id))?.id||"");
  const [party,setParty]=useState<Party>(()=>{try{const p=partySchema.safeParse(JSON.parse(String(initial.party||"")));return p.success?p.data:{...initialParty,double:/^[1-9]$/.test(String(initial.travelers||""))?Number(initial.travelers):1};}catch{return {...initialParty,double:/^[1-9]$/.test(String(initial.travelers||""))?Number(initial.travelers):1};}});
  const [months,setMonths]=useState(c.months.find(m=>String(m)===initial.months)||c.default_months);
  const [percent,setPercent]=useState(/^(?:[3-8]\d|90)$/.test(String(initial.deposit_percent||""))?Number(initial.deposit_percent):30),[accepted,setAccepted]=useState(""),[error,setError]=useState(""),[sending,setSending]=useState(false);
  const [quote,setQuote]=useState<{key:string;value:DatedQuote}|null>(null),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0);
  const submission=useRef("");
  const travelers=Object.values(party).reduce((a,b)=>a+b,0);
  const query=new URLSearchParams({departure,transport:"priced-flight",hotel,months:String(months),travelers:String(travelers),deposit_percent:String(percent),party:JSON.stringify(party)}).toString();
  const current=quote?.key===query?quote.value:null;
  const selected=c.hotels.find(h=>h.id===hotel && h.departure_id===departure);
  const options=c.hotels.filter(h=>h.departure_id===departure);
  useEffect(()=>{
    setAccepted("");submission.current="";setError("");setLoading(false);
    if(!hotel||!departure)return;
    window.history.replaceState(null,"",`/tours/${c.id}?${query}#choose-tour`);
    const controller=new AbortController();setLoading(true);
    fetch(`/api/tours/${c.id}/quote?${query}`,{signal:controller.signal,cache:"no-store"}).then(async r=>{
      const data=await r.json();if(!r.ok)throw new Error(typeof data.detail==="string"?data.detail:"دریافت قیمت انجام نشد.");
      const parsed=datedQuoteSchema.safeParse(data);
      if(!parsed.success||parsed.data.version!==c.version||parsed.data.tour_id!==c.id||parsed.data.hotel.id!==hotel||parsed.data.departure.id!==departure||parsed.data.installment_months!==months||parsed.data.deposit_percent!==percent||JSON.stringify(parsed.data.party)!==JSON.stringify(party))throw new Error("انتخاب یا قیمت تغییر کرده است؛ صفحه را تازه کنید.");
      if(!controller.signal.aborted)setQuote({key:query,value:parsed.data});
    }).catch(e=>{if(!controller.signal.aborted){setQuote(null);setError(e.message);}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[query,c.id,c.version,hotel,departure,months,percent,party,retry]);
  async function submit(){
    if(!current||accepted!==current.fingerprint||sending)return;
    setSending(true);setError("");
    try{
      submission.current ||= createSubmissionKey();
      const r=await fetch("/api/tours/requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tour_id:c.id,departure_id:departure,transport_id:"priced-flight",hotel_option_id:hotel,installment_months:months,travelers,party,deposit_percent:percent,accepted_fingerprint:current.fingerprint,submission_key:submission.current})});
      const data=await r.json();if(!r.ok){if(r.status===409){setAccepted("");setRetry(v=>v+1);}throw new Error(data.detail||"ثبت درخواست انجام نشد.");}
      if(!data.ok||typeof data.id!=="string")throw new Error("تأیید درخواست دریافت نشد.");
      router.push(checkoutPath(data.id));
    }catch(e){setError(e instanceof Error?e.message:"ثبت درخواست انجام نشد.");}finally{setSending(false);}
  }
  return <div className={styles.builder}>
    <div className={styles.choices}>
      <div className={styles.chooseHeading}><div><span className={styles.eyebrow}>تاریخ و اقامت</span><h2>سفرت را انتخاب کن</h2><p>نرخ هر نفر برای تمام شب‌های تور است؛ پرواز طبق گروه مسافر در قیمت آمده است.</p></div></div>
      <fieldset className={styles.panel} disabled={sending}><legend>۱. تاریخ حرکت</legend><div className={styles.dates}>{c.departures.map(d=><label key={d.id} className={styles.dateOption} data-selected={departure===d.id}><input type="radio" name="dated-departure" checked={departure===d.id} onChange={()=>{setDeparture(d.id);setHotel("");setQuote(null);}}/><strong>{persianDate(d.date)}</strong><span>تا {persianDate(d.return_date)}</span><small>{d.capacity===null?"ظرفیت با استعلام":`${d.capacity.toLocaleString("fa-IR")} نفر ظرفیت`}</small></label>)}</div>{!c.departures.length&&<p>نوبت قابل انتخاب ثبت نشده است.</p>}</fieldset>
      <fieldset className={styles.panel} disabled={sending||!departure}><legend>۲. هتل و اتاق</legend><div className={styles.hotelList}>{options.map(h=><label className={styles.hotelOption} key={h.id} data-selected={hotel===h.id}><div className={styles.hotelPhoto}><TourPhoto src={media(h.image)} alt={h.title}/></div><div className={styles.hotelCopy}><div className={styles.optionHeading}><input type="radio" name="dated-hotel" checked={hotel===h.id} onChange={()=>{setHotel(h.id);setParty(initialParty);setQuote(null);}}/><strong>{h.title}</strong></div><p>{h.stars} ستاره · {h.room} · {h.board}{h.location&&` · ${h.location}`}</p><p>هر نفر در اتاق دوتخته: <bdi>{mixedMoney(h.categories.find(g=>g.group==="double")?.components||[])}</bdi></p></div></label>)}</div>{!options.length&&<p>نرخ هتل برای این نوبت منتشر نشده است.</p>}</fieldset>
      {selected&&<fieldset className={styles.panel} disabled={sending}><legend>۳. ترکیب مسافران</legend><p className={styles.hint}>بزرگسال: ۱۲ سال به بالا؛ کودک: ۲ تا زیر ۱۲ سال؛ نوزاد: زیر ۲ سال در تاریخ حرکت. مبالغ، کل اقامت و هزینه پرواز همان گروه هستند.</p><div className={styles.fareGrid}>{(Object.keys(fareLabels) as FareGroup[]).map(group=>{const tariff=selected.categories.find(g=>g.group===group);return <label key={group} className={styles.fareRow}><span><b>{fareLabels[group]}</b><small>{tariff?<bdi>{mixedMoney(tariff.components)}</bdi>:"نرخ اعلام نشده"}</small></span><select aria-label={`تعداد ${fareLabels[group]}`} disabled={!tariff} value={party[group]} onChange={e=>setParty({...party,[group]:Number(e.target.value)})}>{Array.from({length:10},(_,i)=><option key={i} value={i}>{i.toLocaleString("fa-IR")} نفر</option>)}</select></label>;})}</div><p className={styles.hint}>حداکثر ۹ مسافر؛ حداقل یک بزرگسال. تعداد بزرگسال دوتخته، تعداد نفر است نه تعداد اتاق.</p></fieldset>}
    </div>
    <aside className={styles.summary}><div className={styles.installments}><h2>برنامه پرداخت شما</h2><div className={styles.datedPeriods}>{c.months.map(m=><button key={m} type="button" aria-pressed={m===months} onClick={()=>setMonths(m)} disabled={sending}>{m.toLocaleString("fa-IR")} ماه</button>)}</div></div><div className={styles.summaryBody}>
      <label>پیش‌پرداخت: {percent.toLocaleString("fa-IR")}٪<input type="range" min="30" max="90" step="1" value={percent} disabled={sending} onChange={e=>setPercent(Number(e.target.value))}/></label>
      {loading&&<p role="status">محاسبه قیمت…</p>}{error&&<p className={styles.error} role="alert">{error}</p>}
      {current&&<><h3>جمع {travelers.toLocaleString("fa-IR")} مسافر</h3><p><bdi>{mixedMoney(current.components)}</bdi></p>{current.lines.map(l=><p key={l.group}>{l.count.toLocaleString("fa-IR")} × {l.label}<br/><bdi>{mixedMoney(l.total)}</bdi></p>)}
        {Object.values(current.exchange_rates).filter(r=>r.currency!=="IRT").map(r=><p className={styles.hint} key={r.currency}>هر {r.currency} = {money(r.rate,"IRT")}{r.updated_at&&` · ${new Date(r.updated_at).toLocaleString("fa-IR")}`}</p>)}
        {current.settlement?<dl><div><dt>معادل پایه قابل پرداخت</dt><dd>{money(current.settlement.cash,"IRT")}</dd></div><div><dt>پیش‌پرداخت</dt><dd>{money(current.settlement.down_payment,"IRT")}</dd></div><div><dt>هر یک از {months.toLocaleString("fa-IR")} قسط</dt><dd>{money(current.settlement.monthly_installment,"IRT")}</dd></div><div><dt>جمع کل اقساطی</dt><dd>{money(current.settlement.total,"IRT")}</dd></div></dl>:<p className={styles.notice}>نرخ تبدیل {current.missing_rates.join("، ")} هنوز ثبت نشده است؛ پرداخت تا تعیین نرخ فعال نیست.</p>}
        <label className={styles.accept}><input type="checkbox" checked={accepted===current.fingerprint} onChange={e=>setAccepted(e.target.checked?current.fingerprint:"")}/>قیمت و ترکیب مسافران را بررسی کردم.</label></>}
      <PurchaseButton className={styles.primary} disabled={!current||accepted!==current.fingerprint||sending||loading} returnTo={`/tours/${c.id}?${query}#choose-tour`} onEligible={submit}>{sending?"ثبت درخواست…":"بررسی ظرفیت و ادامه خرید"}</PurchaseButton><p className={styles.hint}>پس از تأیید ظرفیت، نرخ روز ارز و مبلغ نهایی را دوباره می‌بینی. نرخ پذیرفته‌شده در خرید ثابت می‌ماند.</p>
    </div></aside>
  </div>;
}
