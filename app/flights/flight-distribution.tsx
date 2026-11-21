import { avinaMoney } from "@/lib/avina-order-view";
import { canCompareFlightTotals, exactComparableAmount, flightDurationRange, flightTimePeriod, type SearchFlightOffer } from "@/lib/flights";
import styles from "./flights.module.css";

export const timePeriods = [["0", "۰۰ تا ۰۶"], ["1", "۰۶ تا ۱۲"], ["2", "۱۲ تا ۱۸"], ["3", "۱۸ تا ۲۴"]] as const;
export const durations = [["0", "کمتر از ۲ ساعت"], ["1", "۲ تا ۴ ساعت"], ["2", "۴ ساعت یا بیشتر"]] as const;

function Hist({ label, counts }: { label: string; counts: [string, number][] }) {
  const maximum = Math.max(1, ...counts.map(([, count]) => count));
  return <figure className={styles.histogram}>
    <figcaption>{label}</figcaption>
    {counts.map(([bin, count]) => <div key={bin}>
      <span>{bin}</span><meter min={0} max={maximum} value={count} aria-label={`${bin}، ${count.toLocaleString("fa-IR")} پرواز`} />
      <span>{count.toLocaleString("fa-IR")}</span>
    </div>)}
  </figure>;
}

export function FlightDistribution({ offers }: { offers: SearchFlightOffer[] }) {
  if (!offers.length) return null;
  const distribution = (bins: readonly (readonly [string, string])[], value: (offer: SearchFlightOffer) => string): [string, number][] =>
    bins.map(([key, label]) => [label, offers.filter(offer => value(offer) === key).length]);
  const comparable = canCompareFlightTotals(offers);
  const amounts = comparable ? offers.map(exactComparableAmount).sort((a, b) => a < b ? -1 : a > b ? 1 : 0) : [];
  const minimum = amounts[0];
  const maximum = amounts[amounts.length - 1];
  const currency = offers[0].currency === "IRR" ? "IRT" : offers[0].currency;
  const price = (value: bigint) => {
    const fraction = (value % 10_000_000n).toString().padStart(7, "0").replace(/0+$/, "");
    return avinaMoney(`${value / 10_000_000n}${fraction ? "." + fraction : ""}`, currency);
  };
  const span = comparable ? maximum - minimum : 0n;
  const prices: [string, number][] = !comparable ? []
    : span < 3n ? [[price(minimum), amounts.length]]
    : Array.from({ length: 3 }, (_, index) => {
      const low = minimum + (span + 1n) * BigInt(index) / 3n;
      const high = minimum + (span + 1n) * BigInt(index + 1) / 3n;
      return [`${price(low)} تا ${price(high - 1n)}`, amounts.filter(value => value >= low && value < high).length];
    });
  return <details className={styles.distributions}>
    <summary>نمودار نتایج</summary>
    {prices.length > 0 && <Hist label="نرخ نمایش‌داده‌شده" counts={prices} />}
    <Hist label="ساعت حرکت" counts={distribution(timePeriods, offer => flightTimePeriod(offer.outbound.time))} />
    <Hist label="ساعت رسیدن" counts={distribution(timePeriods, offer => flightTimePeriod(offer.outbound.arrival))} />
    <Hist label="مدت پرواز رفت" counts={distribution(durations, offer => flightDurationRange(offer.outbound.duration))} />
  </details>;
}
