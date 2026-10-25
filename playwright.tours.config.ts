import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/tours-ui", workers: 1, retries: 0, reporter: "list",
  outputDir: "test-results/tours-cms",
  use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined, baseURL: "http://127.0.0.1:3150", viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
  webServer: [
    { command: `"${process.env.ADMIN_TEST_PYTHON || (process.platform === "win32" ? "python" : "python3")}" tests/tours-ui/server.py`, url: "http://127.0.0.1:3151/admin/health", reuseExistingServer: false, timeout: 60000 },
    { command: "pnpm dev --port 3150 --hostname 127.0.0.1", url: "http://127.0.0.1:3150/tours", reuseExistingServer: false, timeout: 120000,
      env: { ADMIN_API_ORIGIN: "http://127.0.0.1:3151", PGHOST: "", DATABASE_URL: "", NEXT_TELEMETRY_DISABLED: "1" } },
  ],
});
