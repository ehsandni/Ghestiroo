import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/home-picks', workers: 1, retries: 0, reporter: 'list',
  outputDir: 'test-results/home-picks',
  use: { baseURL: 'http://127.0.0.1:3187', viewport: { width: 1440, height: 1000 },
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined, screenshot: 'only-on-failure' },
  webServer: { command: `"${process.env.ADMIN_TEST_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')}" tests/home-picks/server.py`,
    url: 'http://127.0.0.1:3187/admin/health', reuseExistingServer: false, timeout: 60000 },
});
