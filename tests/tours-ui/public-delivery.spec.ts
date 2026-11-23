import { expect, test } from "@playwright/test";
import { get } from "node:http";
import { gunzipSync } from "node:zlib";

test("public JSON gzip preserves browser choices, decoded bytes and no-store policy", async ({ page, baseURL }) => {
  const path = "/api/tours/tour-10/configuration";
  const identity = await page.request.get(path, { headers: { "Accept-Encoding": "identity" } });
  const encoded = await page.request.get(path, { headers: { "Accept-Encoding": "gzip" } });
  expect(identity.status()).toBe(200);
  expect(encoded.status()).toBe(200);
  expect(encoded.headers()["content-encoding"]).toBe("gzip");
  expect(encoded.headers()["cache-control"]).toBe("no-store");
  expect(encoded.headers().vary).toContain("Accept-Encoding");
  // Measure compressed bytes at the wire even when Node uses chunked transfer.
  expect(await encoded.body()).toEqual(await identity.body());
  const wire = await new Promise<Buffer>((resolve, reject) => {
    get(new URL(path, baseURL), { headers: { "Accept-Encoding": "gzip" } }, response => {
      const chunks: Buffer[] = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks)));
      response.on("error", reject);
    }).on("error", reject);
  });
  expect(wire.length).toBeLessThan((await identity.body()).length);
  expect(gunzipSync(wire)).toEqual(await identity.body());
  await page.goto("/tours/tour-10");
  const browser = await page.evaluate(async endpoint => {
    const response = await fetch(endpoint);
    return { encoding: response.headers.get("content-encoding"), body: await response.json() };
  }, path);
  expect(browser.encoding).toMatch(/^(?:gzip|br)$/);
  expect(browser.body).toEqual(await identity.json());
  const photo = page.locator('img[src*="/api/catalog/media/"]').first();
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});
