"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { hotelQuery, initialHotelFilters, type HotelScope, type HotelStay } from "@/app/hotels/hotel-model";
import { HotelSearchForm } from "@/app/hotels/hotel-search-form";
import { useManagedSearch } from "./managed-search";
import { allHotelSearchOptions, hotelDestinationScope, type HomeHotelSearchData } from "@/lib/home-stay-search";

function ScopedHotelSearch({ scope, data, onStart, onSearch, onNavigate }: {
  scope: HotelScope; data: HomeHotelSearchData; onStart?: () => void; onSearch?: (href: string) => void; onNavigate?: (href: string) => void;
}) {
  const router = useRouter();
  const management = useManagedSearch("hotel");
  const [filters, setFilters] = useState(() => initialHotelFilters({ scope }));
  const options = allHotelSearchOptions(data.optionsByScope, scope);
  const [pending, startTransition] = useTransition();
  function search(stay: HotelStay) {
    const mobile = window.matchMedia("(max-width: 639px)").matches;
    const browse = mobile && !filters.destination && !stay.checkin && !stay.checkout &&
      stay.rooms === data.stay.rooms && stay.guests === data.stay.guests && !stay.roomGuests;
    const query = browse ? "view=all" : hotelQuery(filters, stay);
    const href = management.cleanHref(`/hotels?${query}${mobile ? "&results=1" : ""}#hotel-results`);
    onSearch?.(href);
    startTransition(() => onNavigate ? onNavigate(href) : router.push(href));
  }
  return <div onFocus={onStart}>
    <HotelSearchForm embedded filters={filters} options={options} stay={data.stay} today={data.today}
      onDestinationChange={destination => setFilters(current => ({ ...current, destination, scope: hotelDestinationScope(options, destination) ?? current.scope }))} onApply={search} pending={pending} idPrefix={`home-hotel-${scope}`} />
    {data.unavailable && <p role="status">فهرست مقصدهای هتل فعلاً در دسترس نیست؛ می‌توانی با تاریخ و تعداد مهمانان ادامه بدهی.</p>}
  </div>;
}

export function HomeHotelSearch({ scope, data, onStart, onSearch, onNavigate }: {
  scope: HotelScope; data: HomeHotelSearchData; onStart?: () => void; onSearch?: (href: string) => void; onNavigate?: (href: string) => void;
}) {
  return <>{(["domestic", "international"] as const).map(value => <div key={value} hidden={scope !== value}>
    <ScopedHotelSearch scope={value} data={data} onStart={onStart} onSearch={onSearch} onNavigate={onNavigate} />
  </div>)}</>;
}
