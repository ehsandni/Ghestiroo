export const installmentDurations = [3, 4, 6, 9, 12] as const;

const durationLabels = installmentDurations.map((months) => months.toLocaleString("fa-IR"));

export const installmentDurationLabel = `${durationLabels.slice(0, -1).join("، ")} یا ${durationLabels.at(-1)}`;
