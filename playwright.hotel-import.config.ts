import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/hotel_import", testMatch: "*.spec.ts", workers: 1,
  fullyParallel: false, retries: process.env.CI ? 2 : 0, reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    baseURL: "http://127.0.0.1:3179", viewport: { width: 1440, height: 1000 },
    trace: "on-first-retry", screenshot: "only-on-failure",
  },
  webServer: { command: `${process.platform === "win32" ? "python" : "python3"} tests/hotel_import/preview.py`,
    url: "http://127.0.0.1:3179/admin/login", reuseExistingServer: false, timeout: 120000 },
});
