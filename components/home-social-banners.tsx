import Image from "next/image";
import Link from "next/link";
import type { HomeSocialBanners as Settings } from "@/lib/home-social-banners";
import s from "./home-social-banners.module.css";

export function HomeSocialBanners({ settings }: { settings: Settings }) {
  const items = settings.items.filter(item => item.enabled);
  if (!settings.enabled || !items.length) return null;
  return <section className={s.section} id="home-social-banners" aria-label="راه‌های همراهی با قسطی‌رو">
    <div className={s.rail}><div className={s.grid} style={{ "--banner-count": items.length } as React.CSSProperties}>
      {items.map(item => {
        const artwork = <Image src={item.image} alt={item.title} width={1254} height={1254} loading="lazy" unoptimized sizes="(max-width: 760px) 78vw, 260px" />;
        const label = `باز کردن ${item.title}`;
        return item.href ? item.href.startsWith("/")
          ? <Link key={item.id} className={s.card} href={item.href} aria-label={label} prefetch={false}>{artwork}</Link>
          : <a key={item.id} className={s.card} href={item.href} aria-label={`${label} (در پنجره جدید)`} target="_blank" rel="noopener noreferrer">{artwork}</a>
          : <div key={item.id} className={s.card} aria-disabled="true">{artwork}</div>;
      })}
    </div></div>
  </section>;
}
