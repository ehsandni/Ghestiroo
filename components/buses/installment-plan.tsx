"use client";
import { PaymentChoiceBox } from "@/components/payment-choice";
import type { InstallmentMonths } from "@/app/buses/model";
export function InstallmentPlan({ months, onChange }: { months: InstallmentMonths; onChange: (months: InstallmentMonths) => void }) {
  return <PaymentChoiceBox months={months} onMonthsChange={value => onChange(value as InstallmentMonths)} />;
}
