"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { safePurchaseReturn } from "@/lib/purchase-return";
import styles from "./purchase-button.module.css";

/** Shared buy/select button; custom purchase dialogs use usePurchaseGuard. */
export function PurchaseButton({ children = "درخواست رزرو", className, href, returnTo, onEligible, sessionOnly = false, disabled = false }: {
  children?: ReactNode; className?: string; href?: string; returnTo?: string; onEligible?: () => void | Promise<void>; disabled?: boolean; sessionOnly?: boolean;
}) {
  const { run, pending } = usePurchaseGuard();
  const router = useRouter();
  return <button type="button" className={`${styles.trigger} ${className || styles.cardTrigger}`} aria-haspopup="dialog" aria-busy={pending} disabled={disabled || pending}
    onClick={() => void run(onEligible || (() => { if (href) router.push(safePurchaseReturn(href) || "/home"); }), { sessionOnly, returnTo: returnTo || href, confirm: !href && !onEligible })}>
    {pending ? <><span className={styles.spinner} aria-hidden="true" />در حال بررسی اطلاعات…</> : children}
  </button>;
}
