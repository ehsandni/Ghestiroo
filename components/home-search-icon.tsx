import type { ReactNode } from "react";

export type SearchIconName = "tour" | "smart" | "flight" | "train" | "bus" | "hotel" | "hotel-building" | "visa" | "international" | "domestic";

const paths: Record<SearchIconName, ReactNode> = {
  tour: <><rect x="5" y="6" width="14" height="15" rx="3" /><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M9 10v7m6-7v7M8 21v1m8-1v1" /></>,
  smart: <><path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z" /><path d="m20 2 .5 1.5L22 4l-1.5.5L20 6l-.5-1.5L18 4l1.5-.5L20 2Z" /></>,
  flight: <path d="M12 2a2 2 0 0 1 2 2v5l7 4v3l-7-2v4l2 2v2l-4-1-4 1v-2l2-2v-4l-7 2v-3l7-4V4a2 2 0 0 1 2-2Z" />,
  train: <><rect x="5" y="3" width="14" height="15" rx="4" /><path d="M5 10h14M12 3v7M8 18l-2 3m10-3 2 3M9 21h6" /><circle cx="9" cy="14" r=".7" /><circle cx="15" cy="14" r=".7" /></>,
  bus: <><rect x="4" y="3" width="16" height="16" rx="3" /><path d="M4 11h16M8 6h8M7 19v2m10-2v2M2 7v4m20-4v4" /><circle cx="8" cy="15" r=".7" /><circle cx="16" cy="15" r=".7" /></>,
  "hotel-building": <><rect x="4" y="2" width="16" height="3" rx="1" /><path d="M4 5v17m16-17v17M3 5h18M3 11h18M3 16h18M2 22h20" /><path d="M7 9V8a1 1 0 0 1 2 0v1H7Zm4 0V8a1 1 0 0 1 2 0v1h-2Zm4 0V8a1 1 0 0 1 2 0v1h-2ZM7 14v-1a1 1 0 0 1 2 0v1H7Zm4 0v-1a1 1 0 0 1 2 0v1h-2Zm4 0v-1a1 1 0 0 1 2 0v1h-2M7 20v-1m10 1v-1" /><rect x="9" y="17" width="6" height="2" rx="1" /><path d="M10 19v3m4-3v3" /></>,
  hotel: <><path d="M3 20V5m18 15v-8H3m0 5h18M6 12V8h5v4m3 0V8h4a3 3 0 0 1 3 3v1" /></>,
  visa: <><rect x="5" y="2" width="14" height="20" rx="2" /><circle cx="12" cy="10" r="4" /><path d="M8 10h8m-4-4a8 8 0 0 0 0 8 8 8 0 0 0 0-8M9 18h6" /></>,
  international: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a17 17 0 0 0 0 18 17 17 0 0 0 0-18" /></>,
  domestic: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></>
};

export function HomeSearchIcon({ name, className }: { name: SearchIconName; className?: string }) {
  return <svg aria-hidden="true" className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
