"use client";
import type { FormEvent } from "react";
import styles from "./requests.module.css";

export type PassengerSubmission = { count: number; passport_required: boolean; revision: number; status: string; note: string; passengers: Record<string, string>[] };
type Props = { id: string; state: string; bookingState: string; data: PassengerSubmission; busy: boolean; submit: (event: FormEvent<HTMLFormElement>, id: string, action: string) => Promise<void> };

export function PassengerDetails({ id, state, bookingState, data, busy, submit }: Props) {
  const canEdit = ["approved", "contracted", "settled"].includes(state) && bookingState === "pending" && ["missing", "correction"].includes(data.status);
  const labels: Record<string, string> = { missing: "اطلاعات هنوز ارسال نشده", pending: "منتظر بررسی واحد عملیات", approved: "اطلاعات مسافران تأیید شد", correction: "نیازمند اصلاح اطلاعات" };
  function send(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget, fields = new FormData(form);
    const rows = Array.from({ length: data.count }, (_, i) => Object.fromEntries(["first_name", "last_name", "nationality", "birth_date", "document_type", "document_number", "expiry", "latin_first_name", "latin_last_name", "file_id"].map(key => [key, fields.get(`${key}_${i}`) || ""])));
    (form.elements.namedItem("passengers") as HTMLInputElement).value = JSON.stringify(rows);
    void submit(event, id, "passengers");
  }
  return <section className={styles.step}><h3>اطلاعات و مدارک مسافران</h3><p>{labels[data.status]} · {data.count.toLocaleString("fa-IR")} مسافر</p>{data.note && <p className={styles.notice}>{data.note}</p>}
    {canEdit ? <form onSubmit={send} key={data.revision}>
      <input type="hidden" name="revision" value={data.revision} /><input type="hidden" name="passengers" />
      <p>{data.passport_required ? "مشخصات لاتین و گذرنامه همه مسافران را وارد کن." : "مشخصات و مدرک شناسایی هر مسافر را وارد کن."} مجموع فایل‌های هر ارسال حداکثر ۱۰ مگابایت است.</p>
      {Array.from({ length: data.count }, (_, i) => { const person = data.passengers[i] || {}; return <fieldset className={styles.passenger} key={i}><legend>مسافر {(i + 1).toLocaleString("fa-IR")}</legend><div className={styles.form}>
        <label>نام<input name={`first_name_${i}`} defaultValue={person.first_name} required maxLength={100} /></label><label>نام خانوادگی<input name={`last_name_${i}`} defaultValue={person.last_name} required maxLength={100} /></label>
        <label>ملیت (کد دوحرفی)<input name={`nationality_${i}`} defaultValue={person.nationality || "IR"} required minLength={2} maxLength={2} /></label><label>تاریخ تولد<input name={`birth_date_${i}`} type="date" defaultValue={person.birth_date} required /></label>
        <label>نوع مدرک<select name={`document_type_${i}`} defaultValue={person.document_type || (data.passport_required ? "passport" : "national_id")}>{!data.passport_required && <option value="national_id">مدرک ملی</option>}<option value="passport">گذرنامه</option></select></label><label>شماره مدرک<input name={`document_number_${i}`} defaultValue={person.document_number} required maxLength={20} /></label>
        <label>نام لاتین (برای گذرنامه)<input name={`latin_first_name_${i}`} defaultValue={person.latin_first_name} required={data.passport_required} maxLength={100} /></label><label>نام خانوادگی لاتین (برای گذرنامه)<input name={`latin_last_name_${i}`} defaultValue={person.latin_last_name} required={data.passport_required} maxLength={100} /></label>
        <label>انقضای گذرنامه<input name={`expiry_${i}`} type="date" defaultValue={person.expiry} required={data.passport_required} /></label><label>تصویر مدرک یا PDF<input type="file" name={`document_${i}`} accept="image/png,image/jpeg,image/webp,application/pdf" required={!person.file_id} /></label>
        <input type="hidden" name={`file_id_${i}`} value={person.file_id || ""} />{person.file_id && <a href={`/api/finance/files/${person.file_id}`}>مشاهده مدرک قبلی این مسافر</a>}
      </div></fieldset>; })}<button disabled={busy}>ارسال اطلاعات مسافران برای بررسی</button>
    </form> : <p>{data.status === "missing" ? "پس از تأیید نهایی پیش‌پرداخت و ضمانت، این مرحله برایت باز می‌شود." : "صدور سفر پس از پذیرش قرارداد و تأیید اطلاعات تمام مسافران انجام می‌شود."}</p>}
  </section>;
}
