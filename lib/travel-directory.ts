import "server-only";
import { cache } from "react";
import { readPublicCatalog } from "./public-catalog";
import { discoveryImage } from "./travel-discovery";
import type { TravelDirectory } from "./travel-discovery";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const media = (value: unknown) => discoveryImage(text(value));

function destinationPhotos(details: Record<string, unknown>) {
  const image = media(details.image);
  const gallery = Array.isArray(details.gallery) ? details.gallery.map(media).filter(src => src && src !== image) : [];
  return { image, imageAlt: text(details.alt), gallery: [...new Set(gallery)] };
}

export const loadTravelDirectory = cache(async (): Promise<TravelDirectory> => {
  const [cities, countries, regions] = await Promise.all(["destinations", "countries", "travel-regions"].map(kind =>
    readPublicCatalog(kind as "destinations" | "countries" | "travel-regions").catch(() => ({ items: [], fields: [] }))));
  return {
    authoritative: Boolean(process.env.ADMIN_API_ORIGIN),
    cities: cities.items.map(item => ({ id: item.id, name: item.title, englishName: text(item.details.english_name), country: text(item.details.country), province: text(item.details.province), ...destinationPhotos(item.details), summary: text(item.details.summary), body: text(item.details.body), featured: item.details.featured === true })),
    countries: countries.items.map(item => ({ id: item.id, name: item.title, englishName: text(item.details.english_name), code: text(item.details.flag), ...destinationPhotos(item.details), flagImage: media(item.details.flag_image), summary: text(item.details.summary), body: text(item.details.body) })),
    regions: regions.items.flatMap(item => item.details.scope === "domestic" || item.details.scope === "international" ? [{ id: item.id, name: item.title, scope: item.details.scope, cities: text(item.details.cities).split(/[\n،,]/).map(value => value.trim()).filter(Boolean), image: media(item.details.image), summary: text(item.details.summary), body: text(item.details.body) }] : []),
  };
});
