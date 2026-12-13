"use client";

import { useEffect, useId, useState } from "react";
import { normalizePersian } from "./tour-model";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { TravelDropdown } from "@/components/travel-search-fields";
import styles from "./tour-location-suggestions.module.css";

export function TourLocationField({ name, label, value, options, onChange, className, captionClassName }: {
  name: string; label: string; value: string; options: string[]; onChange: (value: string) => void;
  className: string; captionClassName?: string;
}) {
  const id = useId();
  const listId = `${id}-suggestions`;
  const [focused, setFocused] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState(-1);
  const term = filtering ? normalizePersian(value) : "";
  const matches = [...new Set(options)].filter(option => option && normalizePersian(option).includes(term));
  const open = focused && matches.length > 0;

  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId, open]);

  const phone = usePhoneLayout();
  if (phone) return <>
    <input type="hidden" name={name} value={value}/>
    <TravelDropdown label={label} value={value} choices={options.map(item => ({ label: item, value: item }))} freeText onChange={onChange}/>
  </>;

  function select(option: string) {
    onChange(option);
    setFocused(false);
    setActive(-1);
  }

  return <div className={`${className} ${styles.field}`}>
    <input id={id} name={name} value={value} placeholder={label} maxLength={160} autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
      aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
      onFocus={() => { setFocused(true); setFiltering(false); }}
      onClick={() => setFocused(true)}
      onBlur={() => { setFocused(false); setActive(-1); }}
      onChange={event => { onChange(event.target.value); setFocused(true); setFiltering(true); setActive(-1); }}
      onKeyDown={event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          if (!matches.length) return;
          event.preventDefault();
          setFocused(true);
          setActive(active < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1)
            : (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
        } else if (event.key === "Enter" && open && matches[active]) {
          event.preventDefault();
          select(matches[active]);
        } else if (event.key === "Escape" && open) {
          event.preventDefault();
          setFocused(false);
          setActive(-1);
        }
      }} />
    <label className={captionClassName} htmlFor={id}>{label}</label>
    {open && <ul id={listId} className={styles.list} role="listbox" aria-label={label}>
      {matches.map((option, index) => <li key={option} id={`${listId}-${index}`} role="option" aria-selected={index === active}
        onMouseDown={event => event.preventDefault()} onClick={() => select(option)}>{option}</li>)}
    </ul>}
  </div>;
}
