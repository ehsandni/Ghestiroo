import { cache } from "react";
import { editorialItems, readEditorial, type EditorialItem } from "./editorial";
import { readPublicCatalog } from "./public-catalog";

export type MagazineEntry = { slug: string; title: string; summary: string; updatedAt: string; image?: string; alt?: string };
export type MagazineArticle = MagazineEntry & {
  author: string; body: string; metaTitle: string; metaDescription: string;
  links: { label: string; href: string }[];
};
type Page = { items: MagazineEntry[]; nextCursor: string | null };

async function request(path: string) {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return null;
  return fetch(new URL(path, origin), {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
}

async function magazineEntries(): Promise<MagazineEntry[]> {
  const entries: MagazineEntry[] = [];
  let cursor = "";
  do {
    const response = await request(`/internal/public-magazine?after=${encodeURIComponent(cursor)}`);
    if (!response) return [];
    if (!response.ok) throw new Error("MAGAZINE_UNAVAILABLE");
    const page: Page = await response.json();
    entries.push(...page.items);
    if (page.nextCursor && page.nextCursor <= cursor) throw new Error("MAGAZINE_INVALID_CURSOR");
    cursor = page.nextCursor ?? "";
  } while (cursor);
  return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const catalogSlug = /^catalog-([a-z0-9_-]{1,100})$/i;
function entry(item: EditorialItem): MagazineEntry {
  return { slug: "catalog-" + item.id, title: item.title, summary: item.summary, updatedAt: "", image: item.image, alt: item.alt };
}

export async function publishedArticles(): Promise<MagazineEntry[]> {
  const [magazine, catalog] = await Promise.all([magazineEntries().catch(() => null), readEditorial("articles")]);
  const entries = new Map((magazine || []).map(article => [article.slug, article]));
  for (const article of catalog) {
    const item = entry(article);
    if (catalogSlug.test(item.slug) && !entries.has(item.slug)) entries.set(item.slug, item);
  }
  if (!magazine && !entries.size) throw new Error("MAGAZINE_UNAVAILABLE");
  return [...entries.values()];
}

export const publishedArticle = cache(async (slug: string): Promise<MagazineArticle | null> => {
  if (!/^[\p{L}\p{N}_-]{1,160}$/u.test(slug)) return null;
  const id = catalogSlug.exec(slug)?.[1];
  const response = await request("/internal/public-magazine/" + encodeURIComponent(slug)).catch(() => {
    if (!id) throw new Error("MAGAZINE_UNAVAILABLE");
    return null;
  });
  if (id && !response?.ok) {
    const catalog = await readPublicCatalog("articles", "", "", "", id);
    const item = editorialItems(catalog.items).find(article => article.id === id);
    if (item) return { ...entry(item), body: item.body, author: "", metaTitle: item.title, metaDescription: item.summary, links: [] };
  }
  if (!response || response.status === 404) return null;
  if (!response.ok) throw new Error("MAGAZINE_UNAVAILABLE");
  return response.json();
});
