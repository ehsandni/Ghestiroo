import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/catalog_performance",
  testMatch: "*.spec.ts",
  workers: 1,
  retries: 0,
  use: { baseURL: "http://127.0.0.1:34570", channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined, headless: true },
  webServer: [
    { command: "node tests/catalog_performance/server.mjs", url: "http://127.0.0.1:34571/admin/health", reuseExistingServer: false },
    { command: "pnpm start --hostname 127.0.0.1 --port 34570", url: "http://127.0.0.1:34570/api/health", timeout: 60000,
      reuseExistingServer: false, env: {
        ADMIN_API_ORIGIN: "http://127.0.0.1:34571", DATABASE_URL: "", PGHOST: "",
        SESSION_SECRET: "home-performance-disposable-test-only-secret", SMS_DRIVER: "disabled",
      } },
  ],
});
