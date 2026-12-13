import { expect, test } from "@playwright/test";

test.use({trace:"retain-on-failure"});

test.beforeEach(async ({ page, baseURL }) => {
  // Synthetic production origin; every site request goes to the isolated local app.
  await page.route("https://ghestiroo.ir/**", async route => {
    const url = new URL(route.request().url());
    const response = await route.fetch({url:`${baseURL}${url.pathname}${url.search}`,maxRedirects:0});
    // Responsive header replacement aborts its old auth request. Do not fulfill
    // an interception Chromium has already released after that cancellation.
    if (route.request().failure()) return;
    try { await route.fulfill({ response }); }
    catch(error) { if(!route.request().failure()) throw error; }
  });
  await page.route("https://ghestiroo.ir/api/auth/me",route=>route.fulfill({json:{user:null}}));
  await page.route(/https:\/\/(www\.)?(googletagmanager|google-analytics)\.com\//, route => route.fulfill({ contentType: "application/javascript", body: "/* isolated GA test; no telemetry leaves this test */" }));
  await page.route("https://cdn.yektanet.com/**", route => route.fulfill({ contentType: "application/javascript", body: "" }));
});

// Assertions finish before teardown. Stop intercepting before disposing the
// page so cancelled Next.js prefetches cannot fulfill an already-released route.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

const commands = (page: import("@playwright/test").Page) => page.evaluate(() => ((window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer || []).map(entry => Array.from(entry)));

test("public views are sanitized, one per navigation, contacts contain only method", async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("https://ghestiroo.ir/contact?email=secret%40example.com#private");
  await expect.poll(async () => (await commands(page)).filter(c => c[0] === "event" && c[1] === "page_view").length).toBe(1);
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("ghestiroo:analytics", { detail: { event: "search_submitted", product: "tour", destination: "private-message", email: "secret@example.com" } }));
    const link = document.createElement("a"); link.href = "mailto:private@example.com?body=private-message"; link.textContent = "test contact";
    link.addEventListener("click", e => e.preventDefault()); document.body.append(link); link.click(); link.remove();
  });
  const first = await commands(page);
  expect(JSON.stringify(first)).not.toMatch(/secret|private-message|private@example|#private/);
  expect(first.filter(c => c[0] === "config")).toHaveLength(1);
  expect(first.find(c => c[0] === "config")?.[2]).toMatchObject({ send_page_view: false, allow_google_signals: false });
  expect(first.filter(c => c[1] === "contact_click")[0]?.[2]).toMatchObject({ method: "email" });
  await page.getByRole("link", { name: "پرسش‌های متداول", exact: true }).first().click();
  await expect.poll(async () => (await commands(page)).filter(c => c[1] === "page_view").length).toBe(2);
  expect((await commands(page)).filter(c => c[0] === "config")).toHaveLength(1);
  // Client navigation to a private entry disables an already-loaded tag.
  await page.getByRole("navigation",{name:"دسترسی سریع موبایل",exact:true}).getByRole("link",{name:"حساب",exact:true}).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect.poll(() => page.evaluate(() => (window as unknown as Record<string, boolean>)["ga-disable-G-RR64XKQB8X"])).toBe(true);
});

test("direct private entry and opt-out do not load or initialize GA", async ({ page }) => {
  let googleRequests = 0;
  page.on("request", request => { if (/googletagmanager\.com\/gtag/.test(request.url())) googleRequests++; });
  await page.goto("https://ghestiroo.ir/login?next=secret");
  await expect(page.getByRole("main")).toBeVisible();
  expect(await commands(page)).toHaveLength(0);
  expect(googleRequests).toBe(0);
  await page.goto("https://ghestiroo.ir/privacy");
  await page.getByRole("button", { name: "غیرفعال‌کردن آمار بازدید گوگل", exact: true }).click();
  await expect(page.getByRole("button", { name: "فعال‌کردن آمار بازدید گوگل", exact: true })).toBeVisible();
  expect(await commands(page)).toHaveLength(0);
  const count = googleRequests;
  await page.goto("https://ghestiroo.ir/contact");
  expect(await commands(page)).toHaveLength(0);
  expect(googleRequests).toBe(count);
});

test("Do Not Track and local development do not initialize GA", async ({ page, baseURL }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "doNotTrack", { value: "1" }));
  await page.goto("https://ghestiroo.ir/contact");
  await expect(page.getByRole("main")).toBeVisible();
  expect(await commands(page)).toHaveLength(0);
  await page.goto(`${baseURL}/contact`);
  expect(await commands(page)).toHaveLength(0);
});

test("GA and Yektanet both record phone intent once per click across client navigation", async ({ page }) => {
  await page.goto("https://ghestiroo.ir/contact");
  await expect.poll(async () => (await commands(page)).filter(c => c[1] === "page_view").length).toBe(1);
  // Prevent an actual dialer launch; exercise the real telephone link and both listeners.
  const preventDialer = () => page.evaluate(() => {
    document.querySelectorAll('a[href="tel:+982172075000"]').forEach(anchor => anchor.addEventListener("click", event => event.preventDefault()));
  });
  await preventDialer();
  await page.locator('a[href="tel:+982172075000"]').first().click();
  await page.getByRole("link", { name: "پرسش‌های متداول", exact: true }).first().click();
  await expect(page).toHaveURL("https://ghestiroo.ir/faq");
  await page.getByRole("link", { name: "تماس با ما", exact: true }).first().click();
  await expect(page).toHaveURL("https://ghestiroo.ir/contact");
  await preventDialer();
  await page.locator('a[href="tel:+982172075000"]').first().click();
  expect((await commands(page)).filter(c => c[1] === "contact_click")).toHaveLength(2);
  expect(await page.evaluate(() => (window as unknown as { yektanetManualTags: string[] }).yektanetManualTags)).toEqual([
    "e6ceaf72-788d-4f38-87a9-219eec6faa9b", "e6ceaf72-788d-4f38-87a9-219eec6faa9b",
  ]);
  await expect(page.locator('script[id="ua-script-LJ90SJYo"]')).toHaveCount(1);
  await expect(page.locator('script[id="ghestiroo-ga4"]')).toHaveCount(1);
});
