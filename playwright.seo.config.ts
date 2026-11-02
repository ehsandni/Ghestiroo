import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/seo",
  testMatch: "*.spec.ts",
  workers: 1, retries: 0,
  use: { baseURL: "http://127.0.0.1:34680", headless: true, channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "chrome" : undefined) },
  webServer: [
    { command: "node tests/seo/server.mjs", url: "http://127.0.0.1:34681/admin/health", reuseExistingServer: false },
    { command: "pnpm start --hostname 127.0.0.1 --port 34680", url: "http://127.0.0.1:34680/api/health", timeout: 60000, reuseExistingServer: false,
      env: { ADMIN_API_ORIGIN: "http://127.0.0.1:34681", DATABASE_URL: "", PGHOST: "", SESSION_SECRET: "seo-test-disposable-session-secret-only", SMS_DRIVER: "disabled" } },
  ],
});
