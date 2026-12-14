"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./name-editor.module.css";

export function NameEditor({ user, disabled }: { user: { id: string; name: string; firstName?: string; lastName?: string }; disabled: boolean }) {
  const router = useRouter();
  const words = user.name.trim().split(/\s+/);
  const [firstName, setFirst] = useState(user.name ? user.firstName || words[0] : "");
  const [lastName, setLast] = useState(user.name ? user.lastName || words.slice(1).join(" ") : "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/name", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedUserId: user.id, firstName, lastName }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setFirst(result.firstName);
      setLast(result.lastName);
      window.dispatchEvent(new Event("ghestiroo:auth-change"));
      router.refresh();
      setMessage("نام و نام خانوادگی ذخیره شد.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ذخیره انجام نشد.");
    } finally {
      setBusy(false);
    }
  }
  return <form className={styles.form} onSubmit={save}>
    <label>نام<input autoComplete="given-name" required minLength={2} maxLength={40} value={firstName} onChange={e => { setFirst(e.target.value); setMessage(""); }} disabled={disabled || busy} /></label>
    <label>نام خانوادگی<input autoComplete="family-name" required minLength={2} maxLength={40} value={lastName} onChange={e => { setLast(e.target.value); setMessage(""); }} disabled={disabled || busy} /></label>
    <button aria-busy={busy} disabled={disabled || busy}>{busy ? "در حال ذخیره…" : "ذخیره نام"}</button>
    {message && <span role="status">{message}</span>}
  </form>;
}
