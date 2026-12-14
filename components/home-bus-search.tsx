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
  const [drafts, setDrafts] = useState<Record<BusScope, Filters>>(() => ({
    domestic: initialFilters({ scope: "domestic" }),
    international: initialFilters({ scope: "international" }),
  }));
  const [errors, setErrors] = useState<Record<BusScope, string>>({ domestic: "", international: "" });
  const filters = drafts[scope];
  return <>
    <BusSearchForm catalog={catalog} filters={filters} today={today} error={errors[scope]}
      onChange={next => setDrafts(current => ({ ...current, [scope]: { ...next, scope, outbound: "" } }))}
      onError={message => setErrors(current => ({ ...current, [scope]: message }))}
      onSubmit={next => { const href = management.cleanHref(`/buses?${new URLSearchParams(Object.entries(next).filter(([, value]) => !!value))}${(window.matchMedia("(max-width: 639px)").matches ? "&results=1" : "")}`); if (onNavigate) onNavigate(href); else router.push(href); }}/>
    {unavailable && <p className={s.note} role="status">فهرست مسیرهای اتوبوس فعلاً در دسترس نیست. کمی بعد دوباره تلاش کنید.</p>}
  </>;
}
