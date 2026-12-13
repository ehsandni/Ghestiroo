"use client";
import { useState, type FormEvent } from "react";
import intake from "@/components/passenger-intake.module.css";
import { PassengerDateField } from "@/components/passenger-date-field";
import { BuyerContactFields, type BuyerContact } from "@/components/buyer-contact-fields";
import { nationalityOptions } from "@/lib/nationalities";
import styles from "./requests.module.css";
import { PassengerList } from "./passenger-list";

export type PassengerSubmission = { count: number; passport_required: boolean; revision: number; status: string; note: string; passengers: Record<string, string>[];
  tour_travel_date?: string;
  can_edit_before_payment?: boolean;
  issuance?: { issued: boolean; reference: string; issued_at?: string; supplementary?: { kind: string; reference: string; file_id: string | null }[]; documents: { passenger_index: number; passenger: Record<string, string>; reference: string; file_id: string | null; shared: boolean }[] } };
type Props = { draft?: boolean; tour?: boolean; buyer?: BuyerContact; id: string; state: string; bookingState: string; data: PassengerSubmission; busy: boolean; checkout?: boolean; submissionError?: string; submit: (event: FormEvent<HTMLFormElement>, id: string, action: string) => Promise<void> };

function adultBirthLimit(group: string | undefined, departure: string | undefined) {
  if (!group || !["double", "single", "extra"].includes(group) || !departure) return undefined;
  const [year, month, day] = departure.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  const cutoffYear = year - 15;
  const lastDay = new Date(Date.UTC(cutoffYear, month, 0)).getUTCDate();
  return new Date(Date.UTC(cutoffYear, month - 1, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function PassengerDetails({ id, state, bookingState, data, busy, draft = false, tour = false, buyer, checkout, submissionError, submit }: Props) {
  const [documents, setDocuments] = useState<Record<string,string>>({});
  const [selectedCountries, setSelectedCountries] = useState<Record<string, string>>({});
  const [dateError, setDateError] = useState("");
  const canEdit = (data.can_edit_before_payment || ["approved", "contracted", "settled"].includes(state)) && bookingState === "pending" && ["missing", "correction"].includes(data.status);
  const labels: Record<string, string> = { missing: "اطلاعات هنوز ثبت نشده", saved: "مشخصات مسافران در این خرید ثبت شد", pending: "منتظر بررسی واحد عملیات", approved: "اطلاعات مسافران تأیید شد", correction: "نیازمند اصلاح اطلاعات" };
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, fields = new FormData(form);
    for (let index = 0; index < data.count; index++) {
      const maximum = adultBirthLimit(data.passengers[index]?.fare_group, data.tour_travel_date);
      if (maximum && String(fields.get(`birth_date_${index}`) || "") > maximum) {
        setDateError("مسافر بزرگسال باید در تاریخ حرکت دست‌کم ۱۵ سال تمام داشته باشد.");
        document.getElementById(`${id}-birth_date_${index}`)?.focus();
        return;
      }
      const missing = !fields.get(`birth_date_${index}`) ? "birth_date" : (data.passport_required || fields.get(`document_type_${index}`) === "passport") && !fields.get(`expiry_${index}`) ? "expiry" : "";
      if (missing) { setDateError(missing === "expiry" ? "تاریخ اعتبار گذرنامه را وارد کنید." : "تاریخ تولد مسافر را وارد کنید."); document.getElementById(`${id}-${missing}_${index}`)?.focus(); return; }
    }
    setDateError("");
    const rows = Array.from({ length: data.count }, (_, i) => {
      const keys = ["first_name", "last_name", "gender", "nationality", "birth_date", "document_type", "document_number", "expiry", "latin_first_name", "latin_last_name", "file_id"];
      if (data.passport_required) keys.push("national_id", "phone", "email");
      const row = Object.fromEntries(keys.map(key => [key, String(fields.get(`${key}_${i}`) || "").trim()]));
      if (data.passport_required) {
        const prior = data.passengers[i];
        row.first_name = prior?.first_name && prior.first_name !== prior.latin_first_name ? prior.first_name : row.latin_first_name;
        row.last_name = prior?.last_name && prior.last_name !== prior.latin_last_name ? prior.last_name : row.latin_last_name;
      }
      return row;
    });
    (form.elements.namedItem("passengers") as HTMLInputElement).value = JSON.stringify(rows);
    void submit(event, id, "passengers");
  }
  return <section className={styles.step}><h3>اطلاعات و مدارک مسافران</h3><p>{labels[data.status]} · {data.count.toLocaleString("fa-IR")} مسافر</p>{data.note && <p className={styles.notice}>{data.note}</p>}
    <p>این مسافران متعلق به همین خرید هستند؛ صاحب حساب می‌تواند برای اشخاص دیگر خرید کند.</p>
    {data.passengers.some(person => person.first_name) && <><PassengerList passengers={data.passengers} />{data.status === "missing" && <p className={styles.notice}>مشخصات اولیهٔ ثبت‌شده؛ هنوز با مدارک تطبیق داده نشده است.</p>}</>}
    {data.issuance?.issued && <section aria-label="اسناد صادرشدهٔ مسافران"><h4>بلیط‌ها و واچرهای صادرشده</h4><p>شماره رزرو: <bdi>{data.issuance.reference}</bdi>{data.issuance.issued_at && <> · تاریخ صدور: {new Date(data.issuance.issued_at).toLocaleString("fa-IR")}</>}</p>{data.issuance.documents.map(row => <article className={styles.passenger} key={row.passenger_index}><h4>{row.passenger.first_name} {row.passenger.last_name}</h4><p>{row.passenger.document_type === "passport" ? "گذرنامه" : "مدرک ملی"}: <bdi>{row.passenger.document_number}</bdi> · شماره {row.shared ? "رزرو گروهی" : "بلیط / واچر"}: <bdi>{row.reference}</bdi></p>{row.file_id && <a href={`/api/finance/files/${row.file_id}`}>{row.shared ? "دریافت سند گروهی این خرید" : "دریافت سند صادرشده برای این مسافر"}</a>}</article>)}{data.issuance.documents.length === 0 && <p>صدور این خرید قبلاً ثبت شده؛ سندی با انتساب مشخص به هر مسافر در سوابق قدیمی ثبت نشده است.</p>}</section>}
    {data.issuance?.issued && data.issuance.supplementary?.map((row,index)=><p key={`voucher-${index}`}>واچر هتل · <bdi>{row.reference}</bdi>{row.file_id && <a href={`/api/finance/files/${row.file_id}`}> دریافت واچر هتل</a>}</p>)}
    {canEdit ? <details open={data.status === "missing" || data.passengers.length === 0}><summary>تکمیل یا اصلاح اطلاعات و مدارک مسافران</summary><form onSubmit={send} key={data.revision}>
      <input type="hidden" name="revision" value={data.revision} /><input type="hidden" name="passengers" />
      {buyer && <BuyerContactFields buyer={buyer} />}
      {!buyer && <p>{data.passport_required ? "مشخصات لاتین و گذرنامه همه مسافران را وارد کن." : "مشخصات و مدرک شناسایی هر مسافر را وارد کن."} مجموع فایل‌های هر ارسال حداکثر ۱۰ مگابایت است.</p>}
      {Array.from({ length: data.count }, (_, i) => {
        const person = data.passengers[i] || {};
        const key = `${id}:${data.revision}:${i}`;
        const country = selectedCountries[key] || person.nationality?.toUpperCase() || "IR";
        const needsPassport = tour && country !== "IR";
        const documentType = needsPassport ? "passport" : documents[key] || person.document_type || "national_id";
        const gender = <label>جنسیت *<select name={`gender_${i}`} defaultValue={person.gender || ""} required><option value="">انتخاب کنید</option><option value="male">مرد</option><option value="female">زن</option></select></label>;
        const nationality = tour ? <label>ملیت *<select name={`nationality_${i}`} value={country} required onChange={event => setSelectedCountries(previous => ({ ...previous, [key]: event.target.value }))}>
          {!nationalityOptions.some(option => option.code === country) && <option value={country}>ملیت ثبت‌شده ({country})</option>}
          {nationalityOptions.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
        </select></label> : <label>ملیت (کد کشور) *<input name={`nationality_${i}`} dir="ltr" defaultValue={person.nationality || "IR"} required pattern="[A-Za-z]{2}" maxLength={2} /></label>;
        const birthDate = <PassengerDateField name={`birth_date_${i}`} id={`${id}-birth_date_${i}`} value={person.birth_date} maxBirthDate={adultBirthLimit(person.fare_group, data.tour_travel_date)} switchable disabled={busy} />;
        return <fieldset className={`${styles.passenger} ${intake.card}`} key={i}><legend>مسافر {(i + 1).toLocaleString("fa-IR")} {person.fare_label && ` · ${person.fare_label}`}</legend>
          {data.passport_required ? <div className={`${intake.fields} ${intake.passportFields}`} role="group" aria-label="مشخصات گذرنامه">
            <input type="hidden" name={`document_type_${i}`} value="passport" />
            <label>نام انگلیسی مطابق گذرنامه *<input name={`latin_first_name_${i}`} dir="ltr" defaultValue={person.latin_first_name} required maxLength={100} /></label>
            <label>نام خانوادگی انگلیسی مطابق گذرنامه *<input name={`latin_last_name_${i}`} dir="ltr" defaultValue={person.latin_last_name} required maxLength={100} /></label>
            <label>کد ملی (در صورت داشتن)<input name={`national_id_${i}`} dir="ltr" inputMode="numeric" pattern="[0-9۰-۹٠-٩]{10}" defaultValue={person.national_id} maxLength={10} /></label>
            {birthDate}
            <label>شماره گذرنامه *<input name={`document_number_${i}`} dir="ltr" defaultValue={person.document_number} required pattern="[A-Za-z0-9۰-۹٠-٩]{5,20}" maxLength={20} /></label>
            <PassengerDateField name={`expiry_${i}`} id={`${id}-expiry_${i}`} value={person.expiry} expiry switchable disabled={busy} />
            {gender}
            {nationality}
            <label>تلفن (اختیاری)<input name={`phone_${i}`} type="tel" dir="ltr" pattern="\+?[0-9۰-۹٠-٩ ]{7,20}" defaultValue={person.phone} maxLength={20} /></label>
            <label>ایمیل (اختیاری)<input name={`email_${i}`} type="email" dir="ltr" defaultValue={person.email} maxLength={254} /></label>
          </div> : <><div className={intake.fields}>
            <label>نام فارسی<input name={`first_name_${i}`} defaultValue={person.first_name} required maxLength={100} /></label><label>نام خانوادگی فارسی<input name={`last_name_${i}`} defaultValue={person.last_name} required maxLength={100} /></label>
        {gender}{nationality}{birthDate}
        <label>نوع مدرک<select name={`document_type_${i}`} value={documentType} onChange={e=>setDocuments(current=>({...current,[key]:e.target.value}))}>{!needsPassport && <option value="national_id">مدرک ملی</option>}<option value="passport">گذرنامه</option></select></label>{documentType !== "passport" && <label>کد ملی<input name={`document_number_${i}`} defaultValue={person.document_number} required maxLength={20} /></label>}
          </div>
          {documentType === "passport" && <section className={intake.passport} aria-label="مشخصات گذرنامه">
            <h3>مشخصات گذرنامه</h3>
            <div className={intake.fields}>
              <label>نام لاتین (برای گذرنامه)<input name={`latin_first_name_${i}`} defaultValue={person.latin_first_name} required maxLength={100} /></label>
              <label>نام خانوادگی لاتین (برای گذرنامه)<input name={`latin_last_name_${i}`} defaultValue={person.latin_last_name} required maxLength={100} /></label>
              <label>شماره گذرنامه<input name={`document_number_${i}`} defaultValue={person.document_number} required maxLength={20} /></label>
              <PassengerDateField name={`expiry_${i}`} id={`${id}-expiry_${i}`} value={person.expiry} expiry disabled={busy} required />
            </div>
          </section>}</>}
          <div className={`${intake.fields} ${intake.upload}`}><label>تصویر مدرک یا PDF (اختیاری)<input type="file" name={`document_${i}`} accept="image/png,image/jpeg,image/webp,application/pdf" /></label>
        <input type="hidden" name={`file_id_${i}`} value={person.file_id || ""} />{person.file_id && <a href={`/api/finance/files/${person.file_id}`}>مشاهده مدرک قبلی این مسافر</a>}</div></fieldset>; })}{submissionError && <p role="alert" className={styles.error}>{submissionError}</p>}
    <button disabled={busy}>{draft ? "ثبت مشخصات و ادامه" : checkout && busy ? "در حال ثبت مسافران و بارگذاری مدارک…" : checkout && submissionError ? "تلاش دوباره برای ثبت مسافران" : checkout ? "ثبت مسافران و ادامه به پرداخت" : data.can_edit_before_payment ? "ثبت اطلاعات مسافران" : "ارسال اطلاعات مسافران برای بررسی"}</button>
    {dateError && <p className={styles.error} role="alert">{dateError}</p>}
    </form></details> : <p>{data.status === "missing" ? "پس از تأیید نهایی پیش‌پرداخت و ضمانت، این مرحله برایت باز می‌شود." : data.issuance?.issued ? "اسناد بالا بر اساس مشخصات تأییدشدهٔ مسافران همین خرید ثبت شده‌اند." : data.status === "saved" ? "مشخصات ثبت‌شده برای صدور اسناد همین خرید استفاده می‌شود." : "صدور سفر پس از پذیرش قرارداد و تأیید اطلاعات تمام مسافران انجام می‌شود."}</p>}
  </section>;
}
