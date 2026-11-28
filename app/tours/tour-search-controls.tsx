"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TravelDropdown } from "@/components/travel-search-fields";
import { normalizePersian } from "./tour-model";
import s from "./tour-search.module.css";
import p from "./tour-search-popups.module.css";

const subscribe = () => () => {};
export function useSearchPopups() { return useSyncExternalStore(subscribe, () => true, () => false); }
export type SearchChoice = { value: string; label: string };

export function SearchModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    element.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(<dialog ref={dialog} className={p.dialog} dir="rtl" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
    }}>
    <header className={p.dialogHead}><h2 id={titleId}>{title}</h2><button type="button" className={p.close} aria-label="بستن پنجره" onClick={onClose}>×</button></header>
    {children}
  </dialog>, document.body);
}

export function SearchField({ label, value, icon = "⌄", onOpen, children }: {
  label: string; value: string; icon?: ReactNode; onOpen: () => void; children?: ReactNode;
}) {
  const id = useId();
  return <div className={s.field}>
    <span className={s.caption} id={id}>{label}</span>
    <button type="button" className={p.trigger} aria-haspopup="dialog" aria-label={`${label}: ${value}`} onClick={onOpen}>
      <span>{value}</span><span className={p.triggerIcon} aria-hidden="true">{icon}</span>
    </button>
    {children}
  </div>;
}

export function ChoicePicker({ name, label, value, onChange, options, searchable = false, freeText = false }: {
  name: string; label: string; value: string; onChange: (value: string) => void; options: SearchChoice[]; searchable?: boolean; freeText?: boolean;
}) {
  const enhanced = useSearchPopups();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const current = options.find(option => option.value === value)?.label || value || options[0]?.label || "انتخاب کنید";
  const filtered = options.filter(option => !option.value || normalizePersian(option.label).includes(normalizePersian(term)));
  function choose(next: string) { onChange(next); setOpen(false); }
  if (enhanced && (name === "origin" || name === "destination")) return <div className={s.field}>
    <input type="hidden" name={name} value={value} />
    <TravelDropdown label={label} value={value} choices={options.filter(option => option.value)} clearLabel={options[0]?.label} onChange={onChange} freeText={freeText} />
  </div>;
  if (!enhanced) return <label className={s.field}><span className={s.caption}>{label}</span>{freeText
    ? <input name={name} value={value} onChange={event => onChange(event.target.value)} maxLength={160} placeholder="شهر، کشور یا نام تور" />
    : <select name={name} aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
  </label>;
  return <SearchField label={label} value={current} onOpen={() => { setTerm(""); setOpen(true); }}>
    <input type="hidden" name={name} value={value} />
    {open && <SearchModal title={`انتخاب ${label}`} onClose={() => setOpen(false)}>
      {searchable && <label className={p.inputLabel}>جست‌وجوی {label}<input data-initial-focus value={term} maxLength={160} autoComplete="off"
        placeholder={freeText ? "نام شهر، کشور یا تور" : `نام ${label}`} onChange={event => setTerm(event.target.value)}
        onKeyDown={event => {
          if (event.key === "ArrowDown") { event.preventDefault(); list.current?.querySelector<HTMLButtonElement>("button")?.focus(); }
          if (event.key === "Enter" && freeText && term.trim()) { event.preventDefault(); choose(term.trim()); }
        }} /></label>}
      <div ref={list} className={p.choiceList} onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}>
        {filtered.map(option => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => choose(option.value)}>
          <span>{option.label}</span><span aria-hidden="true">{value === option.value ? "✓" : "←"}</span>
        </button>)}
      </div>
      {term.trim() && !filtered.some(option => option.value) && <p className={p.note} role="status">گزینه‌ای با این نام پیدا نشد.</p>}
      {freeText && term.trim() && !options.some(option => normalizePersian(option.value) === normalizePersian(term)) &&
        <button type="button" className={p.primary} onClick={() => choose(term.trim())}>جست‌وجوی «{term.trim()}»</button>}
    </SearchModal>}
  </SearchField>;
}

