"use client";
import Form from "next/form";
import { useId, useState } from "react";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "./managed-search";
import type { VisaSearchData } from "@/lib/visa-search";
import { usePhoneLayout } from "./use-phone-layout";
import s from "./visa-search.module.css";
import { TravelDropdown } from "./travel-search-fields";

export function VisaSearch({ data, initial = {}, embedded = false, onCountrySearch }: { data: VisaSearchData; initial?: Record<string,string>; embedded?: boolean; onCountrySearch?: (country: string) => void }) {
  const id = useId(), management = useManagedSearch("visa");
  const phone = usePhoneLayout();
  const searchOnPage = embedded && phone && onCountrySearch && !management.editing;
  const query = management.cleanQuery(initial);
  const [country, setCountry] = useState(query.country || query.destination || "");
  const [visaType, setVisaType] = useState(query.visa_type || "");
  const countryName = (value: string) => data.countries.find(choice => choice.value === value)?.label || value;
  return <ManagedSearchBox service="visa"><section className={`${s.panel} ${embedded ? s.embedded : ""}`} aria-label="جست‌وجوی ویزا">
    {!embedded && <SearchItem service="visa" field="heading"><h2>جست‌وجوی خدمات ویزا</h2></SearchItem>}
    <Form action="/visas" className={s.fields} data-managed-grid data-phone-fields="visa" onSubmit={event => {
      if (!searchOnPage) return;
      event.preventDefault();
      onCountrySearch(countryName(country));
    }}>
      <SearchItem service="visa" field="country"><div><TravelDropdown label="کشور مقصد" choices={data.countries} value={country} onChange={setCountry} clearLabel="همه کشورها" /><input type="hidden" name="country" value={country} /></div></SearchItem>
      {!searchOnPage && <SearchItem service="visa" field="visa_type"><div><TravelDropdown label="نوع ویزا" choices={data.types} value={visaType} onChange={setVisaType} clearLabel="همه انواع ویزا" /><input type="hidden" name="visa_type" value={visaType} /></div></SearchItem>}
      {!embedded && <SearchItem service="visa" field="query"><label className={s.floating} htmlFor={`${id}-query`}><span>نام خدمت</span><input id={`${id}-query`} name="query" defaultValue={query.query || ""} placeholder="نام خدمت" maxLength={160} /></label></SearchItem>}
      <SearchItem service="visa" field="submit"><button aria-label="جست‌وجوی ویزا" type="submit"><span className="desktop-only">جستجو</span><span className="phone-only">جست‌وجوی ویزا</span><span className="desktop-only" aria-hidden="true">←</span></button></SearchItem>
    </Form>
  </section></ManagedSearchBox>;
}
