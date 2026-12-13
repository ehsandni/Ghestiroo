"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import s from "./mobile-search-sheet.module.css";

type SheetProps = {
  id: string;
  title: string;
  kind: "location" | "calendar" | "passengers" | "rooms" | "filters" | "hotel";
  close: () => void;
  children: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
};

export function MobileSearchSheet({ id, title, kind, close, children, subtitle, actions }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    const viewport = window.visualViewport;
    const fit = () => {
      if (!viewport) return;
      el.style.setProperty("--sheet-height", viewport.height + "px");
      el.style.bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + "px";
    };
    fit();
    el.showModal();
    el.querySelector<HTMLInputElement>("[data-sheet-focus]")?.focus({ preventScroll: true });
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      el.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(<dialog className={s.sheet} data-kind={kind} ref={ref} id={id} dir="rtl"
    onKeyDown={event=>{
      if(event.key!=="Tab")return;
      const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')).filter(control=>control.getClientRects().length);
      const index=controls.indexOf(document.activeElement as HTMLElement);
      if(controls.length && ((event.shiftKey && index<=0)||(!event.shiftKey && index===controls.length-1))){event.preventDefault();controls[event.shiftKey?controls.length-1:0].focus();}
    }}
    aria-labelledby={id + "-heading"} onCancel={event => {event.preventDefault(); close();}}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) close();
    }}>
    <header className={s.top}>
      <div><h2 id={id + "-heading"}>{title}</h2>{subtitle}</div>
      <button type="button" className={s.close} aria-label={`بستن ${title}`} onClick={close}>
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <div className={s.body}>{children}</div>
    {actions && <footer className={s.actions}>{actions}</footer>}
  </dialog>, document.body);
}

// Follow only fields that are enabled for this service by the search editor.
export function advanceSearch(button: HTMLButtonElement | null) {
  const grid = button?.closest("[data-managed-grid]");
  if (!button || !grid || !window.matchMedia("(max-width: 639px)").matches) return;
  requestAnimationFrame(() => {
    if (!grid.isConnected || document.querySelector("dialog:modal")) return;
    const controls = Array.from(grid.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"],button[type="submit"]'))
      .filter(el => !el.disabled && el.getClientRects().length && !el.closest("dialog"));
    const index = controls.indexOf(button);
    if (index < 0) return;
    const next = controls[index+1];
    if (!next) return;
    next.focus({ preventScroll: true });
    if (next.type !== "submit") next.click();
  });
}
