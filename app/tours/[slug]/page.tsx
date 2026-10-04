import Link from "next/link";
import { notFound } from "next/navigation";
import { PurchaseButton } from "@/app/account/purchase-button";
import { getTour, tours } from "@/lib/tour-catalog";

export function generateStaticParams() {
  return tours.map(({ slug }) => ({ slug }));
}

export default async function TourDetailsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tour = getTour(slug);
  if (!tour) notFound();

  return (
    <section className="page-section">
      <div className="container detail-layout">
        <div>
          <Link className="breadcrumb" href="/tours">تور ها <span aria-hidden="true">←</span></Link>
          <span className="eyebrow">{tour.featured ? "تور ویژه" : "پیشنهاد تازه"}</span>
          <h1>{tour.name}</h1>
          <p className="lead-copy">{tour.overview}</p>
          <div className="tour-facts">
            <span>مقصد: {tour.destination}</span><span>{tour.duration}</span>
          </div>
          <section className="included-card" aria-labelledby="included-title">
            <h2 id="included-title">این پیشنهاد شامل چیست؟</h2>
            <ul>{tour.included.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        </div>
        <aside className={`tour-detail-visual ${tour.visual}`}>
          <span>ساختار پرداخت</span>
          <strong>{tour.payment}</strong>
          <p>{tour.total}</p>
          <div className="tour-guarantee"><b>۱ فقره</b><span>چک تضمین؛ مبلغ وابسته به مدت انتخابی</span></div>
          <small>فرمول مبلغ چک هنوز نهایی نشده است و پس از اعلام شما به محاسبه‌گر متصل خواهد شد.</small>
          <PurchaseButton className="primary-button">ادامه و انتخاب تور</PurchaseButton>
        </aside>
      </div>
    </section>
  );
}
