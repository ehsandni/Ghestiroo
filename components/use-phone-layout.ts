"use client";

import { useSyncExternalStore } from "react";

const query = "(max-width: 639px)";
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};
const isPhone = () => window.matchMedia(query).matches;

export function usePhoneLayout() {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}
