import { purchaseDetails } from "@/lib/purchase-details";
import styles from "./checkout.module.css";

const persianDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" });
const passengerTypes: Record<string, string> = { adult: "بزرگسال", child: "کودک", infant: "نوزاد" };

function birthDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : persianDate.format(date);
}

export function PaymentTripSummary({ snapshot, request, passengers = [] }: {
  snapshot: unknown;
  request?: Parameters<typeof purchaseDetails>[1];
  passengers?: Record<string, string>[];
}) {
  const people = passengers.filter(person => person.first_name || person.last_name || person.latin_first_name || person.latin_last_name);
  const rows = purchaseDetails(snapshot, request).filter(row => row.label !== "مسافران" || !people.length);
  return <section className={styles.paymentTables} aria-label="خلاصه خرید پیش از پرداخت">
    {rows.length > 0 && <div className={styles.paymentTableScroll}>
      <table className={styles.paymentTable}>
        <caption>خلاصهٔ سفر</caption>
        <tbody>{rows.map(({ label, value }, index) => <tr key={`${label}-${index}`}>
          <th scope="row">{label}</th><td>{value}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    <div className={styles.paymentTableScroll}>
      <table className={styles.paymentTable}>
        <caption>اطلاعات مسافران</caption>
        <thead><tr><th scope="col">نام مسافر</th><th scope="col">تاریخ تولد</th><th scope="col">گروه مسافر</th><th scope="col">مدرک شناسایی</th></tr></thead>
        <tbody>{people.length ? people.map((person, index) => {
          const name = [person.first_name, person.last_name].filter(Boolean).join(" ");
          const latinName = [person.latin_first_name, person.latin_last_name].filter(Boolean).join(" ");
          return <tr key={index}>
            <th scope="row"><bdi>{name || latinName}</bdi>{name && latinName && name !== latinName && <small><bdi>{latinName}</bdi></small>}</th>
            <td data-label="تاریخ تولد">{birthDate(person.birth_date)}</td>
            <td data-label="گروه مسافر">{person.fare_label || passengerTypes[person.passenger_type] || "—"}</td>
            <td data-label="مدرک شناسایی">{person.document_number ? <>{person.document_type === "passport" ? "گذرنامه" : "مدرک ملی"} <bdi dir="ltr">••••{person.document_number.slice(-4)}</bdi></> : "—"}</td>
          </tr>;
        }) : <tr><td colSpan={4}>مشخصات مسافران در این خرید ثبت نشده است.</td></tr>}</tbody>
      </table>
    </div>
  </section>;
}
