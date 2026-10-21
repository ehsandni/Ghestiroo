"use client";

import Form from "next/form";
import Link from "next/link";
import { useId, useState } from "react";
import { boards, filtersFrom, tourUrl, transports, type Filters } from "./tour-model";
import { SearchButton } from "./tour-interactions";
import { ChoicePicker, TravelersPicker, type SearchChoice } from "./tour-search-controls";
import { TourDatePicker } from "./tour-date-picker";
import styles from "./tour-search.module.css";

export type TourSearchOptions = { destinations: string[]; origins: string[]; carriers: string[] };
const entries = (values: Record<string, string>): SearchChoice[] => Object.entries(values).map(([value, label]) => ({ value, label }));
const all = (label: string, choices: SearchChoice[]) => [{ value: "", label }, ...choices];

export function TourSearch({ filters, title, options, today, embedded = false, resultsMode = false, onStart, onSearch, onNavigate }: {
  filters: Filters; title: string; options: TourSearchOptions; today: string; embedded?: boolean; resultsMode?: boolean;
  onStart?: () => void; onSearch?: (href: string) => void; onNavigate?: (href: string) => void;
}) {
  const headingId = useId();
  const [range, setRange] = useState({ date: filters.date, until: filters.until });
  const [travelers, setTravelers] = useState(filters.travelers);
  const [fields, setFields] = useState({ destination: filters.destination, origin: filters.origin, stars: String(filters.stars || ""),
    board: filters.board, duration: filters.duration, transport: filters.transport });
  const change = (name: keyof typeof fields) => (value: string) => setFields(previous => ({ ...previous, [name]: value }));
  const choices = (values: string[], selected: string) => [...new Set([...values, selected].filter(Boolean))].map(value => ({ value, label: value }));
  const advancedCount = [filters.stars, filters.board, filters.transport, filters.duration,
    filters.available, filters.priced, filters.direct, filters.featured].filter(Boolean).length;

  return <section className={`${styles.panel}${embedded ? ` ${styles.embedded}` : ""}`} aria-labelledby={embedded ? undefined : headingId} aria-label={embedded ? title : undefined}>
    {!embedded && <div className={styles.top}><h2 id={headingId}>{title}</h2>
      <nav className={styles.scopes} aria-label="نوع تور">{[["all", "همه تورها"], ["international", "تور خارجی"], ["domestic", "تور داخلی"]].map(([type, label]) =>
        <Link key={type} href={`${tourUrl(filtersFrom({ type }))}${resultsMode ? `${type === "all" ? "?" : "&"}results=1` : ""}`} aria-current={filters.type === type ? "page" : undefined}>{label}</Link>)}</nav>
    </div>}
    <Form action="/tours" scroll={embedded} aria-label={title} onFocus={onStart} onSubmit={event => {
      if (!onSearch && !onNavigate) return;
      if (onNavigate) event.preventDefault();
      const query = new URLSearchParams();
      new FormData(event.currentTarget).forEach((value, name) => { if (typeof value === "string") query.append(name, value); });
      onSearch?.(`/tours?${query}`);
      onNavigate?.(`/tours?${query}`);
    }}>
      <input type="hidden" name="results" value="1" />
      <input type="hidden" name="type" value={filters.type} />
      <div className={styles.mainFields}>
        <ChoicePicker name="origin" label="مبدأ" value={fields.origin} onChange={change("origin")} options={all("همه مبدأها", choices(options.origins, fields.origin))} searchable />
        <ChoicePicker name="destination" label="مقصد" value={fields.destination} onChange={change("destination")} options={all("همه مقصدها", choices(options.destinations, fields.destination))} searchable freeText />
        <TourDatePicker value={range} today={today} onChange={setRange} />
        <TravelersPicker value={travelers} onChange={setTravelers} />
        <SearchButton className={styles.submit} />
      </div>
      <details className={styles.advanced} open={advancedCount > 0}><summary><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 7h18M3 17h18" /><circle cx="9" cy="7" r="2" fill="white" /><circle cx="15" cy="17" r="2" fill="white" /></svg>فیلترهای بیشتر{advancedCount > 0 && <b>{advancedCount.toLocaleString("fa-IR")}</b>}</span><span aria-hidden="true">⌄</span></summary>
        <div className={styles.advancedFields}>
          <ChoicePicker name="stars" label="درجه هتل" value={fields.stars} onChange={change("stars")} options={all("همه هتل‌ها", [5, 4, 3, 2, 1].map(n => ({ value: String(n), label: n.toLocaleString("fa-IR") + " ستاره" })))} />
          <ChoicePicker name="board" label="خدمات هتل" value={fields.board} onChange={change("board")} options={all("همه خدمات", entries(boards))} />
          <ChoicePicker name="duration" label="مدت سفر" value={fields.duration} onChange={change("duration")} options={all("همه مدت‌ها", entries({ short: "تا ۴ روز", week: "۵ تا ۸ روز", long: "۹ روز و بیشتر" }))} />
          <ChoicePicker name="transport" label="شیوه سفر" value={fields.transport} onChange={change("transport")} options={all("همه روش‌ها", entries(transports))} />
        </div>
        <div className={styles.checks}>
          {[["available", "فقط دارای نوبت قابل درخواست"], ["priced", "فقط تورهای با قیمت مشخص"], ["featured", "پیشنهادهای منتخب"], ["direct", "پرواز مستقیم"]].map(([name, label]) => <label key={name}><input type="checkbox" name={name} value="1" defaultChecked={Boolean(filters[name as "available" | "priced" | "featured" | "direct"])} />{label}</label>)}
        </div>
      </details>
    </Form>
  </section>;
}
