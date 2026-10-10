import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/flights", testMatch: "*.spec.ts", workers: 1, fullyParallel: false,
  reporter: "list", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined), baseURL: "http://127.0.0.1:3154", viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
  webServer: [
    { command: `${process.platform === "win32" ? "python" : "python3"} tests/flights/preview.py`, url: "http://127.0.0.1:3144/admin/login", reuseExistingServer: false },
    { command: "pnpm start --hostname 127.0.0.1 --port 3154", url: "http://127.0.0.1:3154/flights", reuseExistingServer: false,
      env: { ADMIN_API_ORIGIN: "http://127.0.0.1:3144", AUTH_ALLOWED_ORIGINS: "http://127.0.0.1:3154", SESSION_SECRET: "flight-test-only-session-secret-with-32-characters", PGHOST: "", DATABASE_URL: "" } },
  ],
});
