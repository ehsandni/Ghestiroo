"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { defaultContactDetails, parseContactSettings, resolveContactDetails } from "@/lib/contact-details";

const ContactContext = createContext(defaultContactDetails);
export function ContactDetailsProvider({ children }: { children: ReactNode }) {
  const [details, setDetails] = useState(defaultContactDetails);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/contact-details", { cache: "no-store", signal: controller.signal }).then(async response => {
      if (response.ok) {
        const data = await response.json();
        if (!controller.signal.aborted) setDetails(resolveContactDetails(parseContactSettings(data)));
      }
    }).catch(() => { /* Keep public defaults when the contact service is temporarily unavailable. */ });
    return () => controller.abort();
  }, []);
  return <ContactContext.Provider value={details}>{children}</ContactContext.Provider>;
}
export const useContactDetails = () => useContext(ContactContext);
