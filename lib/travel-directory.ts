import "server-only";
import { cache } from "react";
import { readPublicCatalog } from "./public-catalog";
import type { TravelDirectory } from "./travel-discovery";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const media = (value: unknown) => /^[a-f0-9]{32}$/.test(text(value)) ? `/api/catalog/media/${value}` : "";

export const loadTravelDirectory = cache(async (): Promise<TravelDirectory> => {
  const [cities, countries, regions] = await Promise.all(["destinations", "countries", "travel-regions"].map(kind =>
    readPublicCatalog(kind as "destinations" | "countries" | "travel-regions").catch(() => ({ items: [], fields: [] }))));
  return {
    authoritative: Boolean(process.env.ADMIN_API_ORIGIN),
    cities: cities.items.map(item => ({ id: item.id, name: item.title, englishName: text(item.details.english_name), country: text(item.details.country), province: text(item.details.province), image: media(item.details.image), imageAlt: text(item.details.alt), summary: text(item.details.summary), body: text(item.details.body), featured: item.details.featured === true })),
    countries: countries.items.map(item => ({ id: item.id, name: item.title, englishName: text(item.details.english_name), code: text(item.details.flag), image: media(item.details.image), imageAlt: text(item.details.alt), flagImage: media(item.details.flag_image), summary: text(item.details.summary), body: text(item.details.body) })),
    regions: regions.items.flatMap(item => item.details.scope === "domestic" || item.details.scope === "international" ? [{ id: item.id, name: item.title, scope: item.details.scope, cities: text(item.details.cities).split(/[\n،,]/).map(value => value.trim()).filter(Boolean), image: media(item.details.image), summary: text(item.details.summary), body: text(item.details.body) }] : []),
  };
});
