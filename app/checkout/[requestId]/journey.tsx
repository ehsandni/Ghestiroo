"use client";
import Link from "next/link";
import { readFinanceResponse, validateFinanceFiles } from "@/lib/finance-response";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PaymentTripSummary } from "./payment-trip-summary";
import { PurchaseDetails } from "@/components/purchase-details";
import { PassengerDetails } from "@/app/dashboard/requests/passenger-details";
import type { FinanceCase } from "@/app/dashboard/requests/finance-model";
import { checkoutJourneyPath, checkoutJourneyStep } from "@/lib/checkout-journey";
import { createSubmissionKey } from "@/lib/submission-key";
import { CheckoutSteps } from "./checkout-steps";
import { IssuedDocuments } from "./issued-documents";
import styles from "./checkout.module.css";

type PageStep = "travelers" | "payment" | "guarantee" | "documents";
const money = (value: number) => `${value.toLocaleString("fa-IR")} تومان`;
export function JourneyCheckout({ requestId, pageStep }: { requestId: string; pageStep: PageStep }) {
  const router = useRouter();
  const [item,setItem]=useState<FinanceCase|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[sessionLost,setSessionLost]=useState(false);
  const [passengerError, setPassengerError] = useState("");
  const inFlight=useRef(false), attempt=useRef(""), sequence=useRef(0), errorRef=useRef<HTMLDivElement>(null);
  const load=useCallback(async (quiet=false)=>{
    const current=++sequence.current;
    try {
      const response=await fetch("/api/finance/cases",{cache:"no-store",signal:AbortSignal.timeout(30_000)});
      const result=await readFinanceResponse<{cases:FinanceCase[];detail?:string}>(response);
      if(current!==sequence.current)return;
      if(response.status===401){setItem(null);setSessionLost(true);throw Error("نشست شما پایان یافته است؛ دوباره وارد حساب شوید.");}
      if(!response.ok)throw Error(result.detail||"دریافت وضعیت خرید انجام نشد.");
      if(!Array.isArray(result.cases))throw Error("پاسخ وضعیت خرید معتبر نیست.");
      const row=result.cases.find((value:FinanceCase)=>value.request_id===requestId);
      if(!row){setItem(null);throw Error("ابتدا شرایط خرید همین سفر را تأیید کنید.");}
      setItem(row);setSessionLost(false);if(!quiet)setError("");
    }catch(reason){if(current===sequence.current&&!quiet)setError(reason instanceof Error?reason.message:"دریافت اطلاعات انجام نشد.");}
    finally{if(current===sequence.current)setLoading(false);}
  },[requestId]);
  useEffect(()=>{
    void load();
    const refresh=()=>{if(document.visibilityState==="visible"&&!inFlight.current)void load(true);};
    const timer=window.setInterval(refresh,15_000);
    window.addEventListener("focus",refresh);
    return()=>{sequence.current++;window.clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[load]);
  useEffect(()=>{if(error)errorRef.current?.focus();},[error]);
  const step=item?checkoutJourneyStep(item):null;
  useEffect(()=>{
    if(!item||!step)return;
    const target=checkoutJourneyPath(requestId,step);
    if(target!==`/checkout/${requestId}/${pageStep}`)router.replace(target);
  },[item,step,pageStep,requestId,router]);
  async function submit(event:FormEvent<HTMLFormElement>,id:string,action:string){
    event.preventDefault();if(inFlight.current)return;
    const body=new FormData(event.currentTarget);
    if(action==="gateway"){attempt.current ||= createSubmissionKey();body.set("submission_key",attempt.current);}
    inFlight.current=true;setBusy(true);setError("");setPassengerError("");sequence.current++;
    try{
      validateFinanceFiles(body);
      const response=await fetch(`/api/finance/cases/${id}/${action}`,{method:"POST",body,signal:AbortSignal.timeout(action === "passengers" ? 10 * 60_000 : 30_000)});
      if(action === "passengers" && response.status === 408) throw new Error("بارگذاری مدرک کامل نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.");
      const result=await readFinanceResponse<{detail?:string;redirect_url:string}>(response);
      if(response.status===401){setItem(null);setSessionLost(true);}
      if(!response.ok){if(action==="gateway"&&response.status===409)attempt.current="";throw Error(result.detail||"ثبت اطلاعات انجام نشد.");}
      if(action==="gateway"){
        const url=new URL(result.redirect_url);
        if(url.protocol!=="https:"||url.username||url.password)throw Error("نشانی معتبر درگاه دریافت نشد.");
        window.location.assign(url.href);return;
      }
      await load();
    } catch (reason) {
      if (action === "passengers") {
        const disconnected = reason instanceof TypeError || (reason instanceof DOMException && ["TimeoutError", "AbortError"].includes(reason.name));
        setPassengerError(disconnected || !(reason instanceof Error)
          ? "پاسخ ثبت مدرک دریافت نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید."
          : reason.message);
        // A lost response can follow a successful save. Reconcile before offering another submission.
        await load(true);
      } else {
        setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ وضعیت خرید را دوباره بررسی کنید.");
      }
    }
    finally{inFlight.current=false;setBusy(false);}
  }
  const cash=item?.payment_mode==="cash";
  const titles={travelers:"مشخصات مسافران",payment:cash?"پرداخت کامل":"پرداخت پیش‌پرداخت",guarantee:step==="review"?"در انتظار تأیید چک":"چک ضمانت",documents:item?.booking_state==="issued"?"بلیط و واچر سفر":"پیگیری صدور اسناد"};
  return <div className={styles.page}>
    <nav className={styles.breadcrumb} aria-label="مسیر خرید"><Link href={`/checkout/${requestId}`}>تأیید خرید</Link><span>/</span><span>{titles[pageStep]}</span></nav>
    <header className={styles.header}><h1>{titles[pageStep]}</h1>{item&&<p>{item.title} · {item.code}</p>}</header>
    {item&&step&&<CheckoutSteps cash={cash} step={step}/>}
    {error&&<div ref={errorRef} role="alert" tabIndex={-1} className={styles.error}><p>{error}</p><button type="button" disabled={busy} onClick={()=>void load()}>بررسی دوباره وضعیت</button></div>}
    {sessionLost&&<Link className={styles.primary} href={`/login?next=${encodeURIComponent(`/checkout/${requestId}/${pageStep}`)}`}>ورود دوباره</Link>}
    {loading&&<p role="status" className={styles.loading}>در حال دریافت وضعیت معتبر خرید…</p>}
    {item&&<>{pageStep === "payment" && step === "payment"
      ? <PaymentTripSummary snapshot={item.checkout_snapshot?.service || item.travel_snapshot} request={item.checkout_snapshot?.request} passengers={item.passenger_submission?.passengers} />
      : <PurchaseDetails snapshot={item.checkout_snapshot?.service || item.travel_snapshot} request={item.checkout_snapshot?.request} open />}
      {item.demo&&<p className={styles.error}>این خرید آزمایشی است؛ وجهی منتقل نشده و بلیط یا واچر واقعی صادر نمی‌شود.</p>}
      <div className={styles.layout}><section className={styles.card}>
        {pageStep==="travelers"&&step==="travelers"&&item.passenger_submission&&<PassengerDetails id={item.id} state={item.state} bookingState={item.booking_state} data={item.passenger_submission} busy={busy} submit={submit} tour={item.checkout_snapshot?.request?.service === "tour" || Boolean(item.travel_snapshot?.tour)}/>}
        {pageStep==="payment"&&step==="payment"&&<>
          <h2>{cash?"پرداخت کامل و بدون اقساط":"پرداخت پیش‌پرداخت سفر"}</h2><p>مبلغ قابل پرداخت: <strong>{money(item.down_payment)}</strong></p>
          <p>پرداخت فقط پس از استعلام معتبر درگاه ثبت می‌شود. بازگشت از درگاه یا کلیک روی دکمه، تأیید پرداخت نیست.</p>
          {item.gateway?.status==="review"?<p className={styles.error}>نتیجه پرداخت نیازمند تطبیق مالی است؛ دوباره پرداخت نکنید و با پشتیبانی پیگیری کنید.</p>:item.gateway?.demo_available?<form onSubmit={event=>void submit(event,item.id,"demo-deposit")}><label className={styles.accept}><input type="checkbox" name="demo_accepted" value="yes" required disabled={busy}/>می‌دانم این پرداخت آزمایشی است و وجهی منتقل نمی‌شود.</label><button className={styles.primary} disabled={busy||!item.can_pay_deposit}>ثبت پرداخت آزمایشی</button></form>:
            <form onSubmit={event=>void submit(event,item.id,"gateway")}><button className={styles.primary} disabled={busy||!item.gateway?.available||!item.can_pay_deposit}>{busy?"در حال اتصال…":"ورود به درگاه پرداخت"}</button>{!item.gateway?.available&&<p role="status">{item.gateway?.reason||"درگاه پرداخت هنوز فعال نشده است."}</p>}</form>}
        </>}
        {pageStep==="guarantee"&&!cash&&(step==="guarantee"||step==="review")&&<>
          <h2>{step==="review"?"چک برای بررسی مجموعه ارسال شد":"مشخصات و تصویر چک ضمانت"}</h2>
          {item.guarantee_note&&<p className={styles.notice}>{item.guarantee_note}</p>}
          {step==="review"?<div role="status" className={styles.waiting}><strong>در انتظار بررسی مسئول مجاز</strong><p>نیازی به ارسال دوباره نیست. نتیجه تأیید یا درخواست اصلاح همین‌جا و در پنل شما نمایش داده می‌شود.</p></div>:
            item.can_upload_guarantee&&<form onSubmit={event=>void submit(event,item.id,"guarantee")}><fieldset disabled={busy} className={styles.formFields}><legend>چک متعلق به همین خرید</legend>
              <label>نام صاحب چک<input name="holder" required maxLength={160}/></label><label>کد ملی صاحب چک<input name="national_id" required inputMode="numeric" pattern="[0-9۰-۹٠-٩]{10}" maxLength={10}/></label>
              <label>بانک<input name="bank" required maxLength={100}/></label><label>شناسه صیادی<input name="sayad" required inputMode="numeric" pattern="[0-9۰-۹٠-٩]{16}" maxLength={16}/></label>
              <label>مبلغ چک (تومان)<input name="amount" value={item.guarantee_amount} readOnly required/><small>{money(item.guarantee_amount)}</small></label><label>سررسید چک<input name="due" type="date" required/></label>
              <label>ذی‌نفع چک<input name="beneficiary" required maxLength={160}/></label><label>تصویر چک یا PDF<input name="file" type="file" required accept="image/png,image/jpeg,image/webp,application/pdf"/></label>
            </fieldset><p>{item.original_required?"تحویل اصل چک طبق شرایط خرید الزامی است.":"تصویر و ثبت صیادی توسط مجموعه بررسی می‌شود."}</p><button className={styles.primary} disabled={busy}>{busy?"در حال بارگذاری…":"ارسال چک برای تأیید"}</button></form>}
        </>}
        {pageStep==="documents"&&<>{step==="cancelled"?<><h2>این خرید متوقف شده است</h2><p>وضعیت تعیین تکلیف وجه و پیام‌های پشتیبانی را در پرونده خرید ببینید.</p></>:<><IssuedDocuments issuance={item.passenger_submission?.issuance}/>{item.booking_state!=="issued"&&<div className={styles.waiting} role="status"><strong>در انتظار تکمیل بررسی و صدور توسط مجموعه</strong><p>{cash?"پرداخت و اطلاعات مسافران برای تأمین و صدور بررسی می‌شود.":"وضعیت چک و برنامه اقساط در پنل شما ثبت می‌شود؛ فایل‌های صادرشده پس از ثبت عملیات در دسترس‌اند."}</p></div>}</>}</>}
      </section><aside className={`${styles.card} ${styles.summary}`} aria-label="خلاصه خرید"><h2>خلاصه خرید</h2><dl>
        <div><dt>مسافران</dt><dd>{item.passenger_submission?.count.toLocaleString("fa-IR")}</dd></div>
        <div><dt>{cash?"پرداخت کامل":"پیش‌پرداخت"}</dt><dd>{money(item.down_payment)}</dd></div>
        {!cash&&<div><dt>تعداد اقساط</dt><dd>{item.months.toLocaleString("fa-IR")} ماه</dd></div>}
        <div><dt>پرداخت تأییدشده</dt><dd>{money(item.received)}</dd></div>
        <div className={styles.total}><dt>مبلغ نهایی خرید</dt><dd>{money(item.total+item.fee)}</dd></div>
      </dl><Link className={styles.secondary} href={`/dashboard/requests#case-${item.id}`}>پرونده و پیام‌های خرید</Link><Link href="/dashboard?section=installments">اقساط من</Link></aside></div>
    </>}
  </div>;
}
