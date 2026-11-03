"use client";

import { useState } from "react";
import { ContactIcon } from "./contact-icon";
import styles from "./contact.module.css";

export function CopyPhone({ value }: { value: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className={styles.copyControl}>
      <button className={styles.copyButton} type="button" onClick={copy} aria-label="فقط کپی شماره تماس" title="فقط کپی شماره تماس">
        <ContactIcon name={status === "copied" ? "check" : "copy"} />
        <span>فقط کپی شماره</span>
      </button>
      <span className={styles.copyStatus} role="status" aria-live="polite">
        {status === "copied" ? "شماره کپی شد." : status === "error" ? "کپی انجام نشد؛ شمارهٔ بالا را دستی کپی کنید." : ""}
      </span>
    </div>
  );
}
