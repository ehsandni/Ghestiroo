"use client";
import { useManagedSearch } from "@/components/managed-search";
import { usePathname, useSearchParams } from "next/navigation";
import type { SetStateAction } from "react";
import { hotelQuery, initialHotelFilters, type HotelFilters, type HotelScope, type HotelSearch, type HotelStay } from "./hotel-model";

/** The URL owns filters, so restored Next.js pages keep the browser's selection. */
export function useHotelFilters(initial: HotelSearch, stay: HotelStay, scope?: HotelScope): [HotelFilters, (next: SetStateAction<HotelFilters>) => void] {
  const search = useSearchParams(), pathname = usePathname();
  const management = useManagedSearch("hotel");
  const filters = initialHotelFilters(management.cleanQuery(search ? Object.fromEntries(search.entries()) : initial));
  if (scope) filters.scope = scope;
  function setFilters(action: SetStateAction<HotelFilters>) {
    const next = typeof action === "function" ? action(filters) : action;
    const query = new URLSearchParams(hotelQuery(next, stay, search.get("room") || ""));
    if (search.get("region") && next.scope === filters.scope) query.set("region", search.get("region")!);
    if (search.get("results") === "1" && next.scope === filters.scope) query.set("results", "1");
    if (search.get("product") === "hotel") query.set("product", "hotel");
    // Next copies its router state itself; passing that state skips its URL sync.
    window.history.replaceState(null, "", management.cleanHref(`${pathname}?${query}${window.location.hash}`));
  }
  return [filters, setFilters];
}
