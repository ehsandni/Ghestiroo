import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/discovery-local",
  outputDir: "test-results/discovery-local",
  workers: 1, retries: 0, reporter: "list",
  use: { ...devices["Desktop Chrome"], channel: "msedge",
    baseURL: process.env.DISCOVERY_BASE_URL || "http://localhost:3030",
    viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
});
