import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import logo from "../../brand-logo-header-transparent.png";
import styles from "@/components/concept-home.module.css";

export const metadata: Metadata = { title: "مقایسهٔ دو مسیر طراحی" };

const concepts = [
  {
    href: "/concept/premium-vibrant",
    image: "/concepts/hero-premium-vibrant.png",
    title: "پرمیوم و زنده",
    description: "انرژی سفر، رنگ زندهٔ برند و CTAهای واضح؛ مناسب برای ایجاد هیجان همراه با اعتماد."
  },
  {
    href: "/concept/luxury-minimal",
    image: "/concepts/hero-luxury-minimal.png",
    title: "لوکس و مینیمال",
    description: "فضای آرام، رنگ‌های Ivory و حس Editorial؛ مناسب برای تمرکز بر کیفیت و کنترل."
  }
] as const;

export default function ConceptComparisonPage() {
  return (
    <div className={styles.comparisonPage} data-concept-home>
      <header className={styles.comparisonHeader}><Link href="/home"><Image quality={95} loading="lazy" alt="قسطی رو" src={logo} /></Link><span>آزمایشگاه طراحی قسطی رو</span></header>
      <section className={styles.comparisonIntro}><span>دو تجربه، یک محتوای مشترک</span><h1>کدام حس، بیشتر شبیه قسطی رو است؟</h1><p>هر دو نسخه از اطلاعات و معماری یکسان استفاده می‌کنند. تفاوت در انرژی رنگ، فضای سفید، تصویرپردازی و حس کلی تجربه است.</p></section>
      <section className={styles.comparisonGrid} aria-label="نسخه‌های طراحی">
        {concepts.map((concept, index) => <article key={concept.href}><div className={styles.comparisonVisual}><Image quality={95} loading="lazy" alt={`پیش‌نمایش ${concept.title}`} fill sizes="(max-width: 800px) 100vw, 50vw" src={concept.image} /><span>{index === 0 ? "A" : "B"}</span></div><div><small>نسخهٔ {index === 0 ? "اول" : "دوم"}</small><h2>{concept.title}</h2><p>{concept.description}</p><Link href={concept.href}>دیدن صفحهٔ کامل <span aria-hidden="true">←</span></Link></div></article>)}
      </section>
      <footer className={styles.comparisonFooter}><Link href="/home">بازگشت به نسخهٔ فعلی سایت</Link><span>این مسیرها فقط برای مقایسه‌اند و صفحهٔ اصلی را تغییر نداده‌اند.</span></footer>
    </div>
  );
}
