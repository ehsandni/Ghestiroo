"use client";

import { useRef, useState } from "react";
import { DashboardIcon } from "./dashboard-icon";
import styles from "./dashboard.module.css";

export function LogoutButton() {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function logout() {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error("Logout failed");
      window.dispatchEvent(new Event("ghestiroo:auth-change"));
      // Older page branches still serve the home page at /.
      const homeResponse = await fetch("/home", {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(5000)
      }).catch(() => null);
      // A full navigation clears the in-memory router cache of this private page.
      window.location.replace(homeResponse?.status === 404 ? "/" : "/home");
    } catch {
      setError("خروج انجام نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.");
      inFlight.current = false;
      setIsPending(false);
    }
  }

  return (
    <>
      <button className={styles.logoutButton} type="button" onClick={logout} disabled={isPending} aria-busy={isPending} aria-describedby={error ? "dashboard-logout-error" : undefined}>
        <DashboardIcon name="logout" /><span>{isPending ? "در حال خروج…" : "خروج از حساب"}</span>
      </button>
      {error && <p id="dashboard-logout-error" className={styles.logoutError} role="alert">{error}</p>}
    </>
  );
}
