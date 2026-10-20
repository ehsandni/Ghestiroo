import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/payment-choices", testMatch: "*.spec.ts", workers: 1, retries: 0, reporter: "list",
  outputDir: "test-results/payment-choices",
  use: { ...devices["Desktop Chrome"], channel: process.platform === "win32" ? "msedge" : undefined, baseURL: "http://127.0.0.1:3167", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    { command: "python tests/payment-choices/preview.py", url: "http://127.0.0.1:34169/admin/health", reuseExistingServer: false, timeout: 60000 },
    { command: "node tests/purchase-guard/server.mjs", url: "http://127.0.0.1:3167/api/health", reuseExistingServer: false, timeout: 180000, env: { PORT: "3167", PURCHASE_TEST_EXTERNAL_BACKEND: "true", ADMIN_API_ORIGIN: "http://127.0.0.1:34169", ADMIN_BRIDGE_SECRET: "payment-preview-test-only-secret-123456789", SESSION_SECRET: "payment-preview-session-only-secret-123456789" } }
  ]
});
