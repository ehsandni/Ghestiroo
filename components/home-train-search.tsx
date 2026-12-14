"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TrainSearchForm } from "@/app/trains/train-search";
import { filtersFrom, queryFor, type Catalog, type Filters } from "@/app/trains/train-model";
import s from "@/app/trains/trains.module.css";
import { useManagedSearch } from "./managed-search";

type TravelScope = "domestic" | "international";

export function HomeTrainSearch({ scope, catalog, unavailable = false, onNavigate }: {
  scope: TravelScope;
  catalog: Catalog;
  unavailable?: boolean;
  onNavigate?: (href: string) => void;
}) {
  const router = useRouter();
  const management = useManagedSearch("train");
  const [drafts, setDrafts] = useState<Record<TravelScope, Filters>>(() => ({
    domestic: filtersFrom({}, catalog.default_months),
    international: filtersFrom({}, catalog.default_months),
  }));
  const [errors, setErrors] = useState<Record<TravelScope, string>>({ domestic: "", international: "" });
  const international = scope === "international";
  function setError(message: string) {
    setErrors((previous) => ({ ...previous, [scope]: message }));
  }

  return (
    <>
      <TrainSearchForm
        key={scope}
        catalog={international ? { ...catalog, offers: [], car_transport: false } : catalog}
        filters={drafts[scope]}
        onChange={(patch) => {
          setDrafts((previous) => ({ ...previous, [scope]: { ...previous[scope], ...patch, outbound: "" } }));
          setError("");
        }}
        onError={setError}
        onSubmit={(filters) => { const href = management.cleanHref(`/trains?${queryFor(filters)}${(window.matchMedia("(max-width: 639px)").matches ? "&results=1" : "")}`); if (onNavigate) onNavigate(href); else router.push(href); }}
        disabled={international}
      />
      {international ? (
        <p className={s.notice} role="status">در حال حاضر جست‌وجوی قطار فقط برای مسیرهای داخلی فعال است.</p>
      ) : unavailable ? (
        <p className={s.notice} role="status">فهرست مسیرهای قطار فعلاً در دسترس نیست؛ می‌توانی جست‌وجو را در صفحهٔ قطار ادامه بدهی.</p>
      ) : null}
      {errors[scope] && <p className={s.error} role="alert">{errors[scope]}</p>}
    </>
  );
}
