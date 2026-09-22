import Link from "next/link";

export default function InstallmentsPage() {
  return <section className="page-section"><div className="container two-column"><div className="page-heading"><span className="eyebrow">خرید اقساطی</span><h1>قبل از انتخاب، همهٔ اعداد را واضح ببین</h1><p>تجربهٔ فرانت طوری طراحی شده که پیش‌پرداخت، تعداد اقساط و کل تعهد را در یک قاب قابل‌مقایسه نشان دهد. قواعد اعتبارسنجی و قرارداد واقعی در داشبورد فعلی شما متصل می‌شود.</p><Link className="primary-button" href="/tours">مقایسهٔ تور ها</Link></div><div className="installment-preview"><span>نمونهٔ برنامه پرداخت</span><strong>۶ قسط ماهانه</strong><div><b>پیش‌پرداخت</b><em>در داشبورد مشخص می‌شود</em></div><div><b>مبلغ هر قسط</b><em>شفاف پیش از ثبت درخواست</em></div><div><b>کل تعهد</b><em>بدون عدد پنهان</em></div></div></div></section>;
}
