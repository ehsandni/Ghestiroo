// Catalogs sometimes include a zero-valued currency alongside the real amount.
// Leave standalone zero fares, all nonzero currencies and the underlying quotes intact.
export function compactAmounts<T extends {amount: string | number}>(parts: T[]) {
  const values = parts.filter(part => Number(part.amount) !== 0);
  return values.length && values.length !== parts.length ? values : parts;
}

export function formattedTourPrice<T extends {amount: string | number}>(parts: T[], format: (items: T[]) => string) {
  const compact = compactAmounts(parts);
  if (compact === parts) return format(parts);
  return <><bdi className="desktop-only">{format(parts)}</bdi><bdi className="phone-only">{format(compact)}</bdi></>;
}
