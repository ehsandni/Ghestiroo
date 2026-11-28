"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthForm } from "./auth-form";
import formStyles from "./auth-form.module.css";
import styles from "./account-dialog.module.css";

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [audience, setAudience] = useState<"traveler" | "agency">("traveler");
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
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
          <AuthForm mode="login" agency onSignedIn={() => { onClose(); router.push("/agency-registration"); }} />
          <Link className={formStyles.textButton} href="/agency-registration" onNavigate={onClose}>ثبت‌نام آژانس</Link>
        </div> : <AuthForm mode="login" passenger onSignedIn={onClose} />}
      </div>
    </dialog>
  );
}
