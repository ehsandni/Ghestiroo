/** Only travel search state is retained. Identity data is never carried in the URL. */
export function safeTrainReturn(value: string) {
  if (value.length > 4000 || /[\u0000-\u0020\\]/.test(value)) return null;
  try {
    const url = new URL(value, "https://local.invalid");
    if (
      url.origin !== "https://local.invalid" ||
      !["/trains", "/trains/passengers"].includes(url.pathname)
    )
      return null;
    const allowed = new Set([
      "origin",
      "destination",
      "date",
      "return_date",
      "trip",
      "quota",
      "private",
      "adults",
      "children",
      "infants",
      "infant_seats",
      "carrier",
      "wagon",
      "beds",
      "grade",
      "amenity",
      "departure_after",
      "arrival_before",
      "max_duration",
      "budget",
      "sort",
      "outbound",
      "legs",
      "months",
    ]);
    const query = new URLSearchParams();
    for (const [key, val] of url.searchParams)
      if (allowed.has(key) && val.length <= 200) query.set(key, val);
    return `${url.pathname}${query.size ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}
