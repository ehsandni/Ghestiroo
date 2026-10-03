import type { ReactNode } from "react";

const paths = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
  bag: <><path d="M5 7h14l2 13H3L5 7Z" /><path d="M8 8V6a4 4 0 0 1 8 0v2" /></>,
  wallet: <><path d="M20 8V5a2 2 0 0 0-2-2L5 6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h15V8H5" /><path d="M20 12h-5v5h5M16 14.5h.01" /></>,
  ticket: <><path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7Z" /><path d="M15 5v2m0 4v2m0 4v2M7 9h4m-4 6h4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18m-14 4h3m4 0h3m-10 3h3" /></>,
  receipt: <><path d="m5 3 3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3Z" /><path d="M9 9h6m-6 4h6m-6 4h3" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  logout: <><path d="M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8M14 12H3m4-4-4 4 4 4" /></>,
  arrow: <path d="M20 12H4m6-6-6 6 6 6" />,
  chevron: <path d="m14 7-5 5 5 5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  pin: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  headphones: <><path d="M4 13v-2a8 8 0 0 1 16 0v2M20 17v2a2 2 0 0 1-2 2h-5" /><rect x="2" y="11" width="5" height="7" rx="2" /><rect x="17" y="11" width="5" height="7" rx="2" /></>,
  luggage: <><rect x="5" y="6" width="14" height="14" rx="3" /><path d="M9 6V3h6v3M9 10v6m6-6v6M8 20v2m8-2v2" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m16 8-2 6-6 2 2-6 6-2Z" /></>,
  plane: <path d="m22 2-7 20-4-9L2 9l20-7ZM11 13 22 2" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10v.01" /></>
} satisfies Record<string, ReactNode>;

export type DashboardIconName = keyof typeof paths;

export function DashboardIcon({ name, className }: { name: DashboardIconName; className?: string }) {
  return <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}
