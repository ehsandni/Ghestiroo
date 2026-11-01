/** Single-value URLs remain compatible; multi-selection is encoded as a JSON string array. */
export function filterValues(value: string): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.every(item=>typeof item==="string")) return [...new Set(parsed)].slice(0,100);
  } catch { /* Existing single-selection link. */ }
  return [value];
}
export function matchesFilter(value: string, candidate: string): boolean {
  const selected=filterValues(value);
  return !selected.length || selected.includes(candidate);
}
export function matchesAnyFilter(value: string, candidates: string[]): boolean {
  const selected=filterValues(value);
  return !selected.length || selected.some(item=>candidates.includes(item));
}
export function toggleFilter(value: string, item: string, multiple=true): string {
  const selected=filterValues(value);
  const next=selected.includes(item)?selected.filter(v=>v!==item):multiple?[...selected,item]:[item];
  return next.length>1?JSON.stringify(next):next[0]||"";
}
