"use client";

import type { HotelSearchOptions } from "@/lib/home-stay-search";
import { fa, type HotelFilters, type HotelStay } from "./hotel-model";
import { HotelDestinationPicker } from "./hotel-search-controls";
import { HotelIcon, StaySearch } from "./hotel-ui";
import styles from "./hotels.module.css";

export function HotelSearchForm({ filters, options, stay, today, onDestinationChange, onApply, onScopeChange, pending = false, embedded = false, idPrefix = "hotel" }: {
  filters: Pick<HotelFilters, "scope" | "destination" | "months">; options: HotelSearchOptions;
  stay: HotelStay; today: string; onDestinationChange: (value: string) => void; onApply: (stay: HotelStay) => void;
  onScopeChange?: (scope: HotelFilters["scope"]) => void; pending?: boolean; embedded?: boolean; idPrefix?: string;
}) {
  return <section className={`${styles.searchPanel}${embedded ? ` ${styles.embeddedSearch}` : ""}`} aria-label="انتخاب مقصد و اقامت">
    {!embedded && <div className={styles.searchTop}><h2>کجا اقامت کنیم؟</h2><div className={styles.scopeSwitch} role="group" aria-label="محدوده هتل"><button type="button" aria-pressed={filters.scope === "domestic"} onClick={() => onScopeChange?.("domestic")}>هتل داخلی</button><button type="button" aria-pressed={filters.scope === "international"} onClick={() => onScopeChange?.("international")}>هتل خارجی</button></div></div>}
    <div className={styles.searchOptions}><p><HotelIcon kind="bed" />انتخاب مقصد و مدت اقامت</p><span>پیش‌پرداخت + {fa(filters.months)} قسط</span></div>
    <StaySearch stay={stay} today={today} pending={pending} onApply={onApply} idPrefix={idPrefix}
      destination={<HotelDestinationPicker key={filters.scope} value={filters.destination} regions={options.regions} cities={options.cities} international={filters.scope === "international"} onChange={onDestinationChange} />} />
  </section>;
}
