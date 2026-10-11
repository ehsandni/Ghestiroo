import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/purchase-guard", testMatch: "*.spec.ts", workers: 1, fullyParallel: false,
  reporter: "list", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined), baseURL: "http://127.0.0.1:3167", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: { command: "node tests/purchase-guard/server.mjs", url: "http://127.0.0.1:3167/api/health", reuseExistingServer: false, timeout: 180000, env: { PORT: "3167" } },
});
