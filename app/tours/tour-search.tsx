"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { encodeTourRooms } from "@/lib/tour-search-rooms";
import Link from "next/link";
import { useId, useState } from "react";
import { boards, filtersFrom, tourUrl, transports, type Filters } from "./tour-model";
import { SearchButton } from "./tour-interactions";
import { ChoicePicker, TravelersPicker, type SearchChoice } from "./tour-search-controls";
import { TourLocationField } from "./tour-location-suggestions";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { TourDatePicker } from "./tour-date-picker";
import styles from "./tour-search.module.css";
import { ManagedSearchBox, SearchItem, useManagedSearch } from "@/components/managed-search";

export type TourSearchOptions = { destinations: string[]; origins: string[]; carriers: string[] };
export function TourResultsSearch({filters, options, today}: {filters: Filters; options: TourSearchOptions; today: string}) {
  const management = useManagedSearch("tour");
  const phone = usePhoneLayout();
  if (!management.enabled || !phone) return null;
  return <div className={styles.resultSearch}>
    <TourSearch embedded resultsMode filters={filters} title="جست‌وجوی تور" today={today} options={options} />
  </div>;
}
const entries = (values: Record<string, string>): SearchChoice[] => Object.entries(values).map(([value, label]) => ({ value, label }));
const all = (label: string, choices: SearchChoice[]) => [{ value: "", label }, ...choices];

