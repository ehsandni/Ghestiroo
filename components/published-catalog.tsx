import Link from "next/link";
import { recordPath } from "@/lib/readable-record-path";
import { loadVisaCatalog } from "@/lib/visa-catalog";
import { matchVisa } from "@/lib/visa-search";
import { PurchaseButton } from "@/app/account/purchase-button";
import { readPublicCatalog, type PublicCatalogKind, type PublishedField, type PublishedRecord } from "@/lib/public-catalog";
import styles from "./published-catalog.module.css";

function display(record: PublishedRecord, field: PublishedField, isVisa: boolean) {
  if (isVisa && record.price <= 0 && (field.key === "price" || field.key === "currency")) return "—";
  if (isVisa && field.key === "visa_type" && record.details.visa_type_label) return String(record.details.visa_type_label);
  const value = field.key === "title" ? record.title : field.key === "price" ? record.price : field.key === "currency" ? record.currency : record.details[field.key];
  if (field.type === "checkbox") return value ? "بله" : "خیر";
  if (value === null || value === undefined || value === "" || typeof value === "object") return "—";
  const option = field.options.find(([key]) => key === String(value));
  if (option) return option[1];
  if (typeof value === "number") return value.toLocaleString("fa-IR");
  return String(value);
}

export async function PublishedCatalog({ kind, transport = "", query = "", featured = false, country = "", visaType = "" }: { country?: string; visaType?: string; kind: PublicCatalogKind; transport?: string; query?: string; featured?: boolean }) {
  let catalog;
  try {
    if (kind === "visas") {
      const visas = await loadVisaCatalog();
      catalog = visas;
      country = visas.lookup(country)?.id || country;
    } else catalog = await readPublicCatalog(kind, "", transport);
  }
  catch { return <p className={styles.empty} role="status">اطلاعات خدمات موقتاً در دسترس نیست. کمی بعد دوباره بررسی کنید.</p>; }
  const items = catalog.items.filter((item) => (!featured || item.details.featured) && (kind !== "visas" || matchVisa(item, {country, visa_type: visaType, query})) && (kind === "visas" || !query || `${item.title} ${item.details.city || ""} ${item.details.origin || ""} ${item.details.destination_text || ""}`.includes(query)));
  if (!items.length) return <p className={styles.empty}>هنوز خدمتی برای این انتخاب منتشر نشده است.</p>;
  const isVisa = kind === "visas";
  const visible = new Set(["title", "scope", "transport", "city", "stars", "origin", "destination_text", "departure", "time", "vehicle", "class", "luggage", "price", "currency", "duration", "visa_type", "processing"]);
  const fields = catalog.fields.filter((field) => {
    if (field.key === "price" || field.key === "currency") return !isVisa || items.some(item => item.price > 0);
    return (field.custom || visible.has(field.key)) && (field.key === "title" || items.some(item => item.details[field.key] !== undefined && item.details[field.key] !== ""));
  });
  return <div className={styles.wrapper}>
    <div className={styles.tableScroll}><table className={styles.table}><caption>مقایسه مشخصات خدمات منتشرشده</caption><thead><tr>{fields.map((field) => <th key={field.key} scope="col">{field.label}</th>)}<th scope="col">درخواست</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}>
      {fields.map((field) => <td key={field.key} data-key={field.key} data-label={field.label}>
        {field.key === "title" && typeof item.details.image === "string" && item.details.image ? <img loading="lazy" decoding="async" className={styles.thumb} src={`/api/catalog/media/${item.details.image}`} alt={String(item.details.alt || "")} /> : null}
        {field.key === "title" && isVisa ? <Link href={recordPath("visas", item.id, item.title, item.details.english_name)}>{item.title}</Link> : display(item, field, isVisa)}
      </td>)}
      <td><PurchaseButton href={`/dashboard/requests?${new URLSearchParams({ catalog_id: item.id, catalog_kind: kind, title: item.title, service: isVisa ? "visa" : kind === "tours" ? "tour" : kind === "hotels" ? "hotel" : kind === "tickets" ? (transport || "flight") : "other" })}#new-request`}>درخواست خرید اقساطی</PurchaseButton></td>
    </tr>)}</tbody></table></div>
    <p className={styles.note}>شرایط نهایی اقساط و ظرفیت پس از بررسی درخواست مشخص می‌شود.</p>
  </div>;
}
