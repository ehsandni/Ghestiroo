import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomInt, randomUUID } from "node:crypto";
import { AuthPage } from "./pages/auth.page";

const launcherName = "باز کردن گفت‌وگوی پشتیبانی";
const dialogName = "پشتیبانی قسطی روو";
const closeName = "بستن گفت‌وگوی پشتیبانی";
const token = `${"a".repeat(32)}.1820000000.${"b".repeat(64)}`;

async function openSupport(page: Page) {
  await page.getByRole("button", { name: launcherName, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: dialogName, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function enterContact(dialog: Locator) {
  await dialog.getByRole("textbox", { name: "نام و نام خانوادگی", exact: true }).fill("نام آزمایشی");
  await dialog.getByRole("textbox", { name: "شماره همراه", exact: true }).fill("۰۹۱۲۰۰۰۰۰۰۰");
  await dialog.getByRole("button", { name: "ادامه گفتگو", exact: true }).click();
  await expect(dialog.getByRole("textbox", { name: "پیام شما", exact: true })).toBeVisible();
}

async function mockSupport(page: Page, statuses: number[] = []) {
  const dispatches: { action: string; body: unknown }[] = [];
  await page.route("**/api/support/*", async route => {
    const action = new URL(route.request().url()).pathname.split("/").at(-1)!;
    dispatches.push({ action, body: route.request().postDataJSON() });
    if (action === "event") await route.fulfill({ json: { token } });
    else await route.fulfill({ status: statuses.shift() ?? 204 });
  });
  return dispatches;
}

async function expectInsideViewport(locator: Locator, width: number, height: number) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height + 1);
}

test("support is available once across public pages and route variants", async ({ page }) => {
  test.setTimeout(60_000);
  for (const path of ["/home", "/tours", "/guide", "/installments", "/contact", "/login", "/register", "/terms", "/concept", "/concept/luxury-minimal"]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    const launcher = page.getByRole("button", { name: launcherName, exact: true });
    await expect(launcher, path).toHaveCount(1);
    await expect(launcher, path).toBeVisible();
    const dialog = await openSupport(page);
    await expect(dialog.getByRole("textbox", { name: "نام و نام خانوادگی", exact: true })).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "پیام شما", exact: true })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "انتخاب تور", exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: closeName, exact: true }).click();
    await expect(dialog).not.toBeVisible();
  }
});

