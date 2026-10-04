"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { checkPurchaseEligibility } from "./actions";
import { PROFILE_FIELDS } from "./profile-model";
import styles from "./purchase-button.module.css";

type Eligibility = Awaited<ReturnType<typeof checkPurchaseEligibility>>;

export function PurchaseButton({ children = "درخواست رزرو", className }: { children?: ReactNode; className?: string }) {
  const pathname = usePathname();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const requestPending = useRef(false);
  const requestVersion = useRef(0);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Eligibility | null>(null);
  const isOpen = result !== null;
  const accountHref = `/account?returnTo=${encodeURIComponent(pathname)}`;

  useEffect(() => () => { requestVersion.current += 1; }, []);

  useEffect(() => {
    if (!isOpen || !dialogRef.current) return;

    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  async function checkEligibility() {
    if (requestPending.current) return;
    requestPending.current = true;
    const version = ++requestVersion.current;
    setPending(true);

    try {
      // Re-read the saved profile and current session on every attempt.
      const eligibility = await checkPurchaseEligibility();
      if (version === requestVersion.current) setResult(eligibility);
    } catch {
      if (version === requestVersion.current) {
        setResult({ status: "error", message: "ارتباط برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید." });
      }
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  }

  function closeDialog() {
    requestVersion.current += 1;
    dialogRef.current?.close();
    setResult(null);
  }

  const isReady = result?.status === "ready";
  const isGuest = result?.status === "unauthenticated";
  const isError = result?.status === "error";
  const missingFields = result?.status === "incomplete"
    ? PROFILE_FIELDS.filter(({ key }) => result.missing.includes(key))
    : isGuest ? PROFILE_FIELDS : [];
  const title = isReady ? "آمادهٔ قدم بعدی هستید" : isError ? "بررسی اطلاعات انجام نشد" : "یک قدم تا ادامهٔ رزرو";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${className || styles.cardTrigger}`}
        aria-haspopup="dialog"
        aria-busy={pending}
        disabled={pending}
        onClick={checkEligibility}
      >
        {pending ? <><span className={styles.spinner} aria-hidden="true" />در حال بررسی اطلاعات…</> : children}
      </button>
      {result ? createPortal(
        <dialog
          ref={dialogRef}
          className={styles.dialog}
          dir="rtl"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onClose={() => {
            requestVersion.current += 1;
            setResult(null);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div className={styles.panel}>
            <button type="button" className={styles.close} onClick={closeDialog} aria-label="بستن پیام" autoFocus>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
            <div className={`${styles.symbol} ${isReady ? styles.readySymbol : ""}`} aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                {isReady ? <><circle cx="16" cy="16" r="11" /><path d="m10 16 4 4 8-8" /></> : isError ? <><circle cx="16" cy="16" r="11" /><path d="M16 9v8m0 5h.01" /></> : <><rect x="6" y="4" width="20" height="24" rx="4" /><circle cx="16" cy="12" r="3" /><path d="M11 22c0-5 10-5 10 0M12 26h8" /></>}
              </svg>
            </div>
            <span className={styles.eyebrow}>{isReady ? "پروفایل تکمیل است" : isError ? "لطفاً دوباره تلاش کنید" : "تکمیل اطلاعات مسافر"}</span>
            <h2 id={titleId} className={styles.title}>{title}</h2>
            <p id={descriptionId} className={styles.description} aria-live="polite">
              {isReady
                ? "اطلاعات موردنیاز شما ثبت شده است. برای پیگیری رزرو به مشاور سفر متصل می‌شوید؛ قیمت نهایی و ظرفیت پس از بررسی تأیید می‌شود."
                : isError
                  ? result.message
                  : isGuest
                    ? "برای ادامهٔ خرید یا رزرو، ابتدا وارد حساب شوید و اطلاعات زیر را در پروفایل تکمیل کنید. سپس به همین صفحه برگردید و دوباره اقدام کنید."
                    : "اطلاعات زیر هنوز کامل نیست. برای خرید یا رزرو، ابتدا پروفایل را تکمیل کنید؛ سپس به همین صفحه برگردید و دوباره اقدام کنید."}
            </p>
            {missingFields.length > 0 ? <div className={styles.requirements}>
              <span className={styles.requirementsTitle}>{isGuest ? "اطلاعات موردنیاز برای ادامه" : "نیاز به تکمیل یا اصلاح"}</span>
              <ul className={styles.fieldList}>
                {missingFields.map(({ key, label }) => <li key={key}><span aria-hidden="true">+</span>{label}</li>)}
              </ul>
            </div> : null}
            <div className={styles.actions}>
              {isReady
                ? <Link className={styles.primary} href="/contact" onClick={closeDialog}>ادامهٔ درخواست رزرو <span aria-hidden="true">←</span></Link>
                : isError
                  ? <button type="button" className={styles.primary} onClick={checkEligibility} disabled={pending} aria-busy={pending}>{pending ? "در حال بررسی…" : "تلاش دوباره"}</button>
                  : <Link className={styles.primary} href={accountHref} onClick={closeDialog}>{isGuest ? "ورود و تکمیل پروفایل" : "تکمیل پروفایل"}<span aria-hidden="true">←</span></Link>}
              <button type="button" className={styles.secondary} onClick={closeDialog}>ادامهٔ مشاهده</button>
            </div>
            {isGuest ? <p className={styles.loginHint}>پروفایل‌تان را قبلاً تکمیل کرده‌اید؟ <Link href="/login" onClick={closeDialog}>ورود به حساب</Link></p> : null}
            <p className={styles.note}>{isReady ? "در این مرحله رزرو یا پرداختی ثبت نمی‌شود." : "مشاهدهٔ سفرها و قیمت‌ها همیشه آزاد است."}</p>
          </div>
        </dialog>, document.body
      ) : null}
    </>
  );
}
