"use client";
import { DesktopTravelDatePicker } from "./desktop-train-controls";

import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileSearchSheet } from "@/components/mobile-search-sheet";
import type { ComponentProps } from "react";
import { TravelDropdown } from "@/components/travel-search-fields";
import { TravelDateField } from "@/components/travel-date-field";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  countKeys,
  countLabels,
  countTotal,
  fa,
  type Counts,
  type RailPolicy,
  type Station,
} from "./train-model";
import s from "./trains.module.css";

export function RailIcon({
  kind = "train",
}: {
  kind?: "train" | "pin" | "calendar" | "people" | "swap" | "search";
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "train" ? (
        <>
          <rect x="5" y="2" width="14" height="17" rx="4" />
          <path d="M5 10h14M9 5h6M8 19l-3 3m11-3 3 3M8 15h1m6 0h1" />
        </>
      ) : kind === "pin" ? (
        <>
          <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      ) : kind === "calendar" ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M7 3v4m10-4v4M3 11h18" />
        </>
      ) : kind === "people" ? (
        <>
          <circle cx="9" cy="7" r="3" />
          <path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6m2 11v-3a6 6 0 0 0-2-4" />
        </>
      ) : kind === "swap" ? (
        <path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4" />
      ) : (
        <>
          <circle cx="10" cy="10" r="6" />
          <path d="m15 15 6 6" />
        </>
      )}
    </svg>
  );
}
export function RailDialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const phone = usePhoneLayout();
  const dialog = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    if (phone) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    const element = dialog.current;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [phone]);
  if (phone) return <MobileSearchSheet id={id} title={title} kind="passengers" close={onClose}>{children}</MobileSearchSheet>;
  return (
    <dialog
      ref={dialog}
      className={`${s.dialog} ${wide ? s.wideDialog : ""}`}
      aria-labelledby={id}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const b = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            onClose();
        }
      }}
    >
      <header className={s.dialogHead}>
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className={s.iconButton}
          aria-label="بستن پنجره"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function StationPicker({ label, value, options, onChange }: { label: string; value: string; options: Station[]; onChange: (id: string) => void }) {
  return <div className={s.searchField}><TravelDropdown label={label} value={value}
    choices={options.map(option => ({ value: option.id, label: option.city, detail: [option.title, option.aliases].filter(Boolean).join(" · ") }))}
    onChange={onChange} /></div>;
}

export function TravelDatePicker(props: ComponentProps<typeof TravelDateField>) {
  const phone = usePhoneLayout();
  return phone ? <div className={s.searchField}><TravelDateField {...props} /></div> : <DesktopTravelDatePicker {...props} />;
}

export function PassengerPicker({
  value,
  onChange,
  policy,
  seatSupported,
}: {
  value: Counts;
  onChange: (v: Counts) => void;
  policy: RailPolicy | null;
  seatSupported: boolean;
}) {
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState(value);
  const limit = policy?.max_people || 20;
  function explanation(k: keyof Counts) {
    if (!policy) return "سن و تعرفه طبق قوانین قطار انتخابی بررسی می‌شود";
    if (k === "adults") return `${fa(policy.child_months / 12)} سال به بالا`;
    if (k === "children")
      return `از ${fa(policy.infant_months / 12)} تا کمتر از ${fa(policy.child_months / 12)} سال`;
    return `کمتر از ${fa(policy.infant_months / 12)} سال · ${k === "infants" ? "بدون صندلی یا تخت" : "با صندلی یا تخت مستقل"}`;
  }
  return (
    <>
      <div className={`${s.searchField} ${s.passengerField}`}>
        <span className={s.fieldLabel}>تعداد مسافر</span>
        <button
          type="button"
          className={s.fieldButton}
          aria-label={`تعداد مسافران: ${fa(countTotal(value))} نفر`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setDraft(value);
            setOpen(true);
          }}
        >
          <RailIcon kind="people" />
          <strong>{fa(countTotal(value))} مسافر</strong>
          <span className={s.fieldChevron} aria-hidden="true">⌄</span>
        </button>
      </div>
      {open && (
        <RailDialog title="هم‌سفرهای شما" onClose={() => setOpen(false)}>
          {countKeys
            .filter(
              (k) =>
                k !== "infant_seats" || seatSupported || draft.infant_seats > 0,
            )
            .map((k) => (
              <div className={s.counterRow} key={k}>
                <div>
                  <strong>{countLabels[k]}</strong>
                  <small>{explanation(k)}</small>
                </div>
                <div className={s.counter}>
                  <button
                    type="button"
                    aria-label={`افزایش ${countLabels[k]}`}
                    disabled={
                      countTotal(draft) >= limit ||
                      (k === "infant_seats" && !seatSupported) ||
                      (k === "infants" &&
                        Boolean(policy?.infants_per_companion) &&
                        draft.infants >=
                          draft.adults * policy!.infants_per_companion)
                    }
                    onClick={() => setDraft({ ...draft, [k]: draft[k] + 1 })}
                  >
                    +
                  </button>
                  <output aria-label={`تعداد ${countLabels[k]}`}>
                    {fa(draft[k])}
                  </output>
                  <button
                    type="button"
                    aria-label={`کاهش ${countLabels[k]}`}
                    disabled={
                      draft[k] === 0 ||
                      countTotal(draft) === 1 ||
                      (k === "adults" &&
                        Boolean(policy?.infants_per_companion) &&
                        draft.infants >
                          (draft.adults - 1) * policy!.infants_per_companion) ||
                      (k === "adults" &&
                        draft.adults === 1 &&
                        draft.children + draft.infants + draft.infant_seats > 0)
                    }
                    onClick={() => setDraft({ ...draft, [k]: draft[k] - 1 })}
                  >
                    −
                  </button>
                </div>
              </div>
            ))}
          <p className={s.note}>
            حداکثر {fa(limit)} نفر در هر درخواست
            {policy ? " طبق تنظیمات این سرویس" : " به دلیل سقف فعلی سامانه"}.
            همراهی کودکان و سن دقیق در تاریخ هر مسیر بررسی می‌شود.
            {policy && ` حداقل سن همراه: ${fa(policy.companion_years)} سال.`}
            {Boolean(policy?.infants_per_companion) &&
              ` هر همراه حداکثر ${fa(policy!.infants_per_companion)} نوزاد بدون جایگاه.`}
          </p>
          <button
            type="button"
            className={s.primary}
            onClick={() => {
              onChange(draft);
              setOpen(false);
            }}
          >
            تأیید مسافران
          </button>
        </RailDialog>
      )}
    </>
  );
}
