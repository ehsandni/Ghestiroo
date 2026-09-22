import Link from "next/link";

const faqs = [
  ["چطور تورهای اقساطی را ببینم؟", "از منوی «تور ها» وارد «تمام تور ها» شو و شرایط هر پیشنهاد را قبل از ادامه بررسی کن."],
  ["پیش از ثبت درخواست چه مبلغ‌هایی را می‌بینم؟", "قیمت پایه، پیش‌پرداخت، تعداد و مبلغ اقساط، کارمزد و کل تعهد نمایش داده می‌شوند."],
  ["آیا انتخاب تور به معنی خرید قطعی است؟", "خیر. قیمت و ظرفیت پیش از ایجاد تعهد نهایی دوباره بررسی می‌شود."],
  ["برای سوال درباره اقساط با چه کسی تماس بگیرم؟", "از شماره تماس در هدر استفاده کن؛ شماره کپی می‌شود و صفحه تماس باز خواهد شد."]
];

export default function FaqPage() {
  return <section className="page-section"><div className="container narrow"><div className="page-heading"><span className="eyebrow">سوالات متداول</span><h1>پاسخ‌های کوتاه، پیش از شروع سفر</h1><p>اگر پاسخ سوالت را اینجا پیدا نکردی، با پشتیبانی تماس بگیر.</p></div><div className="faq-list">{faqs.map(([question, answer], index) => <details key={question} open={index === 0}><summary>{question}</summary><p>{answer}</p></details>)}</div><Link className="primary-button" href="/contact">تماس با ما</Link></div></section>;
}
