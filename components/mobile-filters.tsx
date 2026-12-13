"use client";

import { useId, useRef, type ReactNode } from "react";
import { usePhoneLayout } from "./use-phone-layout";
import s from "./mobile-filters.module.css";

// Keep the form mounted. External sort buttons can submit it even with the sheet closed.
export function MobileFilters({ children, title, count, live = false, onReset }: {
  children: ReactNode;
  title: string;
  count?: number;
  live?: boolean;
  onReset?: () => void;
}) {
  const phone = usePhoneLayout();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  // Reserve the trigger height during hydration so a full sidebar doesn't flash above the results.
  if (!phone) return <><div className={s.pending} aria-hidden="true" data-mobile-filter>{title}</div>{children}</>;
  function close() { dialog.current?.close(); }
  return <div className={s.root} data-mobile-filter>
    <button className={s.trigger} type="button" aria-controls={id} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" width="19" height="19" aria-hidden="true"><path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></svg>
      {title}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" width="18" height="18" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
    </button>
    <dialog ref={dialog} className={s.sheet} id={id} aria-labelledby={id+"-title"}
      onClick={event => {
        if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) close();
        if (event.target instanceof Element && event.target.closest("a[href]")) close();
      }} onSubmit={close}>
      <header><h2 id={id+"-title"}>{title}</h2><button aria-label="بستن فیلترها" type="button" onClick={close}>×</button></header>
      <div className={s.content}>{children}</div>
      {live && <footer>
        <button type="button" onClick={close}>{count === undefined ? "نمایش نتایج" : `نمایش ${count.toLocaleString("fa-IR")} نتیجه`}</button>
        {onReset && <button type="button" onClick={onReset}>حذف فیلترها</button>}
      </footer>}
    </dialog>
  </div>;
}
