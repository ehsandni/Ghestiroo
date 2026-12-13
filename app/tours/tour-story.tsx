import { readableTourContent, readableTourServices } from "@/lib/tour-readable-content";
import styles from "./tour-story.module.css";

export function TourStory({ body, services }: { body: string; services: string[] }) {
  const included = readableTourServices(services);
  return <section id="tour-information" className={styles.information} aria-labelledby="tour-story-title">
    <div className={styles.storyMain}>
      <h2 id="tour-story-title">درباره این تور</h2>
      <div className={styles.storyBlocks}>{readableTourContent(body).map((block, index) => <section key={index} className={block.title ? styles.storyCard : undefined}>
        {block.title && <h3>{block.title}</h3>}
        {block.paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
        {block.items.length > 0 && <ul className={styles.storyList}>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>}
      </section>)}</div>
    </div>
    {included.length > 0 && <aside className={styles.included} aria-labelledby="tour-services-title">
      <h3 id="tour-services-title">خدمات همراه سفر</h3>
      <ul>{included.map((service, i) => <li key={i}><span className={styles.serviceCheck} aria-hidden="true">✓</span><span>{service}</span></li>)}</ul>
    </aside>}
  </section>;
}
