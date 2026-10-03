import type { ReactNode } from "react";
import styles from "./guide.module.css";

const paths = {
  arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  check: <path d="m5 12 4 4L19 6" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z" />
    </>
  ),
  wallet: (
    <>
      <path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v11a2 2 0 0 0 2 2h15V8H6a1 1 0 0 1 0-2h12" />
      <path d="M20 12h-5v4h5m-3-2h.01" />
    </>
  ),
  document: <path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8m-8 4h5" />,
  plane: <path d="m22 2-7 20-4-9-9-4 20-7ZM11 13 22 2" />,
  bed: (
    <path d="M3 18v3m18-3v3M3 18h18v-5H3v5ZM5 13V5h14v8M8 9h3v4H8V9Zm5 0h3v4h-3V9Z" />
  ),
  shield: (
    <>
      <path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3Z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  list: (
    <path d="M9 6h12M9 12h12M9 18h12m-18-1 1 1 2-2M3 11l1 1 2-2M3 5l1 1 2-2" />
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6m0-10h.01" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3h.01" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type GuideIconName = keyof typeof paths;

export function GuideIcon({
  name,
  className = "",
}: {
  name: GuideIconName;
  className?: string;
}) {
  return (
    <svg
      className={`${styles.icon} ${className}`}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}
