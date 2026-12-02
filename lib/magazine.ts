import { cache } from "react";

export type MagazineEntry = { slug: string; title: string; summary: string; updatedAt: string };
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

export async function publishedArticles(): Promise<MagazineEntry[]> {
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

export const publishedArticle = cache(async (slug: string): Promise<MagazineArticle | null> => {
  if (!/^[\p{L}\p{N}_-]{1,160}$/u.test(slug)) return null;
  const response = await request("/internal/public-magazine/" + encodeURIComponent(slug));
  if (!response || response.status === 404) return null;
  if (!response.ok) throw new Error("MAGAZINE_UNAVAILABLE");
  return response.json();
});
