import type { PassengerSubmission } from "@/app/dashboard/requests/passenger-details";
import styles from "./checkout.module.css";

export function IssuedDocuments({ issuance }: { issuance?: PassengerSubmission["issuance"] }) {
  if (!issuance?.issued) return <p className={styles.notice}>اسناد پس از تکمیل بررسی مجموعه و ثبت صدور واقعی در همین صفحه قرار می‌گیرند.</p>;
  return <section aria-label="اسناد صادرشده سفر"><h2>اسناد آمادهٔ دانلود</h2><p>شماره رزرو: <bdi>{issuance.reference}</bdi></p>
    <div className={styles.documentGrid}>{issuance.documents.map((row,index)=><article className={styles.document} key={index}><h3>{row.passenger.first_name} {row.passenger.last_name}</h3><p>شماره بلیط / رزرو: <bdi>{row.reference}</bdi></p>{row.file_id && <a className={styles.primary} href={`/api/finance/files/${row.file_id}`}>دانلود بلیط / سند سفر</a>}</article>)}
    {issuance.supplementary?.map((row,index)=><article className={styles.document} key={`extra-${index}`}><h3>واچر هتل</h3><p>شماره واچر: <bdi>{row.reference}</bdi></p>{row.file_id && <a className={styles.primary} href={`/api/finance/files/${row.file_id}`}>دانلود واچر هتل</a>}</article>)}</div>
  </section>;
}
