import { expect, test, type Locator, type Page } from "@playwright/test";

// Exercise the visible controls; submitted money/date/time values are hidden
// by the existing catalog enhancements, and city fields are selects.
async function setField(page: Page, input: Locator, value: string) {
  const section = input.locator('xpath=ancestor::details[1]');
  if (await section.count() && !await section.evaluate(el => (el as HTMLDetailsElement).open))
    await section.locator('summary').first().click();
  if (await input.evaluate(el => el.tagName === 'SELECT')) {
    await input.selectOption(value);
    return;
  }
  const enhanced = await input.getAttribute('data-enhanced');
  if (enhanced === 'money') {
    await input.locator('..').locator('[data-display-for="amount"]').fill(value);
  } else if (enhanced === 'date') {
    await input.locator('..').getByRole('button', { name: 'باز کردن تقویم شمسی', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'انتخاب تاریخ شمسی', exact: true });
    if (!value) await dialog.getByRole('button', { name: 'پاک کردن', exact: true }).click();
    else {
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',
        { year:'numeric', month:'numeric', day:'numeric', timeZone:'UTC' })
        .formatToParts(new Date(value+'T12:00:00Z')).map(part => [part.type, part.value]));
      await dialog.getByRole('combobox', { name:'سال شمسی' }).selectOption(parts.year);
      await dialog.getByRole('combobox', { name:'ماه شمسی' }).selectOption(parts.month);
      const day = new Intl.NumberFormat('fa-IR', {useGrouping:false}).format(Number(parts.day));
      await dialog.getByRole('group', { name:'روزهای ماه' }).getByRole('button').filter({hasText:new RegExp('^'+day+'$')}).click();
    }
  } else if (enhanced === 'time') {
    await input.locator('..').locator('.time-control button').click();
    const dialog = page.locator('[data-time-dialog]');
    const [hour, minute] = value.split(':');
    await dialog.getByRole('listbox', {name:'ساعت',exact:true}).selectOption(hour);
    await dialog.getByRole('listbox', {name:'دقیقه',exact:true}).selectOption(minute);
    await dialog.getByRole('button', {name:'تأیید ساعت',exact:true}).click();
  } else await input.fill(value);
  await expect(input).toHaveValue(value);
}

