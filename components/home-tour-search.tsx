"use client";

import { filtersFrom, type Scope } from "@/app/tours/tour-model";
import { TourSearch } from "@/app/tours/tour-search";
import type { HomeTourSearchData } from "@/lib/home-stay-search";

export function HomeTourSearch({ scope, data, onStart, onSearch, onNavigate }: {
  scope: Scope; data: HomeTourSearchData; onStart?: () => void; onSearch?: (href: string) => void; onNavigate?: (href: string) => void;
}) {
  return <>{(["domestic", "international"] as const).map(value => <div key={value} hidden={scope !== value}>
    <TourSearch embedded filters={filtersFrom({ type: value })} title={`جست‌وجوی تور ${value === "domestic" ? "داخلی" : "خارجی"}`}
      options={data.optionsByScope[value]} today={data.today} onStart={onStart} onSearch={onSearch} onNavigate={onNavigate} />
  </div>)}</>;
}
