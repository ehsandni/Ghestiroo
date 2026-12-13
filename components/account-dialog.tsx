"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthForm } from "./auth-form";
import formStyles from "./auth-form.module.css";
import styles from "./account-dialog.module.css";

export function AccountDialog({ onClose, onSignedIn, returnTo = null }: { onClose: () => void; onSignedIn?: () => void; returnTo?: string | null }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const active = useRef(true);
  const [audience, setAudience] = useState<"traveler" | "agency">("traveler");
  useEffect(() => {
    active.current = true;
    const dialog = dialogRef.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    dialog?.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus({ preventScroll: true });
    return () => { active.current = false; dialog?.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="account-dialog-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }} dir="rtl">
      <div className={styles.heading}>
        <h2 id="account-dialog-title">ورود یا ثبت‌نام</h2>
        <button type="button" onClick={onClose} aria-label="بستن پنجره ورود">×</button>
      </div>
      <div className={formStyles.methodTabs} role="group" aria-label="نوع حساب">
        <button type="button" className={audience === "traveler" ? formStyles.active : undefined} aria-pressed={audience === "traveler"} onClick={() => setAudience("traveler")}>ورود / ثبت‌نام مسافر</button>
        <button type="button" className={audience === "agency" ? formStyles.active : undefined} aria-pressed={audience === "agency"} onClick={() => setAudience("agency")}>ورود آژانس</button>
      </div>
      <div className={styles.content}>
        {audience === "agency" ? <div className={formStyles.form}>
          <AuthForm mode="login" returnTo="/agency-registration" agency onSignedIn={() => { onClose(); router.push("/agency-registration"); }} />
          <Link className={formStyles.textButton} href="/agency-registration" onNavigate={onClose}>ثبت‌نام آژانس</Link>
        </div> : <AuthForm mode="login" returnTo={returnTo} passenger onSignedIn={() => { if (!active.current) return; onClose(); onSignedIn?.(); }} />}
      </div>
    </dialog>
  );
}
