"use client";
import Form from "next/form";
import { useId } from "react";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "./managed-search";
import type { VisaSearchData } from "@/lib/visa-search";
import s from "./visa-search.module.css";

export function VisaSearch({ data, initial = {}, embedded = false }: { data: VisaSearchData; initial?: Record<string,string>; embedded?: boolean }) {
  const id = useId(), management = useManagedSearch("visa");
  const query = management.cleanQuery(initial);
  return <ManagedSearchBox service="visa"><section className={`${s.panel} ${embedded ? s.embedded : ""}`} aria-label="جست‌وجوی ویزا">
    {!embedded && <SearchItem service="visa" field="heading"><h2>جست‌وجوی خدمات ویزا</h2></SearchItem>}
    <Form action="/visas" className={s.fields} data-managed-grid>
      <SearchItem service="visa" field="country"><label htmlFor={`${id}-country`}>کشور<select id={`${id}-country`} name="country" defaultValue={query.country || query.destination || ""}><option value="">همه کشورها</option>{data.countries.map(country => <option value={country.value} key={country.value}>{country.label}</option>)}</select></label></SearchItem>
      <SearchItem service="visa" field="visa_type"><label htmlFor={`${id}-type`}>نوع ویزا<select id={`${id}-type`} name="visa_type" defaultValue={query.visa_type || ""}><option value="">همه انواع ویزا</option>{data.types.map(type => <option value={type.value} key={type.value}>{type.label}</option>)}</select></label></SearchItem>
      <SearchItem service="visa" field="query"><label htmlFor={`${id}-query`}>نام خدمت<input id={`${id}-query`} name="query" defaultValue={query.query || ""} placeholder="جست‌وجوی نام ویزا" maxLength={160} /></label></SearchItem>
      <SearchItem service="visa" field="submit"><button type="submit">جست‌وجوی ویزا <span aria-hidden="true">←</span></button></SearchItem>
    </Form>
  </section></ManagedSearchBox>;
}
