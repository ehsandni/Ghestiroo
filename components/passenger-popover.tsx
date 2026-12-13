"use client";

import { usePhoneLayout } from "@/components/use-phone-layout";
import { advanceSearch, MobileSearchSheet } from "@/components/mobile-search-sheet";
import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./passenger-popover.module.css";

const fa = (value: number) => value.toLocaleString("fa-IR");

type Trigger = { id: string; open: boolean; toggle: (event: MouseEvent<HTMLButtonElement>) => void };

export function PassengerPopover<T>({ value, onChange, trigger, children, title = "هم‌سفرهای شما", closeLabel = "بستن انتخاب مسافران", confirmLabel = "تأیید مسافران", canConfirm, fixedPanel = false, roomControls }: {
  fixedPanel?: boolean;
  roomControls?: { subtitle: (draft: T) => string; add: (draft: T) => T | null };
  canConfirm?: (draft: T) => boolean;
  value: T;
  onChange: (value: T) => void;
  trigger: (props: Trigger) => ReactNode;
  children: (draft: T, setDraft: (value: T) => void) => ReactNode;
  title?: string;
  closeLabel?: string;
  confirmLabel?: string;
}) {
  const phone = usePhoneLayout();
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  function close() {
    setOpen(false);
    anchor.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const button = anchor.current;
    const popup = panel.current;
    if (!open || !button || !popup) return;

    const position = () => {
      if (fixedPanel) {
        popup.style.width = "min(380px, calc(100vw - 32px))";
        popup.style.left = `${Math.max(16,(window.innerWidth-popup.offsetWidth)/2)}px`;
        popup.style.top = `${Math.min(100, Math.max(16, window.innerHeight * .1))}px`;
        popup.style.maxHeight = `${window.innerHeight - Math.min(100, Math.max(16, window.innerHeight * .1)) - 16}px`;
        return;
      }
      const field = button.getBoundingClientRect();
      if (!button.getClientRects().length || field.bottom <= 0 || field.top >= window.innerHeight) {
        setOpen(false);
        return;
      }
      const gutter = 8;
      const below = window.innerHeight - field.bottom - 2 * gutter;
      const above = field.top - 2 * gutter;
      const height = popup.scrollHeight + popup.offsetHeight - popup.clientHeight;
      const placeAbove = below < height && above > below;
      const maxHeight = Math.max(0, placeAbove ? above : below);
      const left = Math.min(window.innerWidth - popup.offsetWidth - gutter, field.right - popup.offsetWidth);
      popup.style.left = `${Math.max(gutter, left)}px`;
      popup.style.maxHeight = `${maxHeight}px`;
      popup.style.top = `${placeAbove ? field.top - gutter - popup.offsetHeight : field.bottom + gutter}px`;
    };

    const dismiss = (event: globalThis.MouseEvent) => {
      if (!(event.target instanceof Node) || popup.contains(event.target) || button.contains(event.target)) return;
      setOpen(false);
      if (popup.contains(document.activeElement) || document.activeElement === document.body) button.focus({ preventScroll: true });
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.activeElement !== button && document.activeElement !== document.body && !popup.contains(document.activeElement)) return;
      event.preventDefault();
      setOpen(false);
      button.focus({ preventScroll: true });
    };

    position();
    closeButton.current?.focus({ preventScroll: true });
    const resizeObserver = new ResizeObserver(position);
    resizeObserver.observe(button);
    resizeObserver.observe(popup);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    document.addEventListener("click", dismiss);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      document.removeEventListener("click", dismiss);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open, phone]);

  return <>
    {trigger({ id, open, toggle: event => {
      anchor.current = event.currentTarget;
      setDraft(value);
      setOpen(!open);
    } })}
    {open && phone && <MobileSearchSheet id={id} title={title} kind={roomControls ? "rooms" : "passengers"}
      subtitle={roomControls && <small aria-live="polite">{roomControls.subtitle(draft)}</small>} close={close} actions={<>
      <button type="button" disabled={canConfirm ? !canConfirm(draft) : false} onClick={() => { onChange(draft); close(); advanceSearch(anchor.current); }}>{roomControls ? "تأیید انتخاب‌ها" : confirmLabel}</button>
      {roomControls && <button type="button" disabled={!roomControls.add(draft)} onClick={event => {
        const next = roomControls.add(draft);
        if (!next) return;
        const panel = event.currentTarget.closest("dialog");
        setDraft(next);
        requestAnimationFrame(() => {
          const room = panel?.querySelector<HTMLElement>("section:last-of-type");
          room?.querySelector("h3")?.focus({preventScroll:true});
          room?.scrollIntoView({block:"start"});
        });
      }}><span aria-hidden="true">＋ </span>افزودن اتاق</button>}
    </>}>
      {children(draft,setDraft)}
    </MobileSearchSheet>}
    {open && !phone && createPortal(
      <dialog onKeyDown={event=>{
        if(event.key!=="Tab")return;
        const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled])')).filter(control=>control.getClientRects().length);
        const index=controls.indexOf(document.activeElement as HTMLElement);
        if(controls.length && ((event.shiftKey && index<=0)||(!event.shiftKey && index===controls.length-1))){event.preventDefault();controls[event.shiftKey?controls.length-1:0].focus();}
      }} id={id} ref={panel} open dir="rtl" aria-labelledby={`${id}-title`} className={styles.popover} onBlur={event => {
        if (event.relatedTarget && event.relatedTarget !== anchor.current && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
        <header className={styles.header}>
          <h2 id={`${id}-title`}>{title}</h2>
          <button ref={closeButton} type="button" className={styles.close} aria-label={closeLabel} onClick={close}>×</button>
        </header>
        {children(draft, setDraft)}
        <button type="button" className={styles.confirm} disabled={canConfirm ? !canConfirm(draft) : false} onClick={() => { onChange(draft); close(); }}>{confirmLabel}</button>
      </dialog>,
      document.body,
    )}
  </>;
}

