import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/flight-purchase", testMatch: process.env.FLIGHT_TEST_PASSENGERS === "true" ? "passengers.spec.ts" : process.env.FLIGHT_TEST_DEMO === "true" ? "demo.spec.ts" : "flow.spec.ts", workers: 1, fullyParallel: false, timeout: 180_000,
  expect: { timeout: 10_000 }, retries: 0,
  use: { ...devices["Desktop Chrome"], channel: process.platform === "win32" ? "msedge" : undefined,
    baseURL: process.env.FLIGHT_TEST_ORIGIN || "http://127.0.0.1:3156", actionTimeout: 15_000, screenshot: "only-on-failure", trace: "retain-on-failure" },
});
