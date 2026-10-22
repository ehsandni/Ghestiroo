import "server-only";
import { cache } from "react";
import { defaultSearchSettings, parseSearchSettings, type SearchSurface } from "./search-boxes";

export const loadSearchSettings = cache(async (surface: SearchSurface) => {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return { ...defaultSearchSettings };
  try {
    const response = await fetch(new URL(`/internal/search-boxes/${surface}`, origin), { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.ok ? parseSearchSettings(surface, await response.json()) : { ...defaultSearchSettings };
  } catch { return { ...defaultSearchSettings }; }
});
