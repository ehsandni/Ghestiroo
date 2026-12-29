"use client";

import { CouponEntry, type Coupon } from "@/components/coupon-entry";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PassengerDateField } from "@/components/passenger-date-field";
import { passengerLabels, passengerSummary, passengerTypes, type FlightPassengers } from "@/lib/flight-passengers";
import { createSubmissionKey } from "@/lib/submission-key";
import { avinaMoney, avinaOrderStatus, type AvinaOrder } from "@/lib/avina-order-view";
import { flightDate, type AvinaFlightOffer } from "@/lib/flights";
import styles from "./passengers.module.css";

const fields = ["first_name", "last_name", "gender", "nationality", "birth_date", "document_type", "document_number", "latin_first_name", "latin_last_name", "expiry"] as const;
const categoryLabels = { ADT: "بزرگسال", CHD: "کودک", INF: "نوزاد" };
type Price = { amount: string; currency: string };
type Quote = {
  quoteToken: string; coupon?: Coupon; totals: Price[];
  passengerFares: (Price & { category: keyof typeof categoryLabels })[];
};

async function call<T>(path: string, body?: object): Promise<T> {
  const result = await fetch(`/api/flights/avina/${path}`, body === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await result.json();
  if (!result.ok) throw Object.assign(new Error(data.detail || "پاسخ سفارش دریافت نشد."), { status: result.status });
  return data as T;
}

export function AvinaPassengerForm({ offer, group, back }: { offer: AvinaFlightOffer; group: FlightPassengers; back: string }) {
  const types = passengerTypes(group);
  const [passports, setPassports] = useState(() => types.map(() => offer.scope === "international"));
  const [quote, setQuote] = useState<Quote | null>(null);
  const [order, setOrder] = useState<AvinaOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  const storageKey = `avina-flight:${offer.id}:${group.adults}:${group.children}:${group.infants}`;
  const end = offer.inbound || offer.outbound;
  useEffect(() => {
    const key = sessionStorage.getItem(storageKey);
    if (!key) return;
    setAttempt(key);
    void call<AvinaOrder>(key).then(setOrder).catch(() => undefined);
  }, [storageKey]);

  function data(formElement: HTMLFormElement) {
    const values = new FormData(formElement);
    return { offerId: offer.id, counts: group, passengers: types.map((_, index) =>
      Object.fromEntries(fields.map(name => [name, String(values.get(`${name}_${index}`) || "").trim()]))) };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const selection = { ...data(event.currentTarget), ...(quote?.coupon ? {couponCode: quote.coupon.code} : {}) };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!quote) {
        setQuote(await call<Quote>("review", selection));
        return;
      }
      const key = attempt || createSubmissionKey();
      sessionStorage.setItem(storageKey, key);
      setAttempt(key);
      setOrder(await call<AvinaOrder>("confirm", { ...selection, key, quoteToken: quote.quoteToken }));
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "پاسخ آوینا کامل نشد.";
      setError(message);
      if (reason && typeof reason === "object" && "status" in reason && reason.status === 409) setQuote(null);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function recover(send: boolean) {
    if (!attempt || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { setOrder(await call<AvinaOrder>(send ? `${attempt}/resume` : attempt, send ? {} : undefined)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "پاسخ پیگیری دریافت نشد."); }
    finally { pending.current = false; setBusy(false); }
  }

  function resetRejected() {
    sessionStorage.removeItem(storageKey);
    setAttempt("");
    setOrder(null);
    setQuote(null);
    setError("");
  }

  if (order) return <div className={styles.page}>
    <section className={styles.success} role="status">
      <h1>{avinaOrderStatus(order.status)}</h1><p>{order.route}</p>
      {order.contractNumber && <p>شمارهٔ پیگیری آوینا <bdi>{order.contractNumber}</bdi></p>}
      <p>{order.paymentStatus === "paid" ? "پرداخت در آوینا تأیید شده است." : "پرداختی برای این سفارش تأیید نشده است."}</p>
      {order.status === "DRAFT" && <p>این پیش‌نویس هنوز رزرو قطعی یا بلیت صادرشده ندارد.</p>}
      {order.status === "pending" && <button type="button" disabled={busy} className={styles.primary} onClick={() => void recover(true)}>ادامهٔ همین سفارش</button>}
      {order.status === "rejected" && <button type="button" className={styles.primary} onClick={resetRejected}>بررسی نرخ تازه</button>}
      {error && <p role="alert">{error}</p>}
      <Link href="/dashboard?section=orders">سفارش‌های من</Link><Link href={back}>بازگشت به جست‌وجو</Link>
    </section>
  </div>;

  return <div className={styles.page}>
    <Link className={styles.back} href={back}>→ بازگشت به جست‌وجو</Link>
    <header className={styles.heading}><h1>{offer.title}</h1><p>{flightDate(offer.outbound.date)} · {passengerSummary(group)}</p></header>
    <form ref={form} className={styles.form} onSubmit={submit} onChange={() => setQuote(null)}>
      <fieldset className={styles.formFields} disabled={busy}>
        {types.map((type, index) => <fieldset className={styles.person} key={index}>
          <legend>مسافر {(index + 1).toLocaleString("fa-IR")} · {passengerLabels[type]}</legend>
          <div className={styles.grid}>
            <label>نام<input name={`first_name_${index}`} required maxLength={100} autoComplete="off" /></label>
            <label>نام خانوادگی<input name={`last_name_${index}`} required maxLength={100} autoComplete="off" /></label>
            <label>جنسیت<select required defaultValue="" name={`gender_${index}`}><option value="">انتخاب کن</option><option value="male">مرد</option><option value="female">زن</option></select></label>
            <PassengerDateField name={`birth_date_${index}`} id={`avina-birth-${index}`} disabled={busy} />
            <label>ملیت (کد کشور)<input name={`nationality_${index}`} defaultValue="IR" pattern="[A-Za-z]{2}" required maxLength={2} dir="ltr" onChange={event => {
              if (event.target.value.toUpperCase() !== "IR") setPassports(values => values.map((value, i) => i === index || value));
            }} /></label>
            <label>مدرک شناسایی<select name={`document_type_${index}`} value={passports[index] ? "passport" : "national_id"} onChange={event => setPassports(values => values.map((value, i) => i === index ? event.target.value === "passport" : value))}>
              {offer.scope === "domestic" && <option value="national_id">کد ملی ایران</option>}<option value="passport">گذرنامه</option>
            </select></label>
            <label>{passports[index] ? "شمارهٔ گذرنامه" : "کد ملی"}<input key={String(passports[index])} name={`document_number_${index}`} dir="ltr" required maxLength={20} autoComplete="off" /></label>
            {passports[index] && <>
              <PassengerDateField name={`expiry_${index}`} id={`avina-expiry-${index}`} expiry min={end.arrivalDate || end.date} disabled={busy} />
              <label>نام لاتین<input name={`latin_first_name_${index}`} dir="ltr" required maxLength={100} /></label>
              <label>نام خانوادگی لاتین<input name={`latin_last_name_${index}`} dir="ltr" required maxLength={100} /></label>
            </>}
          </div>
        </fieldset>)}
        {quote && <section aria-live="polite">
          <h2>نرخ نهایی آوینا</h2>
          <ul>{quote.passengerFares.map(line => <li key={line.category + line.currency}>{categoryLabels[line.category]} · {avinaMoney(line.amount, line.currency)}</li>)}</ul>
          {quote.totals.map(line => <p key={line.currency}>جمع سفارش <strong>{avinaMoney(line.amount, line.currency)}</strong></p>)}
          {quote.totals.every(t=>t.currency==="IRR") && <CouponEntry applied={quote.coupon} locked={!!attempt} busy={busy} change={async code=>{
            if(!form.current || pending.current)return;
            pending.current=true;setBusy(true);setError("");
            try {setQuote(await call<Quote>("review",{...data(form.current),...(code?{couponCode:code}:{})}))}
            finally{pending.current=false;setBusy(false)}
          }}/>}
          <p>این تأیید فقط پیش‌نویس سفارش را ثبت می‌کند. پرداخت آنلاین غیرفعال است.</p>
        </section>}
      </fieldset>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.submitRow}>
        {attempt && <button type="button" disabled={busy} className={styles.detailsButton} onClick={() => void recover(false)}>پیگیری همان سفارش</button>}
        <button className={styles.primary} disabled={busy} aria-busy={busy}>{busy ? "درحال ارتباط" : quote ? "تأیید مبلغ و ثبت پیش‌نویس" : "بررسی مبلغ نهایی"}</button>
      </div>
    </form>
  </div>;
}
