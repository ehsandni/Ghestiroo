"use client";

import type { AnchorHTMLAttributes } from "react";
import { trackPrimaryPhoneClick } from "@/lib/yektanet";

export function TrackedPhoneLink({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} href={href} data-yn-direct-phone="true" onClick={() => {
    trackPrimaryPhoneClick(href || "");
  }}>{children}</a>;
}
