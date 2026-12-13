"use client";
import type { ComponentProps } from "react";
import { BusSearchForm } from "./search-form";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";
import { cleanBusValues } from "@/lib/search-box-filters";
import type { BusScope } from "@/app/buses/model";
import flight from "@/app/flights/flights.module.css";
import search from "./search.module.css";

export function BusSearchPanel({ onScopeChange, ...props }: ComponentProps<typeof BusSearchForm> & { onScopeChange: (scope: BusScope) => void }) {
  const filters = cleanBusValues(useManagedSearch("bus"), props.filters);
  return <ManagedSearchBox service="bus"><section className={`${flight.searchPanel} ${search.panel}`} aria-label="جست‌وجوی اتوبوس">
    <div className={flight.searchTop}><SearchItem service="bus" field="heading"><h2>جست‌وجوی بلیط اتوبوس</h2></SearchItem><div className={flight.scopeSwitch} data-managed-tabs role="group" aria-label="محدودهٔ سفر اتوبوس">
      <SearchItem service="bus" field="scope.domestic"><button type="button" aria-pressed={filters.scope === "domestic"} onClick={() => onScopeChange("domestic")}>اتوبوس داخلی</button></SearchItem>
      <SearchItem service="bus" field="scope.international"><button type="button" aria-pressed={filters.scope === "international"} onClick={() => onScopeChange("international")}>اتوبوس خارجی</button></SearchItem>
    </div></div><BusSearchForm {...props} />
  </section></ManagedSearchBox>;
}
