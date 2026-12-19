"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { initialFilters, type BusCatalog, type BusScope, type Filters } from "@/app/buses/model";
import { BusSearchForm } from "@/components/buses/search-form";
import s from "@/components/buses/buses.module.css";
import { useManagedSearch } from "./managed-search";

export function HomeBusSearch({ scope, catalog, today, unavailable = false, onNavigate }: {
  scope: BusScope;
  catalog: BusCatalog;
  today: string;
  unavailable?: boolean;
  onNavigate?: (href: string) => void;
}) {
  const router = useRouter();
  const management = useManagedSearch("bus");
  const [filters, setFilters] = useState<Filters>(() => initialFilters({ scope }));
  const [error, setError] = useState("");
  return <>
    <BusSearchForm catalog={catalog} filters={filters} today={today} error={error}
      onChange={next => setFilters({ ...next, outbound: "" })}
      onError={setError}
      onSubmit={next => { const href = management.cleanHref(`/buses?${new URLSearchParams(Object.entries(next).filter(([, value]) => !!value))}${(window.matchMedia("(max-width: 639px)").matches ? "&results=1" : "")}`); if (onNavigate) onNavigate(href); else router.push(href); }}/>
    {unavailable && <p className={s.note} role="status">فهرست مسیرهای اتوبوس فعلاً در دسترس نیست. کمی بعد دوباره تلاش کنید.</p>}
  </>;
}
