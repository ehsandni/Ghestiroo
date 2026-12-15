import { chromium } from '@playwright/test';
import { createHmac, createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
const base = 'http://127.0.0.1:18442';
const key = process.env.GHESTIROO_CATALOG_WEBHOOK_SECRET;
assert.equal(key, 'synthetic-ghestiroo-catalog-key-for-test', 'Run against the local fixture only.');
const logo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
const hash = createHash('sha256').update(logo).digest('hex');
const flight = (id, origin, destination, date, capacity) => ({
  id: 'product-' + id, kind: 'ticket', enabled: true, flight: {
    id, originId: origin, destinationId: destination, originName: origin === 'THR' ? 'تهران' : 'مشهد',
    destinationName: destination === 'MHD' ? 'مشهد' : 'تهران', international: false,
    departureAt: date + 'T20:45:00Z', arrivalAt: date + 'T22:00:00Z', remainingCapacity: capacity,
    carrierName: 'ایرلاین آزمایشی آوینا', serviceNumber: 'SYN1121', status: 'ACTIVE',
    originAirport: {iataCode: origin, name: 'فرودگاه ' + origin},
    destinationAirport: {iataCode: destination, name: 'فرودگاه ' + destination},
    cabinClassCode: 'ECONOMY', baggageAllowanceKg: '20', standaloneSalePrice: {amount: '12500000', currencyCode: 'IRR'},
    carrierLogoUrl: 'https://ghestiroo.ir/api/v1/erp/airline-logos/' + hash,
  },
});
const outbound = flight('outbound', 'THR', 'MHD', '2099-11-20', 4);
const returning = flight('return', 'MHD', 'THR', '2099-11-21', 2);
outbound.flight.roundTripSalePrices = [{returnOfferId: 'return', amount: '20000000', currencyCode: 'IRR'}];
const rev = Date.now();
const send = async (revision, rows) => {
  const payload = JSON.stringify({site:'ghestiroo',version:1,revision,data:rows,airlineLogos:[{sha256:hash,mimeType:'image/png',dataBase64:logo.toString('base64')}]});
  const stamp = String(Math.floor(Date.now()/1000));
  const sig = createHmac('sha256',key).update(stamp+'.'+payload).digest('hex');
  const result = await fetch(base+'/api/v1/erp/catalog-delivery',{method:'POST',headers:{'x-erp-timestamp':stamp,'x-erp-signature':sig,'Content-Type':'application/json'},body:payload});
  assert.equal(result.status,200,await result.clone().text());
  assert.equal((await result.json()).revision,revision);
};
const route = new URLSearchParams({scope:'domestic',origin:'THR',destination:'MHD',departure:'2099-11-21',results:'1'});
const url = base + '/flights?' + route;
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  await fetch(url);
  await fetch(base+'/api/v1/erp/catalog-delivery',{method:'POST'});
  const t = performance.now();
  await send(rev, [outbound,returning]);
  const page = await browser.newPage({viewport:{width:1280,height:900},locale:'fa-IR'});
  await page.goto(url, { waitUntil: 'load' });
  const card = page.getByRole('article',{name:'تهران به مشهد',exact:true});
  await card.waitFor();
  console.log('Signed POST to main results visible, including navigation (ms):',Math.round(performance.now()-t));
  assert.match(await card.innerText(),/00:15/);
  for (let attempt=0; attempt<3 && !await page.getByRole('dialog').count(); attempt++) {
    await card.getByRole('button',{ name:/^(مشاهده و خرید بلیت|جزئیات پرواز)$/ }).click();
    if (!await page.getByRole('dialog').count()) await page.waitForTimeout(1200);
  }
  await page.getByRole('dialog').getByText('ساعت‌ها به وقت تهران است.').waitFor();
  assert.match(await page.getByRole('dialog').innerText(),/۲۰ کیلوگرم/);
  assert.match(await page.getByRole('dialog').innerText(),/فرودگاه THR/);
  assert.equal((await fetch(base+'/api/v1/erp/airline-logos/'+hash)).status,200);
  const wrongDay = new URLSearchParams(route); wrongDay.set('departure','2099-11-20');
  await page.goto(base + '/flights?' + wrongDay);
  assert.equal(await card.count(),0);
  const reverse = new URLSearchParams(route); reverse.set('origin','MHD'); reverse.set('destination','THR');
  await page.goto(base + '/flights?' + reverse);
  assert.equal(await card.count(),0);
  const round = new URLSearchParams(route); round.set('trip_type','round-trip'); round.set('return_date','2099-11-22');
  const mobile = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'fa-IR'});
  await mobile.goto(base + '/flights?' + round, { waitUntil: 'load' });
  const mobileCard = mobile.getByRole('article',{name:/پرواز تهران به مشهد/});
  await mobileCard.waitFor();
  assert.doesNotMatch(await mobileCard.innerText(),/صندلی/);
  const inquiry = mobileCard.getByRole('link',{name:/تماس برای استعلام پرواز تهران به مشهد/});
  assert.match(await inquiry.getAttribute('href'),/^tel:\+?[0-9]+$/);
  const flightLegs = mobileCard.getByRole('button',{name:'جزئیات پرواز'});
  assert.equal(await flightLegs.count(),2);
  await flightLegs.last().press('Enter');
  assert.equal(await flightLegs.last().getAttribute('aria-expanded'),'true');
  assert.equal(await flightLegs.first().getAttribute('aria-expanded'),'false');
  assert.match(await mobileCard.innerText(),/بار مجاز/);
  await flightLegs.last().press('Enter');
  assert.equal(await flightLegs.last().getAttribute('aria-expanded'),'false');
  assert.equal(await mobile.getByRole('group',{name:'روز پرواز'}).count(),0);
  // Day navigation is part of the desktop design only.
  const rail = page.getByRole('group',{name:'روز پرواز'});
  await page.goto(base + '/flights?' + round, { waitUntil: 'load' });
  assert.match(await rail.getByRole('button',{pressed:true}).innerText(),/21 Nov/);
  await rail.getByRole('button',{name:'ماه بعد'}).click();
  assert.equal(await rail.getByRole('button',{pressed:true}).count(),0);
  await rail.getByRole('button',{name:'ماه قبل'}).click();
  await rail.getByRole('button',{pressed:true}).waitFor();
  await page.goto(url);
  const cabin = page.getByRole('group',{name:'حداقل بار مجاز'});
  await cabin.getByRole('checkbox',{name:'۳۰ کیلوگرم'}).check();
  assert.equal(await card.count(),0);
  await cabin.getByRole('button',{name:'پاک کردن انتخاب‌ها'}).click();
  await card.waitFor();
  await page.getByText('نمودار نتایج').click();
  await page.getByRole('figure').filter({hasText:'ساعت رسیدن'}).waitFor();
  const priceStarted = performance.now();
  outbound.flight.standaloneSalePrice.amount = '11500000';
  outbound.flight.remainingCapacity = 3;
  await send(rev+1,[outbound,returning]);
  await page.reload();
  assert.match(await card.innerText(),/۱۱٬۵۰۰٬۰۰۰ ریال/);
  assert.match(await card.innerText(),/۳ صندلی/);
  console.log('Price and capacity refresh (ms):', Math.round(performance.now() - priceStarted));
  const stopStarted = performance.now();
  await send(rev+2,[{...outbound,salesStopped:true},returning]);
  await page.reload();
  assert.equal(await card.count(),0);
  console.log('Sales stop refresh (ms):', Math.round(performance.now() - stopStarted));
  await send(rev+3,[outbound,returning]);
  await page.reload();
  await card.waitFor();
  const unpublishStarted = performance.now();
  await send(rev+4,[{...outbound,enabled:false},returning]);
  await page.reload();
  assert.equal(await card.count(),0);
  console.log('Unpublish refresh (ms):', Math.round(performance.now() - unpublishStarted));
  console.log('Desktop/mobile, route/day, baggage filter, currency, pair capacity, logos, price, stop and unpublish passed.');
  if (process.argv.includes('--keep-sample')) {
    await send(rev + 5, [outbound, returning]);
    await page.goto(url);
    await card.waitFor();
    console.log('Local test search:', url);
  }
} finally { await browser.close(); }
