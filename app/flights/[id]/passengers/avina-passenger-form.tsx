"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import intake from "@/components/passenger-intake.module.css";
import { BuyerContactFields, type BuyerContact } from "@/components/buyer-contact-fields";
import { PassengerDateField } from "@/components/passenger-date-field";
import { latestAdultBirthDate, passengerLabels, passengerSummary, passengerTypeAt, passengerTypes, validPassengers, type PassengerType, type FlightPassengers } from "@/lib/flight-passengers";
import { normalizeDigits } from "@/app/account/profile-model";
import type { NationalityOption } from "@/lib/nationalities";
import { createSubmissionKey } from "@/lib/submission-key";
import { avinaMoney, avinaOrderStatus, type AvinaOrder } from "@/lib/avina-order-view";
import { flightDate, type AvinaFlightLeg, type AvinaFlightOffer } from "@/lib/flights";
import styles from "./passengers.module.css";

const fields = ["first_name", "last_name", "gender", "nationality", "birth_date", "document_type", "document_number", "latin_first_name", "latin_last_name", "expiry", "phone", "email"] as const;
const categoryLabels = { ADT: "بزرگسال", CHD: "کودک", INF: "نوزاد" };
const stages = ["خریدار و مسافران", "بازبینی و قیمت", "وضعیت سفارش"] as const;
const requiredMessages: Record<string, string> = {
  buyer_name: "نام کامل خریدار را وارد کنید.", buyer_phone: "شماره همراه خریدار را وارد کنید.", buyer_address: "نشانی خریدار را وارد کنید.",
  first_name: "نام فارسی مسافر را وارد کنید.", last_name: "نام خانوادگی فارسی مسافر را وارد کنید.", gender: "جنسیت مسافر را انتخاب کنید.",
  nationality: "ملیت مسافر را انتخاب کنید.", birth_date: "تاریخ تولد مسافر را انتخاب کنید.", expiry: "تاریخ انقضای گذرنامه را انتخاب کنید.",
  latin_first_name: "نام لاتین را مطابق گذرنامه وارد کنید.", latin_last_name: "نام خانوادگی لاتین را مطابق گذرنامه وارد کنید.",
};
type Price = { amount: string; currency: string };
type Quote = {
  quoteToken: string; totals: Price[];
  passengerFares: (Price & { unit?: string | null; count?: number; category: keyof typeof categoryLabels })[];
};

function ReviewFacts({ fields }: { fields: [string, string][] }) {
  return <dl className={styles.reviewFacts}>
    {fields.filter(([, value]) => value).map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd><bdi>{value}</bdi></dd>
    </div>)}
  </dl>;
}

function ReviewFlightLeg({ leg, title }: { leg: AvinaFlightLeg; title: string }) {
  const place = (city: string, code: string) => code ? `${city} (${code})` : city;
  const schedule = (date: string, time: string) => [flightDate(date), time].filter(Boolean).join(" · ");
  return <section className={styles.reviewCard} aria-label={title}>
    <h3>{title}</h3>
    <ReviewFacts fields={[
      ["مبدأ", place(leg.origin, leg.originCode)], ["مقصد", place(leg.destination, leg.destinationCode)],
      ["شرکت هواپیمایی", leg.airline], ["شماره پرواز", leg.number],
      ["حرکت", schedule(leg.date, leg.time)], ["رسیدن", schedule(leg.arrivalDate, leg.arrival)],
      ["مدت پرواز", leg.duration > 0 ? `${leg.duration.toLocaleString("fa-IR")} دقیقه` : ""],
      ["کلاس پروازی", leg.cabin], ["بار مجاز", leg.luggage === null ? "" : `${leg.luggage.toLocaleString("fa-IR")} کیلوگرم`],
    ]} />
  </section>;
}

