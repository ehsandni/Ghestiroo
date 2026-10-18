import { expect, test } from "@playwright/test";
import { HeroPage } from "./hero.page";

const routes = ["/home", "/flights", "/tours?type=domestic", "/tours?type=international", "/hotels", "/trains", "/buses"];

for (const width of [1920, 1024, 768, 390, 320]) {
  for (const route of routes) {
    test(`${route}: contained rounded hero at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      const hero = new HeroPage(page);
      await hero.open(route);
      await hero.expectCompactFrame();
      if (width === 1920 || width === 390) await page.screenshot({ path: testInfo.outputPath("page.png") });
    });
  }
}

test("home service switching keeps the compact frame and search layout stable", async ({ page }) => {
  const hero = new HeroPage(page);
  await hero.open("/home");
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const tabs = search.getByRole("tablist", { name: "نوع خدمت سفر", exact: true });
  const initial = await hero.frame.boundingBox();
  const searchTop = (await search.boundingBox())!.y;
  expect(searchTop).toBeGreaterThan(initial!.y + initial!.height);
  for (const [label, key] of [["پرواز", "flight"], ["قطار", "train"], ["اتوبوس", "bus"], ["هتل", "hotel"], ["ویزا", "visa"], ["پیشنهاد هوشمند", "smart"], ["تور", "tour-international"]]) {
    await tabs.getByRole("tab", { name: label, exact: true }).click();
    await expect(hero.frame).toHaveAttribute("data-visible-hero", key);
    expect((await hero.frame.boundingBox())!.height).toBe(initial!.height);
    expect((await search.boundingBox())!.y).toBe(searchTop);
    await hero.expectCompactFrame();
  }
});
