"use client";

import Link from "next/link";
import { AccountDialog } from "./account-dialog";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { readPurchaseEligibility } from "@/lib/purchase-eligibility-client";
import { PROFILE_FIELDS, type PurchaseEligibilityResult } from "@/app/account/profile-model";
import { purchaseAccountHref, safePurchaseReturn } from "@/lib/purchase-return";
import styles from "@/app/account/purchase-button.module.css";

type Options = { returnTo?: string; confirm?: boolean; sessionOnly?: boolean };
type Action = () => void | Promise<void>;
type Guard = { pending: boolean; run: (action: Action, options?: Options) => Promise<boolean>; show: (result: PurchaseEligibilityResult, returnTo?: string) => void };
const Context = createContext<Guard | null>(null);
const connectionError: PurchaseEligibilityResult = { status: "error", message: "ارتباط با سرویس بررسی حساب کامل نشد. دوباره تلاش کنید." };
const operationError: PurchaseEligibilityResult = { status: "error", message: "ادامهٔ عملیات خرید انجام نشد. لطفاً دوباره تلاش کنید." };
const currentTravelUrl = () => safePurchaseReturn(window.location.pathname + window.location.search + window.location.hash) || "/home";

export function PurchaseGuardProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  const [pending, setPending] = useState(false);
  const [login, setLogin] = useState<{ returnTo: string; pathname: string; resume: () => void } | null>(null);
  const [message, setMessage] = useState<{ result: PurchaseEligibilityResult; returnTo: string; pathname: string; phase: "account" | "purchase" } | null>(null);
  const inFlight = useRef(false), version = useRef(0), retry = useRef<(() => void) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null), previousFocus = useRef<HTMLElement | null>(null);
  const titleId = useId(), descriptionId = useId();
  const router = useRouter();
  const show = useCallback((result: PurchaseEligibilityResult, returnTo?: string, phase: "account" | "purchase" = "account") => {
    retry.current = null;
    if (result.status === "unauthenticated") {
      setMessage(null);
      setLogin({ returnTo: safePurchaseReturn(returnTo) || currentTravelUrl(), pathname: window.location.pathname, resume: () => router.refresh() });
      return;
    }
    if (!dialogRef.current?.open) previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMessage({ result, returnTo: safePurchaseReturn(returnTo) || currentTravelUrl(), pathname: window.location.pathname, phase });
  }, [router]);
  const close = useCallback(() => { version.current++; setMessage(null); }, []);
  useEffect(() => {
    if (previousPath.current !== pathname) { version.current++; previousPath.current = pathname; }
    setMessage(current => current?.pathname === pathname ? current : null);
    setLogin(current => current?.pathname === pathname ? current : null);
  }, [pathname]);
  useEffect(() => () => { version.current++; }, []);

  const run = useCallback(async (action: Action, options: Options = {}): Promise<boolean> => {
    if (inFlight.current) return false;
    // Disabling the trigger while checking can blur it; capture focus before that happens.
    const focusOrigin = dialogRef.current?.open ? previousFocus.current : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inFlight.current = true; setPending(true);
    const attempt = ++version.current, startedAt = window.location.href;
    const returnTo = safePurchaseReturn(options.returnTo) || currentTravelUrl();
    let phase: "account" | "purchase" = "account";
    try {
      // Recheck the saved profile and session on every attempt, including after a change in another tab.
      const result = await readPurchaseEligibility(options.sessionOnly);
      if (attempt !== version.current || startedAt !== window.location.href) return false;
      if (result.status === "unauthenticated") {
        setMessage(null);
        setLogin({ returnTo, pathname: window.location.pathname, resume: () => { void run(action, options); } });
        return false;
      }
      if (result.status !== "ready" || options.confirm) { show(result, returnTo); previousFocus.current = focusOrigin; retry.current = () => { void run(action, options); }; return false; }
      setMessage(null); phase = "purchase"; await action(); return true;
    } catch {
      if (attempt === version.current && startedAt === window.location.href) { show(phase === "account" ? connectionError : operationError, returnTo, phase); previousFocus.current = focusOrigin; retry.current = () => { void run(action, options); }; }
      return false;
    } finally { inFlight.current = false; setPending(false); }
  }, [show, router]);

  const open = message !== null;
  useEffect(() => {
    if (!open || !dialogRef.current) return;
    const dialog = dialogRef.current, overflow = document.body.style.overflow;
    dialog.showModal(); document.body.style.overflow = "hidden";
    return () => {
      dialog.close(); document.body.style.overflow = overflow;
      if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true });
    };
  }, [open]);

  const result = message?.result, ready = result?.status === "ready", guest = result?.status === "unauthenticated", error = result?.status === "error";
  const missing = result?.status === "incomplete" ? PROFILE_FIELDS.filter(field => result.missing.includes(field.key)) : [];
  const accountHref = purchaseAccountHref(message?.returnTo), loginHref = `/login?next=${encodeURIComponent(accountHref)}`;
  const title = ready ? "آمادهٔ قدم بعدی هستید" : guest ? "برای ادامه وارد حساب شوید" : error ? message?.phase === "purchase" ? "ادامهٔ خرید انجام نشد" : "بررسی اطلاعات انجام نشد" : "اطلاعات حساب را تکمیل کنید";
  return <Context.Provider value={{ pending, run, show }}>
    {children}
    {login && createPortal(<AccountDialog returnTo={login.returnTo} onClose={() => setLogin(null)} onSignedIn={login.resume} />, document.body)}
    {message ? createPortal(<dialog ref={dialogRef} className={styles.dialog} dir="rtl" aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.panel}>
        <button type="button" className={styles.close} onClick={close} aria-label="بستن پیام" autoFocus><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        <div className={`${styles.symbol} ${ready ? styles.readySymbol : ""}`} aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {ready ? <><circle cx="16" cy="16" r="11" /><path d="m10 16 4 4 8-8" /></> : guest ? <><rect x="7" y="14" width="18" height="14" rx="3" /><path d="M11 14V9a5 5 0 0 1 10 0v5m-5 6v3" /></> : <><rect x="6" y="4" width="20" height="24" rx="4" /><circle cx="16" cy="12" r="3" /><path d="M11 22c0-5 10-5 10 0" /></>}
        </svg></div>
        <span className={styles.eyebrow}>{ready ? "پروفایل تکمیل است" : guest ? "ورود به حساب کاربری" : error ? "لطفاً دوباره تلاش کنید" : "تکمیل اطلاعات حساب"}</span>
        <h2 id={titleId} className={styles.title}>{title}</h2>
        <p id={descriptionId} className={styles.description}>{ready ? "اطلاعات موردنیاز شما ثبت شده است. برای پیگیری رزرو به مشاور سفر متصل می‌شوید؛ قیمت نهایی و ظرفیت پس از بررسی تأیید می‌شود."
          : guest ? "برای خرید یا انتخاب خدمات سفر، ابتدا وارد حساب کاربری شوید و اطلاعات حساب خود را تکمیل کنید. سپس می‌توانید انتخابتان را ادامه دهید."
          : result?.status === "error" ? result.message : missing.length ? "برای ادامهٔ خرید یا انتخاب مسافران، اطلاعات زیر را در پروفایل حساب خود تکمیل کنید." : "برای ادامهٔ خرید یا انتخاب مسافران، اطلاعات پروفایل حساب خود را تکمیل و ذخیره کنید."}</p>
        {missing.length > 0 && <div className={styles.requirements}><span className={styles.requirementsTitle}>نیاز به تکمیل یا اصلاح</span><ul className={styles.fieldList}>{missing.map(field => <li key={field.key}><span aria-hidden="true">+</span>{field.label}</li>)}</ul></div>}
        <div className={styles.actions}>
          {ready ? <Link className={styles.primary} href="/contact" onClick={close}>ادامهٔ درخواست رزرو ←</Link>
            : error ? <button type="button" className={styles.primary} disabled={pending} aria-busy={pending} onClick={() => {
              if (retry.current) retry.current(); else void run(() => router.refresh(), { returnTo: message.returnTo });
            }}>{pending ? "در حال بررسی…" : "تلاش دوباره"}</button>
              : <Link className={styles.primary} href={guest ? loginHref : accountHref} onClick={close}>{guest ? "ورود به حساب" : "تکمیل پروفایل"} ←</Link>}
          <button type="button" className={styles.secondary} onClick={close}>ادامهٔ مشاهده</button>
        </div>
        {guest && <p className={styles.loginHint}>حساب ندارید؟ <Link href={`/register?next=${encodeURIComponent(accountHref)}`} onClick={close}>ساخت حساب</Link></p>}
        <p className={styles.note}>{ready ? "در این مرحله رزرو یا پرداختی ثبت نمی‌شود." : "مشاهدهٔ سفرها و قیمت‌ها همیشه آزاد است."}</p>
      </div>
    </dialog>, document.body) : null}
  </Context.Provider>;
}

