import type { ReactNode } from "react";
import Link from "next/link";
import { HomeSearchIcon } from "./home-search-icon";
import s from "./ground-catalog.module.css";

type Route = { origin: { city: string }; destination: { city: string }; scope?: string };
type Props = { service: "train" | "bus"; offers: Route[]; unavailable: boolean };

function routeName(o: Route) {
  return o.origin.city + " به " + o.destination.city;
}

export function GroundHeading({ service, offers, unavailable }: Props) {
  const count = new Set(offers.map(routeName)).size;
  return <header className={s.heading}>
    <h1>همه {service === "train" ? "قطارهای" : "اتوبوس‌های"} قسطی‌رو</h1>
    <p role="status">{unavailable ? "اطلاعات حرکت در دسترس نیست" :
      offers.length.toLocaleString("fa-IR") + " سرویس" + (count ? " در " + count.toLocaleString("fa-IR") + " مسیر" : "")}</p>
  </header>;
}

export function GroundCatalog<T extends Route>({ service, offers, unavailable, renderCard }:
  Omit<Props, "offers"> & { offers: T[]; renderCard: (offer: T) => ReactNode }) {
  const groups = new Map<string, T[]>();
  for (const offer of offers) {
    const route = routeName(offer);
    if (!groups.has(route)) groups.set(route, []);
    groups.get(route)!.push(offer);
  }
  const label = service === "train" ? "قطار" : "اتوبوس";
  return <section className={s.list} id={service + "-results"} aria-label={"فهرست " + label}>
    {unavailable || !offers.length ? <div className={s.empty}>
      <HomeSearchIcon name={service} />
      <h2>{unavailable ? "دریافت برنامه‌های حرکت ممکن نشد" : "هنوز برنامه‌ای برای " + label + " منتشر نشده است"}</h2>
      <p>{unavailable ? "برای دریافت برنامه‌ها دوباره تلاش کنید." : "برای اطلاع از زمان حرکت و قیمت بلیط با کارشناسان قسطی‌رو تماس بگیرید."}</p>
      {unavailable ? <button type="button" onClick={() => window.location.reload()}>تلاش دوباره</button> : <Link href="/contact">تماس با کارشناسان</Link>}
    </div> : Array.from(groups, ([route, items]) => <section key={route} className={s.route}>
      <h2>{route}<small>{items.length.toLocaleString("fa-IR")} سرویس</small></h2>
      {items.map(renderCard)}
    </section>)}
  </section>;
}
