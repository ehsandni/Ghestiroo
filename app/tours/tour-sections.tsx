import Link from "next/link";
import { recordPath } from "@/lib/readable-record-path";
import { TourRating } from "./tour-rating";
import { formattedTourPrice } from "./tour-price";
import { mixedMoney } from "@/lib/dated-tour";
import { TomanEquivalent } from "@/components/toman-equivalent";
import { PurchaseButton } from "@/app/account/purchase-button";
import { boards, money, persianDate, transports, type ContentSection, type TourItem } from "./tour-model";
import { TourPhoto, TourPreview } from "./tour-interactions";
import styles from "./tours.module.css";

function Payment({ item, compact = false }: { item: TourItem; compact?: boolean }) {
  if(item.nativePrice?.length) return <div className={`${styles.payment} ${compact ? styles.compactPayment : ""}`}><div className={styles.total}><span>{item.samplePrice ? "نمونه نرخ" : item.avina?.preview ? "شروع نرخ نمایشی از" : "شروع نرخ از"}</span><strong><bdi>{formattedTourPrice(item.nativePrice, mixedMoney)}</bdi></strong></div>{!compact && <p className={styles.priceBasis}>هر نفر در اتاق دوتخته؛ شامل کل اقامت و پرواز. مبلغ نهایی پس از انتخاب تاریخ و مسافران مشخص می‌شود.</p>}</div>;
  const p = item.payment;
  const starting = p?.cashPrice ?? p?.total ?? 0;
  return p ? <div className={`${styles.payment} ${compact ? styles.compactPayment : ""}`}>
    <div className={styles.total}><span>{item.sample ? "قیمت کل نمونه" : "شروع نرخ از"}</span><strong>{money(starting, p.currency)}<TomanEquivalent amount={starting} currency={p.currency} /></strong></div>
    {!compact && <><dl><div><dt>پیش‌پرداخت</dt><dd>{money(p.down, p.currency)}<TomanEquivalent amount={p.down} currency={p.currency} /></dd></div><span aria-hidden="true">+</span><div><dt>۱۲ قسط ماهانه</dt><dd>{money(p.monthly, p.currency)}<TomanEquivalent amount={p.monthly} currency={p.currency} /></dd></div></dl>{p.cashPrice && <p className={styles.priceBasis}>جمع کل طرح ۱۲ماهه: {money(p.total, p.currency)}</p>}<p className={styles.priceBasis}>{p.basis}</p></>}
  </div> : <div className={`${styles.payment} ${styles.inquiry} ${compact ? styles.compactPayment : ""}`}><strong>استعلام نرخ تور</strong>{!compact && <p>برای دریافت پیشنهاد سفر با کارشناس در ارتباط باشید.</p>}</div>;
}
export function TourCard({ item, travelers = 1 }: { item: TourItem; travelers?: number }) {
  const action = item.payment ? "انتخاب تاریخ، هتل و اقساط"
    : item.nativePrice?.length || item.hotels.length ? "مشاهده تاریخ و هتل‌ها" : "مشاهده جزئیات تور";
  const detailUrl = `${recordPath("tours", item.id, item.title, item.englishName)}?travelers=${travelers}${item.departures[0] ? `&date=${item.departures[0].date}` : ""}`;
  return <article className={styles.card}>
    <div className={styles.cardVisual}><TourPhoto src={item.image} alt={item.alt} /><span className={styles.location}>{item.destination || (item.scope === "domestic" ? "سفر داخلی" : "سفر خارجی")}{item.country && `، ${item.country}`}</span>{item.sample && <span className={styles.sampleBadge}>پیشنهاد نمونه</span>}</div>
    <div className={styles.cardBody}>
      <div className={styles.cardMeta}><span>{transports[item.transport] || "تور گردشگری"}</span>{item.stars && <span>هتل {Number(item.stars).toLocaleString("fa-IR")} ستاره <span aria-hidden="true">✧</span></span>}</div>
      <TourRating value={item.tourRating} />
      <h3><Link href={detailUrl}>{item.title}</Link></h3>
      <div className={styles.facts}><span><i aria-hidden="true">◷</i>{item.nights ? `${item.nights.toLocaleString("fa-IR")} شب و ` : ""}{item.days ? `${item.days.toLocaleString("fa-IR")} روز` : "مدت با هماهنگی"}</span><span><i aria-hidden="true">↗</i>{item.origin ? `از ${item.origin}` : "مبدأ با هماهنگی"}</span></div>
      <p className={styles.departure}>{item.carrierLogo && <img src={item.carrierLogo} width={40} height={32} loading="lazy" alt="" style={{objectFit: "contain", verticalAlign: "middle"}} />} {item.departures[0] ? `حرکت از ${persianDate(item.departures[0].date)}` : "زمان سفر با هماهنگی"}{item.carrier && ` · ${item.carrier}`}</p>
      {item.showCardSummary && item.summary && <p className={styles.summary}>{item.summary}</p>}
      {(item.board || item.direct || item.services.length > 0) && <div className={styles.tags}>{[item.board && (boards[item.board] || item.board), item.direct && "پرواز مستقیم", ...item.services].filter(Boolean).slice(0, 2).map((service, index) => <span key={index} title={String(service)}>{service}</span>)}</div>}
      <Payment item={item} compact />
      <Link className={styles.primary} href={detailUrl}>{action} <span aria-hidden="true">←</span></Link>
      <TourPreview title={item.title} id={item.id}>
        <div className={styles.detailLead}><TourPhoto src={item.image} alt={item.alt} /><div><p>{item.summary}</p><p>{item.destination}{item.origin && ` · از ${item.origin}`}{item.days > 0 && ` · ${item.days.toLocaleString("fa-IR")} روز`}</p><Payment item={item} />{item.payment?.validUntil && <small>اعتبار قیمت تا {persianDate(item.payment.validUntil)}</small>}{item.sample && <p className={styles.previewNote}>این پیشنهاد و مبلغ‌های آن نمونهٔ طراحی هستند.</p>}</div></div>
        {item.body && <section className={styles.detailSection}><h3>درباره این سفر</h3><p>{item.body}</p></section>}
        {item.services.length > 0 && <section className={styles.detailSection}><h3>خدمات همراه سفر</h3><ul className={styles.serviceList}>{item.services.map((service, i) => <li key={i}>{service}</li>)}</ul></section>}
        {item.departures.length > 0 && <section className={styles.detailSection}><h3>نوبت‌های سفر</h3><ul>{item.departures.map((d, i) => <li key={i}>{persianDate(d.date)}{d.returnDate && ` تا ${persianDate(d.returnDate)}`}{d.availability === "on_request" && " · نیازمند استعلام"}</li>)}</ul></section>}
        {item.hotels.length > 0 && <section className={styles.detailSection}><h3>اقامت</h3><p>{item.hotels.join(" · ")}</p></section>}
        {item.itinerary.length > 0 && <section className={styles.detailSection}><h3>برنامه سفر</h3><ol>{item.itinerary.map((step, i) => <li key={i}><strong>{step.title}{step.city && ` · ${step.city}`}</strong><p>{step.body}</p></li>)}</ol></section>}
        {[["مدارک و شرایط ورود", item.documents], ["شرایط اقساط", item.terms], ["شرایط لغو سفر", item.refund]].map(([title, body]) => body && <details className={styles.detailSection} key={title}><summary>{title}</summary><p>{body}</p></details>)}
        {item.custom.length > 0 && <section className={styles.detailSection}><h3>اطلاعات تکمیلی</h3><dl className={styles.customFields}>{item.custom.map((field) => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl></section>}
        {item.gallery.length > 0 && <div className={styles.gallery}>{item.gallery.map((src) => <TourPhoto key={src} src={src} alt={item.title} />)}</div>}
        <footer className={styles.detailFooter}><Link className={styles.primary} href={detailUrl}>{action}</Link>{!item.avina && <PurchaseButton href={item.sample ? "/contact" : "/dashboard/requests#new-request"}>درخواست سفر و مشاوره</PurchaseButton>}</footer>
      </TourPreview>
    </div>
  </article>;
}
export function Editorial({ section }: { section: ContentSection }) {
  return <section className={section.section === "cta" ? styles.consultation : styles.editorial} aria-labelledby={`section-${section.id}`}>
    <div><span className={styles.eyebrow}>{section.eyebrow}</span><h2 id={`section-${section.id}`}>{section.title}</h2>{section.summary && <p>{section.summary}</p>}{section.body && <p className={styles.prose}>{section.body}</p>}</div>
    {section.image && <TourPhoto src={section.image} alt={section.alt} />}
    {section.section === "faq" ? <div className={styles.faq}>{section.entries.map((entry, i) => <details key={i}><summary>{entry.title}<span aria-hidden="true">+</span></summary><p>{entry.body}</p></details>)}</div>
      : section.entries.length > 0 && <div className={styles.benefits}>{section.entries.map((entry, i) => <div key={i}><span className={styles.stepNumber}>{(i + 1).toLocaleString("fa-IR").padStart(2, "۰")}</span><h3>{entry.title}</h3><p>{entry.body}</p></div>)}</div>}
    {section.section === "cta" && section.link && section.linkLabel && <Link className={styles.primary} href={section.link}>{section.linkLabel}<span aria-hidden="true">←</span></Link>}
  </section>;
}
