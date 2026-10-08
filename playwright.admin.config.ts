import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";

const python = process.env.ADMIN_TEST_PYTHON || (process.platform === "win32" ? resolve(".venv-admin/Scripts/python.exe") : "python3");
export default defineConfig({
  testDir: "./tests/admin-ui",
  workers: 1,
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3141", channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined, screenshot: "only-on-failure" },
  webServer: { command: `"${python}" tests/admin-ui/server.py`, url: "http://127.0.0.1:3141/admin/health", reuseExistingServer: false, timeout: 60_000 }
});
