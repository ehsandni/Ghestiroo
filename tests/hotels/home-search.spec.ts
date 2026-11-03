import { observeHomeSearch, homeSearchQuery } from "../home-inline-search";
import { expect, test } from "@playwright/test";
import { HotelSearchPopups } from "./search-popups.page";

test.beforeEach(({ page }) => observeHomeSearch(page));

test("home reuses hotel destinations, stay calendar and guests without losing scoped drafts", async ({ page }) => {
  // The server renders tabs before hydration attaches their click handlers.
  // Wait for the homepage's existing mount event instead of losing the first click.
  await page.addInitScript(() => window.addEventListener("ghestiroo:analytics", event => {
    if ((event as CustomEvent<{ event?: string }>).detail?.event === "theme_variant_viewed") document.documentElement.dataset.testHomeHydrated = "true";
  }));
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-test-home-hydrated", "true");
  const home = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scope = home.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  const search = new HotelSearchPopups(page);
  await home.getByRole("tab", { name: "هتل", exact: true }).click();
  await search.destination.click();
  await search.chooseDestination("استانبول", "شهرها");
  await search.enterDate("تاریخ ورود", "2030-01-10");
  await search.enterDate("تاریخ خروج", "2030-01-13");
  await search.guests.click();
  await search.counter("افزایش", "مهمان").click({ clickCount: 2 });
  await search.counter("افزایش", "اتاق").click();
  await search.confirmGuests();
  await scope.getByRole("button", { name: "داخلی", exact: true }).click();
  await search.destination.click();
  await expect(search.dialog.getByRole("button", { name: /^استانبول/ })).toHaveCount(0);
  await search.chooseDestination("کیش", "شهرها");
  await home.getByRole("tab", { name: "تور", exact: true }).click();
  await home.getByRole("tab", { name: "هتل", exact: true }).click();
  await search.expectDestination("کیش");
  await scope.getByRole("button", { name: "خارجی", exact: true }).click();
  await search.expectDestination("استانبول");
  await search.expectDate("تاریخ ورود", "2030-01-10");
  await expect(search.guests).toContainText("۴ مهمان، ۲ اتاق");
  await expect(page).toHaveURL(/\/home$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await search.submit();
  expect((await homeSearchQuery(page)).get("destination")).toBe("city:استانبول");
  const query = (await homeSearchQuery(page));
  for (const [key, value] of Object.entries({ scope: "international", date: "2030-01-10", until: "2030-01-13", travelers: "4", rooms: "2", months: "6" })) expect(query.get(key)).toBe(value);
  await expect(page.getByRole("article", { name: "هتل بسفر استانبول", exact: true })).toBeVisible();
});
