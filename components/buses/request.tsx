"use client";
import { useRef, useState, type FormEvent } from "react";
import { BirthDatePicker } from "@/app/account/birth-date-picker";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { calendarDate, dateString, storedBirthDate } from "@/app/account/birth-date-calendar";
import { blankPassenger, dateLabel, money, type BusCatalog, type BusOffer, type GroupQuote, type Passenger, type InstallmentMonths } from "@/app/buses/model";
import { Counter, Dialog } from "./controls";
import { Price, Route } from "./service";
import s from "./buses.module.css";

function SeatMap({ offer, selected, required, onChange }: { offer:BusOffer; selected:string[]; required:number; onChange:(s:string[])=>void }) {
  if(!offer.layout) return null;
  const states=new Map(offer.seat_states.map(seat=>[seat.number,seat.status]));
  const maxRow=Math.max(...offer.layout.seats.map(seat=>seat.row));
  return <div><div className={s.legend}><span>□ آزاد</span><span>✓ انتخاب‌شده</span><span>× رزروشده</span><span>— غیرقابل انتخاب</span></div><div className={s.seatScroll} tabIndex={0} role="region" aria-label="نقشه صندلی؛ جلوی اتوبوس بالا است"><div className={s.seatMap} dir="ltr" style={{gridTemplateColumns:`repeat(${offer.layout.columns}, 48px)`,gridTemplateRows:`44px repeat(${maxRow}, 52px)`}}>
    <span className={s.driver} style={{gridRow:1,gridColumn:offer.layout.driver_column}}>راننده ↑</span>
    {offer.layout.seats.map(seat=>{const chosen=selected.includes(seat.number),status=states.get(seat.number),free=status==="free";return <button key={seat.number} style={{gridRow:seat.row+1,gridColumn:seat.column}} type="button" className={s.seat} data-state={chosen?"selected":status} disabled={!free || (!chosen && selected.length>=required)} aria-pressed={chosen} aria-label={`صندلی ${seat.number}، ${chosen?"انتخاب‌شده":free?"آزاد":status==="reserved"?"رزروشده":"غیرقابل انتخاب"}`} onClick={()=>onChange(chosen?selected.filter(n=>n!==seat.number):[...selected,seat.number])}><strong>{seat.number}</strong><small aria-hidden="true">{chosen?"✓ انتخاب":free?"□ آزاد":status==="reserved"?"× رزرو":"— مسدود"}</small></button>;})}
  </div></div><p className={s.note}>{selected.length.toLocaleString("fa-IR")} از {required.toLocaleString("fa-IR")} صندلی انتخاب شده است. راهروها خانه‌های خالی‌اند. ترتیب انتخاب، ترتیب تخصیص به مسافران دارای صندلی است.</p></div>;
}

