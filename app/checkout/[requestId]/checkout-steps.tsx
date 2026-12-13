import { checkoutStepLabels, type JourneyStep } from "@/lib/checkout-journey";
import styles from "./checkout.module.css";

export function CheckoutSteps({ cash, step }: { cash: boolean; step: JourneyStep | "selection" }) {
  const labels = checkoutStepLabels(cash);
  const current = cash ? ({selection:0,confirmation:0,travelers:0,payment:1,guarantee:2,review:2,documents:2,cancelled:-1})[step] :
    ({selection:0,confirmation:0,travelers:1,payment:2,guarantee:3,review:4,documents:5,cancelled:-1})[step];
  return <div className={styles.stepContainer}>
    {current >= 0 && <div className={`phone-only ${styles.stepProgress}`} aria-hidden="true">
      <strong>{labels[current]}</strong>
      <span>مرحلهٔ {(current + 1).toLocaleString("fa-IR")} از {labels.length.toLocaleString("fa-IR")}</span>
    </div>}
    <ol className={styles.steps} data-installments={!cash} aria-label={cash ? "مراحل خرید نقدی" : "مراحل خرید اقساطی"}>
      {labels.map((label, index) => {
        const complete = index < current;
        return <li key={label} aria-current={index === current ? "step" : undefined} data-complete={complete}>
          <span className={styles.stepMarker} aria-hidden="true">{complete ? "✓" : (index + 1).toLocaleString("fa-IR")}</span>
          <span className={styles.stepLabel}>{label}{complete && <span className={styles.stepScreenReader}>، تکمیل‌شده</span>}</span>
        </li>;
      })}
    </ol>
  </div>;
}
