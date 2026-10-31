import "server-only";
import { cache } from "react";
import { defaultContactDetails, parseContactSettings, resolveContactDetails } from "./contact-details";

export const loadContactDetails = cache(async () => {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return defaultContactDetails;
  try {
    const response = await fetch(new URL("/internal/contact-details", origin), { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) return defaultContactDetails;
    return resolveContactDetails(parseContactSettings(await response.json()));
  } catch { return defaultContactDetails; }
});
