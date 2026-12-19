import Link from "next/link";
import type { HotelContent } from "./hotel-model";
import type {TravelRegion} from "@/lib/travel-discovery";
import s from "./phone-hotel-guide.module.css";

const topics = [
  ["موقعیت هتل را بسنج", "فاصلهٔ هتل تا دیدنی‌ها و مسیرهای رفت‌وآمد را بررسی کن. شهر و منطقهٔ هتل را در صفحهٔ جزئیات ببین."],
  ["اتاق و خدمات را مقایسه کن", "تعداد مهمانان، نوع اتاق و وعده‌های غذایی را با نیاز سفرت تطبیق بده. تعداد ستاره به‌تنهایی همهٔ خدمات هتل را مشخص نمی‌کند."],
  ["شرایط اقامت را پیش از رزرو بخوان", "تاریخ ورود و خروج، مبلغ نهایی، خدمات شامل نرخ و قوانین لغو را بررسی کن. برای موارد اعلام‌نشده از کارشناس سفر بپرس."]
];

export function PhoneHotelGuide({ region, items = [] }: { region?: TravelRegion; items?: HotelContent[] }) {
  const entries = items.length ? items.map(item => ({
    id: item.id, title: item.title, text: [item.summary, item.body].filter(Boolean).join("\n"),
  })) : topics.map(([title, text]) => ({ id: title, title, text }));
  return <section className={s.guide} aria-labelledby="phone-hotel-guide-title">
    <header className={s.header}>
      <div><h2 id="phone-hotel-guide-title">{region ? "راهنمای اقامت در "+region.name : "راهنمای انتخاب هتل"}</h2>
      <p>اقامتی متناسب با سبک سفر تو</p></div>
      <svg viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M40 23c-9-6-20-7-31-4v40c11-3 22-2 31 4 9-6 20-7 31-4V19c-11-3-22-2-31 4Z"/>
        <path d="M40 23v40M15 66c9-1 18 0 25 4 7-4 16-5 25-4" opacity=".55"/>
        <path d="M17 51V30h15v21M15 51h19M21 34h1m4 0h1m-6 5h1m4 0h1M22 51v-7h5v7"/>
        <path d="M49 32h14M49 39h14M49 46h10" opacity=".65"/>
        <path d="m55 8 1.8 3.7 4.1.6-3 2.9.7 4.1-3.6-1.9-3.6 1.9.7-4.1-3-2.9 4.1-.6Z" fill="var(--pink)" stroke="var(--pink)"/>
      </svg>
    </header>
    <div className={s.body}>
      <p className={s.intro}>پیش از انتخاب، موقعیت، خدمات و شرایط اقامت را کنار هم ببین.</p>
      {region?.body && <details className={s.destination}><summary>دربارهٔ {region.name} و نکات سفر<span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></summary>
        <div className={s.prose}>{region.body.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map((line,i)=>
          /^(جاذبه‌ها|جاذبه ها|بهترین زمان سفر|نکات سفر|آب و هوا|حمل و نقل|دسترسی)[：:]?$/.test(line)
          ? <h3 key={i}>{line.replace(/[：:]$/,"")}</h3>
          : <p key={i}>{line}</p>
        )}</div>
      </details>}
      <div className={s.topics}>{entries.map(({id,title,text},i)=><details key={id} open={i===0}>
        <summary><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d={i===0?"M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0":i===1?"M3 19V5m0 11h18v3M3 12h18v4M7 12V8h13v4":"M8 4H5v17h14V4h-3M8 2h8v5H8ZM8 12h8M8 16h6"}/>
        </svg><h3>{title}</h3><span aria-hidden="true">+</span></summary><p>{text}</p>
      </details>)}</div>
      <footer><span>برای انتخاب اقامت همراهت هستیم.</span><Link href="/contact?product=hotel">مشاورهٔ هتل <span aria-hidden="true">←</span></Link></footer>
    </div>
  </section>;
}
