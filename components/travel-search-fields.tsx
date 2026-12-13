"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { usePhoneLayout } from "./use-phone-layout";
import { MobileSearchSheet, advanceSearch } from "./mobile-search-sheet";
import styles from "./travel-search-fields.module.css";

export function TravelField({ label, value, onOpen, open, popupId, buttonRef, id }: {
  label: string; value: string; onOpen: () => void; open: boolean; popupId: string; buttonRef: RefObject<HTMLButtonElement | null>; id?: string;
}) {
  const phone = usePhoneLayout();
  return <div className={styles.field}>
    <span className={styles.caption} aria-hidden="true" data-filled={Boolean(value)}>{label}</span>
    <button ref={buttonRef} id={id} type="button" className={styles.trigger} data-filled={Boolean(value)}
      aria-label={value || !phone ? `${label}: ${value || "انتخاب"}` : label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popupId : undefined} onClick={onOpen}>
      <span>{value || label}</span><span aria-hidden="true">⌄</span>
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
      const width = Math.min(window.innerWidth - 24, wide ? 860 : Math.max(280, bounds.width));
      element!.style.width = `${width}px`;
      const above = spaceBelow < Math.min(wide ? 540 : 260, element!.scrollHeight) && spaceAbove > spaceBelow;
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
      if (event.key === "Tab") {
        const controls = Array.from(element!.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex="0"]')).filter(control => control.getClientRects().length);
        const index = controls.indexOf(document.activeElement as HTMLElement);
        if (controls.length && ((event.shiftKey && index <= 0) || (!event.shiftKey && index === controls.length - 1))) {
          event.preventDefault(); controls[event.shiftKey ? controls.length - 1 : 0].focus();
        }
      }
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

function VisaIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="19" height="19" aria-hidden="true">
    <rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="10" r="4"/><path d="M8 10h8m-4-4c-2 2-2 6 0 8 2-2 2-6 0-8ZM9 18h6" />
  </svg>;
}

export function FlightRouteIcon() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d="M21 3 3 10.5l7.5 3L14 21l7-18Zm0 0L10.5 13.5" />
  </svg>;
}

function Pin() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></svg>;
}

export type TravelChoice = { value: string; label: string; detail?: string; group?: string };
const normalize = (value: string) => value.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c\u064b-\u065f]/g, "").toLowerCase();

export function TravelDropdown({ label, value, choices, onChange, freeText, flight, clearLabel = "همه گزینه‌ها" }: {
  flight?: boolean;
  label: string; value: string; choices: TravelChoice[]; onChange: (value: string) => void; freeText?: boolean; clearLabel?: string;
}) {
  const id = useId(), button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false), [query, setQuery] = useState("");
  const phone = usePhoneLayout();
  const term = normalize(query);
  const selected = choices.find(choice => choice.value === value);
  const matches = choices.filter(choice => normalize(`${choice.label} ${choice.detail ?? ""}`).includes(term));
  const choose = (next: string) => { onChange(next); setOpen(false); if (phone && next) advanceSearch(button.current); };
  const groups = new Map<string, TravelChoice[]>();
  for (const choice of matches) {
    const group = choice.group ?? "";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(choice);
  }
  if (phone) return <>
    <button type="button" className={styles.phoneLocation} ref={button} aria-haspopup="dialog"
      aria-label={`${label}${value ? `: ${selected?.label || value}` : ""}`}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {setQuery(""); setOpen(true);}}>
      {flight ? <FlightRouteIcon /> : label === "نوع ویزا" ? <VisaIcon/> : <Pin />}
      <span>{value ? <><small>{label}</small><bdi>{selected?.label || value}{selected?.detail && /^[A-Z]{3}$/.test(selected.detail) ? ` (${selected.detail})` : ""}</bdi></> : label}</span>
    </button>
    {open && <MobileSearchSheet id={id} title={label} kind="location" close={() => setOpen(false)}>
      <div className={styles.phoneLookup}>
        <label htmlFor={id + "-find"}>{label === "مبدأ" || label === "مقصد" ? `نام شهر ${label} را جست‌وجو کنید.` : `${label} را جست‌وجو کنید.`}</label>
        <div>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input data-sheet-focus id={id + "-find"} type="search" autoComplete="off" maxLength={160} placeholder={`جست‌وجوی ${label}`} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (matches[0]) choose(matches[0].value);
              else if (term && freeText) choose(query.trim());
            }
          }}/>
        </div>
      </div>
      <div className={styles.phoneChoices}>
        <div>{term ? "نتایج جست‌وجو" : groups.has("") && (label === "مبدأ" || label === "مقصد") ? "شهرهای پیشنهادی" : "انتخاب " + label}
          {value && <button type="button" onClick={() => choose("")}>پاک کردن</button>}
        </div>
        {Array.from(groups, ([group, options]) => <section key={group}>
          {group && <h3>{group}</h3>}
          {options.map(option => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => choose(option.value)}>
            {flight ? <FlightRouteIcon /> : label === "نوع ویزا" ? <VisaIcon/> : <Pin/>}<bdi>{option.label}</bdi>{option.detail && <small><bdi>{option.detail}</bdi></small>}
          </button>)}
        </section>)}
        {freeText && term && !matches.some(option => normalize(option.label) === term) && <button type="button" onClick={() => choose(query.trim())}>جست‌وجوی «{query.trim()}»</button>}
        {!matches.length && (!freeText || !term) && <p role="status">{term ? "نتیجه‌ای پیدا نشد. نام دیگری را امتحان کنید." : "در حال حاضر گزینه‌ای برای این مسیر ثبت نشده است."}</p>}
      </div>
    </MobileSearchSheet>}
  </>;
  return <>
    <TravelField label={label} value={selected?.label ?? value} popupId={id} open={open} buttonRef={button} onOpen={() => { setQuery(""); setOpen(!open); }} />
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