export function TravelersPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const enhanced = useSearchPopups();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!enhanced) return <label className={s.field}><span className={s.caption}>تعداد مسافر</span><select name="travelers" aria-label="تعداد مسافر" value={value} onChange={event => onChange(Number(event.target.value))}>
    {Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{(i + 1).toLocaleString("fa-IR")} نفر</option>)}
  </select></label>;
  return <SearchField label="تعداد مسافر" value={`${value.toLocaleString("fa-IR")} نفر`} onOpen={() => { setDraft(value); setOpen(true); }}>
    <input type="hidden" name="travelers" value={value} />
    {open && <SearchModal title="تعداد مسافران تور" onClose={() => setOpen(false)}>
      <div className={p.counterRow}><div><strong>مسافران</strong><small>تعداد هم‌سفرهای این تور</small></div><div className={p.counter}>
        <button type="button" aria-label="افزایش تعداد مسافر" disabled={draft >= 9} onClick={() => setDraft(draft + 1)}>+</button>
        <output aria-live="polite" aria-label="تعداد مسافر">{draft.toLocaleString("fa-IR")}</output>
        <button type="button" aria-label="کاهش تعداد مسافر" disabled={draft <= 1} onClick={() => setDraft(draft - 1)}>−</button>
      </div></div>
      <p className={p.note}>از ۱ تا ۹ مسافر انتخاب کنید.</p>
      <button type="button" className={p.primary} onClick={() => { onChange(draft); setOpen(false); }}>تأیید مسافران</button>
    </SearchModal>}
  </SearchField>;
}

function latinAmount(value: string) {
  return value.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[,٬\s]/g, "");
}

export function BudgetPicker({ name, label, value, currency, choices, onChange, onCurrencyChange, includeCurrencyInput = false }: {
  name: string; label: string; value: string; currency: string; choices: SearchChoice[];
  onChange: (value: string) => void; onCurrencyChange: (value: string) => void; includeCurrencyInput?: boolean;
}) {
  const enhanced = useSearchPopups();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [unit, setUnit] = useState(currency);
  const [error, setError] = useState("");
  const errorId = useId();
  const validCurrency = choices.find(choice => choice.value === currency)?.label;
  function confirm() {
    const amount = latinAmount(draft);
    if (amount && (!/^\d+$/.test(amount) || !Number.isSafeInteger(Number(amount)) || Number(amount) > 9_000_000_000_000)) {
      setError("مبلغ را با عدد صحیح و حداکثر ۹٬۰۰۰٬۰۰۰٬۰۰۰٬۰۰۰ وارد کنید."); return;
    }
    if (Number(amount) > 0 && !unit) { setError("واحد پول را انتخاب کنید."); return; }
    onChange(Number(amount) > 0 ? String(Number(amount)) : ""); onCurrencyChange(unit); setOpen(false);
  }
  if (!enhanced) return <div className={s.field}><label className={s.caption} htmlFor={`${errorId}-field`}>{label}</label>
    <div className={includeCurrencyInput ? s.money : undefined}><input id={`${errorId}-field`} name={name} inputMode="numeric" value={value} onChange={event => onChange(event.target.value)} placeholder="نامحدود" maxLength={20} />
      {includeCurrencyInput && <select name="currency" aria-label="واحد پول بودجه و مرتب‌سازی" value={currency} onChange={event => onCurrencyChange(event.target.value)}><option value="">ارز</option>{choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select>}
    </div></div>;
  const numeric = Number(latinAmount(value));
  const display = value && Number.isFinite(numeric) ? `${numeric.toLocaleString("fa-IR")} ${validCurrency || ""}` : `نامحدود${validCurrency ? ` · ${validCurrency}` : ""}`;
  return <SearchField label={label} value={display} onOpen={() => { setDraft(value); setUnit(currency || (choices.length === 1 ? choices[0].value : "")); setError(""); setOpen(true); }}>
    <input type="hidden" name={name} value={value} />
    {includeCurrencyInput && <input type="hidden" name="currency" value={currency} />}
    {open && <SearchModal title={label} onClose={() => setOpen(false)}>
      <label className={p.inputLabel}>{label}<input data-initial-focus inputMode="numeric" value={draft} maxLength={20} placeholder="بدون محدودیت"
        aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
        onChange={event => { setDraft(event.target.value); setError(""); }} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); confirm(); } }} /></label>
      <fieldset className={p.currencies}><legend>واحد پول بودجه و مرتب‌سازی</legend>{choices.map(choice => <label key={choice.value}>
        <input type="radio" name={`${name}-currency-choice`} checked={unit === choice.value} onChange={() => { setUnit(choice.value); setError(""); }} />{choice.label}
      </label>)}</fieldset>
      <p className={p.note}>بودجه برای هر نفر در واحد پول انتخاب‌شده محاسبه می‌شود.</p>
      {error && <p role="alert" id={errorId} className={p.error}>{error}</p>}
      <div className={p.actions}><button type="button" className={p.secondary} onClick={() => { setDraft(""); setError(""); }}>بدون محدودیت</button>
        <button type="button" className={p.primary} onClick={confirm}>تأیید بودجه</button></div>
    </SearchModal>}
  </SearchField>;
}
