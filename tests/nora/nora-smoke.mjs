import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// Nora Web runs on 18050 with next dev; all Nora IAM/business API reads are mocked.
// Only the connector's Python API and one-use SSO redemption use the real fixture.
const web = 'http://127.0.0.1:18050';
const site = 'http://127.0.0.1:18048';
const branchId = '22222222-2222-4222-8222-222222222222';
const userId = '11111111-1111-4111-8111-111111111111';
const bundle = { contract: 'ghestiroo.nora.v1', origin: site, noraOrigin: web, connectionId: 'b'.repeat(32), apiKey: 's'.repeat(64), expiresAt: new Date(Date.now()+86400000).toISOString(), scopes: ['catalog','admin'] };
const actor = { userId, sessionId: '33333333-3333-4333-8333-333333333333', branchIds: [branchId], permissions: ['ui.administrator','system.settings.manage'] };
const browser = await chromium.launch({ headless: true, channel: process.env.NORA_TEST_BROWSER_CHANNEL || 'chrome' });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addCookies([{ name: 'nora_access', value: 'synthetic-browser-only', domain: '127.0.0.1', path: '/' }]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let saved = false;
  const status = () => ({ configured: saved, storageReady: true, canManage: true, version: saved ? 1 : 0, ...(saved ? { origin: site, connectionId: bundle.connectionId, expiresAt: bundle.expiresAt, scopes: bundle.scopes, allowedUserIds: [userId] } : {}) });
  const cors = { 'access-control-allow-origin': web, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,accept' };
  await page.route('**/api/v1/**', async route => {
    const request = route.request(); const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = url.pathname;
    let data; let code = 200;
    if (path.endsWith('/iam/auth/access')) data = actor;
    else if (path.endsWith('/iam/auth/refresh')) data = { user: { id: userId, username: 'synthetic', displayName: 'کاربر آزمایشی', email: null, permissions: actor.permissions, branches: [{ id: branchId, code: 'QA', name: 'شعبه آزمایشی' }] } };
    else if (path.endsWith('/integrations/v1/registry')) data = { contract:'integrations.registry.v1', schemaVersion:1, branchId, version:1, initialized:true, canManage:true, connectionState:'NOT_CONFIGURED', brands:[], systems:[], capabilities:[], counts:{ brands:0,systems:0,awaitingConnection:0 },lastChange:null };
    else if (path.endsWith('/integrations/v1/adapters')) data = [];
    else if (path.endsWith('/ghestiroo/connection')) {
      if (request.method() === 'POST') { const input = request.postDataJSON(); if (JSON.parse(input.bundle).apiKey !== bundle.apiKey || input.allowedUserIds[0] !== userId) throw Error('INVALID_SAVE'); saved = true; }
      data = status();
    } else if (path.endsWith('/ghestiroo/test') || path.endsWith('/ghestiroo/resources/catalog') || path.endsWith('/ghestiroo/admin-grants')) {
      const operation = path.endsWith('/test') ? 'capabilities' : path.endsWith('/catalog') ? 'resources/catalog' : 'admin-grants';
      const response = await fetch(`${site}/admin/integration/nora/v1/${operation}`, { method: operation === 'admin-grants' ? 'POST' : 'GET', headers: { authorization: `Bearer ${bundle.apiKey}`, 'x-nora-connection': bundle.connectionId, accept:'application/json' } });
      data = await response.json(); code = response.status;
      if (operation === 'admin-grants') data = { action: `${site}/admin/nora-sso`, token: data.token, expiresIn: 60 };
    } else { code = 503; data = { error: { message: 'Synthetic fixture: unrelated module unavailable' } }; }
    return route.fulfill({ status: code, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(data) });
  });
  await page.goto(`${web}/integrations`, { timeout:120000, waitUntil:'domcontentloaded' });
  await page.getByRole('button', { name: /راه‌اندازی اتصال/ }).first().click({ timeout: 120000 });
  await page.getByRole('heading', { name: 'اتصال قسطی‌رو به نورا', exact: true }).waitFor();
  await page.getByLabel('بسته اتصال قسطی‌رو', { exact: true }).fill(JSON.stringify(bundle));
  await page.getByRole('button', { name: 'ذخیره امن اتصال', exact: true }).click();
  await page.getByRole('button', { name: 'آزمون اتصال', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'ارتباط تأیید شد' }).waitFor();
  await page.getByRole('button', { name: 'کاتالوگ', exact: true }).click();
  await page.getByRole('cell', { name: 'هتل آزمایشی اتصال', exact: true }).waitFor();
  await mkdir('test-results/nora', { recursive: true });
  await page.screenshot({ path:'test-results/nora/nora-connection-desktop.png', fullPage:true });
  await page.setViewportSize({ width:390,height:844 });
  await page.screenshot({ path:'test-results/nora/nora-connection-mobile.png', fullPage:true });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+1)) throw Error('NORA_MOBILE_OVERFLOW');
  await page.setViewportSize({ width:1440,height:1000 });
  await page.getByRole('button', { name:'ورود امن به پنل قسطی‌رو', exact:true }).click();
  await page.waitForURL(`${site}/admin`, { timeout:30000 });
  if (!(await context.cookies(site+'/admin')).some(c => c.name === 'ghestiroo_admin')) throw Error('SSO_COOKIE_MISSING');
  if (errors.length) throw Error(errors.join('\n'));
  console.log('PASS: Nora UI settings, connection test, live catalogue, mobile layout and real one-use browser SSO');
} finally { await browser.close(); }
