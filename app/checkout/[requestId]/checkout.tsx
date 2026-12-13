"use client";

import Link from "next/link";
import { PassengerDetails, type PassengerSubmission } from "@/app/dashboard/requests/passenger-details";
import { fareLabels, type FareGroup } from "@/lib/dated-tour";
import { validateFinanceFiles, readFinanceResponse } from "@/lib/finance-response";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { DashboardIcon } from "@/app/dashboard/dashboard-icon";
import { PurchaseDetails } from "@/components/purchase-details";
import { PaymentChoiceBox } from "@/components/payment-choice";
import { PaymentModeChoice } from "@/components/payment-mode-choice";
import { CheckoutSteps } from "./checkout-steps";
import type { BuyerContact } from "@/components/buyer-contact-fields";
import styles from "./checkout.module.css";

type Plan = { months: number; cash: number | null; fee: number; down_payment: number; monthly_installment: number; last_installment: number; total: number; guarantee_amount: number; original_required: boolean; first_due: string | null; first_due_rule?: string | null; terms: string };
type CheckoutData = {
  request: { id: string; title: string; service: string; destination: string; travel_date: string; travelers: number };
  status: "ready" | "needs_quote" | "confirmed";
  case_id?: string;
  message?: string;
  plans: Plan[];
  default_months: number;
  fingerprint: string;
  currency: "IRT";
  payment_mode?: "cash" | "installments";
  booking_flow?: boolean; deposit_percent?: number; payment_choice_enabled?: boolean; deposit_adjustable?: boolean; deposit_amount?:number; deposit_min?:number; deposit_max?:number; deposit_upfront?:number;
  capacity_review?: { status: string; note?: string; expires_at?: string };
  exchange?: { currency: string; rate: number; updated_at: string };
  details?: unknown;
};
const money = (value: number) => `${value.toLocaleString("fa-IR")} تومان`;
const date = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "long" }) : "پس از تأیید شرایط";
const services: Record<string, string> = { flight: "پرواز", train: "قطار", bus: "اتوبوس", tour: "تور", hotel: "هتل", visa: "ویزا", other: "خدمات سفر" };