test("support contains keyboard focus and restores it after Escape, close and backdrop", async ({ page }) => {
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  // Wait for client hydration before sending a keyboard event to server-rendered markup.
  await expect(page.getByRole("banner").getByRole("link", { name: "ورود / ثبت‌نام", exact: true })).toBeVisible();
  const launcher = page.getByRole("button", { name: launcherName, exact: true });
  await launcher.focus();
  await launcher.press("Enter");
  const dialog = page.getByRole("dialog", { name: dialogName, exact: true });
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);

  for (let index = 0; index < 15; index += 1) {
    await page.keyboard.press(index < 8 ? "Tab" : "Shift+Tab");
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(launcher).toBeFocused();
  await openSupport(page);
  await dialog.getByRole("button", { name: closeName, exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(launcher).toBeFocused();

  await openSupport(page);
  const bounds = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  const point = bounds.x > 16
    ? { x: 8, y: Math.max(8, bounds.y + bounds.height / 2) }
    : { x: viewport.width - 8, y: 8 };
  expect(point.x < bounds.x || point.x > bounds.x + bounds.width || point.y < bounds.y || point.y > bounds.y + bounds.height).toBe(true);
  await page.mouse.click(point.x, point.y);
  await expect(dialog).not.toBeVisible();
  await expect(launcher).toBeFocused();
});

test("automatic guidance exposes real destinations and established contact details", async ({ page }) => {
  const dispatches = await mockSupport(page);
  await page.goto("/guide", { waitUntil: "domcontentloaded" });
  const dialog = await openSupport(page);
  await enterContact(dialog);
  for (const [topic, href] of [["انتخاب تور", "/guide"], ["خرید اقساطی", "/installments"], ["رزرو و حساب کاربری", "/dashboard"]]) {
    await dialog.getByRole("button", { name: topic, exact: true }).click();
    await expect(dialog.locator(`a[href="${href}"]`).last()).toBeVisible();
  }
  expect(dispatches.map(entry => entry.action)).toEqual(["event", "lead", "event", "lead", "event", "lead"]);
  await expect(dialog.getByRole("link", { name: "تماس با پشتیبانی", exact: true })).toHaveAttribute("href", "tel:+982172075000");
  await expect(dialog.getByRole("link", { name: "صفحه تماس با ما", exact: true })).toHaveAttribute("href", "/contact");
  await expect(dialog.locator('a[href*="wa.me"], a[href*="wa.link"], a[href*="whatsapp"]')).toHaveCount(0);
});

test("messages stay private while Avina gets only the contact event, with retry", async ({ page }) => {
  const dispatches = await mockSupport(page, [503, 204]);
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  const dialog = await openSupport(page);
  await enterContact(dialog);
  expect(dispatches).toEqual([]);
  const input = dialog.getByRole("textbox", { name: "پیام شما", exact: true });
  const prepare = dialog.getByRole("button", { name: "آماده‌کردن پیام", exact: true });
  await expect(input).toHaveAttribute("maxlength", "1000");
  await expect(prepare).toBeDisabled();
  await input.fill("  \n  ");
  await expect(prepare).toBeDisabled();

  const message = "برای سفر خانوادگی راهنمایی می‌خواهم؛ بودجه ۵۰ میلیون & زمان: آبان؟\nپاسخ را لطفاً ایمیل کنید.";
  await input.fill(message);
  await expect(prepare).toBeEnabled();
  await prepare.click();
  await expect(dialog.getByRole("alert")).toContainText("دوباره تلاش کنید");
  await expect(input).toHaveValue(message);
  await expect(dialog.getByRole("link", { name: "ادامه در ایمیل", exact: true })).toHaveCount(0);
  await prepare.click();
  await expect(dialog.getByText(message, { exact: true })).toBeVisible();
  await expect(dialog.getByText("پیش‌نویس · ارسال نشده", { exact: true })).toBeVisible();
  const email = dialog.getByRole("link", { name: "ادامه در ایمیل", exact: true });
  const href = await email.getAttribute("href");
  expect(href).not.toBeNull();
  const destination = new URL(href!);
  expect(destination.protocol).toBe("mailto:");
  expect(decodeURIComponent(destination.pathname)).toBe("ghestiroo@gmail.com");
  expect(destination.searchParams.get("body")).toContain(message);
  const identity = { fullName: "نام آزمایشی", phone: "09120000000" };
  expect(dispatches).toEqual([
    { action: "event", body: identity },
    { action: "lead", body: { ...identity, token } },
    { action: "lead", body: { ...identity, token } },
  ]);
  const storedValues = await page.evaluate(() => [localStorage, sessionStorage].flatMap((storage) => Object.keys(storage).map((key) => storage.getItem(key))));
  expect(storedValues.some((value) => value?.includes(message) || value?.includes(identity.phone))).toBe(false);
});

test("drafts survive close and client navigation without reloading the page", async ({ page }) => {
  await mockSupport(page);
  await page.goto("/guide", { waitUntil: "domcontentloaded" });
  const dialog = await openSupport(page);
  await enterContact(dialog);
  const message = "پیگیری برنامهٔ سفر خانوادگی";
  await dialog.getByRole("textbox", { name: "پیام شما", exact: true }).fill(message);
  await dialog.getByRole("button", { name: "آماده‌کردن پیام", exact: true }).click();
  await expect(dialog.getByText(message, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: closeName, exact: true }).click();
  await openSupport(page);
  await expect(dialog.getByText(message, { exact: true })).toBeVisible();

  const documentRequests: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documentRequests.push(request.url());
  });
  await dialog.getByRole("link", { name: "صفحه تماس با ما", exact: true }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(dialog).not.toBeVisible();
  await openSupport(page);
  await expect(dialog.getByText(message, { exact: true })).toBeVisible();
  expect(documentRequests).toEqual([]);
});

test("drafts clear across tabs after successful logout and login", async ({ page, context }) => {
  await mockSupport(page);
  const email = `support-${randomUUID()}@example.test`;
  const password = "StrongPassword123";
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("Support", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, email, password);
  await expect(page).toHaveURL(/\/dashboard$/);
  const dialog = await openSupport(page);
  const input = dialog.getByRole("textbox", { name: "پیام شما", exact: true });
  const fillDrafts = async () => {
    await enterContact(dialog);
    await input.fill("پیش‌نویس آماده‌شدهٔ خصوصی");
    await dialog.getByRole("button", { name: "آماده‌کردن پیام", exact: true }).click();
    await input.fill("متن ناتمام خصوصی");
  };
  const expectCleared = async () => {
    await expect(input).toHaveCount(0);
    await expect(dialog.getByRole("textbox", { name: "شماره همراه", exact: true })).toHaveValue("");
    await expect(dialog.getByRole("textbox", { name: "نام و نام خانوادگی", exact: true })).toHaveValue("");
    await expect(dialog.getByText("پیش‌نویس آماده‌شدهٔ خصوصی", { exact: true })).toHaveCount(0);
  };
  await fillDrafts();
  const otherTab = await context.newPage();
  try {
    await otherTab.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await otherTab.getByRole("button", { name: "خروج از حساب", exact: true }).click();
    await expect(otherTab).toHaveURL(/\/home$/);
    await expectCleared();

    await fillDrafts();
    const otherAuth = new AuthPage(otherTab);
    await otherAuth.openLogin();
    await otherAuth.login(email, password);
    await expect(otherTab).toHaveURL(/\/dashboard$/);
    await expectCleared();
  } finally {
    await otherTab.close();
  }
});

test("support fits narrow screens with reachable touch controls", async ({ page }) => {
  await mockSupport(page);
  for (const width of [360, 390]) {
    const height = 844;
    await page.setViewportSize({ width, height });
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const launcher = page.getByRole("button", { name: launcherName, exact: true });
    await expectInsideViewport(launcher, width, height);
    const launcherBounds = (await launcher.boundingBox())!;
    expect(launcherBounds.width).toBeGreaterThanOrEqual(44);
    expect(launcherBounds.height).toBeGreaterThanOrEqual(44);

    const dialog = await openSupport(page);
    await expectInsideViewport(dialog, width, height);
    expect((await dialog.boundingBox())!.x + (await dialog.boundingBox())!.width).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
    await expectInsideViewport(dialog.getByRole("button", { name: "ادامه گفتگو", exact: true }), width, height);
    await enterContact(dialog);
    for (const name of [closeName, "انتخاب تور", "خرید اقساطی", "رزرو و حساب کاربری", "آماده‌کردن پیام"]) {
      const control = dialog.getByRole("button", { name, exact: true });
      await expectInsideViewport(control, width, height);
      const bounds = (await control.boundingBox())!;
      expect(bounds.width, name).toBeGreaterThanOrEqual(44);
      expect(bounds.height, name).toBeGreaterThanOrEqual(44);
    }
    const input = dialog.getByRole("textbox", { name: "پیام شما", exact: true });
    expect(await input.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
    await input.fill("راهنمایی برای سفر با خانواده ".repeat(25));
    await dialog.getByRole("button", { name: "آماده‌کردن پیام", exact: true }).click();
    await expectInsideViewport(dialog.getByRole("button", { name: closeName, exact: true }), width, height);
    await expectInsideViewport(input, width, height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(launcher).toBeFocused();
  }
});

test("support dialog passes a focused accessibility audit", async ({ page }) => {
  await mockSupport(page);
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  const dialog = await openSupport(page);
  await enterContact(dialog);
  await dialog.getByRole("button", { name: "خرید اقساطی", exact: true }).click();
  await dialog.getByRole("textbox", { name: "پیام شما", exact: true }).fill("لطفاً برای شرایط سفر راهنمایی کنید.");
  await dialog.getByRole("button", { name: "آماده‌کردن پیام", exact: true }).click();
  const audit = await new AxeBuilder({ page }).include("dialog[open]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(audit.violations).toEqual([]);
});
