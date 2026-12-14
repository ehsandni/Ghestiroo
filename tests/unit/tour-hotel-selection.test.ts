import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { TourPartySelector } from "@/app/tours/tour-party-selector";
import { PaymentModeChoice } from "@/components/payment-mode-choice";
import type { DatedConfiguration, Party } from "@/lib/dated-tour";

const party:Party={double:1,single:0,extra:0,child_bed:0,child_no_bed:0,infant:0};
const hotel:DatedConfiguration["hotels"][number]={id:"rate",hotel_id:"hotel",departure_id:"date",title:"Test hotel",image:"",stars:5,room:"Double",board:"UALL",location:"Lara",categories:[{group:"double",label:"double",components:[{amount:"402",currency:"USD"},{amount:"42000000",currency:"IRT"}]},{group:"single",label:"single",components:[{amount:"636",currency:"USD"}]}]};

describe("tour passenger selection",()=>{
  it("renders editable counts under server tariffs and prevents removing the last adult",()=>{
    const html=renderToStaticMarkup(createElement(TourPartySelector,{hotel,party,onChange:()=>{},disabled:false}));
    expect(html).toContain("$۴۰۲");expect(html).toContain("۴۲٬۰۰۰٬۰۰۰ تومان");
    expect(html).toMatch(/aria-label="کاهش بزرگسال در اتاق دوتخته"[^>]*disabled/);
    expect(html).toMatch(/aria-label="افزایش کودک با تخت"[^>]*disabled/);
    expect(html).not.toContain("<select");
    expect(html).not.toContain("تخت اضافه");
  });
  it("blocks all increases at nine people without hiding their quoted prices",()=>{
    const html=renderToStaticMarkup(createElement(TourPartySelector,{hotel,party:{...party,double:9},onChange:()=>{},disabled:false}));
    expect(html).toMatch(/aria-label="افزایش بزرگسال در اتاق دوتخته"[^>]*disabled/);
    expect(html).toMatch(/aria-label="افزایش بزرگسال در اتاق یک‌تخته"[^>]*disabled/);
    expect(html).toContain("$۶۳۶");
  });
  it("shows the cash choice as a radio preference rather than a payment confirmation",()=>{
    const html=renderToStaticMarkup(createElement(PaymentModeChoice,{value:"cash",onChange:()=>{}}));
    expect(html).toContain("خرید نقدی");expect(html).toContain("بدون سود و چک");
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain("پیش از تأیید خرید دوباره بررسی");
  });
});

it("enables priced child and infant rows only with an adult and preserves the last accompanying adult",()=>{
  const familyHotel = {...hotel,categories:[...hotel.categories,...(["child_bed","child_no_bed","infant"] as const).map(group=>({...hotel.categories[0],group}))]};
  const render = (double:number, infant=0)=>renderToStaticMarkup(createElement(TourPartySelector,{
    hotel:familyHotel,inline:true,party:{...party,double,infant},disabled:false,onChange:()=>{}
  }));
  for (const label of ["کودک با تخت","کودک بدون تخت","نوزاد"]) {
    const blocked=new RegExp('aria-label="افزودن '+label+'"[^>]*disabled');
    expect(render(0)).toMatch(blocked);
    expect(render(2)).not.toMatch(blocked);
    expect(render(8,1)).toMatch(blocked);
  }
  expect(render(2)).not.toMatch(/aria-label="کم کردن یک اتاق دوتخته"[^>]*disabled/);
  expect(render(2,1)).toMatch(/aria-label="کم کردن یک اتاق دوتخته"[^>]*disabled/);
  expect(render(8)).toMatch(/aria-label="افزودن یک اتاق دوتخته"[^>]*disabled/);
});

it("keeps all five mobile rows visible when only adult fares are published",()=>{
  const html=renderToStaticMarkup(createElement(TourPartySelector,{hotel,inline:true,party:{...party,double:2},onChange:()=>{},disabled:false}));
  expect(html.match(/role="group"/g)).toHaveLength(5);
  for(const label of ["کودک با تخت","کودک بدون تخت","نوزاد"]) {
    expect(html).toContain("<strong>"+label+(label==="نوزاد" ? " (زیر ۲ سال)" : label==="کودک با تخت" ? " (۶ تا ۱۲ سال)" : " (۲ تا ۶ سال)")+"</strong>");
    for(const action of ["افزودن","کم کردن"]) {
      expect(html).toMatch(new RegExp('aria-label="'+action+' '+label+'"[^>]*disabled'));
    }
  }
  expect(html.match(/به‌دلیل نبود نرخ، قابل انتخاب نیست/g)).toHaveLength(3);
});