export function TourSearch({ filters: sourceFilters, title, options, today, embedded = false, resultsMode = false, onStart, onSearch, onNavigate }: {
  filters: Filters; title: string; options: TourSearchOptions; today: string; embedded?: boolean; resultsMode?: boolean;
  onStart?: () => void; onSearch?: (href: string) => void; onNavigate?: (href: string) => void;
}) {
  const headingId = useId();
  const management = useManagedSearch("tour");
  const { editing } = management;
  const router = useRouter();
  const phone = usePhoneLayout();
  const filters = filtersFrom(management.cleanQuery(Object.fromEntries(new URL(tourUrl(sourceFilters), "http://search.local").searchParams)));
  const [range, setRange] = useState({ date: filters.date, until: filters.until });
  const [travelers, setTravelers] = useState(filters.travelers);
  const [fields, setFields] = useState({ destination: filters.destination, origin: filters.origin, stars: String(filters.stars || ""),
    board: filters.board, duration: filters.duration, transport: filters.transport });
  const change = (name: keyof typeof fields) => (value: string) => setFields(previous => ({ ...previous, [name]: value }));
  const choices = (values: string[], selected: string) => [...new Set([...values, selected].filter(Boolean))].map(value => ({ value, label: value }));
  const advancedCount = [filters.stars, filters.board, filters.transport, filters.duration,
    filters.available, filters.priced, filters.direct, filters.featured].filter(Boolean).length;

  return <ManagedSearchBox service="tour"><section className={`${styles.panel}${embedded ? ` ${styles.embedded}` : ""}`} aria-labelledby={embedded ? undefined : headingId} aria-label={embedded ? title : undefined}>
    {!embedded && <div className={styles.top}><SearchItem service="tour" field="heading"><h2 id={headingId}>{title}</h2></SearchItem>
      <nav className={styles.scopes} data-managed-tabs aria-label="نوع تور">{[["all", "همه تورها"], ["international", "تور خارجی"], ["domestic", "تور داخلی"]].map(([type, label]) =>
        <SearchItem service="tour" field={`scope.${type}`} key={type}><Link href={`${tourUrl(filtersFrom({ type }))}${resultsMode ? `${type === "all" ? "?" : "&"}results=1` : ""}`} aria-current={filters.type === type ? "page" : undefined}>{label}</Link></SearchItem>)}</nav>
    </div>}
    <Form action="/tours" scroll={embedded} aria-label={title} onFocus={onStart} onSubmit={event => {
      if (!onSearch && !onNavigate) return;
      if (onNavigate) event.preventDefault();
      const query = new URLSearchParams();
      new FormData(event.currentTarget).forEach((value, name) => { if (typeof value === "string") query.append(name, value); });
      const rooms = query.get("tour_rooms");
      const browse = phone && embedded && !resultsMode && !editing &&
        !fields.origin && !fields.destination && !range.date && !range.until &&
        (!rooms || rooms === encodeTourRooms([{ adults: 2, ages: [], infants: 0 }]));
      if (browse) {
        event.preventDefault();
        const allTours = "/tours?view=all";
        onSearch?.(allTours);
        if (onNavigate) onNavigate(allTours);
        else router.push(allTours);
        return;
      }
      const href = management.cleanHref(`/tours?${query}`);
      onSearch?.(href);
      onNavigate?.(href);
    }}>
      <input type="hidden" name="results" value="1" />
      <input type="hidden" name="type" value={filters.type} />
      <div className={styles.mainFields} data-managed-grid data-phone-fields="tour">
        <SearchItem service="tour" field="origin">{embedded || (phone && !editing) ? <TourLocationField className={styles.inlineLocation} name="origin" label="مبدأ" value={fields.origin} options={options.origins} onChange={change("origin")} /> : <ChoicePicker name="origin" label="مبدأ" value={fields.origin} onChange={change("origin")} options={all("همه مبدأها", choices(options.origins, fields.origin))} searchable freeText={embedded} />}</SearchItem>
        <SearchItem service="tour" field="destination">{embedded || (phone && !editing) ? <TourLocationField className={styles.inlineLocation} name="destination" label="مقصد" value={fields.destination} options={options.destinations} onChange={change("destination")} /> : <ChoicePicker name="destination" label="مقصد" value={fields.destination} onChange={change("destination")} options={all("همه مقصدها", choices(options.destinations, fields.destination))} searchable freeText />}</SearchItem>
        <SearchItem service="tour" field="dates"><TourDatePicker value={range} today={today} onChange={setRange} /></SearchItem>
        <SearchItem service="tour" field="passengers"><TravelersPicker value={travelers} resultsMode={resultsMode} onChange={setTravelers} /></SearchItem>
        <SearchItem service="tour" field="submit"><SearchButton className={styles.submit} /></SearchItem>
      </div>
      {!embedded && <SearchItem service="tour" field="advanced"><details className={styles.advanced} open={editing || advancedCount > 0}><summary><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 7h18M3 17h18" /><circle cx="9" cy="7" r="2" fill="white" /><circle cx="15" cy="17" r="2" fill="white" /></svg>فیلترهای بیشتر{advancedCount > 0 && <b>{advancedCount.toLocaleString("fa-IR")}</b>}</span><span aria-hidden="true">⌄</span></summary>
        <div className={styles.advancedFields} data-managed-grid>
          <SearchItem service="tour" field="stars"><ChoicePicker name="stars" label="درجه هتل" value={fields.stars} onChange={change("stars")} options={all("همه هتل‌ها", [5, 4, 3, 2, 1].map(n => ({ value: String(n), label: n.toLocaleString("fa-IR") + " ستاره" })))} /></SearchItem>
          <SearchItem service="tour" field="board"><ChoicePicker name="board" label="خدمات هتل" value={fields.board} onChange={change("board")} options={all("همه خدمات", entries(boards))} /></SearchItem>
          <SearchItem service="tour" field="duration"><ChoicePicker name="duration" label="مدت سفر" value={fields.duration} onChange={change("duration")} options={all("همه مدت‌ها", entries({ short: "تا ۴ روز", week: "۵ تا ۸ روز", long: "۹ روز و بیشتر" }))} /></SearchItem>
          <SearchItem service="tour" field="transport"><ChoicePicker name="transport" label="شیوه سفر" value={fields.transport} onChange={change("transport")} options={all("همه روش‌ها", entries(transports))} /></SearchItem>
        </div>
        <div className={styles.checks}>
          {[["available", "فقط دارای نوبت قابل درخواست"], ["priced", "فقط تورهای با قیمت مشخص"], ["featured", "پیشنهادهای منتخب"], ["direct", "پرواز مستقیم"]].map(([name, label]) => <SearchItem service="tour" field={name} key={name}><label><input type="checkbox" name={name} value="1" defaultChecked={Boolean(filters[name as "available" | "priced" | "featured" | "direct"])} />{label}</label></SearchItem>)}
        </div>
      </details></SearchItem>}
    </Form>
  </section></ManagedSearchBox>;
}
