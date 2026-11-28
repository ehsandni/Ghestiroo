"use client";

import type { HotelSearchOptions } from "@/lib/home-stay-search";
import { fa, type HotelFilters, type HotelStay } from "./hotel-model";
import { HotelDestinationPicker } from "./hotel-search-controls";
import { HotelIcon, StaySearch } from "./hotel-ui";
import styles from "./hotels.module.css";
import { searchScope } from "@/lib/search-box-filters";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";

export function HotelSearchForm({ filters: sourceFilters, options, stay, today, onDestinationChange, onApply, onScopeChange, pending = false, embedded = false, idPrefix = "hotel" }: {
  filters: Pick<HotelFilters, "scope" | "destination" | "months">; options: HotelSearchOptions;
  stay: HotelStay; today: string; onDestinationChange: (value: string) => void; onApply: (stay: HotelStay) => void;
  onScopeChange?: (scope: HotelFilters["scope"]) => void; pending?: boolean; embedded?: boolean; idPrefix?: string;
}) {
  const management = useManagedSearch("hotel");
  const filters = { ...sourceFilters, scope: searchScope(management, "hotel", sourceFilters.scope, ["domestic", "international"]), destination: management.isShown("destination") ? sourceFilters.destination : "" };
  return <ManagedSearchBox service="hotel"><section className={`${styles.searchPanel}${embedded ? ` ${styles.embeddedSearch}` : ""}`} aria-label="انتخاب مقصد و اقامت">
    {!embedded && <div className={styles.searchTop}><SearchItem service="hotel" field="heading"><h2>کجا اقامت کنیم؟</h2></SearchItem><div className={styles.scopeSwitch} data-managed-tabs role="group" aria-label="محدوده هتل"><SearchItem service="hotel" field="scope.domestic"><button type="button" aria-pressed={filters.scope === "domestic"} onClick={() => onScopeChange?.("domestic")}>هتل داخلی</button></SearchItem><SearchItem service="hotel" field="scope.international"><button type="button" aria-pressed={filters.scope === "international"} onClick={() => onScopeChange?.("international")}>هتل خارجی</button></SearchItem></div></div>}
    <SearchItem service="hotel" field="payment_note"><div className={styles.searchOptions}><p><HotelIcon kind="bed" />انتخاب مقصد و مدت اقامت</p><span>پیش‌پرداخت + {fa(filters.months)} قسط</span></div></SearchItem>
    <StaySearch stay={stay} today={today} pending={pending} onApply={onApply} idPrefix={idPrefix}
      destination={<HotelDestinationPicker key={filters.scope} value={filters.destination} regions={options.regions} cities={options.cities} international={filters.scope === "international"} onChange={onDestinationChange} />} />
  </section></ManagedSearchBox>;
}
