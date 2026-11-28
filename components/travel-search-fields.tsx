"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import styles from "./travel-search-fields.module.css";

export function TravelField({ label, value, onOpen, open, popupId, buttonRef, id, placeholder = label }: {
  label: string; value: string; onOpen: () => void; open: boolean; popupId: string; buttonRef: RefObject<HTMLButtonElement | null>; id?: string; placeholder?: string;
}) {
  return <div className={styles.field}>
    <span className={styles.caption} aria-hidden="true" data-filled={Boolean(value)}>{label}</span>
    <button ref={buttonRef} id={id} type="button" className={styles.trigger} data-filled={Boolean(value)}
      aria-label={`${label}: ${value || placeholder}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popupId : undefined} onClick={onOpen}>
      <span>{value || placeholder}</span><span aria-hidden="true">⌄</span>
    </button>
  </div>;
}

export function TravelPopover({ id, label, anchor, onClose, wide = false, children }: {
  id: string; label: string; anchor: RefObject<HTMLButtonElement | null>; onClose: () => void; wide?: boolean; children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const button = anchor.current, element = panel.current;
    if (!button || !element) return;
    function position() {
      const bounds = button!.getBoundingClientRect();
      if (!bounds.width || bounds.bottom < 0 || bounds.top > window.innerHeight) { close.current(); return; }
      const spaceBelow = window.innerHeight - bounds.bottom - 12;
      const spaceAbove = bounds.top - 12;
      const above = spaceBelow < Math.min(wide ? 420 : 260, element!.scrollHeight) && spaceAbove > spaceBelow;
      const width = Math.min(window.innerWidth - 24, wide ? 650 : Math.max(280, bounds.width));
      element!.style.width = `${width}px`;
      element!.style.left = `${Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12))}px`;
      element!.style.maxHeight = `${Math.max(80, above ? spaceAbove : spaceBelow)}px`;
      element!.style.top = above ? "auto" : `${bounds.bottom + 6}px`;
      element!.style.bottom = above ? `${window.innerHeight - bounds.top + 6}px` : "auto";
    }
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !element!.contains(event.target) && !button!.contains(event.target)) close.current();
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); close.current(); }
    }
    position();
    (element.querySelector<HTMLElement>("[data-picker-focus]") ?? element).focus({ preventScroll: true });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", keyboard);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", keyboard);
      if (element.contains(document.activeElement) || document.activeElement === document.body) button.focus({ preventScroll: true });
    };
  }, [anchor, wide]);
  return createPortal(<div ref={panel} id={id} role="dialog" aria-label={label} tabIndex={-1} dir="rtl" className={styles.popover}>
    {children}
  </div>, document.body);
}

export type TravelChoice = { value: string; label: string; detail?: string; group?: string };
const normalize = (value: string) => value.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c\u064b-\u065f]/g, "").toLowerCase();

export function TravelDropdown({ label, value, choices, onChange, freeText, clearLabel = "همه گزینه‌ها" }: {
  label: string; value: string; choices: TravelChoice[]; onChange: (value: string) => void; freeText?: boolean; clearLabel?: string;
}) {
  const id = useId(), button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false), [query, setQuery] = useState("");
  const term = normalize(query);
  const selected = choices.find(choice => choice.value === value);
  const matches = choices.filter(choice => normalize(`${choice.label} ${choice.detail ?? ""}`).includes(term));
  const choose = (next: string) => { onChange(next); setOpen(false); };
  const groups = new Map<string, TravelChoice[]>();
  for (const choice of matches) {
    const group = choice.group ?? "";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(choice);
  }
  return <>
    <TravelField label={label} value={selected?.label ?? value} placeholder={clearLabel} popupId={id} open={open} buttonRef={button} onOpen={() => { setQuery(""); setOpen(!open); }} />
    {open && <TravelPopover id={id} label={`انتخاب ${label}`} anchor={button} onClose={() => setOpen(false)}>
      <input data-picker-focus className={styles.searchInput} aria-label={`جست‌وجوی ${label}`} placeholder={`جست‌وجوی ${label}`} autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
        if (event.key === "Enter") {
          event.preventDefault();
          if (freeText && query.trim()) choose(query.trim());
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          event.currentTarget.parentElement?.querySelector<HTMLButtonElement>("[data-choice]")?.focus();
        }
      }} />
      <div className={styles.choices} onKeyDown={event => {
        if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-choice]"));
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}>
        {!term && <button data-choice type="button" aria-pressed={!value} onClick={() => choose("")}>{clearLabel}</button>}
        {Array.from(groups, ([group, options]) => <div key={group}>
          {group && <p className={styles.groupLabel}>{group}</p>}
          {options.map(option => <button data-choice type="button" key={option.value} aria-pressed={value === option.value} onClick={() => choose(option.value)}>
            <span>{option.label}</span>{option.detail && <small>{option.detail}</small>}
          </button>)}
        </div>)}
        {freeText && term && !matches.some(option => normalize(option.label) === term) && <button data-choice type="button" onClick={() => choose(query.trim())}>جست‌وجوی «{query.trim()}»</button>}
      </div>
      {!matches.length && !freeText && <p className={styles.groupLabel} role="status">گزینه‌ای پیدا نشد.</p>}
    </TravelPopover>}
  </>;
}