export function usePurchaseGuard(): Guard {
  const guard = useContext(Context);
  if (!guard) throw new Error("Purchase actions must be inside PurchaseGuardProvider");
  return guard;
}

/** Direct links to passenger pages must not reveal an unguarded form. */
export function PurchaseAccess({ eligibility, returnTo, sessionOnly = false, back }: { eligibility: PurchaseEligibilityResult; returnTo: string; sessionOnly?: boolean; back?: string }) {
  const { show, run, pending } = usePurchaseGuard();
  const router = useRouter();
  useEffect(() => { show(eligibility, returnTo); }, [show, eligibility, returnTo]);
  return <section className="container page-section" dir="rtl"><h1>ادامهٔ انتخاب سفر</h1><p>{sessionOnly ? "برای ادامه وارد حساب کاربری شوید." : "برای ورود به این مرحله، حساب کاربری و اطلاعات پروفایل شما باید تکمیل باشد."}</p>
    <button type="button" className="primary-button" disabled={pending} onClick={() => void run(() => router.refresh(), { returnTo, sessionOnly })}>{pending ? "در حال بررسی…" : "بررسی حساب و ادامه"}</button>
    <p><Link href={safePurchaseReturn(back) || (safePurchaseReturn(returnTo)?.startsWith("/trains") ? "/trains" : "/flights")}>بازگشت به مشاهدهٔ سفرها</Link></p>
  </section>;
}
