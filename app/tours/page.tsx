import { PublishedCatalog } from "@/components/published-catalog";
import Link from "next/link";
import { tours } from "@/lib/tour-catalog";

export const dynamic = "force-dynamic";

export default async function ToursPage({ searchParams }: { searchParams: Promise<{ featured?: string }> }) {
  const { featured } = await searchParams;
  const preview = !process.env.ADMIN_API_ORIGIN;
  const results = featured ? tours.filter((tour) => tour.featured) : tours;
  return (
    <section className="page-section">
      <div className="container page-heading"><span className="eyebrow">تور ها</span><h1>{featured ? "تور های ویژه" : "تمام تور ها"}</h1><p>تور مناسب را انتخاب کن؛ پرداخت هر پیشنهاد شامل یک پیش‌پرداخت، چند قسط ماهانه و یک فقره چک تضمین است.</p></div>
      {preview ? <div className="container results-list">{results.map((tour) => <article className="result-card" key={tour.slug}><div className={`result-image ${tour.visual}`} /><div><span className="tour-badge">نمایش آزمایشی</span><h2>{tour.name}</h2><p>{tour.duration}</p></div><div className="price-box"><span>پرداخت نمونه</span><strong>{tour.payment}</strong><Link className="primary-button" href={`/tours/${tour.slug}`}>جزئیات تور</Link></div></article>)}</div> : <div className="container"><PublishedCatalog kind="tours" featured={Boolean(featured)} /></div>}
    </section>
  );
}
