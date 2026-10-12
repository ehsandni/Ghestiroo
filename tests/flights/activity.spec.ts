import { expect, test } from "@playwright/test";
import { purchaseAccount } from "../purchase-guard/account";
import { FlightSearchPage } from "./search.page";

test("travel activity captures applied routes and details, without draft typing or unrelated rerenders", async ({ page }) => {
  await purchaseAccount(page, "complete", "http://127.0.0.1:3154", "flight-test-only-session-secret-with-32-characters");
  const visits: Record<string, unknown>[] = [];
  await page.route("**/api/activity/views", async route => {
    visits.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  const search = new FlightSearchPage(page);
  const catalog = await page.request.get("http://127.0.0.1:3144/internal/catalog/tickets?transport=flight");
  expect(catalog.status(), "Disposable flight catalogue must be ready before testing tracking").toBe(200);
  expect((await catalog.json()).items.map((item: { id: string }) => item.id)).toContain("flight-test-mashhad");
  await search.goto("?origin=تهران&destination=کیش");
  await expect.poll(() => visits.length).toBe(1);
  expect(visits[0]).toEqual({ kind: "ticket", transport: "flight", origin: "تهران", destination: "کیش", scope: "domestic" });
  if (await page.getByRole("heading", { name: "دریافت پروازها انجام نشد", exact: true }).isVisible()) {
    await page.getByRole("button", { name: "تلاش دوباره", exact: true }).click();
  }
  await expect(search.cards).toHaveCount(1);

  await page.getByRole("button", { name: "اقساط ۳ ماهه", exact: true }).click();
  await search.open("مقصد");
  await search.cityQuery.fill("مش");
  await expect(search.city("مشهد")).toBeVisible();
  // Longer than the tracker mount delay: draft input and price rerenders must
  // not manufacture another viewed route.
  await page.waitForTimeout(400);
  expect(visits).toHaveLength(1);
  await search.city("مشهد").click();
  await page.getByRole("button", { name: "مشاهده پروازها", exact: true }).click();
  await expect.poll(() => visits.length).toBe(2);
  expect(visits[1]).toEqual({ kind: "ticket", transport: "flight", origin: "تهران", destination: "مشهد", scope: "domestic" });

  await search.cards.getByRole("button", { name: "جزئیات پرواز و شرایط پرداخت" }).click();
  await expect.poll(() => visits.length).toBe(3);
  expect(visits[2]).toEqual({ kind: "ticket", itemId: "flight-test-mashhad", transport: "flight" });
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  await search.selectCity("مبدأ", "همه مبدأها");
  await search.selectCity("مقصد", "کیش");
  await page.getByRole("button", { name: "مشاهده پروازها", exact: true }).click();
  await expect.poll(() => visits.length).toBe(4);
  expect(visits[3]).toEqual({ kind: "ticket", transport: "flight", origin: "", destination: "کیش", scope: "domestic" });
});
