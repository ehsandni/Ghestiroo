/** UUID v4 for request deduplication, including HTTP on a private LAN.
 * getRandomValues is available there even when randomUUID is restricted to HTTPS.
 * This key is not an authentication token; the server still verifies the owner.
 */
export function createSubmissionKey(): string {
  const unavailable = "ساخت شناسهٔ درخواست ممکن نشد. مرورگر را به‌روز کنید و دوباره تلاش کنید.";
  const bytes = new Uint8Array(16);
  try {
    if (typeof globalThis.crypto?.getRandomValues !== "function") throw new Error(unavailable);
    globalThis.crypto.getRandomValues(bytes);
  } catch {
    throw new Error(unavailable);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
