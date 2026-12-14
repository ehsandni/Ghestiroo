"use client";
import { useState, type FormEvent } from "react";
import { PassengerDateField } from "@/components/passenger-date-field";
import styles from "./requests.module.css";
import { PassengerList } from "./passenger-list";

export type PassengerSubmission = { count: number; passport_required: boolean; revision: number; status: string; note: string; passengers: Record<string, string>[];
  can_edit_before_payment?: boolean;
  issuance?: { issued: boolean; reference: string; issued_at?: string; supplementary?: { kind: string; reference: string; file_id: string | null }[]; documents: { passenger_index: number; passenger: Record<string, string>; reference: string; file_id: string | null; shared: boolean }[] } };
type Props = { id: string; state: string; bookingState: string; data: PassengerSubmission; busy: boolean; pending?: boolean; checkout?: boolean; submissionError?: string; submit: (event: FormEvent<HTMLFormElement>, id: string, action: string) => Promise<void> };

export function PassengerDetails({ id, state, bookingState, data, busy, pending = busy, checkout, submissionError, submit }: Props) {
  const [dateError, setDateError] = useState("");
  const canEdit = (data.can_edit_before_payment || ["approved", "contracted", "settled"].includes(state)) && bookingState === "pending" && ["missing", "correction"].includes(data.status);
  const labels: Record<string, string> = { missing: "اطلاعات هنوز ثبت نشده", saved: "مشخصات مسافران در این خرید ثبت شد", pending: "منتظر بررسی واحد عملیات", approved: "اطلاعات مسافران تأیید شد", correction: "نیازمند اصلاح اطلاعات" };
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, fields = new FormData(form);
    for (let index = 0; index < data.count; index++) {
      const missing = !fields.get(`birth_date_${index}`) ? "birth_date" : (data.passport_required || fields.get(`document_type_${index}`) === "passport") && !fields.get(`expiry_${index}`) ? "expiry" : "";
      if (missing) { setDateError("تاریخ تولد و اعتبار گذرنامهٔ مسافران را تکمیل کنید."); document.getElementById(`${id}-${missing}_${index}`)?.focus(); return; }
    }
    setDateError("");
    const rows = Array.from({ length: data.count }, (_, i) => Object.fromEntries(["first_name", "last_name", "gender", "nationality", "birth_date", "document_type", "document_number", "expiry", "latin_first_name", "latin_last_name", "file_id"].map(key => [key, fields.get(`${key}_${i}`) || ""])));
    (form.elements.namedItem("passengers") as HTMLInputElement).value = JSON.stringify(rows);
    void submit(event, id, "passengers");
  }
  return <section className={styles.step}><h3>اطلاعات و مدارک مسافران</h3><p>{labels[data.status]} · {data.count.toLocaleString("fa-IR")} مسافر</p>{data.note && <p className={styles.notice}>{data.note}</p>}
    <p>این مسافران متعلق به همین خرید هستند؛ صاحب حساب می‌تواند برای اشخاص دیگر خرید کند.</p>
    {data.passengers.length > 0 && <><PassengerList passengers={data.passengers} />{data.status === "missing" && <p className={styles.notice}>مشخصات اولیهٔ ثبت‌شده؛ هنوز با مدارک تطبیق داده نشده است.</p>}</>}
    {data.issuance?.issued && <section aria-label="اسناد صادرشدهٔ مسافران"><h4>بلیط‌ها و واچرهای صادرشده</h4><p>شماره رزرو: <bdi>{data.issuance.reference}</bdi>{data.issuance.issued_at && <> · تاریخ صدور: {new Date(data.issuance.issued_at).toLocaleString("fa-IR")}</>}</p>{data.issuance.documents.map(row => <article className={styles.passenger} key={row.passenger_index}><h4>{row.passenger.first_name} {row.passenger.last_name}</h4><p>{row.passenger.document_type === "passport" ? "گذرنامه" : "مدرک ملی"}: <bdi>{row.passenger.document_number}</bdi> · شماره {row.shared ? "رزرو گروهی" : "بلیط / واچر"}: <bdi>{row.reference}</bdi></p>{row.file_id && <a href={`/api/finance/files/${row.file_id}`}>{row.shared ? "دریافت سند گروهی این خرید" : "دریافت سند صادرشده برای این مسافر"}</a>}</article>)}{data.issuance.documents.length === 0 && <p>صدور این خرید قبلاً ثبت شده؛ سندی با انتساب مشخص به هر مسافر در سوابق قدیمی ثبت نشده است.</p>}</section>}
    {data.issuance?.issued && data.issuance.supplementary?.map((row,index)=><p key={`voucher-${index}`}>واچر هتل · <bdi>{row.reference}</bdi>{row.file_id && <a href={`/api/finance/files/${row.file_id}`}> دریافت واچر هتل</a>}</p>)}
    {canEdit ? <details open={data.status === "missing" || data.passengers.length === 0}><summary>تکمیل یا اصلاح اطلاعات و مدارک مسافران</summary><form onSubmit={send} key={data.revision}>
      <input type="hidden" name="revision" value={data.revision} /><input type="hidden" name="passengers" />
      <p>{data.passport_required ? "مشخصات لاتین و گذرنامه همه مسافران را وارد کن." : "مشخصات و مدرک شناسایی هر مسافر را وارد کن."} مجموع فایل‌های هر ارسال حداکثر ۱۰ مگابایت است.</p>
      {Array.from({ length: data.count }, (_, i) => { const person = data.passengers[i] || {}; return <fieldset className={styles.passenger} key={i}><legend>مسافر {(i + 1).toLocaleString("fa-IR")} {person.fare_label && ` · ${person.fare_label}`}</legend><div className={styles.form}>
        <label>نام<input name={`first_name_${i}`} defaultValue={person.first_name} required maxLength={100} /></label><label>نام خانوادگی<input name={`last_name_${i}`} defaultValue={person.last_name} required maxLength={100} /></label>
        <label>جنسیت<select name={`gender_${i}`} defaultValue={person.gender || ""} required><option value="">انتخاب نشده</option><option value="male">مرد</option><option value="female">زن</option></select></label>
        <label>ملیت (کد دوحرفی)<input name={`nationality_${i}`} defaultValue={person.nationality || "IR"} required minLength={2} maxLength={2} /></label><PassengerDateField name={`birth_date_${i}`} id={`${id}-birth_date_${i}`} value={person.birth_date} disabled={busy} />
        <label>نوع مدرک<select name={`document_type_${i}`} defaultValue={person.document_type || (data.passport_required ? "passport" : "national_id")}>{!data.passport_required && <option value="national_id">مدرک ملی</option>}<option value="passport">گذرنامه</option></select></label><label>شماره مدرک<input name={`document_number_${i}`} defaultValue={person.document_number} required maxLength={20} /></label>
        <label>نام لاتین (برای گذرنامه)<input name={`latin_first_name_${i}`} defaultValue={person.latin_first_name} required={data.passport_required} maxLength={100} /></label><label>نام خانوادگی لاتین (برای گذرنامه)<input name={`latin_last_name_${i}`} defaultValue={person.latin_last_name} required={data.passport_required} maxLength={100} /></label>
        <PassengerDateField name={`expiry_${i}`} id={`${id}-expiry_${i}`} value={person.expiry} expiry disabled={busy} required={data.passport_required} /><label>تصویر مدرک یا PDF<input type="file" name={`document_${i}`} accept="image/png,image/jpeg,image/webp,application/pdf" required={!person.file_id} /></label>
        <input type="hidden" name={`file_id_${i}`} value={person.file_id || ""} />{person.file_id && <a href={`/api/finance/files/${person.file_id}`}>مشاهده مدرک قبلی این مسافر</a>}
      </div></fieldset>; })}{submissionError && <p role="alert" className={styles.error}>{submissionError}</p>}
    <button aria-busy={pending} disabled={busy}>{pending ? "در حال ثبت مسافران و بارگذاری مدارک…" : checkout && submissionError ? "تلاش دوباره برای ثبت مسافران" : checkout ? "ثبت مسافران و ادامه به پرداخت" : data.can_edit_before_payment ? "ثبت اطلاعات مسافران" : "ارسال اطلاعات مسافران برای بررسی"}</button>
    {dateError && <p className={styles.error} role="alert">{dateError}</p>}
    </form></details> : <p>{data.status === "missing" ? "پس از تأیید نهایی پیش‌پرداخت و ضمانت، این مرحله برایت باز می‌شود." : data.issuance?.issued ? "اسناد بالا بر اساس مشخصات تأییدشدهٔ مسافران همین خرید ثبت شده‌اند." : data.status === "saved" ? "مشخصات ثبت‌شده برای صدور اسناد همین خرید استفاده می‌شود." : "صدور سفر پس از پذیرش قرارداد و تأیید اطلاعات تمام مسافران انجام می‌شود."}</p>}
  </section>;
}
