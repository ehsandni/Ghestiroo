"use client";

const dateLabel = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  day: "numeric", month: "long", timeZone: "UTC"
});

function compactDate(day?: string) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const date = new Date(day + "T12:00:00Z");
  return Number.isNaN(date.valueOf()) ? "" : dateLabel.format(date);
}

// The search panel stays mounted, preserving user choices when the overview is collapsed.
export function SearchOverview({ origin, destination, title, start, end, people, rooms, open, onToggle }: {
  origin?: string; destination?: string; title: string; start?: string; end?: string;
  people?: number; rooms?: number; open: boolean; onToggle: () => void;
}) {
  const name = [origin, destination].filter(Boolean).join(" به ") || title;
  const dates = [compactDate(start),compactDate(end)].filter(Boolean).join(" تا ");
  const summary = [dates, people ? `${people.toLocaleString("fa-IR")} نفر` : "", rooms ? `${rooms.toLocaleString("fa-IR")} اتاق` : ""].filter(Boolean).join(" · ");
  return <button type="button" className="phone-only search-overview" aria-expanded={open} onClick={onToggle}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" width="21" height="21" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" />
    </svg>
    <span><strong>{name}</strong>{summary && <small>{summary}</small>}</span>
    <b>{open ? "بستن" : "ویرایش"}</b>
  </button>;
}
