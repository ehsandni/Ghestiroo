import { purchaseDetails } from "@/lib/purchase-details";
import styles from "./purchase-details.module.css";

export function PurchaseDetails({ snapshot, request, open = false, omitOverview = false }: { snapshot: unknown; request?: { travelers?: unknown; destination?: unknown; travel_date?: unknown }; open?: boolean; omitOverview?: boolean }) {
  const rows = purchaseDetails(snapshot, omitOverview ? undefined : request);
  if (!rows.length) return null;
  return <details className={styles.details} open={open}><summary>جزئیات سفر و مسافران<span className={styles.chevron} aria-hidden="true" /></summary><dl>{rows.map((row, index) => <div key={`${row.label}-${index}`}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></details>;
}