export function BusRequest({ offer:initialOffer, months, initialCount, serviceChanged, today, onClose }: { offer:BusOffer; months:InstallmentMonths; initialCount:number; serviceChanged:boolean; today:string; onClose:()=>void }) {
  const { run, show, pending: checking } = usePurchaseGuard();
  const [offer,setOffer]=useState(initialOffer),[stage,setStage]=useState(0),[people,setPeople]=useState<Passenger[]>(()=>Array.from({length:Math.min(initialCount,initialOffer.max_passengers)},()=>blankPassenger(initialOffer.scope))),[seats,setSeats]=useState<string[]>([]),[preference,setPreference]=useState(""),[extras,setExtras]=useState<string[]>([]),[quote,setQuote]=useState<GroupQuote|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[code,setCode]=useState(""),[success,setSuccess]=useState("");
  const [notice,setNotice]=useState([serviceChanged ? "سرویس تغییر کرده است؛ انتخاب صندلی قبلی پاک شد. مسافران و صندلی‌های این سرویس را دوباره انتخاب کنید." : "", initialCount>offer.max_passengers ? `سقف این سرویس ${offer.max_passengers.toLocaleString("fa-IR")} مسافر است؛ تعداد را بررسی کنید.` : ""].filter(Boolean).join(" "));
  const key=useRef<string>(""), submission=useRef<Record<string,unknown>|null>(null), inFlight=useRef(false);
  function purchaseReturn() { const query=new URLSearchParams(window.location.search);query.set("service",offer.id);query.set("travelers",String(people.length));return `/buses?${query}`; }
  function update(index:number,patch:Partial<Passenger>) { setPeople(p=>p.map((person,i)=>i===index?{...person,...patch}:person)); if ("birth_date" in patch || "needs_seat" in patch) setQuote(null); }
  function count(value:number) { setPeople(p=>Array.from({length:value},(_,i)=>p[i]||blankPassenger(offer.scope))); setQuote(null); }
  async function calculate() {
    const response=await fetch("/buses/quote",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({service_id:offer.id,revision:offer.revision,months,passengers:people.map(p=>({birth_date:p.birth_date,needs_seat:p.needs_seat})),extras})});
    const data=await response.json();
    if(!response.ok) {setCode(response.status===409||response.status===410?"REFRESH":"");throw new Error(data.detail||"محاسبه انجام نشد.");}
    const result=data as GroupQuote; setQuote(result);return result;
  }
  async function advance(event:FormEvent) {
    event.preventDefault();
    await run(advanceEligible, { returnTo: purchaseReturn() });
  }
  async function advanceEligible() {
    if(inFlight.current)return; inFlight.current=true;setBusy(true);setError("");setCode("");
    try {
      if(stage===0) { const result=await calculate();setSeats(previous=>previous.slice(0,result.seats));setStage(1); }
      else if(stage===1) {if(offer.inventory_mode==="snapshot"&&seats.length!==quote?.seats)throw new Error("برای هر مسافر نیازمند صندلی، یک صندلی انتخاب کنید.");setStage(2);}
      else if(stage===2) {await calculate();setStage(3);}
      else {
        if(!key.current)key.current=crypto.randomUUID();
        if(!submission.current)submission.current={service_id:offer.id,revision:offer.revision,months,passengers:people,extras,seats,preference,quote_token:quote?.token,submission_key:key.current};
        const response=await fetch("/buses/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(submission.current)});
        const data=await response.json();
        if(!response.ok) { if(response.status<500){submission.current=null;key.current="";} if(response.status===401)show({status:"unauthenticated"},purchaseReturn()); else if(data.code==="PROFILE_REQUIRED")show({status:"incomplete",missing:[]},purchaseReturn());setCode(response.status===401?"LOGIN":data.code || (response.status===409||response.status===410?"REFRESH":""));throw new Error(data.detail||"درخواست ثبت نشد.");}
        setSuccess(data.id); submission.current=null;
      }
    } catch(e) {setError(e instanceof Error?e.message:"ارتباط کامل نشد؛ دوباره تلاش کنید.");}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function refresh() {
    setBusy(true);try{const response=await fetch("/buses/catalog",{cache:"no-store"});if(!response.ok)throw new Error("دریافت شرایط جدید کامل نشد.");const data=await response.json() as BusCatalog;const next=data.offers.find(o=>o.id===offer.id);if(!next||["closed","sold_out"].includes(next.availability))throw new Error("این سرویس دیگر قابل درخواست نیست؛ پنجره را ببندید و سرویس دیگری انتخاب کنید.");setOffer(next);setSeats([]);setQuote(null);setStage(0);setCode("");setError("");setExtras([]);submission.current=null;key.current="";setNotice("شرایط سرویس به‌روز شد؛ انتخاب صندلی قبلی پاک شد. مشخصات مسافران حفظ شده است؛ دوباره بررسی کنید.");}catch(e){setError(e instanceof Error?e.message:"ارتباط کامل نشد.");}finally{setBusy(false);}
  }
  const persianBirth=(value:string)=>value?dateString(calendarDate(new Date(value+"T12:00:00Z"),"persian")):"";
  return <Dialog title={success?"درخواست شما ثبت شد":offer.origin.city+" به "+offer.destination.city} onClose={onClose}><div className={s.dialogBody}>
    {success ? <div className={s.success}><span>✓</span><h3>در انتظار بررسی کارشناس</h3><p>درخواست سفر ثبت شد. صندلی و صدور بلیط پس از تأیید شرکت و مراحل فعلی قسطی‌رو مشخص می‌شود.</p><a className={s.primary} href="/dashboard/requests">پیگیری در حساب من</a></div> : <>
    <ol className={s.steps}>{["مسافران","صندلی","مشخصات","خلاصه"].map((label,i)=><li key={label} aria-current={stage===i?"step":undefined}><span>{(i+1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol><Route offer={offer}/><p className={s.planStatus}>{months.toLocaleString("fa-IR")} قسط ماهانه · مبلغ نهایی بر اساس ترکیب مسافران محاسبه می‌شود.</p>
    {notice&&<p role="status" className={s.note}>{notice}</p>}
    <form onSubmit={advance}><fieldset className={s.wizardFields} disabled={busy || checking}>
      {stage===0 && <><div className={s.sectionTitle}><h3>تعداد و ترکیب مسافران</h3><Counter count={people.length} max={offer.max_passengers} onChange={count}/></div><p className={s.note}>تاریخ تولد برای محاسبه سن در روز حرکت است. همه همراهان، حتی بدون صندلی، ثبت شوند. سقف درخواست این سرویس: {offer.max_passengers.toLocaleString("fa-IR")} نفر.</p>
        {people.map((p,i)=><fieldset key={i} className={s.person}><legend>مسافر {(i+1).toLocaleString("fa-IR")}</legend><div><label>تاریخ تولد</label><BirthDatePicker value={persianBirth(p.birth_date)} onChange={value=>update(i,{birth_date:storedBirthDate(value)?.toISOString().slice(0,10)||""})} today={dateString(calendarDate(new Date(today+"T12:00:00Z"),"gregorian"))} disabled={busy} invalid={false} describedBy={`bus-age-${i}`}/><small id={`bus-age-${i}`}>سن در تاریخ {dateLabel(offer.departure,offer.origin.timezone)} بررسی می‌شود.</small></div>{!offer.policy && <label className={s.checkbox}><input type="checkbox" checked={p.needs_seat} onChange={e=>update(i,{needs_seat:e.target.checked})}/>درخواست صندلی مستقل (شرایط نیازمند تأیید)</label>}</fieldset>)}
        {offer.policy?<p className={s.note}>{offer.policy.terms}</p>:<p className={s.note}>تعرفه و شرایط مسافر این سرویس نیازمند استعلام است؛ قیمت قطعی گروه نمایش داده نمی‌شود.</p>}
        {!!offer.extras.length&&<fieldset className={s.person}><legend>خدمات جانبی اختیاری برای گروه</legend>{offer.extras.map(e=><label key={e.key} className={s.checkbox}><input type="checkbox" checked={extras.includes(e.key)} onChange={event=>{setExtras(v=>event.target.checked?[...v,e.key]:v.filter(k=>k!==e.key));setQuote(null);}}/>{e.label} · {money(e.amount,offer.currency)} · {e.financed==="yes"?"مشمول اقساط":"پرداخت نقدی جدا"}</label>)}</fieldset>}
      </>}
      {stage===1 && quote && <><h3>{quote.travelers.toLocaleString("fa-IR")} نفر، {quote.seats.toLocaleString("fa-IR")} صندلی موردنیاز</h3>{offer.inventory_mode==="snapshot" ? <SeatMap offer={offer} selected={seats} required={quote.seats} onChange={setSeats}/> : <div className={s.manualSeat}><h3>تخصیص صندلی با تأیید شرکت</h3><p>برای این سرویس، شماره صندلی قطعی در دسترس نیست. تعداد صندلی و ترجیح شما برای کارشناس ارسال می‌شود.</p></div>}<label className={s.field}>ترجیح صندلی (اختیاری)<textarea maxLength={500} value={preference} placeholder="مثلاً کنار پنجره یا کنار هم" onChange={e=>setPreference(e.target.value)}/></label><p className={s.note}>انتخاب در این صفحه رزرو قطعی نیست و صندلی نزد شرکت نگه داشته نمی‌شود.</p></>}
      {stage===2 && <><h3>مشخصات اولیه مسافران</h3><p className={s.note}>اطلاعات برای بررسی درخواست است. تصویر مدارک در مرحله فعلی دریافت نمی‌شود.</p>{people.map((p,i)=><fieldset className={s.person} key={i}><legend>مسافر {(i+1).toLocaleString("fa-IR")}</legend><div className={s.personGrid}><label>نام<input required maxLength={100} autoComplete="off" value={p.first_name} onChange={e=>update(i,{first_name:e.target.value})}/></label><label>نام خانوادگی<input required maxLength={100} autoComplete="off" value={p.last_name} onChange={e=>update(i,{last_name:e.target.value})}/></label><label>کد دوحرفی ملیت<input required pattern="[A-Za-z]{2}" maxLength={2} value={p.nationality} onChange={e=>update(i,{nationality:e.target.value.toUpperCase(),document_type:offer.scope==="international"?"passport":e.target.value.toUpperCase()==="IR"?"national_id":"passport"})}/><small>مانند IR؛ اتباع در مسیر داخلی هم داخلی محسوب می‌شوند.</small></label><label>نوع مدرک<select value={p.document_type} onChange={e=>update(i,{document_type:e.target.value as Passenger["document_type"]})}>{offer.scope==="domestic"&&p.nationality==="IR"&&<option value="national_id">کد ملی</option>}<option value="passport">گذرنامه</option>{offer.scope==="domestic"&&p.nationality!=="IR"&&<option value="residence">مدرک اقامت؛ نیازمند بررسی</option>}</select></label><label>شماره مدرک<input required maxLength={30} autoComplete="off" value={p.document_number} onChange={e=>update(i,{document_number:e.target.value})}/></label>{p.document_type==="passport"&&<label>انقضای گذرنامه (میلادی)<input required type="date" min={offer.departure_date} value={p.expiry} onChange={e=>update(i,{expiry:e.target.value})}/></label>}</div></fieldset>)}</>}
      {stage===3 && quote && <><h3>خلاصه درخواست</h3><div className={s.summary}><p>{offer.company.title} · {dateLabel(offer.departure,offer.origin.timezone)}</p><p>{quote.travelers.toLocaleString("fa-IR")} مسافر · {quote.seats.toLocaleString("fa-IR")} صندلی</p>{people.map((p,i)=><p key={i}>{p.first_name} {p.last_name} · {quote.lines[i].label} · {quote.lines[i].needs_seat?`صندلی ${seats[quote.lines.slice(0,i).filter(l=>l.needs_seat).length]||"با تأیید شرکت"}`:"بدون صندلی مستقل"}</p>)}{preference&&<p>ترجیح: {preference}</p>}</div><Price quote={quote.money} currency={quote.currency} label="جمع کل گروه و خدمات انتخاب‌شده"/>{quote.inquiry&&<p className={s.note}>شرایط این درخواست نیازمند تأیید کارشناس شرکت است.</p>}<p className={s.note}>با ثبت درخواست، اطلاعات برای کارشناس قسطی‌رو ارسال می‌شود. رزرو قطعی، پرداخت یا صدور بلیط در این مرحله انجام نمی‌شود.</p></>}
      {error&&<div role="alert" className={s.error}>{error}{code==="LOGIN"&&<p><a href="/login" target="_blank" rel="noopener">ورود در تب جدید و بازگشت به همین فرم</a></p>}{code==="PROFILE_REQUIRED"&&<p><a href="/account" target="_blank" rel="noopener">تکمیل پروفایل در تب جدید</a></p>}{code==="REFRESH"&&<button className={s.secondary} type="button" disabled={busy} onClick={refresh}>دریافت شرایط جدید</button>}</div>}
      <div className={s.wizardActions}>{stage>0&&<button className={s.secondary} type="button" disabled={busy||!!submission.current} onClick={()=>{setStage(n=>n-1);setError("");}}>مرحله قبل</button>}<button className={s.primary} disabled={busy}>{busy?"در حال بررسی…":stage===3?"ثبت درخواست بررسی":stage===0?"بررسی شرایط و ادامه":"ادامه"}</button></div>
    </fieldset></form></>}
  </div></Dialog>;
}
