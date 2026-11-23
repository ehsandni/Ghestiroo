import { expect, test } from "@playwright/test";
test("public JSON preserves browser choices, response bytes and no-store policy", async ({ page }) => {
  const path = "/api/tours/tour-10/configuration";
  const identity = await page.request.get(path, { headers: { "Accept-Encoding": "identity" } });
  const encoded = await page.request.get(path, { headers: { "Accept-Encoding": "gzip" } });
  expect(identity.status()).toBe(200);
  expect(encoded.status()).toBe(200);
  expect(encoded.headers()["cache-control"]).toBe("no-store");
  expect(encoded.headers()["content-type"]).toContain("application/json");
  expect(await encoded.body()).toEqual(await identity.body());
  await page.goto("/tours/tour-10");
  const browser = await page.evaluate(async endpoint => {
    const response = await fetch(endpoint);
    return response.json();
  }, path);
  expect(browser).toEqual(await identity.json());
  const photo = page.locator('img[src*="/api/catalog/media/"]').first();
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});
