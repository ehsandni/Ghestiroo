import { checkoutStepLabels, type JourneyStep } from "@/lib/checkout-journey";
import styles from "./checkout.module.css";

export function CheckoutSteps({ cash, step }: { cash: boolean; step: JourneyStep | "selection" }) {
  const labels = checkoutStepLabels(cash);
  const current = cash ? ({selection:0,confirmation:0,travelers:0,payment:1,guarantee:2,review:2,documents:2,cancelled:-1})[step] :
    ({selection:0,confirmation:0,travelers:1,payment:2,guarantee:3,review:4,documents:5,cancelled:-1})[step];
  return <ol className={styles.steps} aria-label={cash ? "مراحل خرید نقدی" : "مراحل خرید اقساطی"}>{labels.map((label,index)=>
    <li key={label} aria-current={index===current ? "step" : undefined} data-complete={index<current}><span>{index<current ? "✓" : (index+1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>;
}
