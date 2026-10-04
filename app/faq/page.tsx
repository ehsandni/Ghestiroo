import Link from "next/link";
import { installmentDurationLabel } from "@/lib/installment-options";

const faqs = [
  ["چطور تورهای اقساطی را ببینم؟", "از منوی «تور ها» وارد «تمام تور ها» شو و شرایط هر پیشنهاد را قبل از ادامه بررسی کن."],
  ["روش خرید اقساطی چگونه است؟", `ابتدا یک پیش‌پرداخت انجام می‌دهی و باقی مبلغ را در دورهٔ ${installmentDurationLabel} ماهه پرداخت می‌کنی.`],
  ["چند فقره چک لازم است؟", "فقط یک فقره چک تضمین دریافت می‌شود. مبلغ آن بر اساس مدت اقساط محاسبه خواهد شد و فرمول دقیق به‌زودی اضافه می‌شود."],
  ["آیا انتخاب تور به معنی خرید قطعی است؟", "خیر. قیمت و ظرفیت پیش از ایجاد تعهد نهایی دوباره بررسی می‌شود."],
  ["برای سوال درباره اقساط با چه کسی تماس بگیرم؟", "از شماره تماس در هدر استفاده کن؛ شماره کپی می‌شود و صفحه تماس باز خواهد شد."]
];

export default function FaqPage() {
  return <section className="page-section"><div className="container narrow"><div className="page-heading"><span className="eyebrow">سوالات متداول</span><h1>پاسخ‌های کوتاه، پیش از شروع سفر</h1><p>اگر پاسخ سوالت را اینجا پیدا نکردی، با پشتیبانی تماس بگیر.</p></div><div className="faq-list">{faqs.map(([question, answer], index) => <details key={question} open={index === 0}><summary>{question}</summary><p>{answer}</p></details>)}</div><Link className="primary-button" href="/contact">تماس با ما</Link></div></section>;
}
