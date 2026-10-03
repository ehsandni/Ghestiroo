import type { HomePaymentSampleData } from "@/lib/home-payment-samples";
import styles from "./home-payment-sample.module.css";

const amount = (value: number) => `${value.toLocaleString("fa-IR")} تومان`;

export function HomePaymentSample({ sample }: { sample?: HomePaymentSampleData }) {
  return <div className={styles.payment}>
    <div className={styles.total}><span>قیمت کل نمونه</span><strong>{sample ? amount(sample.downPayment + sample.monthly * sample.months) : "پس از استعلام"}</strong></div>
    <dl>
      <div><dt>پیش‌پرداخت</dt><dd>{sample ? amount(sample.downPayment) : "پس از استعلام"}</dd></div>
      <div><dt>اقساط ۱۲ماهه</dt><dd>{sample ? amount(sample.monthly) : "پس از استعلام"}<small>در ماه</small></dd></div>
    </dl>
    <small className={styles.note}>مبالغ نمونهٔ طراحی</small>
  </div>;
}
