import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/catalog-editor", workers: 1, reporter: "list",
  use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    baseURL: "http://127.0.0.1:34264", viewport: { width: 1440, height: 1000 }, screenshot: "only-on-failure" },
  webServer: { command: `${process.platform === "win32" ? "python" : "python3"} tests/company-logos/preview.py`,
    url: "http://127.0.0.1:34264/admin/login", reuseExistingServer: false, timeout: 120_000,
    env: {ADMIN_ALLOWED_ORIGINS:"http://127.0.0.1:34264"} },
});