test('company drawer selects existing logos and clears a company of the wrong transport', async ({page}) => {
  await page.goto('/admin/catalog/tickets?edit=logo-flight');
  const form=page.locator('[data-travel-editor]');
  const trigger=form.getByRole('button',{name:'انتخاب شرکت حمل‌ونقل',exact:true});
  const original=await form.locator('[name="airline"]').inputValue();
  await trigger.click();
  const drawer=page.getByRole('dialog',{name:'انتخاب شرکت',exact:true});
  await drawer.getByRole('searchbox').fill('هواپیمایی لوگو');
  await expect(drawer.getByRole('button',{name:'انتخاب هواپیمایی لوگو',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await drawer.getByRole('searchbox').fill('هواپیمایی لوگو');
  await drawer.getByRole('button',{name:'انتخاب هواپیمایی لوگو',exact:true}).click();
  await expect(form.locator('[name="airline"]')).toHaveValue(original);
  await expect(form.locator('#editor-carrier [data-preview-logo]')).toHaveAttribute('src',/11111111111111111111111111111111/);
  await form.locator('[name="transport"]').selectOption('bus');
  await expect(form.locator('[name="airline"]')).toHaveValue('');
  await trigger.click();
  await drawer.getByRole('searchbox').fill('اتوبوس لوگو');
  await drawer.getByRole('button',{name:'انتخاب اتوبوس لوگو',exact:true}).click();
  await expect(form.locator('#editor-carrier [data-preview-heading]')).toHaveText('اتوبوس لوگو');
});

test.beforeEach(async ({ page }) => {
  await page.goto('/admin/login');
  await page.locator('[name="username"]').fill('logotest');
  await page.locator('[name="password"]').fill('Logo-test-only-Password-4689');
  await page.getByRole('button', {name:'ورود به پنل'}).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test('flight sections, live route, company logo and conditional return keep the same save contract', async ({page}) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/admin/catalog/tickets?edit=logo-flight');
  const form = page.locator('[data-travel-editor]');
  await expect(form.locator('[data-editor-section="return"]')).toBeHidden();
  await setField(page, form.locator('[name="origin"]'), 'شیراز');
  const route = form.locator('#editor-route');
  await expect(route.locator('[data-preview-origin]')).toHaveText('شیراز');
  await expect(route.locator('[data-preview-logo]')).toHaveAttribute('src', /11111111111111111111111111111111/);
  await expect.poll(() => route.locator('[data-preview-logo]').evaluate((i:HTMLImageElement)=>i.naturalWidth)).toBeGreaterThan(0);
  await form.locator('[name="trip_type"]').selectOption('round-trip');
  await expect(form.locator('#editor-return')).toBeVisible();
  await setField(page, form.locator('[name="return_time"]'), '18:30');
  await expect(form.locator('#editor-return [data-preview-return-info]')).toContainText('18:30');
  await form.locator('[name="trip_type"]').selectOption('one-way');
  await expect(form.locator('#editor-return')).toBeHidden();
  await form.locator('[name="scope"]').selectOption('international');
  await expect(form.locator('[name="origin_country"]')).toBeEnabled();
  await form.locator('[name="scope"]').selectOption('domestic');
  await expect(form.locator('[name="origin_country"]')).toBeDisabled();
  await setField(page, form.locator('[name="price_valid_until"]'), '');
  await expect(form.locator('#editor-pricing [data-preview-total]')).toHaveText('۱۲٬۰۰۰٬۰۰۰ تومان');
  await setField(page, form.locator('[name="price_valid_until"]'), '2000-01-01');
  await expect(form.locator('#editor-pricing [data-preview-total]')).toHaveText('استعلام قیمت و اقساط');
  await setField(page, form.locator('[name="price_valid_until"]'), '2030-01-09');
  await expect(form.locator('[name="title"]')).toHaveAttribute('readonly', '');
  await expect(form.locator('[name="title"]')).toHaveValue(/شیراز/);
  await form.locator('[data-manual-title]').check();
  await form.locator('[name="title"]').fill('<img src=x onerror=alert(1)>');
  await setField(page, form.locator('[name="origin"]'), 'تهران');
  await expect(form.locator('[name="title"]')).toHaveValue('<img src=x onerror=alert(1)>');
  await expect(form.locator('[data-preview-card] img[src="x"]')).toHaveCount(0);
  await form.getByRole('button', {name:'ذخیره محتوا', exact:true}).click();
  await expect(page).toHaveURL(/notice=/);
  await page.goto('/admin/catalog/tickets?edit=logo-flight');
  await expect(page.locator('[data-manual-title]')).toBeChecked();
  await expect(page.locator('[name="title"]')).toHaveValue('<img src=x onerror=alert(1)>');
  await page.locator('[data-manual-title]').uncheck();
  await expect(page.locator('[name="title"]')).toHaveValue(/تهران.*یک‌طرفه/);
  await page.locator('[name="trip_type"]').selectOption('round-trip');
  await expect(page.locator('[name="title"]')).toHaveValue(/رفت‌وبرگشت/);
  expect(errors).toEqual([]);
});

test('tour image and repeated rows preview instantly without saving or showing private notes', async ({page}) => {
  await page.goto('/admin/catalog/tours');
  const form = page.locator('[data-travel-editor]');
  await form.locator('[name="title"]').fill('تور آزمایشی نمایش');
  await expect(form.locator('#editor-identity [data-preview-heading]')).toHaveText('تور آزمایشی نمایش');
  await form.locator('[name="scope"]').selectOption('domestic');
  await form.locator('[name="transport"]').selectOption('bus');
  await form.locator('[data-field="departures"] [data-add-row]').click();
  await setField(page, form.locator('[data-key="departure"]'), '2030-01-20');
  await expect(form.locator('#editor-schedule [data-preview-detail-fields]')).toContainText(new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium',timeZone:'UTC'}).format(new Date('2030-01-20T12:00:00Z')));
  await expect(form.locator('[data-key="flight_number"]')).toBeHidden();
  await form.locator('[data-field="departures"] .danger').click();
  await expect(form.locator('#editor-schedule [data-preview-detail-fields]')).not.toContainText('تاریخ رفت');
  await form.locator('[name="image"]').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});
  await expect(form.locator('#editor-media [data-preview-photo]')).toHaveAttribute('src', /^data:image\/png/);
  await expect.poll(() => form.locator('#editor-media [data-preview-photo]').evaluate((i:HTMLImageElement)=>i.naturalWidth)).toBeGreaterThan(0);
  await form.locator('[name="internal_note"]').fill('PRIVATE-EDITOR-NOTE');
  await expect(form.locator('#editor-publish [data-preview-card]')).not.toContainText('PRIVATE-EDITOR-NOTE');
  await page.reload();
  await expect(page.locator('[name="title"]')).toHaveValue('');
});

test('hotel preview matches the existing comparison table and keeps custom structures available', async ({page}) => {
  await page.goto('/admin/catalog/hotels');
  const form = page.locator('[data-travel-editor]');
  await form.locator('[name="title"]').fill('هتل آرام');
  await setField(page, form.locator('[name="city"]'), 'شیراز');
  await form.locator('[name="stars"]').fill('4');
  await expect(form.locator('#editor-location [data-preview-hotel]')).toContainText('شیراز');
  await expect(form.locator('#editor-location [data-preview-hotel]')).toContainText('هتل آرام');
  await form.locator('[name="scope"]').selectOption('international');
  await expect(form.locator('[name="country"]')).toBeVisible();
  await expect(form.locator('[name="reception_documents"]')).toBeHidden();
  await form.locator('[name="scope"]').selectOption('domestic');
  await expect(form.locator('[name="country"]')).toBeHidden();
  await expect(form.locator('[name="reception_documents"]')).toBeVisible();
});

test('destination form keeps geo content and tour preview hides an incompatible currency', async ({page}) => {
  await page.goto('/admin/catalog/destinations');
  await page.locator('[name="title"]').fill('مقصد آزمایشی');
  await page.locator('[name="body"]').fill('معرفی شهر و زمان مناسب سفر');
  await page.locator('[data-geo-form] [name="country"]').selectOption('logo-country-ir');
  await expect(page.getByRole('heading', {name:'افزودن شهر و مقصد',exact:true})).toBeVisible();
  await expect(page.locator('[name="title"]')).toHaveValue('مقصد آزمایشی');
  await expect(page.locator('[name="body"]')).toHaveValue('معرفی شهر و زمان مناسب سفر');
  await page.goto('/admin/catalog/tours');
  await page.locator('[data-travel-editor] [name="scope"]').selectOption('domestic');
  await page.locator('[name="price_mode"]').selectOption('installments');
  for (const [key, entry] of Object.entries({price_basis:'هر نفر',price_source:'TEST ONLY',price_valid_until:'2030-01-01',down_payment:'3000000',monthly_payment:'1000000'})) {
    await setField(page, page.locator(`[name="${key}"]`), entry);
  }
  await expect(page.locator('#editor-pricing [data-preview-total]')).toHaveText('۱۵٬۰۰۰٬۰۰۰ تومان');
  await page.locator('[data-travel-editor] [name="scope"]').selectOption('international');
  await expect(page.locator('#editor-pricing [data-preview-total]')).toHaveText('استعلام قیمت و اقساط');
});

test('rail quote comes from current server rules and never persists preview edits', async ({page}) => {
  await page.goto('/admin/catalog/trains?edit=rail-test-out');
  const form = page.locator('[data-travel-editor]');
  const preview = form.locator('#editor-pricing');
  await setField(page, form.locator('[name="adult_fare"]'), '3000000');
  await expect(preview.locator('[data-preview-total]')).toHaveText('۳٬۷۵۶٬۰۰۰ تومان');
  await expect(preview.locator('[data-preview-heading]')).toHaveText('شرکت ریلی آزمایشی');
  await form.locator('[name="tariff_confirmed"]').uncheck();
  await expect(preview.locator('[data-preview-total]')).toHaveText('استعلام قیمت و اقساط');
  await page.reload();
  await expect(page.locator('[name="adult_fare"]')).toHaveValue('2000000');
});

test('bus preview respects foreign local times and shows current quote instead of a stale response', async ({page}) => {
  await page.goto('/admin/buses/services?edit=bus-foreign');
  const form = page.locator('[data-travel-editor]');
  await setField(page, form.locator('[name="cash_price"]'), '200');
  const preview = form.locator('[data-editor-preview]').first();
  await expect(preview.locator('[data-preview-destination]')).toHaveText('استانبول');
  await expect(preview.locator('[data-preview-arrival]')).toHaveText('۰۹:۰۰');
  await expect(preview.locator('[data-preview-total]')).toHaveText('۲۵۲ دلار');
  await form.locator('[name="scope"]').selectOption('domestic');
  await expect(form.locator('[data-bus-field="international_terms"]')).toBeHidden();
  await expect(preview.locator('[data-preview-total]')).toHaveText('استعلام قیمت و اقساط');
  await expect(preview.locator('[data-preview-validity]')).not.toBeEmpty();
});

test('editor stays within mobile viewport and finance/users do not load its assets', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/admin/catalog/tickets?edit=logo-flight');
  await page.locator('#editor-route summary').click();
  await expect.poll(() => page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#editor-route').screenshot({path:'test-results/catalog-editor-mobile.png'});
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('#editor-route').screenshot({path:'test-results/catalog-editor-desktop.png'});
  for (const path of ['/admin/users','/admin/installments','/admin/queue/guarantees']) {
    await page.goto(path);
    await expect(page.locator('script[src*="catalog-editor"], [data-travel-editor]')).toHaveCount(0);
  }
});
