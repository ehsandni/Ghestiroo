"use client";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { DesktopDatedTourBuilder } from "./desktop-dated-tour-builder";
import { useEffect, useRef, useState } from "react";
import { HotelPaymentDialog } from "./hotel-payment-dialog";
import layout from "./hotel-packages.module.css";
import { TourPartySelector } from "./tour-party-selector";
import { readTourRooms, tourGuests, roomPreferenceQuery } from "@/lib/tour-search-rooms";
import { RequestedTourRooms } from "./requested-tour-rooms";
import { DepositAmount } from "@/components/deposit-amount";
import { usePaymentChoice, useTourPaymentPeriod } from "@/components/payment-choice";
import { usePathname, useRouter } from "next/navigation";
import { PurchaseButton } from "@/app/account/purchase-button";
import { createSubmissionKey } from "@/lib/submission-key";
import { checkoutPath } from "@/lib/checkout-path";
import { formattedTourPrice } from "./tour-price";
import { datedQuoteSchema, mixedMoney, partySchema, type DatedConfiguration, type DatedQuote, type Party, type FareGroup } from "@/lib/dated-tour";
import { money, type Query } from "./tour-model";
import { DatedTourOptions, canChooseDate } from "./dated-tour-options";
import styles from "./tour-detail.module.css";
import datedStyles from "./dated-tour.module.css";

