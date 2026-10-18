import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/heroes",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    baseURL: process.env.HERO_BASE_URL || "http://127.0.0.1:3178",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: process.env.HERO_BASE_URL ? undefined : {
    command: "node tests/purchase-guard/server.mjs",
    url: "http://127.0.0.1:3178/flights",
    reuseExistingServer: false,
    timeout: 180_000,
    env: { PORT: "3178", DISCOVERY_TEST_MODE: "true" },
  },
});
