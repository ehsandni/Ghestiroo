import type { MetadataRoute } from "next";
import { publicPages, siteOrigin } from "@/lib/seo";
import { loadTours } from "@/app/tours/tour-data";
import { readPublicCatalog } from "@/lib/public-catalog";

// Do not freeze the catalogue at build time or publish preview fixtures.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const paths = [
    ...Object.keys(publicPages).map(page => `/${page}`), "/visas",
    "/tours", "/tours?type=domestic", "/tours?type=international",
    "/hotels", "/hotels?scope=international", "/flights", "/flights?scope=international",
    "/trains", "/buses", "/buses?scope=international",
  ];
  if (process.env.ADMIN_API_ORIGIN) {
    // A failed source must not silently replace a complete sitemap with a partial one.
    const [tours, hotels] = await Promise.all([
      loadTours({ includeContent: false }), readPublicCatalog("hotels", "", "", "listing"),
    ]);
    if (tours.unavailable || tours.preview) throw new Error("SITEMAP_CATALOG_UNAVAILABLE");
    paths.push(...tours.items.filter(tour => !tour.sample).map(tour => `/tours/${encodeURIComponent(tour.id)}`));
    paths.push(...hotels.items.filter(hotel => /^[a-zA-Z0-9_-]{1,100}$/.test(hotel.id) &&
      (hotel.details.scope === "domestic" || hotel.details.scope === "international"))
      .map(hotel => `/hotels/${encodeURIComponent(hotel.id)}`));
  }
  // lastmod is omitted until a trustworthy content modification time is available.
  return [...new Set(paths)].map(path => ({ url: `${origin}${path}` }));
}
