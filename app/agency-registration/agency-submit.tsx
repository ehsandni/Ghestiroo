"use client";

import { useFormStatus } from "react-dom";

export function AgencySubmit({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-busy={pending}>
    {pending ? "در حال ثبت اطلاعات…" : "ثبت اطلاعات آژانس"}
  </button>;
}
