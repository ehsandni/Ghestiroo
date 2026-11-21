"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./flights.module.css";

export function FlightDialog({ title, eyebrow, wide = false, children, onClose }: { title: string; eyebrow: string; wide?: boolean; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = "hidden";
    heading.current?.focus({ preventScroll: true });
    return () => { element?.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className={`${styles.dialog} ${wide ? styles.detailDialog : ""}`} aria-labelledby={titleId} onCancel={event => {
    event.preventDefault();
    onClose();
  }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
  }}>
    <header className={styles.dialogHeading}><div><span className={styles.eyebrow}>{eyebrow}</span><h2 id={titleId} ref={heading} tabIndex={-1}>{title}</h2></div><button className={styles.close} type="button" aria-label={`بستن ${eyebrow}`} onClick={onClose}>×</button></header>
    {children}
  </dialog>;
}
