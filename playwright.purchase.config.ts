import { defineConfig, devices } from "@playwright/test";

const origin = process.env.PURCHASE_TEST_ORIGIN || "http://127.0.0.1:3167";
export default defineConfig({
  testDir: "./tests/purchase-guard", testMatch: "*.spec.ts", workers: 1, fullyParallel: false,
  reporter: "list", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined), baseURL: origin, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: { command: "node tests/purchase-guard/server.mjs", url: `${origin}/api/health`, reuseExistingServer: false, timeout: 180000, env: { PORT: "3167" } },
});
