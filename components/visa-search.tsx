"use client";
import Form from "next/form";
import { useId, useState } from "react";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "./managed-search";
import type { VisaSearchData } from "@/lib/visa-search";
import s from "./visa-search.module.css";
import { TravelDropdown } from "./travel-search-fields";

export function VisaSearch({ data, initial = {}, embedded = false }: { data: VisaSearchData; initial?: Record<string,string>; embedded?: boolean }) {
  const id = useId(), management = useManagedSearch("visa");
  const query = management.cleanQuery(initial);
  const [country, setCountry] = useState(query.country || query.destination || "");
  const [visaType, setVisaType] = useState(query.visa_type || "");
  return <ManagedSearchBox service="visa"><section className={`${s.panel} ${embedded ? s.embedded : ""}`} aria-label="جست‌وجوی ویزا">
    {!embedded && <SearchItem service="visa" field="heading"><h2>جست‌وجوی خدمات ویزا</h2></SearchItem>}
    <Form action="/visas" className={s.fields} data-managed-grid data-phone-fields="visa">
      <SearchItem service="visa" field="country"><div><TravelDropdown label="کشور مقصد" choices={data.countries} value={country} onChange={setCountry} clearLabel="همه کشورها" /><input type="hidden" name="country" value={country} /></div></SearchItem>
      <SearchItem service="visa" field="visa_type"><div><TravelDropdown label="نوع ویزا" choices={data.types} value={visaType} onChange={setVisaType} clearLabel="همه انواع ویزا" /><input type="hidden" name="visa_type" value={visaType} /></div></SearchItem>
      {!embedded && <SearchItem service="visa" field="query"><label className={s.floating} htmlFor={`${id}-query`}><span>نام خدمت</span><input id={`${id}-query`} name="query" defaultValue={query.query || ""} placeholder="نام خدمت" maxLength={160} /></label></SearchItem>}
      <SearchItem service="visa" field="submit"><button aria-label="جست‌وجوی ویزا" type="submit"><span className="desktop-only">جستجو</span><span className="phone-only">جست‌وجوی ویزا</span><span className="desktop-only" aria-hidden="true">←</span></button></SearchItem>
    </Form>
  </section></ManagedSearchBox>;
}
