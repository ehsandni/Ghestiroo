import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/hotels", testMatch: "*.spec.ts", workers: 1, fullyParallel: false, reporter: "list",
  use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined), baseURL: "http://127.0.0.1:3158", viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
  webServer: [
    { command: `${process.platform === "win32" ? "python" : "python3"} tests/hotels/preview.py`, url: "http://127.0.0.1:3148/admin/login", reuseExistingServer: false, timeout: 120000 },
    { command: "node tests/hotels/server.mjs", url: "http://127.0.0.1:3158/hotels", reuseExistingServer: false, timeout: 180000 },
  ],
});
