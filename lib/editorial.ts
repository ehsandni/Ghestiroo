import "server-only";
import { cache } from "react";
import { readPublicCatalog, type PublishedRecord } from "./public-catalog";
import { discoveryImage } from "./travel-discovery";

type EditorialKind = "faq" | "about" | "guide" | "articles" | "bus-content";
export type EditorialItem = { id: string; title: string; summary: string; body: string; image: string; alt: string };
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

// Keep the site's own structure, links, typography and icons. Only public content crosses the boundary.
export function editorialItems(records: PublishedRecord[]) {
  const items = new Map<string, EditorialItem>();
  for (const row of records) {
    const title = text(row?.title);
    const summary = text(row?.details?.summary);
    const body = text(row?.details?.body);
    if (!title || !(summary || body) || !text(row.id) || items.has(row.id)) continue;
    items.set(row.id, { id: row.id, title, summary, body, image: discoveryImage(row.details.image), alt: text(row.details.alt) });
  }
  return [...items.values()];
}

export const readEditorial = cache(async (kind: EditorialKind): Promise<EditorialItem[]> => {
  const published = await readPublicCatalog(kind).catch(() => null);
  return published ? editorialItems(published.items) : [];
});
