import type { MetadataRoute } from "next";
import { publicPages, siteOrigin } from "@/lib/seo";
import { loadTours } from "@/app/tours/tour-data";
import { publishedTourHotels } from "./hotels/hotel-data";
import { visaCatalog, visaCountries } from "@/lib/visa-catalog";
import { readPublicCatalog } from "@/lib/public-catalog";
import { recordPath } from "@/lib/readable-record-path";
import { publishedArticles } from "@/lib/magazine";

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
    const [tours, hotels, visas, countries, cities] = await Promise.all([
      loadTours({ includeContent: false }), readPublicCatalog("hotels", "", "", "listing"),
      readPublicCatalog("visas"), readPublicCatalog("countries"), readPublicCatalog("destinations"),
    ]);
    if (tours.unavailable || tours.incomplete || tours.preview) throw new Error("SITEMAP_CATALOG_UNAVAILABLE");
    paths.push(...tours.items.filter(tour => !tour.sample && !tour.avina?.preview)
      .map(tour => recordPath("tours", tour.id, tour.title, tour.englishName)));
    paths.push(...hotels.items.filter(hotel => /^[a-zA-Z0-9_-]{1,100}$/.test(hotel.id) &&
      (hotel.details.scope === "domestic" || hotel.details.scope === "international"))
      .map(hotel => recordPath("hotels", hotel.id, hotel.title, hotel.details.latin_title)));
    const packages = (tours.avinaGroups ?? []).flatMap(group => group.periods.map(({ source }) => source));
    paths.push(...publishedTourHotels([...new Set(packages)]).map(hotel =>
      recordPath("hotels", hotel.id, hotel.title, hotel.latin_title)));
    paths.push(...visaCatalog(visas, visaCountries(countries.items)).items.map(visa => recordPath("visas", visa.id, visa.title, visa.details.english_name)));
    paths.push(...countries.items.map(country => recordPath("destinations/countries", country.id, country.title, country.details.english_name)));
    paths.push(...cities.items.map(city => recordPath("destinations/cities", city.id, city.title, city.details.english_name)));
  }
  const articles = await publishedArticles();
  return [
    ...[...new Set(paths)].map(path => ({ url: `${origin}${path}` })),
    ...articles.map(article => ({ url: `${origin}/articles/${encodeURIComponent(article.slug)}`, lastModified: article.updatedAt || undefined })),
  ];
}
