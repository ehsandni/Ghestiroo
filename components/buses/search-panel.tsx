"use client";
import type { ComponentProps } from "react";
import { BusSearchForm } from "./search-form";
import { ManagedSearchBox, SearchItem } from "@/components/managed-search";
import flight from "@/app/flights/flights.module.css";
import search from "./search.module.css";

export function BusSearchPanel(props: ComponentProps<typeof BusSearchForm>) {
  return <ManagedSearchBox service="bus"><section className={`${flight.searchPanel} ${search.panel}`} aria-label="جست‌وجوی اتوبوس">
    <div className={flight.searchTop}><SearchItem service="bus" field="heading"><h2>جست‌وجوی بلیط اتوبوس</h2></SearchItem></div><BusSearchForm {...props} />
  </section></ManagedSearchBox>;
}
