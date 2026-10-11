import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/trains",
  testMatch: "*.spec.ts",
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    channel:
      process.env.PLAYWRIGHT_BROWSER_CHANNEL ||
      (process.platform === "win32" ? "msedge" : undefined),
    baseURL: "http://127.0.0.1:34174",
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: `${process.platform === "win32" ? "python" : "python3"} tests/trains/preview.py`,
      url: "http://127.0.0.1:34164/admin/login",
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: "node tests/purchase-guard/server.mjs",
      url: "http://127.0.0.1:34174/trains",
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        PORT: "34174",
        PURCHASE_TEST_EXTERNAL_BACKEND: "true",
        ADMIN_API_ORIGIN: "http://127.0.0.1:34164",
        ADMIN_BRIDGE_SECRET: "train-test-only-bridge-secret-123456789",
        AUTH_ALLOWED_ORIGINS: "http://127.0.0.1:34174",
        SESSION_SECRET: "train-test-only-session-secret-with-32-characters",
        PGHOST: "",
        DATABASE_URL: "",
      },
    },
  ],
});
