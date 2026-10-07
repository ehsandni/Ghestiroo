import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    baseURL,
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined,
    trace: "on-first-retry",
    screenshot: "only-on-failure"
  },
  webServer: {
    command: "pnpm start --port 3100 --hostname localhost > e2e-web-server.log 2>&1",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      SESSION_SECRET: randomBytes(32).toString("hex"),
      MFA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      MFA_ENABLED: "true",
      SMS_DRIVER: "console",
      SMS_TEST_MODE: "true",
      TRAVEL_SUPPLIER_URL: "",
      ADMIN_API_ORIGIN: "",
      PGHOST: "",
      DATABASE_URL: "",
      AUTH_SECURE_COOKIES: "false",
      AUTH_ALLOWED_ORIGINS: new URL(baseURL).origin,
      PERSIAN_FONT_PATH: resolve("public/fonts/b-nazanin.ttf"),
      PYTHON_BIN: process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3"),
      GHESTIROO_PYTHON_PACKAGES: process.env.GHESTIROO_PYTHON_PACKAGES || ""
    }
  }
});
