import { readableTourContent, readableTourServices } from "@/lib/tour-readable-content";
import { persianDate, type TourItem } from "./tour-model";
import { TourSymbol, type SymbolName } from "./tour-symbol";
import { TourActions } from "./tour-actions";
import s from "./phone-tour.module.css";

const fa = (n: number) => n.toLocaleString("fa-IR");
const digits = (value:string) => value.replace(/\d/g, n => fa(Number(n)));

export function PhoneTourIntro({tour}: {tour: TourItem}) {
  const overview = tour.summary || [tour.origin && "حرکت از " + tour.origin, tour.destination, tour.nights && fa(tour.nights) + " شب اقامت"].filter(Boolean).join("، ");
  const first = readableTourContent(tour.body)[0];
  const description = !first?.title && first?.paragraphs[0];
  return <section id="tour-intro" className={s.intro} aria-labelledby="tour-intro-title" data-program>
    <h2 id="tour-intro-title"><i><TourSymbol name="star"/></i>معرفی تور</h2>
    {overview && <p>{digits(overview)}</p>}
    {description && description !== overview && <p>{digits(description)}</p>}
    <TourActions title={tour.title}/>
  </section>;
}

function Note({title, hint, icon, children}: {title:string; hint:string; icon:SymbolName; children:React.ReactNode}) {
  return <section className={s.note} data-tone={icon} data-program>
    <header><i><TourSymbol name={icon}/></i><div><small>{hint}</small><h2>{title}</h2></div></header>
    {children}
  </section>;
}

export function PhoneTourStory({tour,children}: {tour:TourItem; children:React.ReactNode}) {
  const blocks = readableTourContent(tour.body);
  const included = readableTourServices(tour.services);
  const outside = blocks.filter(b=>b.title?.includes("خارج از برنامه"));
  const extra = blocks.filter(b=>!outside.includes(b)).map(block=>[
    block.title,...(block === blocks[0] && !block.title ? block.paragraphs.slice(1) : block.paragraphs),...block.items
  ].filter(Boolean).join("\n")).filter(Boolean);
  const questions = [
    ["چطور تور رزرو کنم؟","بازهٔ سفر، هتل و تعداد مسافران را انتخاب کنید. پس از بررسی قیمت، مراحل درخواست را ادامه دهید. ثبت درخواست به معنی رزرو قطعی نیست."],
    ["آیا امکان هماهنگی تلفنی وجود دارد؟","برای بررسی ظرفیت و تاریخ سفر از بخش تماس با ما با کارشناسان قسطی‌رو در ارتباط باشید."],
    ["قیمت تور شامل چه خدماتی است؟", included.join("، ") || "جزئیات خدمات و هزینه‌های این پکیج را پیش از پرداخت با کارشناس بررسی کنید."],
    ["چه روش‌هایی برای پرداخت وجود دارد؟",tour.terms || "روش‌های پرداخت قابل استفاده برای هر انتخاب را در مرحلهٔ بررسی قیمت ببینید."],
    ["شرایط کنسلی تور چیست؟",tour.refund || "شرایط استرداد این تور را پیش از ثبت درخواست از کارشناس دریافت کنید."],
    ["بازگشت وجه چقدر زمان می‌برد؟","زمان استرداد به شرایط رزرو بستگی دارد. برای پیگیری با شمارهٔ درخواست خود با پشتیبانی تماس بگیرید."],
    ["برای سفر چه مدارکی لازم است؟",tour.documents || "فهرست مدارک را با توجه به مقصد و تاریخ سفر از کارشناسان دریافت کنید."],
  ];
  return <>
    <div className={s.tracked}>
    {children}
    <div className={s.story}>
    {!!tour.itinerary.length && <section id="tour-route" className={s.route} data-program>
      <header><i><TourSymbol name="map" size={20}/></i><h2>مسیر سفر</h2><small>{fa(tour.itinerary.length)} مرحله</small></header>
      <ol>{tour.itinerary.map((step,i)=><li key={i}>
        <span>{fa(i+1)}</span><h3>{digits(step.title)}</h3>
        {step.city && <div><TourSymbol name="pin"/>{step.city}</div>}
        {(!!step.days || !!step.nights) && <dl>
          {!!step.days && <div><dt>مدت</dt><dd>{fa(step.days)} روز</dd></div>}
          {!!step.nights && <div><dt>اقامت</dt><dd>{fa(step.nights)} شب</dd></div>}
        </dl>}
        {step.body && <p>{digits(step.body)}</p>}
      </li>)}</ol>
    </section>}
    <div id="tour-rules" className={s.rules}>
      <Note title="مدارک لازم" hint="پیش از حرکت آماده کنید" icon="file">
        <ul>{(tour.documents || questions[6][1]).split(/\n+/).filter(Boolean).map((text,i)=><li key={i}>{text}</li>)}</ul>
      </Note>
      <Note title="توضیحات تکمیلی تور" hint="نکات مهم سفر" icon="book">
        {extra.map((text,i)=><p key={i}>{digits(text)}</p>)}
        {tour.custom.map(field=><div key={field.label}><h3>{field.label}</h3><p>{field.value}</p></div>)}
        {tour.terms && <><h3>شرایط پرداخت اقساطی</h3><p>{tour.terms}</p></>}
        {tour.payment?.validUntil && <p>اعتبار پیشنهاد پایه تا {persianDate(tour.payment.validUntil)}</p>}
        <p>ثبت درخواست به معنی رزرو قطعی نیست. ظرفیت و جزئیات سفر پیش از ادامهٔ فرایند بررسی می‌شوند.</p>
      </Note>
      <Note title="قوانین لغو و استرداد" hint="پیش از رزرو بررسی کنید" icon="shield"><p>{questions[4][1]}</p></Note>
      {!!included.length && <Note title="خدمات داخل برنامه" hint="همراه این پکیج" icon="yes">
        <ul>{included.map((item,i)=><li key={i}>{item}</li>)}</ul>
      </Note>}
      {outside.some(block=>block.items.length || block.paragraphs.length) && <Note title="خدمات خارج از برنامه" hint="نیازمند هماهنگی جداگانه" icon="no">
        <ul>{outside.flatMap(b=>[...b.paragraphs,...b.items]).map((item,i)=><li key={i}>{digits(item)}</li>)}</ul>
      </Note>}
    </div>
    </div>
    </div>
    <div className={s.story}>
    <section className={s.faq}><h2>سوالات متداول</h2>
      {questions.map(([question,answer],i)=><details key={question}>
        <summary><i><TourSymbol name="help" size={21}/></i>{question}<TourSymbol name="down"/></summary>
        <p>{answer} {i===1 && <a href="/contact">تماس با ما</a>}</p>
      </details>)}
    </section>
    </div>
  </>;
}