const initialParty:Party={double:1,single:0,extra:0,child_bed:0,child_no_bed:0,infant:0};
function hotelParty(party: Party, hotel: DatedConfiguration["hotels"][number]): Party {
  const next = { ...party };
  const available = (group: FareGroup) => hotel.categories.some(rate => rate.group === group);
  for (const group of Object.keys(next) as FareGroup[]) {
    if (!available(group)) next[group] = 0;
  }
  if (next.double % 2) {
    next.double--;
    if (available("single")) next.single++;
    else if (Object.values(next).reduce((sum, count) => sum + count, 0) <= 7) next.double += 2;
  }
  if (!next.double && !next.single && !next.extra) {
    if (available("single")) next.single = 1;
    else if (available("extra")) next.extra = 1;
    else if (available("double") && Object.values(next).reduce((sum,count) => sum + count, 0) <= 7) next.double = 2;
  }
  return next;
}
function PhoneDatedTourBuilder({configuration:c,initial}:{configuration:DatedConfiguration;initial:Query}) {
  const [showPayment,setShowPayment]=useState(Boolean(initial.hotel));
  const router=useRouter();
  const pathname=usePathname();
  const firstDeparture=c.departures.find(d=>d.id===initial.departure&&canChooseDate(c,d.id))?.id||c.departures.find(d=>d.date===initial.date&&canChooseDate(c,d.id))?.id||c.departures.find(d=>canChooseDate(c,d.id))?.id||"";
  const [departure,setDeparture]=useState(firstDeparture);
  const [hotel,setHotel]=useState(c.hotels.find(h=>h.id===initial.hotel && h.departure_id===firstDeparture)?.id||"");
  const [party,setParty]=useState<Party>(() => {
    const travelers = Number(initial.travelers);
    let requested = {...initialParty, double: Number.isInteger(travelers) && travelers >= 1 && travelers <= 9 ? travelers : 1};
    try {
      const saved = partySchema.safeParse(JSON.parse(String(initial.party || "null")));
      if (saved.success) requested = saved.data;
    } catch { /* Use the traveler count for a malformed saved selection. */ }
    if (!initial.party) {
      const rooms = readTourRooms(initial.tour_rooms, travelers);
      const young = Number(initial.children_under_six)||0, older=Number(initial.children_six_to_eleven)||0, infants=Number(initial.infants)||0;
      if (rooms) {
        const guests = tourGuests(rooms);
        const single = rooms.filter(room => room.adults === 1).length;
        const extra = rooms.filter(room => room.adults > 2 && room.adults % 2).length;
        requested = {...requested, single, extra, double:guests.adults-single-extra, child_bed:guests.ages.length, infant:guests.infants};
      } else if (young >= 0 && older >= 0 && infants >= 0 && young+older+infants < requested.double) requested = {...requested,double:requested.double-young-older-infants,child_bed:young+older,infant:infants};
    }
    const selected = c.hotels.find(option => option.id === hotel);
    return selected ? hotelParty(requested, selected) : requested;
  });
  const [paymentMode,setPaymentMode]=useState<"cash"|"installments">(initial.payment_mode === "cash" ? "cash" : "installments");
  const cash=paymentMode==="cash";
  const [,remember]=usePaymentChoice();
  const [amountValid,setAmountValid]=useState(true);
  const [amount,setAmount]=useState<number|undefined>(typeof initial.deposit_amount==="string"&&/^[1-9]\d{0,12}$/.test(initial.deposit_amount)?Number(initial.deposit_amount):undefined);
  const [months,setMonths]=useState(c.months.find(m=>String(m)===initial.months)||c.default_months);
  useTourPaymentPeriod(c.months, initial.months, setMonths);
  const [percent]=useState(/^(?:[3-8]\d|90)$/.test(String(initial.deposit_percent||""))?Number(initial.deposit_percent):30),[accepted,setAccepted]=useState(""),[error,setError]=useState(""),[sending,setSending]=useState(false);
  const [quote,setQuote]=useState<{key:string;value:DatedQuote}|null>(null),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0);
  const submission=useRef("");
  const travelers=Object.values(party).reduce((a,b)=>a+b,0);
  const query=new URLSearchParams({departure,transport:"priced-flight",hotel,months:String(months),travelers:String(travelers),deposit_percent:String(percent),...(amount!==undefined?{deposit_amount:String(amount)}:{}),party:JSON.stringify(party)}).toString();
  const requestedRooms = readTourRooms(initial.tour_rooms, Number(initial.travelers));
  const returnTo = `${pathname}?${query}&payment_mode=${paymentMode}${roomPreferenceQuery(requestedRooms,travelers)}#choose-tour`;
  useEffect(() => {
    if (departure) window.history.replaceState(null, "", returnTo);
  }, [departure, returnTo]);
  const current=quote?.key===query?quote.value:null;
  useEffect(()=>{
    setAccepted("");submission.current="";setError("");setLoading(false);
    if(!departure)return;
    if(!hotel || !partySchema.safeParse(party).success)return;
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
  return <div className={layout.builder}>
    <div className={styles.choices}>
      <DatedTourOptions configuration={c} departure={departure} hotel={hotel} party={party} onParty={value=>{setAmount(undefined);setParty(value);setQuote(null);setAmountValid(true);}} disabled={sending}
        onDate={id=>{setAmount(undefined);setAmountValid(true);setDeparture(id);setHotel("");setQuote(null);}}
        onHotel={(h,selectedParty)=>{setShowPayment(true);setAmount(undefined);setAmountValid(true);setHotel(h.id);setParty(previous=>hotelParty(selectedParty || previous,h));setQuote(null);}}/>
    </div>
    {showPayment && c.hotels.some(h=>h.id===hotel) && <HotelPaymentDialog title={c.hotels.find(h=>h.id===hotel)!.title} onClose={()=>setShowPayment(false)} busy={sending}>
      <RequestedTourRooms rooms={requestedRooms} selected={travelers}/>
      <TourPartySelector hotel={c.hotels.find(h=>h.id===hotel)!} party={party} onChange={next=>{setAmount(undefined);setAmountValid(true);setParty(next);setQuote(null);}} disabled={sending}/>
    <aside aria-label="خلاصه قیمت و پرداخت تور" aria-busy={loading} className={`${styles.summary} ${datedStyles.summary}`}><div className={styles.installments}><div className={datedStyles.methodHeading}><h2>روش پرداخت</h2>
        {!cash && current?.settlement && <div className={datedStyles.monthlyAmount} aria-live="polite"><span>هر یک از {months.toLocaleString("fa-IR")} قسط</span><strong>{money(current.settlement.monthly_installment,"IRT")}</strong></div>}
      </div><div className={datedStyles.paymentModes}>{(["installments","cash"] as const).map(mode=><button type="button" key={mode} disabled={sending} aria-pressed={paymentMode===mode} onClick={()=>{setPaymentMode(mode);setAccepted("");}}>{mode==="cash"?"خرید نقدی":"خرید اقساطی"}</button>)}</div>{!cash&&<div className={styles.datedPeriods}>{c.months.map(m=><button key={m} type="button" aria-pressed={m===months} onClick={()=>setMonths(m)} disabled={sending}>{m.toLocaleString("fa-IR")} ماه</button>)}</div>}</div><div className={styles.summaryBody}>
      {!cash&&(quote?.value.settlement ? <DepositAmount cash={quote.value.settlement.cash} value={amount??quote.value.settlement.down_payment} disabled={sending} onValidityChange={setAmountValid} onChange={value=>{setAccepted("");remember({amount:value,cash:quote.value.settlement!.cash,months});setAmount(value);}}/> : <p>برای تعیین پیش‌پرداخت، ابتدا سفر را انتخاب کنید.</p>)}
      {loading&&<p role="status">محاسبه قیمت…</p>}{error&&<div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={()=>{setAmount(undefined);setRetry(v=>v+1);setAmountValid(true);}}>دریافت شرایط به‌روز</button></div>}
      {current&&<><div className={datedStyles.finalPrice} data-tour-final-price aria-live="polite"><span>{current.settlement?(cash?"مبلغ نهایی خرید نقدی":"مبلغ نهایی خرید اقساطی"):"جمع قیمت سفر"}</span><strong><bdi>{current.settlement?money(cash?current.settlement.cash:current.settlement.total,"IRT"):formattedTourPrice(current.components, mixedMoney)}</bdi></strong><small>برای {travelers.toLocaleString("fa-IR")} مسافر{current.settlement&&!cash?` · ${months.toLocaleString("fa-IR")} قسط`:""}</small></div>{current.settlement&&<p className={datedStyles.sourceTotal}>قیمت پایه سفر: <bdi>{mixedMoney(current.components)}</bdi></p>}{current.lines.map(l=><p key={l.group}>{l.count.toLocaleString("fa-IR")} × {l.label}<br/><bdi>{mixedMoney(l.total)}</bdi></p>)}
        {current.settlement?<dl><div><dt>معادل پایه قابل پرداخت</dt><dd>{money(current.settlement.cash,"IRT")}</dd></div>{cash?<><div><dt>سود خرید نقدی</dt><dd>صفر</dd></div><div><dt>پرداخت کامل</dt><dd>{money(current.settlement.cash,"IRT")}</dd></div></>:<><div><dt>پیش‌پرداخت</dt><dd>{money(current.settlement.down_payment,"IRT")}</dd></div><div><dt>جمع کل اقساطی</dt><dd>{money(current.settlement.total,"IRT")}</dd></div></>}</dl>:<p className={datedStyles.pendingPrice}>شرایط پرداخت نیازمند بررسی کارشناس است.</p>}
        <label className={styles.accept}><input type="checkbox" checked={accepted===current.fingerprint} onChange={e=>setAccepted(e.target.checked?current.fingerprint:"")}/>قیمت و ترکیب مسافران را بررسی کردم.</label></>}
      <PurchaseButton className={styles.primary} disabled={!current||accepted!==current.fingerprint||(!cash&&!amountValid)||sending||loading} returnTo={returnTo} onEligible={submit}>{sending?"ثبت درخواست…":"بررسی ظرفیت و ادامه خرید"}</PurchaseButton>
    </div></aside></HotelPaymentDialog>}
  </div>;
}

export function DatedTourBuilder(props: Parameters<typeof PhoneDatedTourBuilder>[0]) {
  const phone = usePhoneLayout();
  return phone ? <PhoneDatedTourBuilder {...props} /> : <DesktopDatedTourBuilder {...props} />;
}
