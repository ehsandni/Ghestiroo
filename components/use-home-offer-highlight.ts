"use client";

import { useEffect } from "react";

/** Focus only a real offer already present in the current result set. */
export function useHomeOfferHighlight(service: "train" | "bus", offerId: string) {
  useEffect(() => {
    if (!offerId) return;
    const frame = requestAnimationFrame(() => {
      const card = document.getElementById(`${service}-offer-${offerId}`);
      if (!card) return;
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [service, offerId]);
}
