export type Installment = {
  id: string;
  sequence: number;
  dueAt: string;
  amountToman: number | null;
  paidAt: string | null;
};

export type InstallmentPlan = {
  title: string;
  startedAt: string;
  installments: Installment[];
};

const DAY = 86_400_000;

/** Remaining time, not the percentage of debt paid. Dates are absolute instants. */
export function installmentProgress(startAt: string, dueAt: string, now: number) {
  const start = Date.parse(startAt);
  const due = Date.parse(dueAt);
  if (![start, due, now].every(Number.isFinite) || due <= start) return null;
  const remaining = due - now;
  return {
    percent: Math.max(0, Math.min(100, remaining / (due - start) * 100)),
    days: Math.ceil(Math.abs(remaining) / DAY),
    state: now > due ? "overdue" : now < start ? "upcoming" : remaining <= DAY ? "due" : "active"
  } as const;
}

export function remainingInstallments(plan: InstallmentPlan) {
  const ordered = [...plan.installments].sort((a, b) => a.sequence - b.sequence);
  return ordered.flatMap((installment, index) => installment.paidAt ? [] : [{
    ...installment,
    // Actual preceding payment takes priority; future periods use the agreed schedule.
    periodStartsAt: index === 0 ? plan.startedAt : ordered[index - 1].paidAt ?? ordered[index - 1].dueAt
  }]);
}
