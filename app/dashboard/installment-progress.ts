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
  }]).sort((a, b) => {
    const first = Date.parse(a.dueAt);
    const second = Date.parse(b.dueAt);
    if (!Number.isFinite(first)) return Number.isFinite(second) ? 1 : a.sequence - b.sequence;
    if (!Number.isFinite(second)) return -1;
    return first - second || a.sequence - b.sequence;
  });
}

/** UI estimate only. The eventual payment API must independently quote and validate IDs. */
export function installmentTotal(items: readonly Installment[]) {
  let total = 0;
  for (const item of items) {
    if (item.amountToman === null || !Number.isSafeInteger(item.amountToman) || item.amountToman <= 0) return null;
    total += item.amountToman;
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
}

export function selectInstallments(plan: InstallmentPlan, count: number) {
  const remaining = remainingInstallments(plan);
  const selected = remaining.slice(0, Number.isSafeInteger(count) ? Math.max(0, count) : 0);
  return { selected, total: installmentTotal(selected) };
}
