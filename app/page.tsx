import Link from "next/link";
import { tours } from "@/lib/tour-catalog";

export default function HomePage() {
  return (
    <>
      <section className="hero-section">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">برنامه‌ریزی شفاف برای سفر</span>
            <h1>سفر دلخواهت را <em>امروز</em> شروع کن.</h1>
            <p>تورهای منتخب را مقایسه کن، پیش‌پرداخت و تعداد اقساط را شفاف ببین و پیش از هر تعهد، از کل هزینه مطمئن شو.</p>
            <div className="hero-actions">
              <Link className="primary-button" href="/tours">دیدن تمام تور ها <span aria-hidden="true">←</span></Link>
              <Link className="secondary-button" href="/guide">راهنمای سفر</Link>
            </div>
            <ul className="trust-list">
              <li>نمایش شفاف کل تعهد</li><li>بررسی امن مدارک</li><li>پشتیبانی در مسیر خرید</li>
            </ul>
          </div>
          <aside className="hero-card" aria-label="خلاصه مزیت پرداخت اقساطی">
            <span>پرداخت منظم، انتخاب آرام</span>
            <strong>مقصد، پرداخت، آرامش</strong>
            <div><b>۶</b><small>ماه پرداخت منعطف</small></div>
          </aside>
        </div>
      </section>

      <section className="section">
        <div className="container section-heading">
          <div><span className="eyebrow">تورهای پیشنهادی</span><h2>برای شروع الهام بگیر</h2><p>پیشنهادها را بر اساس مقصد، زمان سفر و شیوه پرداخت مقایسه کن.</p></div>
          <Link href="/tours" className="text-link">تمام تور ها ←</Link>
        </div>
        <div className="container tour-grid">
          {tours.map((tour, index) => (
            <article className={`tour-card tour-card-${index + 1}`} key={tour.slug}>
              <span className="tour-badge">پیشنهاد منتخب</span>
              <div className="tour-card-content"><h3>{tour.destination}</h3><p>{tour.duration}</p><strong>از {tour.payment}</strong><Link href={`/tours/${tour.slug}`} className="text-link">جزئیات تور ←</Link></div>
            </article>
          ))}
        </div>
      </section>

      <section className="section subtle-section">
        <div className="container section-heading"><div><span className="eyebrow">خرید قسطی، بدون پیچیدگی</span><h2>سه قدم تا برنامه پرداخت روشن</h2></div></div>
        <div className="container steps-grid">
          <article><b>۱</b><h3>تور را انتخاب کن</h3><p>مقصد و تاریخ مناسب خودت را از بین پیشنهادها پیدا کن.</p></article>
          <article><b>۲</b><h3>روش پرداخت را ببین</h3><p>پیش‌پرداخت، مبلغ اقساط، کارمزد و کل تعهد را کنار هم بررسی کن.</p></article>
          <article><b>۳</b><h3>با اطمینان ادامه بده</h3><p>پس از بررسی شرایط و مدارک، وضعیت درخواستت را پیگیری کن.</p></article>
        </div>
      </section>
    </>
  );
}