export function Checkout({ requestId, buyer, initialMode = "installments", initialPercent = 30, initialMonths = 6, initialAmount, initialCash, hasPaymentSelection = false }: { requestId: string; buyer: BuyerContact; initialMode?: "cash" | "installments"; initialPercent?: number; initialMonths?: number; initialAmount?:number; initialCash?:number; hasPaymentSelection?: boolean }) {
  const router = useRouter();
  const [passengerDraft, setPassengerDraft] = useState<FormData | null>(null);
  const passengerStep = useRef<HTMLDivElement>(null);
  async function capturePassengers(event: FormEvent<HTMLFormElement>) {
    const body = new FormData(event.currentTarget);
    try {
      validateFinanceFiles(body);
      setPassengerDraft(body);
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "اطلاعات مسافران را بررسی کنید."); }
  }
  const { run, show, pending: checking } = usePurchaseGuard();
  const [data, setData] = useState<CheckoutData | null>(null);
  const [mode, setMode] = useState<"cash" | "installments">(initialMode);
  const cash = mode === "cash";
  const [depositPercent] = useState(initialPercent);
  const [depositAmount, setDepositAmount] = useState<number | undefined>();
  const pendingAmount = useRef(initialAmount && initialCash ? {amount:initialAmount,cash:initialCash} : null);
  const [amountValid, setAmountValid] = useState(true);
  const preferredMonths = useRef(initialMonths);
  const loadSequence = useRef(0);
  const [months, setMonths] = useState<number | null>(initialMonths);
  const [editingPayment, setEditingPayment] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [sessionRequired, setSessionRequired] = useState(false);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const inFlight = useRef(false);
  const errorElement = useRef<HTMLDivElement>(null);
  const reload = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true); setError(""); setAccepted(false);
    try {
      const response = await fetch(`/api/finance/requests/${requestId}/checkout?payment_mode=${mode}${depositAmount !== undefined && mode !== "cash" ? `&deposit_amount=${depositAmount}` : ""}`, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (response.status === 401) setSessionRequired(true);
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "دریافت شرایط خرید انجام نشد.");
      if (!result.request || !Array.isArray(result.plans)) throw new Error("اطلاعات شرایط خرید کامل دریافت نشد.");
      if (sequence !== loadSequence.current) return;
      if (result.status === "confirmed" && ["cash", "installments"].includes(result.payment_mode)) setMode(result.payment_mode);
      const pending = pendingAmount.current;
      if (pending && result.status === "ready") {
        pendingAmount.current = null;
        const cashPrice = result.plans[0]?.cash;
        if (mode === "installments" && cashPrice === pending.cash && pending.amount >= result.deposit_min && pending.amount <= result.deposit_max) { setDepositAmount(pending.amount); return; }
      }
      setData(result); setSessionRequired(false); setMonths(() => result.plans.some((p: Plan) => p.months === preferredMonths.current) ? preferredMonths.current : result.default_months ?? result.plans[0]?.months ?? null);
    } catch (reason) { if (sequence !== loadSequence.current) return; setData(null); setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
    finally { if (sequence === loadSequence.current) setLoading(false); }
  }, [requestId, depositAmount, mode]);
  useEffect(() => { const timer = window.setTimeout(() => void reload(), 180); return () => window.clearTimeout(timer); }, [reload]);
  useEffect(() => { if (error) errorElement.current?.focus(); }, [error]);
  useEffect(() => {
    if (data?.status !== "needs_quote") return;
    const refresh = () => { if (document.visibilityState === "visible") void reload(); };
    const timer = window.setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [data?.status, reload]);
  const plan = data?.plans.find(value => value.months === months);

  const showSelectedPayment = hasPaymentSelection && !editingPayment &&
    data?.request.service === "tour" && mode === initialMode && !!plan &&
    (cash || (plan.months === initialMonths &&
      (initialAmount === undefined || (plan.cash === initialCash && plan.down_payment === initialAmount))));

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !plan || !accepted || loading || inFlight.current) return;
    if (data.booking_flow && !passengerDraft) {
      passengerStep.current?.scrollIntoView({behavior:"smooth", block:"start"});
      setError("ابتدا مشخصات همهٔ مسافران را تکمیل کنید.");
      return;
    }
    const eligible = await run(async () => {
      if (inFlight.current) return;
      inFlight.current = true; setBusy(true); setError("");
      const body = new FormData();
      if (data.booking_flow || data.payment_choice_enabled) { if (depositAmount !== undefined) body.set("deposit_amount", String(depositAmount)); }
      body.set("payment_mode", mode);
      body.set("months", String(plan.months)); body.set("fingerprint", data.fingerprint); body.set("accepted", "yes");
      try {
        const response = await fetch(`/api/finance/requests/${requestId}/confirm`, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
        const result = await response.json();
        if (response.status === 401) { setData(null); setAccepted(false); setSessionRequired(true); show({ status: "unauthenticated" }); }
        else if (result.code === "PROFILE_REQUIRED") show({ status: "incomplete", missing: [] });
        if (!response.ok) {
          if (response.status === 409) { setAccepted(false); setData(null); }
          throw new Error(typeof result.detail === "string" ? result.detail : "تأیید خرید انجام نشد.");
        }
        if (result.ok !== true || typeof result.case_id !== "string" || !/^[a-f0-9]{32}$/.test(result.case_id)) throw new Error("تأیید ثبت دریافت نشد؛ دوباره تلاش کنید. درخواست تکراری پروندهٔ جدید نمی‌سازد.");
        if (data.booking_flow && passengerDraft) {
          const saved = await fetch(`/api/finance/cases/${result.case_id}/passengers`, {method:"POST", body:passengerDraft, signal:AbortSignal.timeout(30_000)});
          const savedResult = await readFinanceResponse<{detail?: string}>(saved);
          if (!saved.ok) {
            throw new Error(savedResult.detail || "ثبت مشخصات انجام نشد. اطلاعات را اصلاح کنید و دوباره ادامه دهید.");
          }
        }
        router.push(data.booking_flow ? `/checkout/${requestId}/travelers` : `/dashboard?section=unpaid#case-${result.case_id}`);
      } catch (reason) { setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
      finally { inFlight.current = false; setBusy(false); }
    }, { sessionOnly: true, returnTo: `/checkout/${requestId}` });
    if (!eligible) await reload();
  }

  const snapshot = data?.details as {scope?:string; tour?:{party?:Partial<Record<FareGroup,number>>}} | undefined;
  const roster = Object.entries(snapshot?.tour?.party || {}).flatMap(([group,count]) =>
    Array.from({length:Math.max(0,Number(count)||0)},()=>({fare_group:group, fare_label:fareLabels[group as FareGroup] || "مسافر"})));
  const passengerData: PassengerSubmission | null = data ? {
    count:data.request.travelers, passport_required:snapshot?.scope === "international", revision:0,
    status:"missing", note:"", passengers:roster, tour_travel_date:data.request.travel_date, can_edit_before_payment:true,
  } : null;
  return <div className={styles.page}>
    <nav className={styles.breadcrumb} aria-label="مسیر خرید"><Link href="/dashboard/requests">درخواست‌های من</Link><span aria-hidden="true">/</span><span>تأیید خرید</span></nav>
    <header className={styles.header}><h1>تأیید خرید</h1></header>
    <CheckoutSteps cash={cash} step="selection" />
    {error && <div className={styles.error} role="alert" tabIndex={-1} ref={errorElement}><p>{error}</p><button type="button" onClick={() => void reload()} disabled={busy || loading}>دریافت دوبارهٔ شرایط</button></div>}
    {sessionRequired && <p><Link href={`/login?next=${encodeURIComponent(`/checkout/${requestId}`)}`}>ورود دوباره برای مشاهدهٔ شرایط خرید</Link></p>}
    {loading && <p className={styles.loading} role="status">در حال دریافت شرایط معتبر خرید…</p>}
    {(!hasPaymentSelection || !!data) && !(data?.payment_choice_enabled && data.status === "ready") && <PaymentModeChoice value={mode} disabled={busy || checking || loading || data?.status === "confirmed"} onChange={value=>{setMode(value);setAccepted(false);setData(null);const url=new URL(window.location.href);url.searchParams.set("payment_mode",value);window.history.replaceState(null,"",url);}}/>}
    {data && <>
      <section className={styles.travel} aria-label="خلاصهٔ انتخاب سفر"><span className={styles.travelIcon}><DashboardIcon name={data.request.service === "flight" ? "plane" : "ticket"} /></span><div><small>{services[data.request.service] || "خدمات سفر"}</small><h2>{data.request.title}</h2><p>{[data.request.destination && !data.request.title.includes(data.request.destination) && data.request.destination, data.request.travel_date && date(data.request.travel_date), `${data.request.travelers.toLocaleString("fa-IR")} مسافر`].filter(Boolean).join(" · ")}</p></div></section>
      <PurchaseDetails snapshot={data.details} omitOverview />
      {data.booking_flow && data.status === "ready" && passengerData && <div ref={passengerStep} className={`${styles.card} ${styles.passengerEntry}`} onChangeCapture={() => setPassengerDraft(null)} onClickCapture={() => setPassengerDraft(null)} style={{scrollMarginTop:110}}>
        <PassengerDetails id={requestId} state="awaiting_payment" bookingState="pending" data={passengerData} busy={busy} submit={capturePassengers} buyer={buyer} tour={data.request.service === "tour"} draft />
        {passengerDraft && <p role="status">مشخصات {data.request.travelers.toLocaleString("fa-IR")} مسافر آماده است. شرایط پرداخت را بررسی و ادامه دهید.</p>}
      </div>}
      {data.status === "confirmed" ? <section className={styles.card}><h2>این خرید قبلاً تأیید شده است</h2><p>ادامهٔ پرداخت و پیگیری صدور از حساب کاربری.</p><Link className={styles.primary} href={data.booking_flow ? `/checkout/${requestId}/travelers` : data.case_id ? `/dashboard/requests#case-${data.case_id}` : "/dashboard/requests"}>ادامهٔ خرید <DashboardIcon name="arrow" /></Link></section> : data.status === "needs_quote" ? <section className={styles.card}><h2>{data.capacity_review?.status === "rejected" ? "ظرفیت این انتخاب تأیید نشد" : data.capacity_review?.status === "expired" ? "بررسی دوباره ظرفیت لازم است" : "منتظر تأیید شرایط سفر"}</h2>{data.capacity_review?.note && <p>{data.capacity_review.note}</p>}<p>{data.message || "پس از تأیید قیمت و ظرفیت، انتخاب اقساط فعال می‌شود."}</p><Link className={styles.primary} href={`/dashboard/requests#request-${requestId}`}>پیگیری و گفت‌وگو با کارشناس</Link><button className={styles.secondary} type="button" onClick={() => {pendingAmount.current=null;if(depositAmount!==undefined)setDepositAmount(undefined);else void reload();}}>بررسی دوبارهٔ شرایط</button></section> : <form onSubmit={confirm} className={styles.layout}>
        <div className={styles.card}>
          {data.payment_choice_enabled ? showSelectedPayment ? <div>
            <h2>روش پرداخت انتخاب‌شده</h2>
            <p>{cash ? "خرید نقدی" : `خرید اقساطی · ${plan?.months.toLocaleString("fa-IR")} ماهه`}</p>
            <button type="button" className={styles.secondary} disabled={busy || checking || loading} onClick={() => setEditingPayment(true)}>ویرایش روش پرداخت</button>
          </div> : <PaymentChoiceBox periods={data.plans.filter(p=>p.months>0).map(p=>p.months)} cash={plan?.cash ?? undefined} upfront={data.deposit_upfront} amount={depositAmount ?? plan?.down_payment} onValidityChange={setAmountValid} depositAdjustable={data.deposit_adjustable !== false} months={cash ? preferredMonths.current : months || initialMonths} value={{mode,percent:depositPercent,months:preferredMonths.current,amount:depositAmount,cash:plan?.cash ?? undefined}} disabled={busy || checking} onMonthsChange={value => { preferredMonths.current=value; setMonths(value); setAccepted(false); }} onChange={choice=>{setAccepted(false);if(choice.mode!==mode||choice.amount!==depositAmount){loadSequence.current++;setLoading(true);}setMode(choice.mode);setDepositAmount(choice.amount);setAmountValid(true);const query=new URLSearchParams(window.location.search);query.set("payment_mode",choice.mode);query.delete("deposit_percent");if(choice.amount && choice.cash){query.set("deposit_amount",String(choice.amount));query.set("deposit_cash",String(choice.cash));}else{query.delete("deposit_amount");query.delete("deposit_cash");}query.set("months",String(choice.months));window.history.replaceState(null,"",`${window.location.pathname}?${query}`);}}/> : !cash && <p>برنامهٔ قطعی کارشناس: {months?.toLocaleString("fa-IR")} ماهه</p>}
          {plan && <><div className={styles.terms}><h2>{cash ? "شرایط خرید نقدی" : "ضمانت خرید"}</h2>{!cash && <dl><div><dt>مبلغ چک ضمانت</dt><dd>{money(plan.guarantee_amount)}</dd></div><div><dt>تحویل اصل چک</dt><dd>{plan.original_required ? "الزامی" : "نیاز نیست"}</dd></div><div><dt>سررسید قسط اول</dt><dd>{plan.first_due_rule === "one_calendar_month_after_guarantee_approval" ? "یک ماه پس از تأیید نهایی چک" : date(plan.first_due)}</dd></div></dl>}<details className={styles.rules}><summary>شرایط و قوانین خرید</summary><p>{plan.terms}</p></details></div><label className={styles.accept}><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} required disabled={busy || checking} /><span>{cash ? "قیمت نقدی، نرخ تبدیل و شرایط پرداخت کامل و صدور را می‌پذیرم." : `شرایط خرید و برنامهٔ ${plan.months.toLocaleString("fa-IR")} ماهه را می‌پذیرم.`}</span></label></>}
          <p className={styles.notice}><DashboardIcon name="info" />{cash ? "سود خرید نقدی صفر است؛ پس از پرداخت کامل، مالی و عملیات خرید را برای صدور بررسی می‌کنند." : "اقساط پس از تأیید پیش‌پرداخت و چک فعال می‌شود؛ صدور خدمت نیازمند تأیید مجموعه است."}</p>
        </div>
        <aside className={`${styles.card} ${styles.summary}`} aria-label="خلاصهٔ مبلغ خرید" aria-live="polite" aria-atomic="true"><h2>خلاصهٔ پرداخت</h2>{data.exchange && data.exchange.currency !== "IRT" && <p className={styles.notice}>هر {data.exchange.currency}: {money(data.exchange.rate)}. نرخ همین تأیید در خرید ذخیره می‌شود.</p>}{loading && <p role="status">به‌روزرسانی مبالغ…</p>}{plan ? <><dl>{typeof plan.cash === "number" && <div><dt>قیمت نقدی</dt><dd>{money(plan.cash)}</dd></div>}<div><dt>{cash ? "پرداخت کامل" : "پیش‌پرداخت"}</dt><dd>{money(plan.down_payment)}</dd></div>{!cash && <><div className={styles.monthly}><dt>{plan.months.toLocaleString("fa-IR")} قسط؛ مبلغ هر قسط</dt><dd>{money(plan.monthly_installment)}</dd></div>{Number.isFinite(plan.last_installment) && plan.last_installment !== plan.monthly_installment && <div><dt>مبلغ قسط آخر</dt><dd>{money(plan.last_installment)}</dd></div>}{typeof plan.cash === "number" ? <div><dt>تفاوت نقدی و اقساطی</dt><dd>{money(plan.total - plan.cash)}</dd></div> : typeof plan.fee === "number" && plan.fee > 0 && <div><dt>کارمزد</dt><dd>{money(plan.fee)}</dd></div>}</>}<div className={styles.total}><dt>مبلغ نهایی خرید</dt><dd>{money(plan.total)}</dd></div></dl><button className={styles.primary} disabled={!accepted || (data.booking_flow && !passengerDraft) || (!cash && !amountValid) || busy || checking || loading}>{busy ? "در حال ثبت تأیید…" : data.booking_flow ? "تأیید و تکمیل مشخصات مسافران" : cash ? "تأیید خرید و پرداخت کامل" : "تأیید خرید و ادامهٔ پیش‌پرداخت"}<DashboardIcon name="arrow" /></button></> : <p>طرح پرداخت موجود نیست؛ شرایط را دوباره دریافت کنید.</p>}</aside>
      </form>}
    </>}
  </div>;
}
