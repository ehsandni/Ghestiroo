import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PurchaseButton } from "@/app/account/purchase-button";
import { readPublicCatalog } from "@/lib/public-catalog";
import { detailMetadata } from "@/lib/seo";
import { recordId, recordPath } from "@/lib/readable-record-path";
import { visaTypeNames } from "@/lib/visa-search";
import directory from "@/components/travel-directory.module.css";
import styles from "./visa-profile.module.css";

type Props = { params: Promise<{ id: string }> };
const catalogId = /^[a-f0-9]{32}$/;
const currencyNames: Record<string, string> = { IRT: "تومان", USD: "دلار آمریکا", EUR: "یورو", TRY: "لیر ترکیه" };
const loadVisa = cache(async (segment: string) => {
  const id = recordId(segment);
  if (!id || !catalogId.test(id)) return undefined;
  const catalog = await readPublicCatalog("visas", "", "", "", id);
  return catalog.items[0];
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const visa = await loadVisa(id);
  return detailMetadata(recordPath("visas", visa?.id || recordId(id) || "", visa?.title || "", visa?.details.english_name), visa?.title || "اطلاعات ویزا",
    typeof visa?.details.body === "string" ? visa.details.body.slice(0, 160) : "مشخصات، شرایط و مدارک لازم ویزا", Boolean(visa));
}

export default async function VisaProfilePage({ params }: Props) {
  const { id } = await params;
  const visa = await loadVisa(id);
  if (!visa) notFound();

  const details = visa.details;
  const image = typeof details.image === "string" && catalogId.test(details.image) ? details.image : "";
  const gallery = Array.isArray(details.gallery) ? details.gallery.filter(
    (asset): asset is string => typeof asset === "string" && catalogId.test(asset) && asset !== image,
  ) : [];
  const documents = typeof details.documents === "string" ? details.documents.split(/\r?\n/).map(name => name.trim()).filter(Boolean) : [];
  const type = typeof details.visa_type_label === "string" && details.visa_type_label
    ? details.visa_type_label : visaTypeNames[details.visa_type as keyof typeof visaTypeNames];
  const validity = details.reference_validity_mode === "PASSPORT_EXPIRY" ? "بر اساس تاریخ انقضای گذرنامه"
    : typeof details.reference_validity_days === "number" && details.reference_validity_days > 0
      ? `${details.reference_validity_days.toLocaleString("fa-IR")} روز` : "";
  const countries = typeof details.country === "string" && catalogId.test(details.country)
    ? await readPublicCatalog("countries", "", "", "", details.country).catch(() => null) : null;
  const facts = [
    ["کشور مقصد", countries?.items[0]?.title],
    ["نوع ویزا", type],
    ["اعتبار مرجع", validity],
    ["زمان تقریبی پردازش", typeof details.processing === "string" ? details.processing : ""],
    ["کد ویزا", typeof details.code === "string" ? details.code : ""],
    ["قیمت پایه", visa.price > 0 ? `${visa.price.toLocaleString("fa-IR")} ${currencyNames[visa.currency] || visa.currency}` : ""],
  ].filter(([, value]) => value);
  const request = new URLSearchParams({ catalog_id: visa.id, catalog_kind: "visas", title: visa.title, service: "visa" });

  return <div className={directory.page}>
    <header className={directory.hero}>
      <div className={directory.container}>
        <Link className={styles.back} href="/visas">همهٔ خدمات ویزا</Link>
        <h1>{visa.title}</h1>
        {typeof details.english_name === "string" && details.english_name ? <p><bdi dir="ltr" lang="en">{details.english_name}</bdi></p> : null}
      </div>
    </header>
    <div className={`${directory.container} ${styles.content}`}>
      {image ? <img className={styles.cover} src={`/api/catalog/media/${image}?w=1600`} alt={typeof details.alt === "string" && details.alt ? details.alt : visa.title} /> : null}
      <section className={styles.card} aria-label="مشخصات ویزا">
        {facts.length ? <dl className={styles.facts}>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null}
        <PurchaseButton href={`/dashboard/requests?${request}#new-request`}>درخواست خرید اقساطی</PurchaseButton>
      </section>
      {typeof details.body === "string" && details.body ? <section className={styles.card}>
        <h2>توضیحات و شرایط ویزا</h2>
        <p className={styles.description}>{details.body}</p>
      </section> : null}
      {documents.length ? <section className={styles.card}>
        <h2>مدارک لازم</h2>
        <ul className={styles.documents}>{documents.map((document, index) => <li key={`${index}-${document}`}>{document}</li>)}</ul>
      </section> : null}
      {gallery.length ? <section className={styles.card}>
        <h2>گالری تصاویر</h2>
        <div className={styles.gallery}>{gallery.map((asset, index) => <img key={asset} src={`/api/catalog/media/${asset}?w=640`} alt={`${visa.title}، تصویر ${(index + 1).toLocaleString("fa-IR")}`} loading="lazy" decoding="async" />)}</div>
      </section> : null}
    </div>
  </div>;
}
