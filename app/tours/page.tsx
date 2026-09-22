import Link from "next/link";
import { tours } from "@/lib/tour-catalog";

export default async function ToursPage({ searchParams }: { searchParams: Promise<{ featured?: string }> }) {
  const { featured } = await searchParams;
  const results = featured ? tours.filter((tour) => tour.featured) : tours;
  return (
    <section className="page-section">
      <div className="container page-heading"><span className="eyebrow">تور ها</span><h1>{featured ? "تور های ویژه" : "تمام تور ها"}</h1><p>شرایط هر تور را مقایسه کن؛ مبلغ ماهانه تنها بخشی از تصویر است و کل تعهد همیشه روشن نمایش داده می‌شود.</p></div>
      <div className="container results-list">
        {results.map((tour) => <article className="result-card" key={tour.slug}><div className={`result-image ${tour.visual}`} /><div><span className="tour-badge">{tour.featured ? "تور ویژه" : "پیشنهاد تازه"}</span><h2>{tour.name}</h2><p>{tour.duration}</p></div><div className="price-box"><span>پرداخت نمونه</span><strong>{tour.payment}</strong><Link className="primary-button" href={`/tours/${tour.slug}`}>جزئیات تور</Link></div></article>)}
      </div>
    </section>
  );
}
