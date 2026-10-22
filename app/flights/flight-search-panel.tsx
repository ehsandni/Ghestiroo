"use client";
import type { ComponentProps } from "react";
import { FlightSearchForm } from "./flight-search-form";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";
import { cleanFlightValues } from "@/lib/search-box-filters";
import styles from "./flights.module.css";

export function FlightSearchPanel({ onScopeChange, ...props }: ComponentProps<typeof FlightSearchForm> & { onScopeChange: (scope: "domestic" | "international") => void }) {
  const value = cleanFlightValues(useManagedSearch("flight"), props.value);
  return <ManagedSearchBox service="flight"><section className={styles.searchPanel} role="region" aria-label="مشاهده پروازها">
    <div className={styles.searchTop}><SearchItem service="flight" field="heading"><h2>مشاهده پروازها</h2></SearchItem><div className={styles.scopeSwitch} data-managed-tabs role="group" aria-label="محدوده پرواز">
      <SearchItem service="flight" field="scope.domestic"><button type="button" aria-pressed={value.scope === "domestic"} onClick={() => onScopeChange("domestic")}>پرواز داخلی</button></SearchItem>
      <SearchItem service="flight" field="scope.international"><button type="button" aria-pressed={value.scope === "international"} onClick={() => onScopeChange("international")}>پرواز خارجی</button></SearchItem>
    </div></div><FlightSearchForm {...props} />
  </section></ManagedSearchBox>;
}
