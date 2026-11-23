type RecordFamily = "hotels" | "tours" | "visas" | "destinations/countries" | "destinations/cities";
const identifier = /^[A-Za-z0-9_-]{1,100}$/;
const readable = /^(?:[\p{L}\p{N}]+-)*[\p{L}\p{N}]+--([A-Za-z0-9_-]{1,100})$/u;

function namePart(value: unknown, latin = false) {
  if (typeof value !== "string") return "";
  const normalized = latin ? value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "") : value.normalize("NFC").toLowerCase();
  return Array.from(normalized.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "")).slice(0, 72).join("").replace(/-+$/, "");
}

export function recordPath(family: RecordFamily, id: string, title: string, englishName?: unknown) {
  const part = namePart(englishName, true) || namePart(title);
  return `/${family}/${part ? `${encodeURIComponent(part)}--` : ""}${encodeURIComponent(id)}`;
}

export function recordId(segment: string) {
  // App Router params arrive decoded. Readable prefixes never affect identity.
  if (segment.length > 246) return undefined;
  const candidate = segment.match(readable)?.[1];
  return candidate || (identifier.test(segment) ? segment : undefined);
}

export function isReadableRecordPath(path: string, family: RecordFamily, id?: string) {
  const prefix = `/${family}/`;
  if (!path.startsWith(prefix)) return false;
  try {
    const suffix = path.slice(prefix.length);
    const segment = decodeURIComponent(suffix);
    if (!readable.test(segment) || encodeURIComponent(segment) !== suffix) return false;
    return id === undefined || recordId(segment) === id;
  } catch { return false; }
}
