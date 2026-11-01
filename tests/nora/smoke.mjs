import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// Requires the explicitly started disposable tests/nora/server.py fixture.
const browser = await chromium.launch({ headless: true, channel: process.env.NORA_TEST_BROWSER_CHANNEL || 'chrome' });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addCookies([{ name: 'ghestiroo_admin', value: 'fixture-admin', domain: '127.0.0.1', path: '/admin' }]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:18048/admin/nora');
  await page.getByRole('heading', { name: 'اتصال به نورا', exact: true }).waitFor();
  await page.locator('input[name="nora_origin"]').fill('http://127.0.0.1:18049');
  await page.locator('input[name="scopes"][value="catalog"]').check();
  await page.locator('input[name="scopes"][value="admin"]').check();
  await page.getByRole('button', { name: 'تولید بسته اتصال', exact: true }).click();
  await page.locator('#nora-bundle').waitFor();
  const bundle = JSON.parse(await page.locator('#nora-bundle').inputValue());
  if (bundle.contract !== 'ghestiroo.nora.v1' || bundle.apiKey.length !== 64 || bundle.noraOrigin !== 'http://127.0.0.1:18049') throw Error('INVALID_GENERATED_BUNDLE');
  await page.getByRole('button', { name: 'کپی بسته اتصال', exact: true }).click();
  await page.locator('#nora-copy-status').filter({ hasText: /کپی|انتخاب/ }).waitFor();
  // Do not capture even the synthetic credential text in the screenshot.
  await mkdir('test-results/nora', { recursive: true });
  await page.screenshot({ path: 'test-results/nora/connection-desktop.png', fullPage: true, mask: [page.locator('#nora-bundle')] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/nora/connection-mobile.png', fullPage: true, mask: [page.locator('#nora-bundle')] });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw Error('MOBILE_HORIZONTAL_OVERFLOW');
  if (errors.length) throw Error(errors.join('\n'));
  console.log('PASS: real admin template, generation, one-time bundle, copy action, desktop/mobile layout');
} finally { await browser.close(); }
