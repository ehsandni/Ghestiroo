"use client";
import { PassengerDateField } from "@/components/passenger-date-field";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PaymentModeChoice, type PaymentMode } from "@/components/payment-mode-choice";
import { checkoutPath } from "@/lib/checkout-path";
import { createSubmissionKey } from "@/lib/submission-key";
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

export function BusRequest({ offer:initialOffer, returnOffer:initialReturn = null, months, initialCount, serviceChanged, today, onClose }: { offer:BusOffer; returnOffer?:BusOffer|null; months:InstallmentMonths; initialCount:number; serviceChanged:boolean; today:string; onClose:()=>void }) {
  const router = useRouter();
  const [paymentMode,setPaymentMode] = useState<PaymentMode>("installments");
  const cash = paymentMode === "cash";
  const [returnOffer,setReturnOffer]=useState(initialReturn), [returnSeats,setReturnSeats]=useState<string[]>([]), [returnExtras,setReturnExtras]=useState<string[]>([]), [returnPreference,setReturnPreference]=useState("");
  const limit=Math.min(20,initialOffer.max_passengers,initialReturn?.max_passengers || 20);
  const { run, show, pending: checking } = usePurchaseGuard();
  const [offer,setOffer]=useState(initialOffer),[stage,setStage]=useState(0),[people,setPeople]=useState<Passenger[]>(()=>Array.from({length:Math.min(initialCount,limit)},()=>blankPassenger(initialOffer.scope))),[seats,setSeats]=useState<string[]>([]),[preference,setPreference]=useState(""),[extras,setExtras]=useState<string[]>([]),[quote,setQuote]=useState<GroupQuote|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[code,setCode]=useState(""),[success,setSuccess]=useState("");
  const [notice,setNotice]=useState([serviceChanged ? "سرویس تغییر کرده است؛ انتخاب صندلی قبلی پاک شد. مسافران و صندلی‌های این سرویس را دوباره انتخاب کنید." : "", initialCount>limit ? `سقف این سرویس ${limit.toLocaleString("fa-IR")} مسافر است؛ تعداد را بررسی کنید.` : ""].filter(Boolean).join(" "));
  const key=useRef<string>(""), submission=useRef<Record<string,unknown>|null>(null), inFlight=useRef(false);
  function purchaseReturn() { const query=new URLSearchParams(window.location.search);query.set("service",offer.id);query.set("months",String(months));if(returnOffer){query.set("return_service",returnOffer.id);query.set("outbound",offer.id);query.set("trip","round");}query.set("travelers",String(people.length));return `/buses?${query}`; }
  function update(index:number,patch:Partial<Passenger>) { setPeople(p=>p.map((person,i)=>i===index?{...person,...patch}:person)); if ("birth_date" in patch || "needs_seat" in patch) setQuote(null); }
  function count(value:number) { setPeople(p=>Array.from({length:value},(_,i)=>p[i]||blankPassenger(offer.scope))); setQuote(null); }
  async function calculate() {
    const response=await fetch("/buses/quote",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({service_id:offer.id,revision:offer.revision,months,trip:returnOffer?"round":"one-way",return_service_id:returnOffer?.id,return_revision:returnOffer?.revision,return_extras:returnExtras,passengers:people.map(p=>({birth_date:p.birth_date,needs_seat:p.needs_seat})),extras})});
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
      if(stage===0) { const result=await calculate();setSeats(previous=>previous.slice(0,result.seats));setReturnSeats(previous=>previous.slice(0,result.return_quote?.seats || 0));setStage(1); }
      else if(stage===1) {if(offer.inventory_mode==="snapshot"&&seats.length!==quote?.seats)throw new Error("برای هر مسافر نیازمند صندلی، یک صندلی رفت انتخاب کنید.");if(returnOffer?.inventory_mode==="snapshot" && returnSeats.length!==quote?.return_quote?.seats)throw new Error("صندلی‌های مسیر برگشت را هم انتخاب کنید.");setStage(2);}
      else if(stage===2) {await calculate();setStage(3);}
      else {
        if(!key.current)key.current=createSubmissionKey();
        if(!submission.current)submission.current={service_id:offer.id,revision:offer.revision,months,trip:returnOffer?"round":"one-way",return_service_id:returnOffer?.id,return_revision:returnOffer?.revision,return_extras:returnExtras,passengers:people,extras,seats,preference,return_seats:returnSeats,return_preference:returnPreference,quote_token:quote?.token,submission_key:key.current};
        const response=await fetch("/buses/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(submission.current)});
        const data=await response.json();
        if(!response.ok) { if(response.status<500){submission.current=null;key.current="";} if(response.status===401)show({status:"unauthenticated"},purchaseReturn()); else if(data.code==="PROFILE_REQUIRED")show({status:"incomplete",missing:[]},purchaseReturn());setCode(response.status===401?"LOGIN":data.code || (response.status===409||response.status===410?"REFRESH":""));throw new Error(data.detail||"درخواست ثبت نشد.");}
        const next = checkoutPath(data.id, paymentMode);
        setSuccess(data.id); submission.current=null; router.push(next);
      }
    } catch(e) {setError(e instanceof Error?e.message:"ارتباط کامل نشد؛ دوباره تلاش کنید.");}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function refresh() {
    setBusy(true);try{const response=await fetch("/buses/catalog",{cache:"no-store"});if(!response.ok)throw new Error("دریافت شرایط جدید کامل نشد.");const data=await response.json() as BusCatalog;const next=data.offers.find(o=>o.id===offer.id);if(!next||["closed","sold_out"].includes(next.availability))throw new Error("این سرویس دیگر قابل درخواست نیست؛ پنجره را ببندید و سرویس دیگری انتخاب کنید.");const nextReturn=returnOffer?data.offers.find(o=>o.id===returnOffer.id):null;if(returnOffer && (!nextReturn || ["closed","sold_out"].includes(nextReturn.availability)))throw new Error("سرویس برگشت دیگر قابل درخواست نیست؛ مسیر برگشت را دوباره انتخاب کنید.");setReturnOffer(nextReturn || null);setReturnSeats([]);setReturnExtras([]);setOffer(next);setSeats([]);setQuote(null);setStage(0);setCode("");setError("");setExtras([]);submission.current=null;key.current="";setNotice("شرایط سرویس به‌روز شد؛ انتخاب صندلی قبلی پاک شد. مشخصات مسافران حفظ شده است؛ دوباره بررسی کنید.");}catch(e){setError(e instanceof Error?e.message:"ارتباط کامل نشد.");}finally{setBusy(false);}
  }
  const legs=[{offer,quote,seats,extras,preference,setSeats,setExtras,setPreference,label:returnOffer?"رفت":"مسیر انتخاب‌شده"},...(returnOffer?[{offer:returnOffer,quote:quote?.return_quote || null,seats:returnSeats,extras:returnExtras,preference:returnPreference,setSeats:setReturnSeats,setExtras:setReturnExtras,setPreference:setReturnPreference,label:"برگشت"}]:[])];
  const persianBirth=(value:string)=>value?dateString(calendarDate(new Date(value+"T12:00:00Z"),"persian")):"";
  return <Dialog title={success?"درخواست شما ثبت شد":offer.origin.city+" به "+offer.destination.city} onClose={onClose}><div className={s.dialogBody}>
    {success ? <div className={s.success}><span>✓</span><h3>در انتظار بررسی کارشناس</h3><p>درخواست سفر ثبت شد. صندلی و صدور بلیط پس از تأیید شرکت و مراحل فعلی قسطی‌رو مشخص می‌شود.</p><a className={s.primary} href="/dashboard/requests">پیگیری در حساب من</a></div> : <>
    <ol className={s.steps}>{["مسافران","صندلی","مشخصات","خلاصه"].map((label,i)=><li key={label} aria-current={stage===i?"step":undefined}><span>{(i+1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>{legs.map(leg=><section key={leg.offer.id}><h3>{leg.label}</h3><Route offer={leg.offer}/></section>)}<p className={s.planStatus}>{months.toLocaleString("fa-IR")} قسط ماهانه · مبلغ نهایی بر اساس ترکیب مسافران محاسبه می‌شود.</p>
    {notice&&<p role="status" className={s.note}>{notice}</p>}
    <form onSubmit={advance}><fieldset className={s.wizardFields} disabled={busy || checking}>
      {stage===0 && <><div className={s.sectionTitle}><h3>تعداد و ترکیب مسافران</h3><Counter count={people.length} max={limit} onChange={count}/></div><p className={s.note}>تاریخ تولد برای محاسبه سن در روز حرکت است. همه همراهان، حتی بدون صندلی، ثبت شوند. سقف درخواست این سرویس: {limit.toLocaleString("fa-IR")} نفر.</p>
        {people.map((p,i)=><fieldset key={i} className={s.person}><legend>مسافر {(i+1).toLocaleString("fa-IR")}</legend><div><label>تاریخ تولد</label><BirthDatePicker value={persianBirth(p.birth_date)} onChange={value=>update(i,{birth_date:storedBirthDate(value)?.toISOString().slice(0,10)||""})} today={dateString(calendarDate(new Date(today+"T12:00:00Z"),"gregorian"))} disabled={busy} invalid={false} describedBy={`bus-age-${i}`}/><small id={`bus-age-${i}`}>سن در تاریخ {dateLabel(offer.departure,offer.origin.timezone)} بررسی می‌شود.</small></div>{(!offer.policy || (returnOffer && !returnOffer.policy)) && <label className={s.checkbox}><input type="checkbox" checked={p.needs_seat} onChange={e=>update(i,{needs_seat:e.target.checked})}/>درخواست صندلی مستقل (شرایط نیازمند تأیید)</label>}</fieldset>)}
        {offer.policy?<p className={s.note}>{offer.policy.terms}</p>:<p className={s.note}>تعرفه و شرایط مسافر این سرویس نیازمند استعلام است؛ قیمت قطعی گروه نمایش داده نمی‌شود.</p>}
        {legs.map(leg=><div key={leg.offer.id}>{leg.label==="برگشت" && <p className={s.note}>شرایط برگشت: {leg.offer.policy?.terms || "نیازمند تأیید شرکت"}</p>}{!!leg.offer.extras.length && <fieldset className={s.person}><legend>خدمات جانبی گروه · {leg.label}</legend>{leg.offer.extras.map(e=><label key={e.key} className={s.checkbox}><input type="checkbox" checked={leg.extras.includes(e.key)} onChange={event=>{leg.setExtras(v=>event.target.checked?[...v,e.key]:v.filter(k=>k!==e.key));setQuote(null);}}/>{e.label} · {money(e.amount,leg.offer.currency)} · {e.financed==="yes"?"مشمول اقساط":"پرداخت نقدی جدا"}</label>)}</fieldset>}</div>)}
      </>}
      {stage===1 && quote && <>{legs.map(leg=>leg.quote && <section key={leg.offer.id}><h3>{leg.label} · {leg.quote.travelers.toLocaleString("fa-IR")} نفر، {leg.quote.seats.toLocaleString("fa-IR")} صندلی</h3>{leg.offer.inventory_mode==="snapshot" ? <SeatMap offer={leg.offer} selected={leg.seats} required={leg.quote.seats} onChange={leg.setSeats}/> : <div className={s.manualSeat}><h3>تخصیص صندلی با تأیید شرکت</h3><p>شماره صندلی قطعی در دسترس نیست؛ ترجیح شما برای کارشناس ارسال می‌شود.</p></div>}<label className={s.field}>ترجیح صندلی {leg.label} (اختیاری)<textarea maxLength={500} value={leg.preference} placeholder="مثلاً کنار پنجره یا کنار هم" onChange={e=>leg.setPreference(e.target.value)}/></label></section>)}<p className={s.note}>انتخاب در این صفحه رزرو قطعی نیست و صندلی نزد شرکت نگه داشته نمی‌شود.</p></>}
      {stage===2 && <><h3>مشخصات اولیه مسافران</h3><p className={s.note}>اطلاعات برای بررسی درخواست است. تصویر مدارک در مرحله فعلی دریافت نمی‌شود.</p>{people.map((p,i)=><fieldset className={s.person} key={i}><legend>مسافر {(i+1).toLocaleString("fa-IR")}</legend><div className={s.personGrid}><label>نام<input required maxLength={100} autoComplete="off" value={p.first_name} onChange={e=>update(i,{first_name:e.target.value})}/></label><label>نام خانوادگی<input required maxLength={100} autoComplete="off" value={p.last_name} onChange={e=>update(i,{last_name:e.target.value})}/></label><label>کد دوحرفی ملیت<input required pattern="[A-Za-z]{2}" maxLength={2} value={p.nationality} onChange={e=>update(i,{nationality:e.target.value.toUpperCase(),document_type:offer.scope==="international"?"passport":e.target.value.toUpperCase()==="IR"?"national_id":"passport"})}/><small>مانند IR؛ اتباع در مسیر داخلی هم داخلی محسوب می‌شوند.</small></label><label>نوع مدرک<select value={p.document_type} onChange={e=>update(i,{document_type:e.target.value as Passenger["document_type"]})}>{offer.scope==="domestic"&&p.nationality==="IR"&&<option value="national_id">کد ملی</option>}<option value="passport">گذرنامه</option>{offer.scope==="domestic"&&p.nationality!=="IR"&&<option value="residence">مدرک اقامت؛ نیازمند بررسی</option>}</select></label><label>شماره مدرک<input required maxLength={30} autoComplete="off" value={p.document_number} onChange={e=>update(i,{document_number:e.target.value})}/></label>{p.document_type==="passport"&&<PassengerDateField name={`expiry_${i}`} id={`bus-expiry-${i}`} expiry value={p.expiry} min={returnOffer?.departure_date || offer.departure_date} onChange={expiry=>update(i,{expiry})} disabled={busy}/>}</div></fieldset>)}</>}
      {stage===3 && quote && <><PaymentModeChoice value={paymentMode} onChange={setPaymentMode} disabled={busy}/><h3>خلاصه درخواست {returnOffer?"رفت‌وبرگشت":""}</h3>{legs.map(leg=>leg.quote && <section key={leg.offer.id}><h3>{leg.label}</h3><div className={s.summary}><p>{leg.offer.company.title} · {dateLabel(leg.offer.departure,leg.offer.origin.timezone)}</p><p>{leg.quote.travelers.toLocaleString("fa-IR")} مسافر · {leg.quote.seats.toLocaleString("fa-IR")} صندلی</p>{people.map((p,i)=><p key={i}>{p.first_name} {p.last_name} · {leg.quote!.lines[i].label} · {leg.quote!.lines[i].needs_seat?`صندلی ${leg.seats[leg.quote!.lines.slice(0,i).filter(l=>l.needs_seat).length]||"با تأیید شرکت"}`:"بدون صندلی مستقل"}</p>)}{leg.preference&&<p>ترجیح: {leg.preference}</p>}</div>{cash ? <p className={s.note}>پرداخت نقدی {leg.label}: <strong>{leg.quote.money ? money(leg.quote.money.cash + leg.quote.money.upfront_extra, leg.quote.currency) : "پس از تأیید کارشناس"}</strong> · بدون سود و چک</p> : <Price interestBps={leg.offer.interest_bps} quote={leg.quote.money} currency={leg.quote.currency} label={`جمع کل گروه و خدمات · ${leg.label}`}/>}{leg.quote.inquiry&&<p className={s.note}>شرایط این مسیر نیازمند تأیید کارشناس شرکت است.</p>}</section>)}<p className={s.note}>با ثبت درخواست، اطلاعات {returnOffer?"هر دو مسیر":"سفر"} برای کارشناس قسطی‌رو ارسال می‌شود. رزرو قطعی، پرداخت یا صدور بلیط در این مرحله انجام نمی‌شود.</p></>}
      {error&&<div role="alert" className={s.error}>{error}{code==="LOGIN"&&<p><a href="/login" target="_blank" rel="noopener">ورود در تب جدید و بازگشت به همین فرم</a></p>}{code==="PROFILE_REQUIRED"&&<p><a href="/account" target="_blank" rel="noopener">تکمیل پروفایل در تب جدید</a></p>}{code==="REFRESH"&&<button className={s.secondary} type="button" disabled={busy} onClick={refresh}>دریافت شرایط جدید</button>}</div>}
      <div className={s.wizardActions}>{stage>0&&<button className={s.secondary} type="button" disabled={busy||!!submission.current} onClick={()=>{setStage(n=>n-1);setError("");}}>مرحله قبل</button>}<button className={s.primary} aria-busy={busy} disabled={busy}>{busy?"در حال بررسی…":stage===3?"ثبت درخواست بررسی":stage===0?"بررسی شرایط و ادامه":"ادامه"}</button></div>
    </fieldset></form></>}
  </div></Dialog>;
}
