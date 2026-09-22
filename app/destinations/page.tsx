import Link from "next/link";

const destinations = [
  ["آنتالیا", "ساحل، اقامت و تفریح", "انتخابی برای سفر آرام و آفتابی."],
  ["استانبول", "شهر، خوراک و خرید", "برای کسانی که ریتم یک شهر زنده را دوست دارند."],
  ["کیش", "دریا و استراحت کوتاه", "یک گزینه نزدیک برای یک تعطیلات جمع‌وجور."]
];

export default function DestinationsPage() {
  return <section className="page-section"><div className="container page-heading"><span className="eyebrow">مقصدها</span><h1>مقصد مناسب حال‌وهوای سفرت را پیدا کن</h1><p>این صفحه فعلاً نمونه‌ای از تجربهٔ عمومی سایت است؛ موجودی، تاریخ و قیمت نهایی در اتصال به داشبورد شما جایگزین می‌شود.</p></div><div className="container destination-grid">{destinations.map(([name, type, copy], index) => <article className={`destination-card destination-${index + 1}`} key={name}><span>{type}</span><h2>{name}</h2><p>{copy}</p><Link href="/tours" className="text-link">دیدن تور ها ←</Link></article>)}</div></section>;
}