async function call<T>(path: string, body?: object): Promise<T> {
  const result = await fetch(`/api/flights/avina/${path}`, body === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await result.json().catch(() => null);
  if (!result.ok || !data) throw Object.assign(new Error(typeof data?.detail === "string" && data.detail ? data.detail : "اطلاعات سفارش بررسی نشد. دوباره تلاش کنید."), { status: result.status });
  return data as T;
}

export function AvinaPassengerForm({ offer, group: initialGroup, back, buyer, nationalities }: { buyer: BuyerContact; offer: AvinaFlightOffer; group: FlightPassengers; back: string; nationalities: NationalityOption[] }) {
  const [rows, setRows] = useState(() => passengerTypes(initialGroup).map((type, id) => ({ type, id })));
  const nextId = useRef(rows.length);
  const categories = ["adult", "child", "infant"] as const;
  const types = rows.map(row => row.type);
  const group = { adults: types.filter(t => t === "adult").length, children: types.filter(t => t === "child").length, infants: types.filter(t => t === "infant").length };
  const countKeys = { adult: "adults", child: "children", infant: "infants" } as const;
  const canChange = (type: PassengerType, delta: number) => validPassengers({ ...group, [countKeys[type]]: group[countKeys[type]] + delta }, offer.capacity);
  function add(type: PassengerType) {
    if (!canChange(type, 1)) return;
    const row = { type, id: nextId.current++ };
    setRows(current => [...current, row].sort((a, b) => categories.indexOf(a.type) - categories.indexOf(b.type)));
    clearPassengerErrors();
  }
  const [passportChoices, setPassportChoices] = useState<Record<number, boolean>>({});
  const passports = rows.map(row => passportChoices[row.id] ?? (offer.scope === "international"));
  function setPassport(index: number, value: boolean) {
    if (value !== passports[index]) {
      for (const field of ["document_number", "expiry", "latin_first_name", "latin_last_name"]) clearFieldError(`${field}_${index}`);
    }
    setPassportChoices(current => ({ ...current, [rows[index].id]: value }));
  }
  const [reviewedSelection, setReviewedSelection] = useState<ReturnType<typeof data> | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [order, setOrder] = useState<AvinaOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState("");
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const orderHeading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const storageKey = `avina-flight:${offer.id}:${initialGroup.adults}:${initialGroup.children}:${initialGroup.infants}`;
  const end = offer.inbound || offer.outbound;
  const adultBirthDate = latestAdultBirthDate(offer.outbound.date);
  useEffect(() => {
    const key = sessionStorage.getItem(storageKey);
    if (!key) return;
    setAttempt(key);
    void call<AvinaOrder>(key).then(setOrder).catch(() => undefined);
  }, [storageKey]);
  useEffect(() => { if (order) orderHeading.current?.focus(); }, [order]);

  function data(formElement: HTMLFormElement) {
    const values = new FormData(formElement);
    return { offerId: offer.id, counts: group, contact: Object.fromEntries(["name", "phone", "address"].map(key => [key, String(values.get("buyer_" + key) || "").trim()])), passengers: types.map((_, index) =>
      Object.fromEntries(fields.map(name => [name, String(values.get(`${name}_${index}`) || "").trim()]))) };
  }

  function editDetails() {
    setError("");
    setQuote(null);
    setReviewedSelection(null);
    requestAnimationFrame(() => stageHeading.current?.focus());
  }

  function clearFieldError(name: string) {
    setFieldErrors(current => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function clearPassengerErrors() {
    setFieldErrors(current => Object.fromEntries(Object.entries(current).filter(([name]) => name.startsWith("buyer_"))));
  }

  function invalidField(input: HTMLInputElement | HTMLSelectElement) {
    const name = input.name;
    const key = name.replace(/_\d+$/, "");
    const index = Number(name.slice(key.length + 1));
    const { value: raw } = input;
    const value = raw.trim();
    if (!value) {
      if (key === "document_number") return passports[index] ? "شماره گذرنامه را وارد کنید." : "کد ملی مسافر را وارد کنید.";
      return requiredMessages[key];
    }
    if (key === "buyer_phone" || key === "phone") {
      const phone = normalizeDigits(value);
      if (!/^\+?[\d ]+$/.test(phone) || phone.replace(/[+ ]/g, "").length < 7) return "شماره تلفن معتبر وارد کنید (حداقل ۷ رقم).";
    }
    if (key === "nationality" && !nationalities.some(country => country.code === value)) return requiredMessages.nationality;
    if (key === "email" && !input.validity.valid) return "ایمیل معتبر وارد کنید، مانند name@example.com.";
    if (key === "document_number") {
      if (passports[index] && !/^[A-Za-z0-9]{5,20}$/.test(normalizeDigits(value))) return "شماره گذرنامه باید ۵ تا ۲۰ حرف انگلیسی یا رقم باشد.";
      if (!passports[index] && !/^\d{10}$/.test(normalizeDigits(value))) return "کد ملی باید ۱۰ رقم باشد.";
    }
    if (key.startsWith("latin_") && !/^(?=.*[A-Za-z])[A-Za-z .'-]+$/.test(value)) return requiredMessages[key];
    if (key === "birth_date" && passengerTypeAt(value, offer.outbound.date) !== types[index]) return `تاریخ تولد با ردهٔ سنی ${passengerLabels[types[index]]} در روز پرواز رفت هم‌خوانی ندارد.`;
  }

  function fieldAttributes(name: string) {
    return fieldErrors[name] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {};
  }
  function fieldMessage(name: string) {
    return fieldErrors[name] && <small className={styles.fieldError} id={`${name}-error`}>{fieldErrors[name]}</small>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    if (!quote) {
      const inputs = event.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-flight-fields] :is(input[name], select[name])");
      const errors: Record<string, string> = {};
      let first: HTMLElement | null = null;
      for (const input of inputs) {
        const message = invalidField(input);
        if (!message) continue;
        errors[input.name] = message;
        const dateField = /^(birth_date|expiry)_(\d+)$/.exec(input.name);
        first ??= (dateField && document.getElementById(`avina-${dateField[1] === "birth_date" ? "birth" : "expiry"}-${dateField[2]}`)) || input;
      }
      setFieldErrors(errors);
      setError("");
      if (first) {
        requestAnimationFrame(() => first?.focus());
        return;
      }
    }
    const selection = quote ? reviewedSelection : data(event.currentTarget);
    if (!selection) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!quote) {
        const reviewed = await call<Quote>("review", selection);
        setReviewedSelection(selection);
        setQuote(reviewed);
        requestAnimationFrame(() => stageHeading.current?.focus());
        return;
      }
      const key = attempt || createSubmissionKey();
      sessionStorage.setItem(storageKey, key);
      setAttempt(key);
      setOrder(await call<AvinaOrder>("confirm", { ...selection, key, quoteToken: quote.quoteToken }));
    } catch (reason) {
      if (quote && reason && typeof reason === "object" && "status" in reason && reason.status === 409) editDetails();
      const message = reason instanceof Error ? reason.message : "پاسخ آوینا کامل نشد.";
      setError(message);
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
    editDetails();
  }

  const active = order ? 2 : quote ? 1 : 0;
  return <div className={styles.page}>
    <Link className={styles.back} href={back}>→ بازگشت به جست‌وجو</Link>
    <header className={styles.heading}><h1>{offer.title}</h1><p>{flightDate(offer.outbound.date)} · {passengerSummary(group)}</p></header>
    <ol className={styles.wizardSteps} aria-label="مراحل خرید پرواز">
      {stages.map((label, index) => <li key={label} aria-current={active === index ? "step" : undefined} data-complete={index < active}>
        <span aria-hidden="true">{(index + 1).toLocaleString("fa-IR")}</span>{label}
      </li>)}
    </ol>
    {order && <section className={styles.success} role="status">
      <h2 tabIndex={-1} ref={orderHeading}>{avinaOrderStatus(order.status)}</h2><p>{order.route}</p>
      {order.contractNumber && <p>شمارهٔ پیگیری آوینا <bdi>{order.contractNumber}</bdi></p>}
      <p>{order.paymentStatus === "paid" ? "پرداخت در آوینا تأیید شده است." : "پرداختی برای این سفارش تأیید نشده است."}</p>
      {order.status === "DRAFT" && <p>این پیش‌نویس هنوز رزرو قطعی یا بلیت صادرشده ندارد.</p>}
      {order.status === "pending" && <button type="button" disabled={busy} className={styles.primary} onClick={() => void recover(true)}>ادامهٔ همین سفارش</button>}
      {order.status === "rejected" && <button type="button" className={styles.primary} onClick={resetRejected}>بررسی نرخ تازه</button>}
      {error && <p role="alert">{error}</p>}
      <Link href="/dashboard?section=orders">سفارش‌های من</Link><Link href={back}>بازگشت به جست‌وجو</Link>
    </section>}
    <div hidden={!!order}>
    <details className={styles.flightDetails} hidden={!!quote}>
      <summary>جزئیات پرواز {offer.inbound ? "رفت و برگشت" : "رفت"}</summary>
      {[offer.outbound, ...(offer.inbound ? [offer.inbound] : [])].map((leg, i) => <section key={i} className={styles.leg}><strong>{i ? "برگشت" : "رفت"} · {leg.origin} ({leg.originCode}) به {leg.destination} ({leg.destinationCode})</strong><span>{flightDate(leg.date)} · {leg.time} تا {leg.arrival} · {leg.airline} · {leg.number} · {leg.cabin}</span></section>)}
    </details>
    <form className={`${styles.form} ${styles.avinaForm}`} onSubmit={submit} onChange={event => {
      const field = event.target as HTMLInputElement | HTMLSelectElement;
      if (field.name) clearFieldError(field.name);
    }} noValidate>
      <h2 className={styles.stageHeading} tabIndex={-1} ref={stageHeading}>{stages[quote ? 1 : 0]}</h2>
      <fieldset className={styles.formFields} disabled={busy}>
        <div data-flight-fields hidden={!!quote}>
        <BuyerContactFields buyer={buyer} errors={fieldErrors} />
        {types.map((type, index) => <fieldset className={`${styles.person} ${intake.card}`} key={rows[index].id}>
          <legend>مسافر {(index + 1).toLocaleString("fa-IR")} · {passengerLabels[type]} <small>{type === "adult" ? "۱۲ سال و بیشتر" : type === "child" ? "۲ تا کمتر از ۱۲ سال" : "زیر ۲ سال · بدون صندلی"}</small></legend>
          <div className={intake.fields}>
            <label>نام فارسی<input name={`first_name_${index}`} required maxLength={100} autoComplete="off" {...fieldAttributes(`first_name_${index}`)} />{fieldMessage(`first_name_${index}`)}</label>
            <label>نام خانوادگی فارسی<input name={`last_name_${index}`} required maxLength={100} autoComplete="off" {...fieldAttributes(`last_name_${index}`)} />{fieldMessage(`last_name_${index}`)}</label>
            <label>جنسیت<select required defaultValue="" name={`gender_${index}`} {...fieldAttributes(`gender_${index}`)}><option value="">انتخاب کن</option><option value="male">مرد</option><option value="female">زن</option></select>{fieldMessage(`gender_${index}`)}</label>
            <PassengerDateField name={`birth_date_${index}`} id={`avina-birth-${index}`} maxBirthDate={type === "adult" ? adultBirthDate : undefined} switchable disabled={busy} error={fieldErrors[`birth_date_${index}`]} onChange={() => clearFieldError(`birth_date_${index}`)} />
            <label>ملیت<select name={`nationality_${index}`} defaultValue="IR" required {...fieldAttributes(`nationality_${index}`)} onChange={event => {
              setPassport(index, offer.scope === "international" || event.target.value !== "IR");
            }}>
              {nationalities.map(country => <option key={country.code} value={country.code}>{country.label}</option>)}
            </select>{fieldMessage(`nationality_${index}`)}</label>
            <input type="hidden" name={`document_type_${index}`} value={passports[index] ? "passport" : "national_id"} />
            {!passports[index] && <label>کد ملی<input name={`document_number_${index}`} dir="ltr" required maxLength={10} inputMode="numeric" autoComplete="off" {...fieldAttributes(`document_number_${index}`)} />{fieldMessage(`document_number_${index}`)}</label>}
            <label>شماره تلفن (اختیاری)<input type="tel" dir="ltr" name={`phone_${index}`} maxLength={20} {...fieldAttributes(`phone_${index}`)} />{fieldMessage(`phone_${index}`)}</label>
            <label>ایمیل مسافر (اختیاری)<input type="email" dir="ltr" name={`email_${index}`} maxLength={254} {...fieldAttributes(`email_${index}`)} />{fieldMessage(`email_${index}`)}</label>
          </div>
          {passports[index] && <section className={intake.passport} aria-label="مشخصات گذرنامه">
            <h3>مشخصات گذرنامه</h3>
            <div className={intake.fields}>
              <label>نام لاتین<input name={`latin_first_name_${index}`} dir="ltr" required maxLength={100} {...fieldAttributes(`latin_first_name_${index}`)} />{fieldMessage(`latin_first_name_${index}`)}</label>
              <label>نام خانوادگی لاتین<input name={`latin_last_name_${index}`} dir="ltr" required maxLength={100} {...fieldAttributes(`latin_last_name_${index}`)} />{fieldMessage(`latin_last_name_${index}`)}</label>
              <label>شمارهٔ گذرنامه<input name={`document_number_${index}`} dir="ltr" required maxLength={20} autoComplete="off" {...fieldAttributes(`document_number_${index}`)} />{fieldMessage(`document_number_${index}`)}</label>
              <PassengerDateField name={`expiry_${index}`} id={`avina-expiry-${index}`} expiry min={end.arrivalDate || end.date} disabled={busy} error={fieldErrors[`expiry_${index}`]} onChange={() => clearFieldError(`expiry_${index}`)} />
            </div>
          </section>}
          {canChange(type, -1) && <button type="button" className={styles.detailsButton} onClick={() => {
            setRows(rows.filter(row => row.id !== rows[index].id));
            clearPassengerErrors();
          }}>حذف این مسافر</button>}
        </fieldset>)}
        <div className={styles.groupActions}>{categories.map(type => <button key={type} type="button" className={styles.detailsButton} disabled={!canChange(type, 1)} onClick={() => add(type)}>+ افزودن {passengerLabels[type]}</button>)}</div>
        </div>
      </fieldset>
      {quote && reviewedSelection ? <div className={styles.reviewLayout}>
        <div className={styles.reviewMain}>
          <div className={styles.reviewLegs} data-round-trip={!!offer.inbound}>
            <ReviewFlightLeg leg={offer.outbound} title="پرواز رفت" />
            {offer.inbound && <ReviewFlightLeg leg={offer.inbound} title="پرواز برگشت" />}
          </div>
          <section className={styles.reviewCard} aria-label="اطلاعات خریدار و مسافران">
            <div className={styles.reviewHeading}>
              <h3>اطلاعات خریدار و مسافران</h3>
              <button type="button" className={styles.detailsButton} disabled={busy} onClick={editDetails}>ویرایش اطلاعات خریدار و مسافران</button>
            </div>
            <h4>خریدار</h4>
            <ReviewFacts fields={[["نام کامل", reviewedSelection.contact.name], ["شماره همراه", reviewedSelection.contact.phone], ["نشانی", reviewedSelection.contact.address]]} />
            {reviewedSelection.passengers.map((person, i) => <section key={rows[i].id}>
              <h4>مسافر {(i + 1).toLocaleString("fa-IR")} · {passengerLabels[types[i]]}</h4>
              <ReviewFacts fields={[
                ["نام کامل", `${person.first_name} ${person.last_name}`], ["جنسیت", person.gender === "male" ? "مرد" : "زن"],
                ["تاریخ تولد", flightDate(person.birth_date)], ["ملیت", nationalities.find(country => country.code === person.nationality)?.label || person.nationality],
                [person.document_type === "passport" ? "شماره گذرنامه" : "کد ملی", person.document_number],
                ["نام لاتین", `${person.latin_first_name} ${person.latin_last_name}`.trim()], ["انقضای گذرنامه", person.expiry],
                ["شماره تلفن", person.phone], ["ایمیل", person.email],
              ]} />
            </section>)}
          </section>
          {quote.passengerFares.length > 0 && <section className={styles.reviewCard} aria-label="جزئیات نرخ بلیت">
            <h3>جزئیات نرخ بلیت</h3>
            <table className={styles.fareTable}><thead><tr><th scope="col">گروه سنی</th><th scope="col">تعداد</th><th scope="col">نرخ هر نفر</th><th scope="col">جمع</th></tr></thead>
              <tbody>{quote.passengerFares.map(line => <tr key={line.category + line.currency}><td data-label="گروه سنی">{categoryLabels[line.category]}</td><td data-label="تعداد">{line.count?.toLocaleString("fa-IR")}</td><td data-label="نرخ هر نفر">{line.unit ? avinaMoney(line.unit, line.currency) : "نرخ متغیر"}</td><td data-label="جمع">{avinaMoney(line.amount, line.currency)}</td></tr>)}</tbody>
            </table>
          </section>}
        </div>
        <aside className={styles.reviewSummary} aria-label="خلاصه سفارش">
          <h3>خلاصه سفارش</h3>
          <p className={styles.reviewRoute}><strong>{offer.title}</strong><span>{passengerSummary(group)}</span></p>
          <div className={styles.reviewTotal}><span>جمع سفارش</span>{quote.totals.map(line => <strong key={line.currency}>{avinaMoney(line.amount, line.currency)}</strong>)}</div>
          <p className={styles.draftNote}>با تأیید، پیش‌نویس سفارش ثبت می‌شود. پرداخت آنلاین در این مرحله در دسترس نیست.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primary} disabled={busy} aria-busy={busy}>{busy ? "در حال ارتباط با آوینا…" : "تأیید مبلغ و ثبت پیش‌نویس"}</button>
          {attempt && <button type="button" disabled={busy} className={styles.detailsButton} onClick={() => void recover(false)}>پیگیری همان سفارش</button>}
        </aside>
      </div> : <>
        {Object.keys(fieldErrors).length > 0 && <p className={styles.error} role="alert">فیلدهای مشخص‌شده را کامل یا اصلاح کنید.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.wizardActions}>
          {attempt && <button type="button" disabled={busy} className={styles.detailsButton} onClick={() => void recover(false)}>پیگیری همان سفارش</button>}
          <button className={styles.primary} disabled={busy} aria-busy={busy}>{busy ? "در حال ارتباط با آوینا…" : "بررسی مبلغ نهایی"}</button>
        </div>
      </>}
    </form>
    </div>
  </div>;
}
