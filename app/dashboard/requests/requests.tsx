"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import styles from "./requests.module.css";

type Case = { id: string; code: string; title: string; state: string; state_label: string; total: number; down_payment: number; fee: number; months: number; guarantee_amount: number; original_required: boolean; terms: string; received: number; first_due: string; contract_accepted: boolean; booking_state: string; guarantee_note: string; payments: { id: string; kind: string; amount: number; status: string; note: string }[]; installments: { number: number; due: string; amount: number; paid: number }[]; files: { id: string; name: string }[] };
type Data = { cases: Case[]; notifications: string[]; bank: Record<string, string> };
const money = (value: number) => value.toLocaleString("fa-IR") + " تومان";
const dates = (value: string) => new Date(value).toLocaleDateString("fa-IR");

export function FinanceRequests() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const reload = useCallback(async () => {
    try { const response = await fetch("/api/finance/cases", { cache: "no-store" }); const result = await response.json(); if (!response.ok) throw new Error(result.detail); setData(result); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "دریافت اطلاعات انجام نشد."); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  async function submit(event: FormEvent<HTMLFormElement>, id: string, action: string) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget; const body = new FormData(form);
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/finance/cases/${id}/${action}`, { method: "POST", body });
      const result = await response.json(); if (!response.ok) throw new Error(result.detail || "ثبت درخواست انجام نشد.");
      form.reset(); setMessage(action === "accept" ? "قرارداد پذیرفته شد؛ پرونده برای رزرو ارسال شد." : "مدارک ثبت شد و منتظر بررسی واحد مالی است."); await reload();
    } catch (e) { setError(e instanceof Error ? e.message : "ثبت درخواست انجام نشد."); } finally { setBusy(false); }
  }
  return <><div aria-live="polite">{error && <p className={styles.error} role="alert">{error} <button onClick={reload}>تلاش دوباره</button></p>}{message && <p className={styles.success}>{message}</p>}</div>{!data && !error && <p>در حال دریافت پرونده‌ها…</p>}{data?.cases.length === 0 && <section className={styles.card}><h2>هنوز پرونده‌ای به حساب تو متصل نشده</h2><p>کارشناس فروش پس از انتخاب سفر و تعیین شرایط، پرونده را به حسابت متصل می‌کند.</p><a href="/contact">تماس با کارشناس سفر ←</a></section>}
    {data?.cases.map(item => <article className={styles.card} key={item.id}><div className={styles.heading}><div><small>{item.code}</small><h2>{item.title}</h2></div><span>{item.state_label}</span></div><div className={styles.facts}><p>قیمت خدمت<strong>{money(item.total)}</strong></p><p>پیش‌پرداخت<strong>{money(item.down_payment)}</strong></p><p>تعداد اقساط<strong>{item.months.toLocaleString("fa-IR")} ماه</strong></p><p>کل مبلغ پرداختی<strong>{money(item.total + item.fee)}</strong></p></div><details><summary>شرایط پیشنهاد و قرارداد</summary><p className={styles.terms}>{item.terms}</p><p>مبلغ چک ضمانت: {money(item.guarantee_amount)} · {item.original_required ? "دریافت اصل چک الزامی است." : "دریافت اصل چک الزامی نیست."}</p><p>اولین سررسید: {dates(item.first_due)}</p></details>
    {item.guarantee_note && <p className={styles.notice}>نتیجه بررسی ضمانت: {item.guarantee_note}</p>}
    {["awaiting_deposit", "deposit_review"].includes(item.state) && <section className={styles.step}><h3>۱. ثبت رسید پیش‌پرداخت</h3>{data.bank.bank ? <p>بانک {data.bank.bank} · به نام {data.bank.holder}<br />شبا: <bdi>{data.bank.iban}</bdi><br />شماره حساب: <bdi>{data.bank.account}</bdi></p> : <p>برای دریافت اطلاعات حساب مقصد با کارشناس تماس بگیر؛ اطلاعات بانکی هنوز ثبت نشده است.</p>}<p>وصول تأییدشده: {money(item.received)}. ثبت تصویر رسید به معنی تأیید وصول نیست.</p><PaymentForm id={item.id} kind="deposit" submit={submit} busy={busy} amount={Math.max(0, item.down_payment - item.received)} /></section>}
    {["awaiting_guarantee", "correction", "guarantee_rejected"].includes(item.state) && <section className={styles.step}><h3>۲. بارگذاری چک ضمانت</h3><p>مبلغ لازم: {money(item.guarantee_amount)}</p><form className={styles.form} onSubmit={event => submit(event, item.id, "guarantee")}>
    {[["holder", "نام صاحب چک"], ["national_id", "کد ملی صاحب چک"], ["bank", "نام بانک"], ["sayad", "شناسه صیادی ۱۶ رقمی"], ["amount", "مبلغ چک به تومان"], ["due", "تاریخ چک"], ["beneficiary", "نام ذی‌نفع"]].map(([key, label]) => <label key={key}>{label}<input name={key} type={key === "amount" ? "number" : key === "due" ? "date" : "text"} defaultValue={key === "amount" ? item.guarantee_amount : ""} required /></label>)}<label>تصویر چک یا PDF<input type="file" name="file" required accept="image/png,image/jpeg,image/webp,application/pdf" /></label><button disabled={busy}>ارسال برای بررسی مالی</button></form></section>}
    {item.state === "approved" && <section className={styles.step}><h3>۳. پذیرش قرارداد و ادامه رزرو</h3><p>پیش‌پرداخت و ضمانت توسط مالی تأیید شده است. شرایط بالا را مرور کن.</p><form onSubmit={event => submit(event, item.id, "accept")}><label className={styles.checkbox}><input type="checkbox" name="accepted" value="yes" required /> شرایط همین پرونده، مبلغ تعهد و برنامه اقساط را خواندم و می‌پذیرم.</label><button disabled={busy}>پذیرش قرارداد و درخواست رزرو</button></form></section>}
    {item.installments.length > 0 && <section className={styles.step}><h3>برنامه اقساط</h3><div className={styles.table}><table><thead><tr><th>قسط</th><th>سررسید</th><th>مبلغ</th><th>مانده</th></tr></thead><tbody>{item.installments.map(i => <tr key={i.number}><td>{i.number.toLocaleString("fa-IR")}</td><td>{dates(i.due)}</td><td>{money(i.amount)}</td><td>{money(i.amount - i.paid)}</td></tr>)}</tbody></table></div>{item.installments.some(i => i.paid < i.amount) && <><p>پرداخت به ترتیب از قدیمی‌ترین سررسید تخصیص داده می‌شود.</p><PaymentForm id={item.id} kind="installment" submit={submit} busy={busy} amount={item.installments.find(i => i.paid < i.amount)!.amount - item.installments.find(i => i.paid < i.amount)!.paid} /></>}</section>}
    {item.payments.length > 0 && <details><summary>سوابق پرداخت و بررسی رسیدها</summary>{item.payments.map(p => <p key={p.id}>{money(p.amount)} · {({ pending: "در انتظار بررسی", approved: "وصول تأییدشده", rejected: "ردشده" })[p.status] || p.status}{p.note && ` — ${p.note}`}</p>)}</details>}
    {item.files.length > 0 && <details><summary>مدارک پرونده</summary>{item.files.map(f => <p key={f.id}><a href={`/api/finance/files/${f.id}`}>{f.name}</a></p>)}</details>}</article>)}
    {data && data.notifications.length > 0 && <section className={styles.card}><h2>پیام‌های پرونده</h2>{data.notifications.map((text, i) => <p className={styles.notice} key={i}>{text}</p>)}</section>}
  </>;
}
function PaymentForm({ id, kind, submit, busy, amount }: { id: string; kind: string; submit: (e: FormEvent<HTMLFormElement>, id: string, action: string) => Promise<void>; busy: boolean; amount: number }) {
  return <form className={styles.form} onSubmit={event => submit(event, id, "payment")}><input type="hidden" name="kind" value={kind} /><label>مبلغ واریزشده به تومان<input name="amount" type="number" min="1" defaultValue={amount} required /></label><label>شماره پیگیری بانکی<input name="reference" required minLength={4} /></label><label>رسید واریز<input type="file" name="file" required accept="image/png,image/jpeg,image/webp,application/pdf" /></label><label className={styles.checkbox}><input name="terms_accepted" type="checkbox" value="yes" required /> شرایط پرونده و استرداد وجه را خواندم و می‌پذیرم.</label><button disabled={busy}>{busy ? "در حال ثبت…" : "ثبت رسید برای بررسی مالی"}</button></form>;
}
