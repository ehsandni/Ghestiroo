import type { ReactNode } from "react";
import { PublishedCatalog } from "./published-catalog";
import styles from "./travel-directory.module.css";

export function TravelServicePage({ title, description, kind, transport, query = "", search, country = "", visaType = "" }: { search?: ReactNode; country?: string; visaType?: string; title: string; description: string; kind: "tickets" | "visas"; transport?: string; query?: string }) {
  return <div className={styles.page}><section className={styles.hero}><div className={styles.container}><span className={styles.eyebrow}>سفر با پرداخت اقساطی</span><h1>{title}</h1><p>{description}</p></div></section><section className={`${styles.section} ${styles.container}`}>{search}<PublishedCatalog kind={kind} transport={transport} query={query} country={country} visaType={visaType} /></section></div>;
}