export function PassengerCountRow({ label, age, count, canIncrease, canDecrease, onStep, increaseLabel = `افزایش تعداد ${label}`, decreaseLabel = `کاهش تعداد ${label}` }: {
  label: string;
  age: string;
  count: number;
  canIncrease: boolean;
  canDecrease: boolean;
  onStep: (step: number) => void;
  increaseLabel?: string;
  decreaseLabel?: string;
}) {
  return <div className={styles.row}>
    <div><strong>{label}</strong><small>{age}</small></div>
    <div className={styles.stepper} role="group" aria-label={`تعداد ${label}`}>
      <button type="button" aria-label={increaseLabel} disabled={!canIncrease} onClick={() => onStep(1)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M10 4v12" /></svg>
      </button>
      <output aria-live="polite" aria-label={`تعداد ${label}`}>{fa(count)}</output>
      <button type="button" aria-label={decreaseLabel} disabled={!canDecrease} onClick={() => onStep(-1)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg>
      </button>
    </div>
  </div>;
}

export function PassengerAgeRows<T extends Record<K, number>, K extends keyof T>({ value, groups, onChange, canChange, shortLabels = false }: {
  value: T;
  groups: readonly { key: K; label: string; age: string }[];
  onChange: (value: T) => void;
  canChange: (key: K, step: number) => boolean;
  shortLabels?: boolean;
}) {
  return groups.map(({ key, label, age }) => <PassengerCountRow
    key={String(key)} label={label} age={age} count={value[key]}
    canIncrease={canChange(key, 1)} canDecrease={canChange(key, -1)} onStep={step => onChange({ ...value, [key]: value[key] + step })}
    increaseLabel={shortLabels ? `افزایش ${label}` : undefined} decreaseLabel={shortLabels ? `کاهش ${label}` : undefined}
  />);
}

export function PassengerSummary({ total, label = "مسافر", detail, children }: { total: number; label?: string; detail?: string; children?: ReactNode }) {
  return <>
    {children && <div className={styles.rules}>{children}</div>}
    <div className={styles.summary} aria-live="polite"><strong>{fa(total)} {label}</strong>{detail && <span>{detail}</span>}</div>
  </>;
}
