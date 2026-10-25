import { test, expect, type Page } from '@playwright/test';

const manager = (page: Page) => page.locator('[data-flight-picks-manager][data-service="flight"]');
const group = (page: Page, origin: string, scope = 'domestic') => manager(page).locator(`[data-flight-group][data-origin="${origin}"][data-scope="${scope}"]`);
async function add(page: Page, origin: string, destination: string, scope = 'domestic', currency?: string) {
  const root = manager(page);
  await root.locator('[data-new="scope"]').selectOption(scope);
  await root.locator('[data-new="origin"]').selectOption(origin);
  await root.locator('[data-new="destination"]').selectOption(destination);
  if (currency) await root.locator('[data-new="currency"]').selectOption(currency);
  await root.locator('[data-add-route]').click();
}
async function save(page: Page) {
  const done = page.waitForResponse(response => response.url().endsWith('/flight-picks/save'));
  await manager(page).locator('[type="submit"]').click();
  expect((await done).status()).toBe(200);
  await expect(manager(page).locator('[data-flight-feedback]')).toContainText('ذخیره شدند');
}
test.beforeEach(async ({ page }) => {
  await page.route('**/search-box-preview/**', route => route.fulfill({ contentType: 'text/html', body: '' }));
  // Price selection itself is exercised against real offers in home-picks.test.ts.
  await page.route('**/api/home/*-picks?**', route => route.fulfill({ json: { groups: [] } }));
  await page.goto('/admin/login');
  await page.locator('[name="username"]').fill('searchtest');
  await page.locator('[name="password"]').fill('Search-test-only-password-2576');
  await page.getByRole('button', { name: 'ورود به پنل', exact: true }).click();
  await page.goto('/admin/search-boxes/home', { waitUntil: 'domcontentloaded' });
  for (const root of await page.locator('[data-flight-picks-manager]').all()) {
    await root.locator('[data-remove-group]').evaluateAll(buttons => buttons.forEach(button => (button as HTMLButtonElement).click()));
    const service = await root.getAttribute('data-service');
    const done = page.waitForResponse(response => response.url().endsWith(`/${service}-picks/save`));
    await root.locator('[type="submit"]').click();
    expect((await done).status()).toBe(200);
  }
});

test('groups routes automatically, preserves options and persists both ordering levels', async ({ page }) => {
  await add(page, 'تهران', 'کیش');
  await add(page, 'تهران', 'مشهد');
  await add(page, 'مشهد', 'تهران');
  await expect(manager(page).locator('[data-flight-group]')).toHaveCount(2);
  const tehran = group(page, 'تهران');
  await tehran.locator('[data-move-route="down"]').first().click();
  await group(page, 'مشهد').locator('[data-move-group="up"]').click();
  await tehran.locator('summary').click();
  await tehran.locator('[data-field="code"]').fill('thr1');
  await expect(tehran.locator('[data-field="code"]')).toHaveValue('THR');
  await tehran.locator('[data-field="footer"]').fill('شرایط آزمایشی');
  await save(page);
  const result = await (await page.request.get('/internal/home-flight-picks')).json();
  expect(result.groups.map((item: { origin: string; priority: number }) => [item.origin, item.priority])).toEqual([['مشهد', 1], ['تهران', 2]]);
  expect(result.groups[1]).toMatchObject({ code: 'THR', footer: 'شرایط آزمایشی', routes: [
    { destination: 'مشهد', priority: 1, currency: 'IRT' }, { destination: 'کیش', priority: 2, currency: 'IRT' },
  ] });
  await page.reload();
  await expect(tehran.locator('[data-route-field="destination"]').first()).toHaveValue('مشهد');
  await expect(tehran.locator('[data-group-position]')).toHaveText('۲');
  expect((await (await page.request.get('/internal/home-train-picks')).json()).groups).toEqual([]);
});

test('limits destinations, excludes duplicates, renumbers deletions and removes the final empty box', async ({ page }) => {
  for (const destination of ['کیش', 'مشهد', 'شیراز', 'تبریز']) await add(page, 'تهران', destination);
  const tehran = group(page, 'تهران');
  await expect(manager(page).locator('[data-add-route]')).toBeDisabled();
  await expect(tehran.locator('[data-another-route]')).toBeDisabled();
  await tehran.locator('[data-remove-route]').nth(1).click();
  await expect(tehran.locator('[data-route-position]')).toHaveText(['۱', '۲', '۳']);
  await add(page, 'تهران', 'اصفهان');
  await expect(tehran.locator('[data-route-field="destination"]').first().locator('option[value="اصفهان"]')).toHaveCount(0);
  await save(page);
  for (let i = 0; i < 4; i++) await tehran.locator('[data-remove-route]').first().click();
  await expect(manager(page).locator('[data-flight-group]')).toHaveCount(0);
  await save(page);
  expect((await (await page.request.get('/internal/home-flight-picks')).json()).groups).toEqual([]);
});

test('keeps currency and scope independent and fits mobile', async ({ page }) => {
  await add(page, 'تهران', 'کیش');
  await add(page, 'تهران', 'استانبول', 'international', 'EUR');
  await expect(group(page, 'تهران', 'international').locator('[data-route-field="currency"]')).toHaveValue('EUR');
  await expect(group(page, 'تهران').locator('[data-route-currency]')).toBeHidden();
  await save(page);
  const result = await (await page.request.get('/internal/home-flight-picks')).json();
  expect(result.groups.map((item: { priority: number }) => item.priority)).toEqual([1, 1]);
  await page.setViewportSize({ width: 390, height: 844 });
  await manager(page).scrollIntoViewIfNeeded();
  expect(await manager(page).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/home-picks/mobile.png', fullPage: true });
});

test('preserves unsaved fields after a conflicting save and keeps ordering controls usable', async ({ page }) => {
  await add(page, 'تهران', 'کیش');
  await save(page);
  await add(page, 'تهران', 'مشهد');
  const oldVersion = await manager(page).locator('[name="version"]').inputValue();
  const csrf = await manager(page).locator('[name="csrf"]').inputValue();
  const saved = await (await page.request.get('/internal/home-flight-picks')).json();
  expect((await page.request.post('/admin/search-boxes/home/flight-picks/save', { form: {
    csrf, version: oldVersion, settings: JSON.stringify({ groups: saved.groups }),
  } })).status()).toBe(200);
  await manager(page).locator('[type="submit"]').click();
  await expect(manager(page).locator('[data-flight-feedback]')).toContainText('هم‌زمان');
  await expect(group(page, 'تهران').locator('[data-route-field="destination"]')).toHaveCount(2);
  await group(page, 'تهران').locator('[data-move-route="down"]').first().click();
  await expect(group(page, 'تهران').locator('[data-route-field="destination"]').first()).toHaveValue('مشهد');
});
