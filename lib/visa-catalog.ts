import "server-only";
import { cache } from "react";
import { readPublicCatalog, type PublishedCatalog, type PublishedRecord } from "./public-catalog";
import { normalizePlace } from "./travel-discovery";

type Country = { id: string; name: string; code?: string; englishName?: string };
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function visaCountries(records: PublishedRecord[]) {
  return records.map(row => ({ id: row.id, name: row.title, code: text(row.details.flag), englishName: text(row.details.english_name) }));
}

// A single public country lookup for home cards, filters, directory and detail links.
// The stable identifier wins over a name, an alternate spelling or a flag code.
export function visaCatalog(catalog: PublishedCatalog, countries: Country[], authoritative = true) {
  const aliases = new Map<string, Country>();
  for (const field of ["id", "name", "code", "englishName"] as const) {
    for (const country of countries) {
      const key = normalizePlace(country[field] || "");
      if (key && !aliases.has(key)) aliases.set(key, country);
    }
  }
  const lookup = (reference: string) => aliases.get(normalizePlace(reference));
  const items = catalog.items.flatMap(row => {
    const reference = text(row.details.country);
    const country = lookup(reference);
    if (reference && !country && authoritative) return [];
    const fallback = /^[a-f0-9]{32}$/i.test(reference) ? "" : reference;
    const countryName = country?.name || fallback || text(row.details.destination_text) || text(row.details.city);
    const details: PublishedRecord["details"] & { country: string; visa_type: string } = {
      ...row.details, country: country?.id || reference, visa_type: text(row.details.visa_type) || "other",
    };
    return [{ ...row, countryName, details }];
  });
  return { ...catalog, items, countries, lookup };
}

export const loadVisaCatalog = cache(async (id = "") => {
  const [visas, countries] = await Promise.all([
    readPublicCatalog("visas", "", "", "", id), readPublicCatalog("countries"),
  ]);
  return visaCatalog(visas, visaCountries(countries.items));
});
