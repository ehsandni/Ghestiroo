"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { PaymentModeChoice, type PaymentMode } from "@/components/payment-mode-choice";
import { checkoutPath } from "@/lib/checkout-path";
import { createSubmissionKey } from "@/lib/submission-key";
import { flightDate, flightMoney, type FlightOffer } from "@/lib/flights";
import { passengerLabels, passengerQuery, passengerSummary, passengerTotal, passengerTypeAt, passengerTypes, type FlightPassengers } from "@/lib/flight-passengers";
import { FlightDetails } from "../../flight-details";
import styles from "./passengers.module.css";

const keys = ["first_name", "last_name", "gender", "nationality", "birth_date", "document_type", "document_number", "latin_first_name", "latin_last_name", "expiry"] as const;
const digits = (value: string) => value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= "۰" ? 1776 : 1632)));

export function PassengerForm({ offer, group, today }: { offer: FlightOffer; group: FlightPassengers; today: string }) {
  const { run, show, pending: checking } = usePurchaseGuard();
  const count = passengerTotal(group), types = passengerTypes(group);
  const router = useRouter();
  const [paymentMode,setPaymentMode] = useState<PaymentMode>("installments");
  const cash = paymentMode === "cash";
  const foreign = offer.scope === "international";
  const [passport, setPassport] = useState(() => Array<boolean>(count).fill(foreign));
  const [details, setDetails] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [accountNeeded, setAccountNeeded] = useState(false), [changed, setChanged] = useState(false), [sent, setSent] = useState(false);
  const [requestId, setRequestId] = useState("");
  const pending = useRef(false), submissionKey = useRef("");
  const errorRef = useRef<HTMLDivElement>(null);
  const returnTo = `/flights/${encodeURIComponent(offer.id)}/passengers?${passengerQuery(group)}&months=${offer.months}`;
  const accountPath = `/account?returnTo=${encodeURIComponent(returnTo)}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    // Snapshot before the eligibility check disables the fieldset (disabled controls are omitted from FormData).
    const data = new FormData(form);
    await run(() => submitEligible(form, data), { returnTo });
  }
  async function submitEligible(form: HTMLFormElement, data: FormData) {
    if (pending.current || sent) return;
    const passengers = Array.from({ length: count }, (_, index) => Object.fromEntries(keys.map(key => [key, String(data.get(`${key}_${index}`) || "").trim()])));
    const mismatch = passengers.findIndex((person, index) => passengerTypeAt(person.birth_date, offer.outbound.date) !== types[index]);
    if (mismatch >= 0) {
      setError(`مسافر ${(mismatch + 1).toLocaleString("fa-IR")}: تاریخ تولد با گروه ${passengerLabels[types[mismatch]]} در تاریخ پرواز رفت هماهنگ نیست.`);
      requestAnimationFrame(() => errorRef.current?.focus()); return;
    }
    pending.current = true; setBusy(true); setError(""); setAccountNeeded(false); setChanged(false);
    try {
      submissionKey.current ||= createSubmissionKey();
      const response = await fetch("/api/flights/requests", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(35_000), body: JSON.stringify({
        submission_key: submissionKey.current, flight_id: offer.id, offer_version: offer.version, travelers: count, passenger_counts: group, passengers,
        installment_months: offer.months, quote: { price: offer.price, currency: offer.currency, down_payment: offer.downPayment, monthly_installment: offer.monthly },
      }) });
      let result;
      try { result = await response.json(); }
      catch { throw new Error("پاسخ معتبر از سرویس ثبت اطلاعات دریافت نشد. اطلاعات فرم حفظ شده؛ دوباره تلاش کن."); }
      if (!response.ok) {
        if (response.status === 401) show({ status: "unauthenticated" }, returnTo);
        else if (result.code === "PROFILE_REQUIRED") show({ status: "incomplete", missing: [] }, returnTo);
        setAccountNeeded(response.status === 401 || result.code === "PROFILE_REQUIRED"); setChanged(response.status === 409 || response.status === 410);
        throw new Error(typeof result.detail === "string" ? result.detail : "ثبت اطلاعات انجام نشد. دوباره تلاش کن.");
      }
      if (!result.ok || typeof result.id !== "string") throw new Error("تأیید ثبت دریافت نشد. دوباره تلاش کن.");
      const next = checkoutPath(result.id, paymentMode);
      setRequestId(result.id); form.reset(); setSent(true);
      router.push(next);
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== "TimeoutError" && !(cause instanceof TypeError) ? cause.message : "ارتباط با سرویس ثبت اطلاعات کامل نشد. اطلاعات فرم حفظ شده؛ دوباره تلاش کن.");
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally { pending.current = false; setBusy(false); }
  }

  if (sent) return <div className={styles.page}><section className={styles.success} role="status"><span aria-hidden="true">✓</span><h1>اطلاعات مسافران ثبت شد</h1><p>پرواز {offer.origin} به {offer.destination} برای {count.toLocaleString("fa-IR")} مسافر انتخاب شد.</p><p>برای بررسی شرایط، مبلغ پیش‌پرداخت و برنامهٔ اقساط به مرحلهٔ تأیید خرید برو.</p><Link className={styles.primary} href={checkoutPath(requestId, paymentMode)}>ادامهٔ تأیید خرید ←</Link><Link href={`/flights?scope=${offer.scope}`}>بازگشت به پروازها</Link></section></div>;
  return <div className={styles.page}>
    <Link className={styles.back} href={`/flights?scope=${offer.scope}&${passengerQuery(group)}&months=${offer.months}`}>→ بازگشت به پروازها</Link>
    <ol className={styles.steps} aria-label="مراحل خرید پرواز"><li>۱ <span>انتخاب پرواز و تعداد</span></li><li aria-current="step">۲ <span>اطلاعات مسافران</span></li><li>۳ <span>تأیید خرید و پرداخت</span></li></ol>
    <header className={styles.heading}><span>یک قدم نزدیک‌تر به سفر</span><h1>مشخصات هم‌سفرها را کامل کن</h1><p>{passengerSummary(group)} · اطلاعات هر نفر را مطابق مدرک شناسایی او وارد کن. گروه سنی بر اساس سن در تاریخ پرواز رفت محاسبه می‌شود.</p></header>
    <div className={styles.layout}><form onSubmit={submit} className={styles.form}>
      <fieldset disabled={busy || checking} className={styles.formFields}>
        {Array.from({ length: count }, (_, index) => <fieldset key={index} className={styles.person}><legend><span>{(index + 1).toLocaleString("fa-IR")}</span> مسافر {(index + 1).toLocaleString("fa-IR")} · {passengerLabels[types[index]]}</legend>
          <div className={styles.grid}>
            <label>نام<input name={`first_name_${index}`} required maxLength={100} autoComplete="off" /></label>
            <label>نام خانوادگی<input name={`last_name_${index}`} required maxLength={100} autoComplete="off" /></label>
            <label>جنسیت<select name={`gender_${index}`} required defaultValue=""><option value="" disabled>انتخاب کن</option><option value="male">مرد</option><option value="female">زن</option></select></label>
            <label>تاریخ تولد (میلادی)<input name={`birth_date_${index}`} type="date" required min="1900-01-01" max={today} /></label>
            <label>ملیت (کد کشور)<input name={`nationality_${index}`} defaultValue="IR" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" dir="ltr" title="کد دوحرفی کشور؛ برای ایران IR" onChange={event => { if (event.target.value.toUpperCase() !== "IR") setPassport(current => current.map((value, i) => i === index ? true : value)); }} /><small>برای ایران IR؛ مطابق کشور صادرکنندهٔ مدرک.</small></label>
            <label>مدرک شناسایی<select name={`document_type_${index}`} value={passport[index] ? "passport" : "national_id"} onChange={event => setPassport(current => current.map((value, i) => i === index ? event.target.value === "passport" : value))}>{!foreign && <option value="national_id">کد ملی ایران</option>}<option value="passport">گذرنامه</option></select></label>
            <label>{passport[index] ? "شماره گذرنامه" : "کد ملی"}<input name={`document_number_${index}`} key={String(passport[index])} required maxLength={passport[index] ? 20 : 10} minLength={passport[index] ? 5 : 10} pattern={passport[index] ? "[A-Za-z0-9]{5,20}" : "[0-9۰-۹٠-٩]{10}"} inputMode={passport[index] ? "text" : "numeric"} dir="ltr" autoComplete="off" onInput={event => { event.currentTarget.value = digits(event.currentTarget.value).toUpperCase(); }} /></label>
            {passport[index] && <><label>تاریخ انقضای گذرنامه (میلادی)<input name={`expiry_${index}`} type="date" required min={offer.inbound ? offer.inbound.arrivalDate || offer.inbound.date : offer.outbound.arrivalDate || offer.outbound.date} /></label><label>نام لاتین مطابق گذرنامه<input name={`latin_first_name_${index}`} required maxLength={100} dir="ltr" autoComplete="off" /></label><label>نام خانوادگی لاتین مطابق گذرنامه<input name={`latin_last_name_${index}`} required maxLength={100} dir="ltr" autoComplete="off" /></label></>}
          </div>
        </fieldset>)}
        <label className={styles.consent}><input key={`${offer.version}-${offer.months}`} type="checkbox" required />صحت مشخصات مسافران و شرایط این پرواز را تأیید می‌کنم.</label>
      </fieldset>
      {error && <div ref={errorRef} tabIndex={-1} role="alert" className={styles.error}><p>{error}</p>{accountNeeded && <p><a href={`/login?next=${encodeURIComponent(accountPath)}`} target="_blank" rel="noopener noreferrer">ورود و تکمیل حساب در پنجرهٔ جدید</a>؛ سپس به همین فرم برگرد و دوباره ثبت را بزن.</p>}{changed && <button type="button" className={styles.detailsButton} onClick={() => router.refresh()}>دریافت اطلاعات به‌روز پرواز</button>}</div>}
      <div className={styles.submitRow}><p>در مرحلهٔ بعد، قیمت و شرایط روش پرداخت انتخاب‌شده را بررسی می‌کنی؛ هنوز پرداخت یا رزرو قطعی انجام نمی‌شود.</p><button className={styles.primary} disabled={busy || checking} aria-busy={busy || checking}>{busy ? "در حال ثبت اطلاعات…" : checking ? "در حال بررسی حساب…" : "ادامه و بررسی شرایط خرید ←"}</button></div>
    </form><aside className={styles.summary}><PaymentModeChoice value={paymentMode} onChange={setPaymentMode} disabled={busy || checking}/><span className={styles.summaryBadge}>{offer.tripType === "round-trip" ? "رفت‌وبرگشت" : "یک‌طرفه"} · {count.toLocaleString("fa-IR")} مسافر</span><h2>{offer.origin} <span aria-hidden="true">←</span> {offer.destination}</h2><p>{offer.outbound.airline}</p><div className={styles.dates}><span>رفت</span><b>{flightDate(offer.outbound.date)} · <bdi>{offer.outbound.time}</bdi></b>{offer.inbound && <><span>برگشت</span><b>{flightDate(offer.inbound.date)} · <bdi>{offer.inbound.time}</bdi></b></>}</div><button className={styles.detailsButton} type="button" onClick={() => setDetails(true)}>جزئیات و شرایط پرواز ⌄</button>{cash ? <dl><div><dt>قیمت نقدی مجموع</dt><dd>{offer.cashPrice ? flightMoney(offer.cashPrice * count, offer.currency) : "پس از تأیید قیمت توسط کارشناس"}</dd></div><div><dt>سود و اقساط</dt><dd>ندارد</dd></div></dl> : <dl><div><dt>مبلغ هر نفر</dt><dd>{flightMoney(offer.price, offer.currency)}</dd></div><div><dt>پیش‌پرداخت مجموع</dt><dd>{flightMoney(offer.downPayment * count, offer.currency)}</dd></div><div className={styles.installment}><dt>{offer.months.toLocaleString("fa-IR")} قسط؛ مبلغ هر قسط مجموع</dt><dd>{flightMoney(offer.monthly * count, offer.currency)}</dd></div><div className={styles.total}><dt>جمع کل {count.toLocaleString("fa-IR")} نفر</dt><dd>{flightMoney(offer.price * count, offer.currency)}</dd></div></dl>}<p>{passengerSummary(group)}</p><p>مبلغ‌ها بر اساس نرخ فعلی هر نفر در پیشنهاد انتخابی محاسبه شده‌اند؛ نرخ جداگانه‌ای برای کودک یا نوزاد تعریف نشده است.</p></aside></div>
    {details && <FlightDetails offer={offer} onClose={() => setDetails(false)} />}
  </div>;
}
