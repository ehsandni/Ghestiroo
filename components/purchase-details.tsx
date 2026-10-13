import { purchaseDetails } from "@/lib/purchase-details";
import styles from "./purchase-details.module.css";

export function PurchaseDetails({ snapshot, request, open = false }: { snapshot: unknown; request?: { travelers?: unknown; destination?: unknown; travel_date?: unknown }; open?: boolean }) {
  const rows = purchaseDetails(snapshot, request);
  if (!rows.length) return null;
  return <details className={styles.details} open={open}><summary>جزئیات انتخاب‌های سفر</summary><dl>{rows.map((row, index) => <div key={`${row.label}-${index}`}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl><p>این اطلاعات از انتخاب ثبت‌شدهٔ شماست؛ وضعیت صدور یا رزرو قطعی در پرونده اعلام می‌شود.</p></details>;
}
