"use client";

import { usePhoneLayout } from "@/components/use-phone-layout";
import { compactAmounts } from "./tour-price";
import { mixedMoney, type MoneyComponent } from "@/lib/dated-tour";
import s from "./dated-tour.module.css";
export function FarePrice({ components }: { components: MoneyComponent[] }) {
  const visible = usePhoneLayout() ? compactAmounts(components) : components;
  return <span className={s.farePrice}>{[...visible].sort((a,b)=>Number(a.currency==="IRT")-Number(b.currency==="IRT")).map((part, index) => <span key={part.currency}>{index > 0 && <small>+</small>}<bdi>{mixedMoney([part])}</bdi></span>)}</span>;
}
