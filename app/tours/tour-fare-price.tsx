import { mixedMoney, type MoneyComponent } from "@/lib/dated-tour";
import s from "./dated-tour.module.css";
export function FarePrice({ components }: { components: MoneyComponent[] }) {
  return <span className={s.farePrice}>{[...components].sort((a,b)=>Number(a.currency==="IRT")-Number(b.currency==="IRT")).map((part, index) => <span key={part.currency}>{index > 0 && <small>+</small>}<bdi>{mixedMoney([part])}</bdi></span>)}</span>;
}
