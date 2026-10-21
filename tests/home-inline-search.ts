import { expect, type Page } from "@playwright/test";

const queries = new WeakMap<Page, URLSearchParams>();
export function observeHomeSearch(page: Page) {
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname === "/api/home/discovery" && url.searchParams.get("searched") === "1") queries.set(page, url.searchParams);
  });
}
export async function homeSearchQuery(page: Page) {
  await expect.poll(() => queries.has(page)).toBe(true);
  await expect(page).toHaveURL(/\/home$/);
  return queries.get(page)!;
}
