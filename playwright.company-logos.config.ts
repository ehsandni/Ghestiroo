import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/company-logos", testMatch: "*.spec.ts", workers: 1, reporter: "list",
  use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined), baseURL: "http://127.0.0.1:34274", viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
  webServer: [
    { command: `${process.platform === "win32" ? "python" : "python3"} tests/company-logos/preview.py`, url: "http://127.0.0.1:34264/admin/login", reuseExistingServer: false, timeout: 120_000 },
    { command: "node tests/purchase-guard/server.mjs", url: "http://127.0.0.1:34274/flights", reuseExistingServer: false, timeout: 180_000,
      env: { PORT: "34274", PURCHASE_TEST_EXTERNAL_BACKEND: "true", ADMIN_API_ORIGIN: "http://127.0.0.1:34264", ADMIN_BRIDGE_SECRET: "logo-test-only-bridge-secret-123456789", AUTH_ALLOWED_ORIGINS: "http://127.0.0.1:34274", SESSION_SECRET: "logo-test-only-session-secret-with-32-characters", PGHOST: "", DATABASE_URL: "" } },
  ],
});
