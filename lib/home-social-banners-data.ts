import "server-only";
import { cache } from "react";
import { parseHomeSocialBanners, type HomeSocialBanners } from "./home-social-banners";

export const loadHomeSocialBanners = cache(async (): Promise<HomeSocialBanners> => {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return parseHomeSocialBanners(null);
  try {
    const response = await fetch(new URL("/internal/home-social-banners", origin), { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (response.ok) return parseHomeSocialBanners(await response.json());
  } catch { /* Do not re-enable hidden promotions when settings cannot be read. */ }
  return { enabled: false, items: [] };
});
