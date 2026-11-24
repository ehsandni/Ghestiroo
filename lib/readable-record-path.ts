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
  // Proxies can hand the route an encoded segment. Decode it once and still
  // constrain both the human-readable prefix and the immutable identifier.
  if (segment.length > 966 || /%2f|%5c/i.test(segment)) return undefined;
  let decoded: string;
  try { decoded = segment.includes("%") ? decodeURIComponent(segment) : segment; }
  catch { return undefined; }
  if (decoded.length > 246) return undefined;
  const candidate = decoded.match(readable)?.[1];
  return candidate || (identifier.test(decoded) ? decoded : undefined);
}

export function isReadableRecordPath(path: string, family: RecordFamily, id?: string) {
  const prefix = `/${family}/`;
  if (!path.startsWith(prefix)) return false;
  try {
    const suffix = path.slice(prefix.length);
    const segment = decodeURIComponent(suffix);
    const candidate = segment.match(readable)?.[1];
    if (!candidate || encodeURIComponent(segment) !== suffix) return false;
    return id === undefined || candidate === id;
  } catch { return false; }
}
