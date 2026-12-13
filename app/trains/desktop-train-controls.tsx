"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  calendarDate,
  calendarToDate,
  monthDates,
  PERSIAN_MONTHS,
} from "@/app/account/birth-date-calendar";
import {
  countKeys,
  countLabels,
  countTotal,
  displayDate,
  fa,
  normalize,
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
  const dialog = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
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
  }, []);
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
export function StationPicker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Station[];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [term, setTerm] = useState("");
  const selected = options.find((o) => o.id === value),
    filtered = options.filter((o) =>
      normalize(o.city + o.title + o.aliases).includes(normalize(term)),
    );
  return (
    <>
      <div className={s.searchField}>
        <span className={s.fieldLabel}>{label}</span>
        <button
          type="button"
          className={s.fieldButton}
          aria-label={`${label}: ${selected ? selected.city + "، " + selected.title : "انتخاب ایستگاه"}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={selected?.title}
          onClick={() => {
            setTerm("");
            setOpen(true);
          }}
        >
          <strong>{selected?.city || "انتخاب شهر"}</strong>
          <span className={s.fieldChevron} aria-hidden="true">⌄</span>
        </button>
      </div>
      {open && (
        <RailDialog title={`انتخاب ${label}`} onClose={() => setOpen(false)}>
          <label className={s.inputLabel}>
            جست‌وجوی شهر یا ایستگاه
            <input
              autoFocus
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="نام شهر یا ایستگاه"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  e.currentTarget
                    .closest("dialog")
                    ?.querySelector<HTMLButtonElement>("[data-station]")
                    ?.focus();
                }
              }}
            />
          </label>
          <div className={s.stationList}>
            {filtered.length ? (
              filtered.map((o, i) => (
                <button
                  data-station
                  key={o.id}
                  type="button"
                  onClick={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                      e.preventDefault();
                      const buttons =
                        e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                          "button",
                        );
                      buttons?.[
                        (i +
                          (e.key === "ArrowDown" ? 1 : -1) +
                          filtered.length) %
                          filtered.length
                      ]?.focus();
                    }
                  }}
                >
                  <RailIcon kind="train" />
                  <span>
                    <strong>{o.city}</strong>
                    <small>{o.title}</small>
                  </span>
                  <span aria-hidden="true">←</span>
                </button>
              ))
            ) : (
              <p className={s.empty}>ایستگاه معتبری برای این مسیر پیدا نشد.</p>
            )}
          </div>
        </RailDialog>
      )}
    </>
  );
}
export function DesktopTravelDatePicker({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: string;
  min: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [cursor, setCursor] = useState(() =>
      calendarDate(new Date(`${value || min}T12:00:00Z`), "persian"),
    );
  function shift(delta: number) {
    const index = cursor.year * 12 + cursor.month - 1 + delta;
    setCursor({
      year: Math.floor(index / 12),
      month: (index % 12) + 1,
      day: 1,
    });
  }
  return (
    <>
      <div className={s.searchField}>
        <span className={s.fieldLabel}>{label}</span>
        <button
          type="button"
          className={s.fieldButton}
          aria-label={`${label}: ${displayDate(value)}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setCursor(
              calendarDate(new Date(`${value || min}T12:00:00Z`), "persian"),
            );
            setOpen(true);
          }}
        >
          <strong>{value ? displayDate(value) : "انتخاب تاریخ"}</strong>
          <RailIcon kind="calendar" />
        </button>
      </div>
      {open && (
        <RailDialog title={label} onClose={() => setOpen(false)}>
          <div className={s.calendarHead}>
            <button
              type="button"
              aria-label="ماه قبل"
              onClick={() => shift(-1)}
            >
              →
            </button>
            <label>
              ماه
              <select
                value={cursor.month}
                onChange={(e) =>
                  setCursor({ ...cursor, month: Number(e.target.value) })
                }
              >
                {PERSIAN_MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label>
              سال
              <input
                type="number"
                aria-label="سال شمسی"
                min="1400"
                max="1500"
                value={cursor.year}
                onChange={(e) => {
                  const year = Number(e.target.value);
                  if (year >= 1400 && year <= 1500)
                    setCursor({ ...cursor, year });
                }}
              />
            </label>
            <button type="button" aria-label="ماه بعد" onClick={() => shift(1)}>
              ←
            </button>
          </div>
          <div className={s.calendarGrid}>
            {["ش", "ی", "د", "س", "چ", "پ", "ج"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
            {monthDates(cursor.year, cursor.month, "persian").map((day) => {
              const iso = day.toISOString().slice(0, 10),
                persian = calendarDate(day, "persian");
              return (
                <button
                  type="button"
                  key={iso}
                  disabled={iso < min}
                  className={
                    persian.month !== cursor.month ? s.otherMonth : undefined
                  }
                  aria-label={displayDate(iso)}
                  aria-pressed={iso === value}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                >
                  {fa(persian.day)}
                </button>
              );
            })}
          </div>
          <label className={s.inputLabel}>
            ورود مستقیم تاریخ میلادی
            <input
              type="date"
              dir="ltr"
              min={min}
              value={value}
              onChange={(e) => {
                if (e.target.value >= min) {
                  onChange(e.target.value);
                  setOpen(false);
                }
              }}
            />
          </label>
        </RailDialog>
      )}
    </>
  );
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
