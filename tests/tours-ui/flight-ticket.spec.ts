import { expect, test } from "@playwright/test";
test.skip(process.env.TEST_COMBINED_TOURS!=="1","Disposable tour fixture required");
test("flight ticket shows the real round trip in bounded desktop and mobile cards",async({page},info)=>{
  await page.goto("/tours/tour-combined");
  const ticket=page.getByRole("region",{name:"اطلاعات رفت‌وبرگشت تور"});
  await expect(ticket.getByRole("heading",{name:"اطلاعات پرواز",exact:true})).toBeVisible();
  await expect(ticket).toContainText("مدت سفر: ۷ شب");
  await expect(ticket).not.toContainText("پرواز مستقیم");
  const outbound=ticket.getByRole("article",{name:"اطلاعات رفت",exact:true});
  const inbound=ticket.getByRole("article",{name:"اطلاعات برگشت",exact:true});
  await expect(outbound).toContainText("تهران");await expect(outbound).toContainText("آنتالیا");
  await expect(inbound).toContainText("تهران");await expect(inbound).toContainText("آنتالیا");
  await expect(outbound).toContainText("ساعت اعلام نشده");
  for(const width of [1440,1024,768,390,360]){
    await page.setViewportSize({width,height:1000});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const t=await ticket.boundingBox(),o=await outbound.boundingBox(),i=await inbound.boundingBox();
    for(const b of [o!,i!]){expect(b.x).toBeGreaterThanOrEqual(t!.x);expect(b.x+b.width).toBeLessThanOrEqual(t!.x+t!.width+1);}
    if(width===1440)expect(Math.abs(o!.y-i!.y)).toBeLessThan(2);
    if(width===390)expect(i!.y).toBeGreaterThan(o!.y+o!.height);
    if(width===1440||width===390)await ticket.screenshot({path:info.outputPath(`flight-ticket-${width}.png`)});
  }
});
