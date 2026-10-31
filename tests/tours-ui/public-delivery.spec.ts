import { expect, test } from "@playwright/test";

test("public JSON gzip preserves browser choices, decoded bytes and no-store policy", async ({ page }) => {
  const path = "/api/tours/tour-10/configuration";
  const identity = await page.request.get(path, { headers: { "Accept-Encoding": "identity" } });
  const encoded = await page.request.get(path, { headers: { "Accept-Encoding": "gzip" } });
  expect(identity.status()).toBe(200);
  expect(encoded.status()).toBe(200);
  expect(encoded.headers()["content-encoding"]).toBe("gzip");
  expect(encoded.headers()["cache-control"]).toBe("no-store");
  expect(encoded.headers().vary).toContain("Accept-Encoding");
  // Playwright/browser fetch decode transparently; the wire length stays small.
  expect(await encoded.body()).toEqual(await identity.body());
  expect(Number(encoded.headers()["content-length"])).toBeLessThan((await identity.body()).length);
  await page.goto("/tours/tour-10");
  const browser = await page.evaluate(async endpoint => {
    const response = await fetch(endpoint);
    return { encoding: response.headers.get("content-encoding"), body: await response.json() };
  }, path);
  expect(browser.encoding).toBe("gzip");
  expect(browser.body).toEqual(await identity.json());
  const photo = page.locator('img[src*="/api/catalog/media/"]').first();
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});
