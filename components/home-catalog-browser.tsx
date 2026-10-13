"use client";

import { useState, type ReactNode } from "react";
import styles from "./home-catalog-browser.module.css";

export type HomeCatalogItem = {
  id: string;
  scope: "international" | "domestic";
  destination: string;
};

const labels = {
  tour: {
    scope: "نوع تور", destination: "مقصد تور", plural: "تورهای", unit: "پکیج نمونه",
    results: "تورهای نمایش‌داده‌شده", status: "تور نمایش داده می‌شود",
    empty: "هنوز توری برای این محدوده اضافه نشده است.",
    note: "تورهای کاتالوگ نمونه · تصاویر نمونهٔ هتل"
  },
  hotel: {
    scope: "نوع هتل", destination: "مقصد هتل", plural: "هتل‌های", unit: "هتل نمونه",
    results: "هتل‌های نمایش‌داده‌شده", status: "هتل نمایش داده می‌شود",
    empty: "هنوز هتلی برای این محدوده اضافه نشده است.", note: null
  }
} as const;

/** Shared presentation and local filters; data and card actions come from each service. */
export function HomeCatalogBrowser<T extends HomeCatalogItem>({ kind, items, renderCard }: {
  kind: keyof typeof labels;
  items: readonly T[];
  renderCard: (item: T) => ReactNode;
}) {
  const [selection, setSelection] = useState<{ scope: HomeCatalogItem["scope"]; destination: string | null }>({ scope: "international", destination: null });
  const { scope, destination } = selection;
  const text = labels[kind];
  const resultsId = `home-${kind}-results`;
  const groupItems = items.filter((item) => item.scope === scope);
  const destinations = [...new Set(groupItems.map((item) => item.destination))];
  const visibleItems = groupItems.filter((item) => destination === null || item.destination === destination);

  return <div className={styles.browser}>
    <div className={styles.controls} role="group" aria-label={text.scope}>
      {(["international", "domestic"] as const).map((nextScope) => <button key={nextScope} type="button" aria-pressed={scope === nextScope} aria-controls={resultsId} onClick={() => setSelection({ scope: nextScope, destination: null })}>{nextScope === "international" ? "خارجی" : "داخلی"}</button>)}
    </div>
    <div className={styles.controls} role="group" aria-label={text.destination}>
      {[null, ...destinations].map((city) => <button key={city ?? "all"} type="button" aria-pressed={destination === city} aria-controls={resultsId} onClick={() => setSelection((current) => ({ ...current, destination: city }))}>{city ?? "همهٔ مقصدها"}</button>)}
    </div>
    <div className={styles.shelf}>
      <div className={styles.shelfHeader}><strong>{text.plural} {destination ?? (scope === "international" ? "خارجی" : "داخلی")}</strong><span>{visibleItems.length.toLocaleString("fa-IR")} {text.unit}</span></div>
      {text.note ? <p className={styles.sampleNote}>{text.note}</p> : null}
      <div className={visibleItems.length ? styles.cards : styles.empty} id={resultsId} role="region" aria-label={text.results} tabIndex={0}>
        {visibleItems.length ? visibleItems.map((item) => <article className={styles.card} key={item.id}>{renderCard(item)}</article>) : <p>{text.empty}</p>}
      </div>
    </div>
    <span className={styles.status} role="status">{visibleItems.length.toLocaleString("fa-IR")} {text.status}</span>
  </div>;
}
