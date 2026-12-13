"use client";

import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileSearchSheet } from "@/components/mobile-search-sheet";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { TravelDropdown } from "@/components/travel-search-fields";
export { TravelDateField as FlightDatePicker } from "@/components/travel-date-field";
import styles from "./flight-search-controls.module.css";

export function FlightSearchDialog({ title, closeLabel = `بستن ${title}`, children, onClose }: { title: string; closeLabel?: string; children: ReactNode; onClose: () => void }) {
  const phone = usePhoneLayout();
  const ref = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus({ preventScroll: true });
    return () => { dialog.close(); document.body.style.overflow = overflow; trigger?.focus({ preventScroll: true }); };
  }, [phone]);
  if (phone) return <MobileSearchSheet id={titleId} title={title} kind="passengers" close={onClose}>{children}</MobileSearchSheet>;
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onKeyDown={event => {
    // These controls live inside the search form; Enter in an input must not submit it behind the modal.
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
    if (event.key === "Tab") {
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0);
      const first = controls[0], last = controls[controls.length - 1];
      if (!controls.includes(document.activeElement as HTMLElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
  }}>
    <header className={styles.header}><h2 id={titleId} tabIndex={-1}>{title}</h2><button type="button" className={styles.close} aria-label={closeLabel} onClick={onClose}>×</button></header>
    {children}
  </dialog>;
}

export type FlightCityOption = { city: string; codes: string[] };

export function FlightCityPicker({ label, value, options, onChange }: { label: "مبدأ" | "مقصد"; value: string; options: FlightCityOption[]; onChange: (city: string) => void }) {
  return <TravelDropdown flight label={label} value={value} clearLabel={label === "مبدأ" ? "همه مبدأها" : "همه مقصدها"}
    choices={options.map(({ city, codes }) => ({ value: city, label: city, detail: codes.join(" · ") }))} onChange={onChange} />;
}
