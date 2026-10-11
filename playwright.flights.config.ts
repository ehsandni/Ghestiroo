import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/flights", testMatch: "*.spec.ts", workers: 1, fullyParallel: false,
  reporter: "list", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined), baseURL: "http://127.0.0.1:3154", viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
  webServer: [
    { command: `${process.platform === "win32" ? "python" : "python3"} tests/flights/preview.py`, url: "http://127.0.0.1:3144/admin/login", reuseExistingServer: false },
    { command: "node tests/purchase-guard/server.mjs", url: "http://127.0.0.1:3154/flights", reuseExistingServer: false, timeout: 180_000,
      env: { PORT: "3154", PURCHASE_TEST_EXTERNAL_BACKEND: "true", ADMIN_API_ORIGIN: "http://127.0.0.1:3144", ADMIN_BRIDGE_SECRET: "flight-test-only-bridge-secret-123456789", AUTH_ALLOWED_ORIGINS: "http://127.0.0.1:3154", SESSION_SECRET: "flight-test-only-session-secret-with-32-characters", PGHOST: "", DATABASE_URL: "" } },
  ],
});
