import styles from "./requests.module.css";

export function PassengerList({ passengers }: { passengers: Record<string, string>[] }) {
  return <div>{passengers.map((person, index) => <article className={styles.passenger} key={index} aria-label={`مسافر ${(index + 1).toLocaleString("fa-IR")}`}>
    <h4>مسافر {(index + 1).toLocaleString("fa-IR")} · {person.first_name} {person.last_name}</h4>
    <dl className={styles.passengerFacts}>{[
      ["نام لاتین", [person.latin_first_name, person.latin_last_name].filter(Boolean).join(" ")],
      ["جنسیت", ({ male: "مرد", female: "زن" } as Record<string, string>)[person.gender]],
      ["تاریخ تولد", person.birth_date], ["ملیت", person.nationality],
      [person.document_type === "passport" ? "شماره گذرنامه" : "شماره مدرک ملی", person.document_number],
      ["انقضای گذرنامه", person.expiry],
      ["تعرفه اقامت", person.fare_label],
      ["گروه مسافر", ({ adult: "بزرگسال", child: "کودک", infant: "نوزاد" } as Record<string, string>)[person.passenger_type]],
      ["صندلی درخواستی", person.seat],
    ].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
    {person.file_id && <a href={`/api/finance/files/${person.file_id}`}>مشاهدهٔ مدرک شناسایی این مسافر</a>}
  </article>)}</div>;
}
