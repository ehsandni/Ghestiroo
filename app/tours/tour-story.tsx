import { readableTourContent, readableTourServices } from "@/lib/tour-readable-content";
import styles from "./tour-detail.module.css";

export function TourStory({ body, services }: { body: string; services: string[] }) {
  const included = readableTourServices(services);
  return <section id="tour-information" className={styles.information} aria-labelledby="tour-story-title">
    <div className={styles.storyMain}>
      <header className={styles.storyHeading}><span className={styles.eyebrow}>جزئیات تجربهٔ سفر</span><h2 id="tour-story-title">درباره این تور</h2><span className={styles.headingLine} aria-hidden="true" /></header>
      <div className={styles.storyBlocks}>{readableTourContent(body).map((block, index) => <section key={index} className={block.title ? styles.storyCard : styles.storyProse}>
        {block.title && <h3><span className={styles.storyDot} aria-hidden="true" />{block.title}</h3>}
        {block.paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
        {block.items.length > 0 && <ul className={styles.storyList}>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>}
      </section>)}</div>
    </div>
    {included.length > 0 && <aside className={styles.included} aria-labelledby="tour-services-title">
      <header className={styles.servicesHeading}><span className={styles.servicesIcon} aria-hidden="true">✓</span><div><span className={styles.servicesEyebrow}>همراه این پکیج</span><h3 id="tour-services-title">خدمات همراه سفر</h3></div></header>
      <ul>{included.map((service, i) => <li key={i}><span className={styles.serviceCheck} aria-hidden="true">✓</span><span>{service}</span></li>)}</ul>
    </aside>}
  </section>;
}
