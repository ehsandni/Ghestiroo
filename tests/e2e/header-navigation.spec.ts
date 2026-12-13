import { expect, test, type Locator, type Page } from "@playwright/test";

const ticketChoices = [
  { label: "هواپیما", href: "/home?service=flight" },
  { label: "قطار", href: "/home?service=train" },
  { label: "اتوبوس", href: "/home?service=bus" }
] as const;

const guideLabels = [
  "راهنمای انتخاب تور",
  "شرایط خرید اقساطی",
  "محاسبه‌گر اقساط",
  "پرسش‌های متداول",
  "درباره ما"
];

async function openPage(page: Page, path = "/home") {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(page.locator("header").getByRole("status", { includeHidden: true })).toHaveCount(0);
}

async function expectTicketChoices(links: Locator) {
  await expect(links).toHaveText(ticketChoices.map(({ label }) => label));
  for (const [index, { href }] of ticketChoices.entries()) {
    await expect(links.nth(index)).toHaveAttribute("href", href);
  }
}

test("desktop ticket menu supports hover, keyboard navigation, Escape and outside clicks", async ({ page }) => {
  await openPage(page);
  const navigation = page.getByRole("navigation", { name: "ناوبری اصلی", exact: true });
  const trigger = navigation.getByRole("button", { name: "نوع بلیط", exact: true });
  const menu = navigation.getByRole("menu", { name: "نوع بلیط، زیرمنو", exact: true });
  const items = menu.getByRole("menuitem");

  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.hover();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expectTicketChoices(items);
  await page.locator("main").hover({ position: { x: 20, y: 120 } });
  await expect(menu).not.toBeVisible();

  await trigger.press("ArrowDown");
  await expect(items.nth(0)).toBeFocused();
  await items.nth(0).press("ArrowDown");
  await expect(items.nth(1)).toBeFocused();
  await items.nth(1).press("End");
  await expect(items.nth(2)).toBeFocused();
  await items.nth(2).press("ArrowDown");
  await expect(items.nth(0)).toBeFocused();
  await items.nth(0).press("ArrowUp");
  await expect(items.nth(2)).toBeFocused();
  await items.nth(2).press("Home");
  await expect(items.nth(0)).toBeFocused();
  await items.nth(0).press("Escape");
  await expect(menu).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await trigger.press("ArrowUp");
  await expect(items.nth(2)).toBeFocused();
  await page.locator("main").click({ position: { x: 20, y: 120 } });
  await expect(menu).not.toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

for (const { path, activeLabel } of [
  { path: "/flights", activeLabel: "هواپیما" },
  { path: "/trains", activeLabel: "قطار" },
  { path: "/buses", activeLabel: "اتوبوس" },
  { path: "/contact", activeLabel: null },
  { path: "/contact?product=hotel", activeLabel: null }
]) {
  test(`ticket active state matches the destination and product at ${path}`, async ({ page }) => {
    await openPage(page, path);
    const navigation = page.getByRole("navigation", { name: "ناوبری اصلی", exact: true });
    const trigger = navigation.getByRole("button", { name: "نوع بلیط", exact: true });
    if (activeLabel) await expect(trigger).toHaveClass(/active/);
    else await expect(trigger).not.toHaveClass(/active/);

    await trigger.press("ArrowDown");
    const menu = navigation.getByRole("menu", { name: "نوع بلیط، زیرمنو", exact: true });
    await expectTicketChoices(menu.getByRole("menuitem"));
    await expect(menu.locator('[aria-current="page"]')).toHaveCount(activeLabel ? 1 : 0);
    for (const { label } of ticketChoices) {
      const item = menu.getByRole("menuitem", { name: label, exact: true });
      if (label === activeLabel) {
        await expect(item).toHaveAttribute("aria-current", "page");
        await expect(item).toHaveClass(/active/);
      } else {
        await expect(item).not.toHaveAttribute("aria-current", "page");
        await expect(item).not.toHaveClass(/active/);
      }
    }
  });
}

test("desktop ticket selection closes the menu when the service changes", async ({ page }) => {
  await openPage(page, "/trains");
  const navigation = page.getByRole("navigation", { name: "ناوبری اصلی", exact: true });
  const trigger = navigation.getByRole("button", { name: "نوع بلیط", exact: true });
  const menu = navigation.getByRole("menu", { name: "نوع بلیط، زیرمنو", exact: true });

  await trigger.press("ArrowDown");
  await menu.getByRole("menuitem", { name: "اتوبوس", exact: true }).click();
  await expect(page).toHaveURL(/\/home\?service=bus/);
  await expect(page.locator("header").getByRole("status", { includeHidden: true })).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(menu).not.toBeVisible();

  await trigger.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "اتوبوس", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("menuitem", { name: "قطار", exact: true })).not.toHaveAttribute("aria-current", "page");
  await menu.getByRole("menuitem", { name: "قطار", exact: true }).click();
  await expect(page).toHaveURL(/\/home\?service=train/);
  await expect(page.locator("header").getByRole("status", { includeHidden: true })).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(menu).not.toBeVisible();
});

test("desktop guide keeps its existing links and appends an active about destination", async ({ page }) => {
  await openPage(page);
  const navigation = page.getByRole("navigation", { name: "ناوبری اصلی", exact: true });
  const trigger = navigation.getByRole("button", { name: "راهنمای سفر و خرید اقساطی", exact: true });
  const menu = navigation.getByRole("menu", { name: "راهنمای سفر و خرید اقساطی، زیرمنو", exact: true });

  await trigger.press("ArrowUp");
  await expect(menu.getByRole("menuitem")).toHaveText(guideLabels);
  const about = menu.getByRole("menuitem", { name: "درباره ما", exact: true });
  await expect(about).toHaveAttribute("href", "/about");
  await expect(about).toBeFocused();
  await about.click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(trigger).toHaveClass(/active/);
  await expect(menu).not.toBeVisible();

  await trigger.press("ArrowUp");
  await expect(about).toHaveAttribute("aria-current", "page");
  await expect(about).toHaveClass(/active/);
  await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
});

for (const width of [360, 390, 1024]) {
  test(`ticket and guide accordions navigate and fit a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openPage(page);
    const openMenu = page.locator("header").getByRole("button", { name: "باز کردن منو", exact: true });
    const drawer = page.getByRole("dialog", { name: "ناوبری موبایل", exact: true });
    const ticketTrigger = drawer.getByRole("button", { name: "نوع بلیط", exact: true });
    const guideTrigger = drawer.getByRole("button", { name: "راهنمای سفر و خرید اقساطی", exact: true });
    const ticketMenu = drawer.locator("#mobile-tickets-menu");
    const guideMenu = drawer.locator("#mobile-guide-menu");

    await openMenu.click();
    await ticketTrigger.click();
    await expect(ticketTrigger).toHaveAttribute("aria-expanded", "true");
    await expectTicketChoices(ticketMenu.getByRole("link"));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await guideTrigger.click();
    await expect(ticketTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(ticketMenu).not.toBeVisible();
    await expect(guideMenu.getByRole("link")).toHaveText(guideLabels);
    await expect(guideMenu.getByRole("link").last()).toHaveAttribute("href", "/about");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await ticketTrigger.click();
    await expect(guideTrigger).toHaveAttribute("aria-expanded", "false");
    await ticketMenu.getByRole("link", { name: "اتوبوس", exact: true }).click();
    await expect(page).toHaveURL(/\/home\?service=bus/);
  await expect(page.locator("header").getByRole("status", { includeHidden: true })).toHaveCount(0);
    await expect(drawer).not.toBeVisible();

    await openMenu.click();
    await expect(ticketTrigger).toHaveClass(/active/);
    await ticketTrigger.click();
    await expect(ticketMenu.getByRole("link", { name: "اتوبوس", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(ticketMenu.getByRole("link", { name: "قطار", exact: true })).not.toHaveAttribute("aria-current", "page");
    await ticketMenu.getByRole("link", { name: "قطار", exact: true }).click();
    await expect(page).toHaveURL(/\/home\?service=train/);
  await expect(page.locator("header").getByRole("status", { includeHidden: true })).toHaveCount(0);
    await expect(drawer).not.toBeVisible();

    await openMenu.click();
    await guideTrigger.click();
    await guideMenu.getByRole("link", { name: "درباره ما", exact: true }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(drawer).not.toBeVisible();
    await openMenu.click();
    await expect(guideTrigger).toHaveClass(/active/);
    await expect(ticketTrigger).not.toHaveClass(/active/);
    await guideTrigger.click();
    await expect(guideMenu.getByRole("link", { name: "درباره ما", exact: true })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
